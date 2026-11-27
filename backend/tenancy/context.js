/**
 * Tenant context
 * --------------
 * Holds the tenant that the current async operation belongs to. Everything
 * below the HTTP/worker entry point reads it through `current()`; nothing
 * should ever learn the tenant from a request body or query string.
 *
 * The context is intentionally a *hard gate* in multi-tenant mode: with
 * tenancy enabled, a database call made outside a tenant context throws
 * instead of silently landing in some default database. Single-tenant
 * installs bind one tenant at startup, so they never hit that error.
 */

const { AsyncLocalStorage } = require('node:async_hooks');

const storage = new AsyncLocalStorage();

/** Runs `fn` with `tenant` as the current tenant for the whole async tree. */
function run(tenant, fn) {
  if (!tenant || !tenant.id) throw new TypeError('A tenant with an id is required');
  return storage.run(tenant, fn);
}

/** The current tenant, or null when no context is bound. */
function current() {
  return storage.getStore() || null;
}

function has() {
  return Boolean(storage.getStore());
}

/**
 * Returns the current tenant or throws a 503-tagged error. The status keeps
 * the central error handler from turning a programming mistake into a 500
 * with a stack trace in the log, while still failing closed.
 */
function requireTenant(action = 'database access') {
  const tenant = current();
  if (tenant) return tenant;
  const error = new Error(`No tenant context for ${action}`);
  error.status = 503;
  error.code = 'TENANT_CONTEXT_MISSING';
  throw error;
}

/** Binds a callback tree (e.g. a setTimeout or a driver callback) to the tenant active when `bind` was called. */
function bind(fn) {
  const tenant = current();
  if (!tenant) return fn;
  return (...args) => run(tenant, () => fn(...args));
}

module.exports = { run, current, has, requireTenant, bind };
