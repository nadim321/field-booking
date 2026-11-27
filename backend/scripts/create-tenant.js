#!/usr/bin/env node
/**
 * Create a tenant (turf owner) and its isolated database.
 *
 *   npm run tenant:create -- --id dhaka --name "Dhaka Turf" \
 *     --host dhaka.example.com --database turf_dhaka \
 *     --owner-username owner --owner-password 'a-strong-password'
 *
 * The password may instead be supplied as TENANT_OWNER_PASSWORD so it never
 * appears in shell history or process listings.
 */

const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { ControlPlane } = require('../tenancy/control-plane');
const { provisionTenant } = require('../tenancy/bootstrap');

function args(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const equals = token.indexOf('=');
    if (equals !== -1) values[token.slice(2, equals)] = token.slice(equals + 1);
    else values[token.slice(2)] = argv[i + 1]?.startsWith('--') ? 'true' : (argv[i += 1] ?? true);
  }
  return values;
}

(async () => {
  const options = args(process.argv.slice(2));
  if (!options.id || !options.name) {
    throw new Error('Usage: tenant:create --id <id> --name <name> [--host host] [--database db] [--owner-username name] [--owner-password pw]');
  }
  const password = options['owner-password'] || process.env.TENANT_OWNER_PASSWORD;
  const owner = options['owner-username']
    ? { username: options['owner-username'], passwordHash: await bcrypt.hash(password || '', 12) }
    : undefined;
  if (owner && (!password || password.length < 8)) throw new Error('Owner password must be at least 8 characters');

  const controlPlane = new ControlPlane({ database: config.tenancy.controlDatabase });
  try {
    await controlPlane.connect();
    const result = await provisionTenant({
      controlPlane,
      base: config.database,
      mediaRoot: config.mediaDir,
      tenant: { id: options.id, name: options.name, host: options.host, database: options.database },
      poolLimit: config.tenancy.poolLimit,
      owner
    });
    console.log(`Tenant ${result.tenant.id} provisioned`);
    console.log(`  database : ${result.database}`);
    console.log(`  media    : ${result.mediaDir}`);
    console.log(`  host     : ${result.tenant.host || '(none — resolve by id only)'}`);
    if (result.owner) console.log(`  owner    : ${result.owner.created ? 'created' : `reused existing account #${result.owner.id}`}`);
  } finally {
    await controlPlane.close();
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
