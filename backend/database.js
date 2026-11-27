/**
 * Database access
 * ---------------
 * The single place the rest of the backend reaches MySQL/PostgreSQL. Four
 * modes are supported without touching any caller:
 *
 *   single   – one pool from the environment configuration (the original behaviour).
 *   multi    – one pool per tenant, selected from the request's tenant context.
 *
 * Every exported function keeps its historical signature, so the 45 modules
 * that `require('../database')` continue to work unchanged.
 */

const path = require('node:path');
const { database, mediaDir, tenancy } = require('./config/env');
const context = require('./tenancy/context');

const mysql = database.driver === 'mysql' ? require('mysql2') : null;

const MULTI = tenancy.enabled;

let pool;
let initialization;
let registry;
let controlPlane;

const notReady = () => new Error('Database is not ready');

/** In multi-tenant mode every data query must carry a tenant. */
async function resolvePool() {
  if (!MULTI) {
    if (!pool || !db.cancellationReady) throw notReady();
    return pool;
  }
  if (!db.cancellationReady || !registry) throw notReady();
  return registry.poolForCurrent();
}

function resolvePoolCallback(callback) {
  resolvePool().then(value => callback(null, value), callback);
  return undefined;
}

const db = {
  cancellationReady: false,
  mode: MULTI ? 'multi' : 'single',

  initialize({ migrate = true } = {}) {
    if (initialization) return initialization;
    initialization = (async () => {
      if (MULTI) {
        controlPlane = new (require('./tenancy/control-plane').ControlPlane)({ database: tenancy.controlDatabase });
        await controlPlane.connect();
        const { TenantRegistry } = require('./tenancy/registry');
        registry = new TenantRegistry({
          controlPlane,
          base: database,
          mediaRoot: mediaDir,
          poolLimit: tenancy.poolLimit,
          maxPools: tenancy.maxPools,
          cacheTtlMs: tenancy.cacheTtlMs
        });
        if (migrate) await controlPlane.connect();
        await db.ping();
        db.cancellationReady = true;
        return;
      }
      pool = database.driver === 'postgres'
        ? require('./database/postgres').createPool(database)
        : mysql.createPool({ host: database.host, port: database.port, user: database.user, password: database.password,
          database: database.database, waitForConnections: true, connectionLimit: 10, queueLimit: 100, connectTimeout: 10000 });
      const migrations = require('./migrations/runner');
      if (migrate) await migrations.run(pool);
      else await migrations.assertCurrent(pool);
      await db.ping();
      db.cancellationReady = true;
    })();
    return initialization;
  },

  getConnection(callback) {
    if (!db.cancellationReady) return callback(notReady());
    resolvePoolCallback((error, value) => {
      if (error) return callback(error);
      value.getConnection(callback);
    });
  },

  async promiseConnection() {
    const value = await resolvePool();
    return value.promise().getConnection();
  },

  all(sql, params, callback) {
    if (!db.cancellationReady) return callback(notReady());
    resolvePoolCallback((error, value) => {
      if (error) return callback(error);
      value.query(sql, params, callback);
    });
  },

  get(sql, params, callback) {
    db.all(sql, params, (error, rows) => callback(error, error ? null : rows[0] || null));
  },

  run(sql, params, callback) {
    db.all(sql, params, (error, result) => callback?.call({ lastID: result?.insertId, changes: result?.affectedRows }, error));
  },

  /**
   * Health probe. In multi-tenant mode this checks the control plane, because
   * a per-tenant pool is only meaningful inside a tenant request.
   */
  async ping() {
    if (MULTI) {
      if (!controlPlane) throw new Error('Control plane is not initialized');
      await controlPlane.connect();
      return;
    }
    if (!pool) throw new Error('Database is not initialized');
    await pool.promise().query('SELECT 1');
  },

  /** Exposed for tenancy-aware code; absent in single-tenant mode. */
  tenancy() {
    return MULTI ? { registry, controlPlane } : null;
  },

  /**
   * Runs `task` once per active tenant inside that tenant's context, in
   * multi-tenant mode. Single-tenant installs just run the task, which keeps
   * the scheduler and worker code identical in both modes.
   */
  async forEachTenant(task, options = {}) {
    if (!MULTI) return [await task(null)];
    const { runForEachTenant, fromRegistry } = require('./tenancy/per-tenant');
    if (!registry) throw notReady();
    return runForEachTenant(fromRegistry(registry), task, options);
  },

  async close() {
    db.cancellationReady = false;
    if (MULTI) {
      if (registry) await registry.close();
      if (controlPlane) await controlPlane.close();
      registry = undefined;
      controlPlane = undefined;
    } else if (pool) {
      await pool.promise().end();
    }
    pool = undefined;
    initialization = undefined;
  }
};

module.exports = db;
module.exports.defaultMediaDir = () => path.join(mediaDir);
module.exports.context = context;
