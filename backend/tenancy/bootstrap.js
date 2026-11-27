/**
 * Tenant bootstrap
 * ----------------
 * Creates the isolated resources a new turf owner needs:
 *   1. a database (from the platform's server credentials)
 *   2. all migrations, applied to that database
 *   3. default app settings
 *   4. one owner admin account
 *   5. a per-tenant media directory
 *   6. the control-plane rows that make the tenant addressable
 *
 * Re-running is safe: an existing database is migrated forward rather than
 * recreated, and an existing tenant row is rejected instead of duplicated.
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const poolDriver = require('./pool');
const { TENANT_ID_PATTERN } = require('./control-plane');

const DEFAULT_SETTINGS = [
  ['advance_payment_percentage', '25'],
  ['turf_name', ''],
  ['turf_phone', ''],
  ['turf_whatsapp', ''],
  ['turf_email', ''],
  ['turf_address', ''],
  ['turf_description', '']
];

const DATABASE_NAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

function assertIdentifier(value, label) {
  if (!TENANT_ID_PATTERN.test(value || '')) {
    const error = new Error(`${label} must be 1-40 lowercase letters, digits or hyphens, and start and end with a letter or digit`);
    error.status = 400;
    throw error;
  }
  return value;
}

/** A tenant id is DNS-friendly (hyphens); database names are not, so map them. */
function databaseNameFor(databaseName) {
  const name = String(databaseName || '').replace(/-/g, '_');
  if (!DATABASE_NAME_PATTERN.test(name)) {
    const error = new Error('Database name must be 1-64 letters, digits or underscores');
    error.status = 400;
    throw error;
  }
  return name;
}

/**
 * Creates the database if it is missing. Connects with the server credentials
 * and no database selected, so a missing tenant database is not a barrier.
 */
async function ensureDatabase(base, databaseName) {
  databaseName = databaseNameFor(databaseName);
  const adminPool = poolDriver.createServerPool(base, { connectionLimit: 1 });
  try {
    if (base.driver === 'postgres') {
      const [rows] = await adminPool.promise().query('SELECT 1 FROM pg_database WHERE datname = $1', [databaseName]);
      if (!rows.length) await adminPool.promise().query(`CREATE DATABASE "${databaseName}"`);
    } else {
      await adminPool.promise().query(`CREATE DATABASE IF NOT EXISTS \`${databaseName}\``);
    }
  } catch (error) {
    if (error.code !== 'ER_DB_CREATE_EXISTS' && error.code !== '42P04') throw error;
  } finally {
    await poolDriver.endPool(adminPool);
  }
}

async function seedDefaults(pool) {
  const connection = await pool.promise().getConnection();
  try {
    for (const [key, value] of DEFAULT_SETTINGS) {
      await connection.query(
        'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = setting_value',
        [key, value]
      );
    }
  } finally {
    connection.release();
  }
}

async function createOwnerAdmin(pool, { username, passwordHash }) {
  if (!username || !passwordHash) throw new Error('An owner username and password hash are required');
  const connection = await pool.promise().getConnection();
  try {
    const [rows] = await connection.query("SELECT id FROM users WHERE username = ? AND role IN ('admin','owner')", [username]);
    if (rows.length) return { created: false, id: rows[0].id };
    const [result] = await connection.query("INSERT INTO users (username, password, role) VALUES (?, ?, 'owner')", [username, passwordHash]);
    return { created: true, id: result.insertId };
  } finally {
    connection.release();
  }
}

/**
 * @param {object} options
 * @param {object} options.controlPlane  a connected ControlPlane
 * @param {object} options.base          server database config (driver/host/user/...)
 * @param {string} options.mediaRoot     root directory for tenant media
 * @param {{ id: string, slug?: string, name: string, host?: string, database?: string }} options.tenant
 * @param {number} [options.poolLimit]
 * @param {(pool: object) => Promise<void>} [options.migrate]  defaults to the migration runner
 * @param {boolean} [options.seed=true]
 * @param {{ username: string, passwordHash: string }} [options.owner]
 */
async function provisionTenant({ controlPlane, base, mediaRoot, tenant, poolLimit = 5, migrate, seed = true, owner }) {
  const id = assertIdentifier(tenant?.id, 'Tenant id');
  const databaseName = databaseNameFor(tenant.database || `turf_${id.replace(/-/g, '_')}`);
  const slug = assertIdentifier(tenant.slug || id, 'Tenant slug');
  const mediaDir = path.join(mediaRoot, id);

  if (await controlPlane.findTenant(id)) {
    const error = new Error(`Tenant ${id} already exists`);
    error.status = 409;
    throw error;
  }

  await ensureDatabase(base, databaseName);
  const pool = poolDriver.createPool(poolDriver.withDatabase(base, databaseName), { connectionLimit: poolLimit });
  try {
    if (migrate) await migrate(pool);
    else await require('../migrations/runner').run(pool);
    if (seed) await seedDefaults(pool);
    const ownerResult = owner ? await createOwnerAdmin(pool, owner) : undefined;

    await fs.mkdir(mediaDir, { recursive: true });
    await controlPlane.createTenant({ id, slug, name: tenant.name || id, host: tenant.host, database: databaseName });

    return {
      tenant: { id, slug, name: tenant.name || id, host: tenant.host || null },
      database: databaseName,
      mediaDir,
      owner: ownerResult
    };
  } finally {
    await poolDriver.endPool(pool);
  }
}

module.exports = { provisionTenant, ensureDatabase, createOwnerAdmin, seedDefaults, databaseNameFor, DEFAULT_SETTINGS, assertIdentifier };
