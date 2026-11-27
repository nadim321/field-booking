#!/usr/bin/env node
/**
 * Create an owner/admin account inside one tenant's database.
 *
 *   npm run tenant:admin -- --tenant dhaka --username dhakaowner
 *   TENANT_OWNER_PASSWORD='...' npm run tenant:admin -- --tenant dhaka --username owner --role owner
 *
 * Preferred over `admin:create` in multi-tenant mode: that script talks to the
 * single configured database and needs a tenant context it never has. This one
 * resolves the tenant through the control plane, so the account always lands in
 * the right database.
 */

const bcrypt = require('bcryptjs');
const config = require('../config/env');
const poolDriver = require('../tenancy/pool');
const { ControlPlane } = require('../tenancy/control-plane');

const ROLES = ['owner', 'manager', 'staff', 'admin'];

function args(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const [key, inline] = token.slice(2).split('=');
    if (inline !== undefined) values[key] = inline;
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) values[key] = argv[i += 1];
    else values[key] = 'true';
  }
  return values;
}

(async () => {
  const options = args(process.argv.slice(2));
  if (!options.tenant || !options.username) {
    throw new Error('Usage: tenant:admin --tenant <id> --username <name> [--role owner|manager|staff] [--password pw]');
  }
  const role = options.role || 'owner';
  if (!ROLES.includes(role)) throw new Error(`Role must be one of: ${ROLES.join(', ')}`);
  const password = options.password || process.env.TENANT_OWNER_PASSWORD;
  if (!password || password.length < 8) throw new Error('Provide a password of at least 8 characters (--password or TENANT_OWNER_PASSWORD)');

  const controlPlane = new ControlPlane({ database: config.tenancy.controlDatabase });
  let pool;
  try {
    await controlPlane.connect();
    const tenant = await controlPlane.findTenant(options.tenant);
    if (!tenant) throw new Error(`Unknown tenant: ${options.tenant}`);
    const storage = await controlPlane.storage(tenant.id);
    const database = storage?.target || config.database.database;

    pool = poolDriver.createPool(poolDriver.withDatabase(config.database, database), { connectionLimit: 2 });
    const connection = await pool.promise().getConnection();
    try {
      const [existing] = await connection.query('SELECT id, role FROM users WHERE username = ?', [options.username]);
      if (existing.length) throw new Error(`User "${options.username}" already exists in ${database}`);
      const [result] = await connection.query(
        'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
        [options.username, await bcrypt.hash(password, 12), role]
      );
      console.log(`Created ${role} "${options.username}" (#${result.insertId}) in tenant "${tenant.id}" (${database})`);
    } finally {
      connection.release();
    }
  } finally {
    if (pool) await poolDriver.endPool(pool);
    await controlPlane.close();
  }
})().catch(error => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});
