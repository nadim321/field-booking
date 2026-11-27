/**
 * Tenant registry
 * ---------------
 * Maps a tenant (resolved from the Host header or an explicit id) to its
 * database pool, its media directory and its lifecycle status.
 *
 * Pools are the expensive resource: each tenant owns one, so they are created
 * lazily, limited to a small per-tenant maximum, and evicted least-recently-
 * used once the global ceiling is reached. A tenant is never served from a
 * pool that belongs to another tenant — the map key is the tenant id.
 */

const fs = require('node:fs');
const path = require('node:path');
const context = require('./context');
const poolDriver = require('./pool');
const { subdomainOf } = require('./host');

class TenantRegistry {
  constructor({ controlPlane, base, mediaRoot, poolLimit = 5, maxPools = 50, cacheTtlMs = 30_000, verifyOnUse = true, createPool = poolDriver.createPool, now = Date.now, verify } = {}) {
    if (!controlPlane) throw new Error('TenantRegistry requires a control plane');
    if (!base) throw new Error('TenantRegistry requires a base database configuration');
    if (!mediaRoot) throw new Error('TenantRegistry requires a media root');
    this.controlPlane = controlPlane;
    this.base = base;
    this.mediaRoot = mediaRoot;
    this.poolLimit = poolLimit;
    this.maxPools = maxPools;
    this.cacheTtlMs = cacheTtlMs;
    this.verifyOnUse = verifyOnUse;
    this.createPool = createPool;
    this.now = now;
    this.verify = verify;
    this.byHostCache = new Map();
    this.pools = new Map(); // tenantId -> { pool, lastUsed, verified }
    this.evicted = 0;
  }

  /**
   * A host resolves to a tenant record, or null when the host is unknown.
   *
   * Precedence: an exact custom-domain mapping wins; otherwise a subdomain of
   * any configured root domain selects the tenant by its slug. Anything else
   * is unknown — there is no fallback to a default tenant by host.
   */
  async resolveHostName(host, rootDomain) {
    const cacheKey = `host:${host}`;
    const cached = this.#cached(cacheKey);
    if (cached !== undefined) return cached;
    const domains = await this.controlPlane.domains();
    let tenantId = domains.get(host);
    if (!tenantId) {
      const roots = Array.isArray(rootDomain) ? rootDomain : [rootDomain].filter(Boolean);
      for (const root of roots) {
        const label = subdomainOf(host, root);
        if (label) { tenantId = label; break; }
      }
    }
    const tenant = tenantId ? await this.byId(tenantId) : null;
    this.byHostCache.set(cacheKey, { value: tenant, at: this.now() });
    return tenant;
  }

  async byId(id) {
    const cacheKey = `id:${id}`;
    const cached = this.#cached(cacheKey);
    if (cached) return cached;
    const row = await this.controlPlane.findTenant(id);
    if (!row) return null;
    const storage = await this.controlPlane.storage(row.id);
    const tenant = Object.freeze({
      id: row.id,
      slug: row.slug,
      name: row.name,
      status: row.status,
      provider: storage?.provider || 'database',
      // A tenant's database name can differ from its id (the existing install
      // keeps its own DB_NAME); null means "use the base configuration".
      database: storage?.target || null,
      mediaDir: path.join(this.mediaRoot, row.id)
    });
    this.byHostCache.set(cacheKey, { value: tenant, at: this.now() });
    return tenant;
  }

  #cached(key) {
    const entry = this.byHostCache.get(key);
    if (!entry) return undefined;
    if (this.now() - entry.at > this.cacheTtlMs) { this.byHostCache.delete(key); return undefined; }
    return entry.value;
  }

  /** Returns (creating if needed) the pool for a tenant record. */
  async poolFor(tenant) {
    if (!tenant || !tenant.id) throw new Error('A tenant is required to obtain a pool');
    if (tenant.status !== 'active') {
      const error = new Error('This turf is not accepting requests');
      error.status = 503;
      error.code = 'TENANT_UNAVAILABLE';
      throw error;
    }
    const database = tenant.database || this.base.database;
    const existing = this.pools.get(tenant.id);
    if (existing) {
      if (existing.database === database) { existing.lastUsed = this.now(); return existing.pool; }
      // A pool created from a record without a storage target points at the
      // base database. Never reuse it once the tenant names its own.
      this.pools.delete(tenant.id);
      await poolDriver.endPool(existing.pool);
    }

    await this.#ensureCapacity();
    const target = tenant.database
      ? poolDriver.withDatabase(this.base, tenant.database)
      : this.base;
    const pool = this.createPool(target, { connectionLimit: this.poolLimit });
    const entry = { pool, database, lastUsed: this.now(), verified: false };
    this.pools.set(tenant.id, entry);
    if (this.verifyOnUse) {
      try {
        if (this.verify) await this.verify(pool);
        else await require('../migrations/runner').assertCurrent(pool);
        entry.verified = true;
      } catch (error) {
        // Fail closed: a tenant whose schema is behind must not serve traffic.
        this.pools.delete(tenant.id);
        await poolDriver.endPool(pool);
        error.status = 503;
        error.code = 'TENANT_SCHEMA_PENDING';
        throw error;
      }
    }
    this.#ensureMediaDir(tenant);
    return pool;
  }

  #ensureMediaDir(tenant) {
    try { fs.mkdirSync(tenant.mediaDir, { recursive: true }); } catch { /* media service reports its own errors */ }
  }

  async #ensureCapacity() {
    if (this.pools.size < this.maxPools) return;
    let oldest = null;
    for (const [id, entry] of this.pools) {
      if (!oldest || entry.lastUsed < oldest[1].lastUsed) oldest = [id, entry];
    }
    if (!oldest) return;
    this.pools.delete(oldest[0]);
    this.evicted += 1;
    await poolDriver.endPool(oldest[1].pool);
  }

  /** Current tenant from the async context, with a clear failure when unbound. */
  async poolForCurrent() {
    const tenant = context.requireTenant();
    return this.poolFor(tenant);
  }

  async close() {
    const pools = [...this.pools.values()].map(entry => poolDriver.endPool(entry.pool));
    this.pools.clear();
    await Promise.all(pools);
  }

  stats() {
    return { pools: this.pools.size, maxPools: this.maxPools, poolLimit: this.poolLimit, evicted: this.evicted };
  }
}

module.exports = { TenantRegistry };
