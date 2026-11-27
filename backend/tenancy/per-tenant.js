/**
 * Per-tenant background work
 * --------------------------
 * The scheduler and the two workers were written as single-tenant loops. They
 * still are: they call `db.*`, which resolves the pool from the current tenant
 * context. This module supplies the outer loop — bind a tenant, run the job,
 * release the context — and keeps one tenant's failure from stopping others.
 */

const context = require('./context');
const logger = require('../utils/logger');

/**
 * Runs `task(tenant)` once per tenant, sequentially by default so one slow
 * tenant cannot starve the rest of the tick.
 *
 * @param {{ tenants: () => Promise<Array<object>> }} source
 * @param {(tenant: object) => Promise<any>} task
 */
async function runForEachTenant(source, task, { concurrency = 1 } = {}) {
  const tenants = await source.tenants();
  const results = [];
  const queue = tenants.filter(tenant => tenant.status === 'active');

  async function worker() {
    while (queue.length) {
      const tenant = queue.shift();
      const started = Date.now();
      try {
        results.push({ tenant: tenant.id, value: await context.run(tenant, () => task(tenant)), ms: Date.now() - started });
      } catch (error) {
        results.push({ tenant: tenant.id, error: error.code || error.message, ms: Date.now() - started });
        logger.error('tenant_task_failed', { tenant: tenant.id, code: error.code || 'TASK_ERROR' });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length || 1)) }, worker));
  return results;
}

/**
 * Every active tenant, fully resolved through the registry so each record
 * carries its database and media directory. Listing raw control-plane rows
 * would omit the storage target, and a pool cached from such a record would
 * silently point at the base database.
 */
function fromRegistry(registry) {
  return {
    async tenants() {
      const rows = await registry.controlPlane.listTenants();
      const resolved = await Promise.all(rows.map(row => registry.byId(row.id)));
      return resolved.filter(Boolean);
    }
  };
}

module.exports = { runForEachTenant, fromRegistry };
