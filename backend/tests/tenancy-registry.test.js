const { test } = require('node:test');
const assert = require('node:assert/strict');
const { TenantRegistry } = require('../tenancy/registry');
const context = require('../tenancy/context');

/**
 * A control plane backed by plain maps. The registry only needs these four
 * methods, so the test exercises pool selection and isolation without MySQL.
 */
function fakeControlPlane({ tenants = [], storage = new Map(), domains = new Map() } = {}) {
  const rows = new Map(tenants.map(t => [t.id, t]));
  return {
    async findTenant(id) {
      return rows.get(id) || tenants.find(t => t.slug === id) || null;
    },
    async listTenants() { return tenants; },
    async storage(tenantId) {
      const target = storage.get(tenantId);
      return target === undefined ? null : { tenant_id: tenantId, provider: 'database', target };
    },
    async domains() { return domains; },
    async createTenant() { throw new Error('not used'); }
  };
}

function fakePoolFactory() {
  const created = [];
  return {
    created,
    createPool(target, options) {
      const pool = {
        target, options, ended: false,
        promise() { return this; },
        async query() { return [[], []]; },
        async getConnection() { return { query: async () => [[], []], release() {} }; },
        async end() { this.ended = true; }
      };
      created.push(pool);
      return pool;
    }
  };
}

const base = { driver: 'mysql', host: 'localhost', port: 3306, user: 'root', password: '', database: 'turf_booking' };

function registryWith(controlPlane, options = {}) {
  return new TenantRegistry({
    controlPlane, base, mediaRoot: '/tmp/tenancy-test-media', verifyOnUse: false, ...options
  });
}

