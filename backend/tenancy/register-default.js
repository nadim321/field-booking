/**
 * Register an existing single-tenant installation as tenant `default`.
 *
 * Used when switching MULTITENANT=true: the current database keeps its data
 * and becomes the first tenant, so no dump/restore is needed. The tenant's
 * storage target is left NULL, which makes the registry reuse the base
 * configuration instead of pointing at a new database.
 *
 *   npm run tenant:register-default
 */

const config = require('../config/env');
const { ControlPlane } = require('./control-plane');

async function registerDefault(controlPlane, { name = 'Default Turf', host } = {}) {
  if (await controlPlane.findTenant('default')) return { created: false };
  await controlPlane.createTenant({ id: 'default', slug: 'default', name, host, database: config.database.database });
  return { created: true };
}

module.exports = { registerDefault };

if (require.main === module) {
  (async () => {
    const controlPlane = new ControlPlane({ database: config.tenancy.controlDatabase });
    try {
      await controlPlane.connect();
      const result = await registerDefault(controlPlane);
      console.log(result.created
        ? `Registered tenant "default" over the existing database ${config.database.database}`
        : 'Tenant "default" already registered');
    } finally {
      await controlPlane.close();
    }
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
