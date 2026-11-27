/**
 * Control plane
 * -------------
 * The platform database: one row per turf owner, plus the mapping from a
 * public host to that owner's data. It deliberately holds no booking data.
 *
 * Single-tenant installs never connect to it; multi-tenant installs do.
 */

const poolDriver = require('./pool');
const { database: baseDatabase } = require('../config/env');

const CONTROL_DATABASE_DEFAULT = 'booking_control';
const TENANT_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const DATABASE_NAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

const CREATE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS tenants (
    id VARCHAR(40) PRIMARY KEY,
    slug VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    plan VARCHAR(40) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS tenant_domains (
    host VARCHAR(253) PRIMARY KEY,
    tenant_id VARCHAR(40) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS tenant_storage (
    tenant_id VARCHAR(40) PRIMARY KEY,
    provider VARCHAR(20) NOT NULL DEFAULT 'database',
    target VARCHAR(120) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`
];

/**
 * The control plane is a pool over the *server* credentials with a different
 * database name. `DATABASE_URL` connections are rewritten to point at it.
 */
class ControlPlane {
  constructor({ base = baseDatabase, database = CONTROL_DATABASE_DEFAULT, connectionLimit = 5 } = {}) {
    this.target = poolDriver.withDatabase(base, database);
    this.connectionLimit = connectionLimit;
    this.pool = null;
    this.ready = null;
    this.creating = null;
  }

  connect() {
    if (this.ready) return this.ready;
    if (this.creating) return this.creating;
    this.pool = poolDriver.createPool(this.target, { connectionLimit: this.connectionLimit });
    this.creating = (async () => {
      // The platform database may not exist on a first deployment; create it
      // with the server credentials so provisioning never depends on a manual
      // `CREATE DATABASE` step.
      const server = poolDriver.createServerPool(this.target, { connectionLimit: 1 });
      try {
        if (this.target.driver === 'postgres') {
          const [rows] = await server.promise().query('SELECT 1 FROM pg_database WHERE datname = $1', [this.target.database]);
          if (!rows.length) await server.promise().query(`CREATE DATABASE "${this.target.database}"`);
        } else {
          await server.promise().query(`CREATE DATABASE IF NOT EXISTS \`${this.target.database}\``);
        }
      } catch (error) {
        const exists = ['ER_DB_CREATE_EXISTS', '42P04', 'ER_ACCESS_DENIED_ERROR', '42501'].includes(error.code);
        // A restricted account may not be allowed to create databases; if the
        // database already exists, the schema step below still succeeds.
        if (!exists) throw error;
      } finally {
        await poolDriver.endPool(server);
      }
      for (const statement of CREATE_SCHEMA) await this.pool.promise().query(statement);
      return this;
    })();
    this.ready = this.creating;
    return this.creating;
  }

  async #query(sql, params = []) {
    await this.connect();
    const [rows] = await this.pool.promise().query(sql, params);
    return rows;
  }

  async listTenants() {
    return this.#query('SELECT id, slug, name, status, plan, created_at FROM tenants ORDER BY created_at, id');
  }

  async findTenant(id) {
    const rows = await this.#query('SELECT id, slug, name, status, plan FROM tenants WHERE id = ? OR slug = ?', [id, id]);
    return rows[0] || null;
  }

  async domains() {
    const rows = await this.#query('SELECT host, tenant_id FROM tenant_domains');
    return new Map(rows.map(row => [row.host, row.tenant_id]));
  }

  async storage(tenantId) {
    const rows = await this.#query('SELECT tenant_id, provider, target FROM tenant_storage WHERE tenant_id = ?', [tenantId]);
    return rows[0] || null;
  }

  async createTenant({ id, slug, name, host, provider = 'database', database }) {
    if (!TENANT_ID_PATTERN.test(id || '')) throw new Error('Invalid tenant id');
    if (!TENANT_ID_PATTERN.test(slug || '')) throw new Error('Invalid tenant slug');
    if (!DATABASE_NAME_PATTERN.test(database || '')) throw new Error('Invalid tenant database name');
    await this.connect();
    const connection = await this.pool.promise().getConnection();
    try {
      await connection.beginTransaction();
      await connection.query('INSERT INTO tenants (id, slug, name) VALUES (?, ?, ?)', [id, slug, name]);
      await connection.query('INSERT INTO tenant_storage (tenant_id, provider, target) VALUES (?, ?, ?)', [id, provider, database]);
      if (host) await connection.query('INSERT INTO tenant_domains (host, tenant_id) VALUES (?, ?)', [host, id]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async setStatus(id, status) {
    await this.#query('UPDATE tenants SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, id]);
  }

  async close() {
    const pool = this.pool;
    this.pool = null;
    this.ready = null;
    this.creating = null;
    if (pool) await poolDriver.endPool(pool);
  }
}

module.exports = { ControlPlane, CONTROL_DATABASE_DEFAULT, CREATE_SCHEMA, TENANT_ID_PATTERN, DATABASE_NAME_PATTERN };