test('the registry rejects unknown tenants and non-active tenants', async () => {
  const controlPlane = fakeControlPlane({
    tenants: [
      { id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' },
      { id: 'sylhet', slug: 'sylhet', name: 'Sylhet', status: 'suspended' }
    ],
    storage: new Map([['dhaka', 'turf_dhaka']])
  });
  const registry = registryWith(controlPlane);
  assert.equal(await registry.byId('unknown'), null);
  await assert.rejects(registry.poolFor(await registry.byId('sylhet')), error => error.code === 'TENANT_UNAVAILABLE');
});

test('hosts resolve to the tenant that owns the domain, never to another tenant', async () => {
  const controlPlane = fakeControlPlane({
    tenants: [{ id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' }],
    storage: new Map([['dhaka', 'turf_dhaka']]),
    domains: new Map([['dhaka.example.com', 'dhaka']])
  });
  const registry = registryWith(controlPlane);
  const tenant = await registry.resolveHostName('dhaka.example.com', 'example.com');
  assert.equal(tenant.id, 'dhaka');
  assert.equal(tenant.database, 'turf_dhaka');
  assert.equal(await registry.resolveHostName('sylhet.example.com', 'example.com'), null);
});

test('a subdomain of TENANT_ROOT_DOMAIN resolves by slug without a domain row', async () => {
  const controlPlane = fakeControlPlane({
    tenants: [{ id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' }],
    storage: new Map([['dhaka', 'turf_dhaka']])
    // no tenant_domains rows: the subdomain alone must be enough
  });
  const registry = registryWith(controlPlane);
  const tenant = await registry.resolveHostName('dhaka.example.com', 'example.com');
  assert.equal(tenant?.id, 'dhaka');
  assert.equal(await registry.resolveHostName('sylhet.example.com', 'example.com'), null);
  assert.equal(await registry.resolveHostName('example.com', 'example.com'), null, 'the apex is not a tenant');
});

test('an exact custom domain still wins over subdomain matching', async () => {
  const controlPlane = fakeControlPlane({
    tenants: [
      { id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' },
      { id: 'sylhet', slug: 'sylhet', name: 'Sylhet', status: 'active' }
    ],
    storage: new Map([['dhaka', 'turf_dhaka'], ['sylhet', 'turf_sylhet']]),
    domains: new Map([['dhaka.example.com', 'sylhet']])
  });
  const registry = registryWith(controlPlane);
  const tenant = await registry.resolveHostName('dhaka.example.com', 'example.com');
  assert.equal(tenant.id, 'sylhet');
});

test('pools are created per tenant, cached, and evicted least-recently-used', async () => {
  const pools = fakePoolFactory();
  const controlPlane = fakeControlPlane({
    tenants: [1, 2, 3].map(n => ({ id: `t${n}`, slug: `t${n}`, name: `T${n}`, status: 'active' })),
    storage: new Map([['t1', 'db1'], ['t2', 'db2'], ['t3', 'db3']])
  });
  let clock = 1000;
  const registry = registryWith(controlPlane, { maxPools: 2, createPool: pools.createPool, now: () => clock });
  const [t1, t2, t3] = await Promise.all([registry.byId('t1'), registry.byId('t2'), registry.byId('t3')]);
  await registry.poolFor(t1);
  clock += 10;
  await registry.poolFor(t2);
  assert.equal(pools.created.length, 2);
  clock += 10;
  await registry.poolFor(t1); // refreshes recency; t2 is now the oldest
  clock += 10;
  await registry.poolFor(t3);
  assert.equal(pools.created.length, 3);
  assert.equal(registry.stats().evicted, 1);
  assert.equal(pools.created[1].ended, true, 'the least recently used pool is closed');
});

test('a tenant with no explicit target reuses the base database', async () => {
  const pools = fakePoolFactory();
  const controlPlane = fakeControlPlane({
    tenants: [{ id: 'default', slug: 'default', name: 'Default', status: 'active' }]
  });
  const registry = registryWith(controlPlane, { createPool: pools.createPool });
  await registry.poolFor(await registry.byId('default'));
  assert.equal(pools.created[0].target.database, 'turf_booking');
});

test('a data query outside a tenant context fails closed in multi-tenant mode', async () => {
  const registry = registryWith(fakeControlPlane({
    tenants: [{ id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' }],
    storage: new Map([['dhaka', 'turf_dhaka']])
  }));
  await assert.rejects(registry.poolForCurrent(), error => error.code === 'TENANT_CONTEXT_MISSING');
  const tenant = await registry.byId('dhaka');
  const pool = await context.run(tenant, () => registry.poolForCurrent());
  assert.ok(pool);
});

test('a pool cached from a tenant record without a database is replaced once the target is known', async () => {
  const pools = fakePoolFactory();
  const controlPlane = fakeControlPlane({
    tenants: [{ id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' }],
    storage: new Map([['dhaka', 'turf_dhaka']])
  });
  const registry = registryWith(controlPlane, { createPool: pools.createPool });

  // This is what the background-job source used to pass: no database field.
  const bare = { id: 'dhaka', slug: 'dhaka', status: 'active' };
  await registry.poolFor(bare);
  assert.equal(pools.created[0].target.database, 'turf_booking', 'first pool falls back to the base database');
  assert.equal(pools.created[0].ended, false);

  // The real record carries the storage target; the stale pool must not be reused.
  const resolved = await registry.byId('dhaka');
  await registry.poolFor(resolved);
  assert.equal(pools.created.length, 2);
  assert.equal(pools.created[0].ended, true, 'the base-database pool is closed');
  assert.equal(pools.created[1].target.database, 'turf_dhaka');
});

test('per-tenant background work resolves tenants through the registry', async () => {
  const controlPlane = fakeControlPlane({
    tenants: [
      { id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' },
      { id: 'sylhet', slug: 'sylhet', name: 'Sylhet', status: 'paused' }
    ],
    storage: new Map([['dhaka', 'turf_dhaka'], ['sylhet', 'turf_sylhet']])
  });
  const registry = registryWith(controlPlane);
  const { fromRegistry } = require('../tenancy/per-tenant');
  const tenants = await fromRegistry(registry).tenants();
  assert.equal(tenants.length, 2);
  for (const tenant of tenants) assert.ok(tenant.database, `${tenant.id} must carry its database`);
  assert.equal(tenants.find(t => t.id === 'dhaka').database, 'turf_dhaka');
});

test('a tenant whose schema is behind is refused and gets no pool', async () => {
  const pools = fakePoolFactory();
  const controlPlane = fakeControlPlane({
    tenants: [{ id: 'dhaka', slug: 'dhaka', name: 'Dhaka', status: 'active' }],
    storage: new Map([['dhaka', 'turf_dhaka']])
  });
  const registry = registryWith(controlPlane, {
    createPool: pools.createPool, verifyOnUse: true,
    verify: async () => { throw new Error('Pending or modified migration: 013'); }
  });
  const tenant = await registry.byId('dhaka');
  await assert.rejects(registry.poolFor(tenant), error => error.code === 'TENANT_SCHEMA_PENDING' && error.status === 503);
  assert.equal(registry.stats().pools, 0, 'a refused tenant leaves no pool behind');
  assert.equal(pools.created[0].ended, true, 'the refused pool is closed');
});
