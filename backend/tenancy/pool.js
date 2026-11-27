/**
 * Tenant pool driver
 * ------------------
 * Creates the same pool shape `backend/database.js` has always created
 * (promise + callback API, `end()`), but for an arbitrary database target.
 * Keeping this in one place is what lets every existing module keep calling
 * `db.get/run/all/promiseConnection` unchanged.
 */

let mysql;
let postgres;

function driverFor(target) {
  if (target.driver === 'postgres') {
    postgres = postgres || require('../database/postgres');
    return postgres;
  }
  if (target.driver === 'mysql') {
    mysql = mysql || require('mysql2');
    return null;
  }
  throw new Error(`Unsupported database driver: ${target.driver}`);
}

function createPool(target, { connectionLimit } = {}) {
  if (!target || !target.database) throw new Error('A database target with a database name is required');
  driverFor(target);
  const limit = Number.isInteger(connectionLimit) && connectionLimit > 0 ? connectionLimit : 10;
  if (target.driver === 'postgres') {
    return postgres.createPool(
      { host: target.host, port: target.port, user: target.user, password: target.password,
        database: target.database, connectionString: target.connectionString, ssl: target.ssl },
      { max: limit }
    );
  }
  return mysql.createPool({
    host: target.host, port: target.port, user: target.user, password: target.password,
    database: target.database, waitForConnections: true, connectionLimit: limit,
    queueLimit: 100, connectTimeout: 10000
  });
}

/**
 * A pool with *no* tenant database selected, used only to create or inspect
 * databases (provisioning, drift checks). Not for application queries.
 */
function createServerPool(target, { connectionLimit = 1 } = {}) {
  driverFor(target);
  if (target.driver === 'postgres') {
    // PostgreSQL needs *a* database to connect to; `postgres` always exists.
    return postgres.createPool(
      { host: target.host, port: target.port, user: target.user, password: target.password,
        database: target.database || 'postgres', connectionString: undefined, ssl: target.ssl },
      { max: connectionLimit }
    );
  }
  return mysql.createPool({
    host: target.host, port: target.port, user: target.user, password: target.password,
    waitForConnections: true, connectionLimit, queueLimit: 10, connectTimeout: 10000
  });
}

/**
 * Closes a pool created by this module. mysql2's callback pool returns
 * nothing from `end()`, so the promise view is used for both drivers.
 */
async function endPool(pool) {
  if (!pool) return;
  try {
    if (typeof pool.promise === 'function') {
      const view = pool.promise();
      if (view && typeof view.end === 'function') return await view.end();
    }
    if (typeof pool.end === 'function') return await pool.end();
  } catch { /* closing a pool must never mask the original error */ }
}

/**
 * A target cloned from the base config with a different database name.
 *
 * When the base configuration uses a connection string (Supabase-style), the
 * database is swapped inside the URL too; otherwise both drivers would still
 * connect to the original database.
 */
function withDatabase(base, database) {
  if (!database) throw new Error('A database name is required');
  if (!/^[A-Za-z0-9_]+$/.test(database)) throw new Error('Database name may contain only letters, digits and underscores');
  const clone = { ...base, database };
  if (base.connectionString) {
    let url;
    try { url = new URL(base.connectionString); } catch { throw new Error('DATABASE_URL is not a valid connection string'); }
    url.pathname = '/' + database;
    clone.connectionString = url.toString();
  }
  return clone;
}

module.exports = { createPool, createServerPool, withDatabase, endPool };
