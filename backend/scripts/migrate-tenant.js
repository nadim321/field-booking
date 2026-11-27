#!/usr/bin/env node
/**
 * Apply pending migrations to some or all tenants' databases.
 *
 *   npm run tenant:migrate                # every tenant in the control plane
 *   npm run tenant:migrate -- --id dhaka  # one tenant
 *   npm run tenant:migrate -- --check     # report drift, change nothing
 *
 * Exits non-zero when any tenant fails, so a release pipeline stops instead
 * of shipping code against a stale schema.
 */

const config = require('../config/env');
const poolDriver = require('../tenancy/pool');
const { ControlPlane } = require('../tenancy/control-plane');
const runner = require('../migrations/runner');

function args(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    values[token.slice(2)] = argv[i + 1]?.startsWith('--') === false ? argv[i += 1] : 'true';
  }
  return values;
}

(async () => {
  const options = args(process.argv.slice(2));
  const check = options.check === 'true';
  const controlPlane = new ControlPlane({ database: config.tenancy.controlDatabase });
  const failures = [];
  try {
    await controlPlane.connect();
    const tenants = options.id
      ? [await controlPlane.findTenant(options.id)].filter(Boolean)
      : await controlPlane.listTenants();
    if (!tenants.length) throw new Error('No matching tenants');

    for (const tenant of tenants) {
      const storage = await controlPlane.storage(tenant.id);
      const target = storage?.target ? poolDriver.withDatabase(config.database, storage.target) : config.database;
      const pool = poolDriver.createPool(target, { connectionLimit: 2 });
      try {
        if (check) {
          await runner.assertCurrent(pool);
          console.log(`ok    ${tenant.id} (${target.database})`);
        } else {
          await runner.run(pool);
          console.log(`migrated ${tenant.id} (${target.database})`);
        }
      } catch (error) {
        failures.push({ id: tenant.id, message: error.message });
        console.error(`FAIL  ${tenant.id} (${target.database}): ${error.message}`);
      } finally {
        await poolDriver.endPool(pool);
      }
    }
  } finally {
    await controlPlane.close();
  }
  if (failures.length) {
    console.error(`${failures.length} tenant(s) need attention`);
    process.exitCode = 1;
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
