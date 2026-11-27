/**
 * Tenant binding in tokens
 * ------------------------
 * Database-per-tenant already isolates data, but without a tenant claim two
 * tenants could each own `users.id = 1`, and a token minted in one would be
 * accepted by the other. Binding the tenant into the token closes that gap.
 *
 * In single-tenant mode the helpers are no-ops, so existing tokens and
 * deployments are unchanged.
 */

const context = require('./context');
const { tenancy } = require('../config/env');

/** Adds the current tenant id to a token payload (multi-tenant only). */
function stamp(payload, tenant = context.current()) {
  if (!tenancy.enabled) return payload;
  if (!tenant || !tenant.id) {
    const error = new Error('Cannot issue a token without a tenant');
    error.status = 503;
    error.code = 'TENANT_CONTEXT_MISSING';
    throw error;
  }
  return { ...payload, tenant: tenant.id };
}

/**
 * Rejects a token whose tenant does not match the request's tenant.
 * A token without a tenant claim is only accepted in single-tenant mode, so
 * tokens issued before tenancy was enabled cannot cross over.
 */
function assertMatches(decoded, tenant = context.current()) {
  if (!tenancy.enabled) return null;
  const expected = tenant?.id;
  if (!expected) return 'Tenant context is missing';
  if (!decoded || typeof decoded.tenant !== 'string') return 'Token is not bound to a tenant';
  if (decoded.tenant !== expected) return 'Token belongs to a different turf';
  return null;
}

module.exports = { stamp, assertMatches };
