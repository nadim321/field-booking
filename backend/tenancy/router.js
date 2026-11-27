/**
 * Tenant resolution middleware
 * -----------------------------
 * Runs before any route. In multi-tenant mode it resolves the request's Host
 * header to a tenant, rejects unknown or non-active tenants, and binds the
 * tenant to the async context for the rest of the request.
 *
 * The tenant is never taken from a header, body or query parameter: a caller
 * cannot choose whose database it talks to.
 */

const context = require('../tenancy/context');
const { normalizeHost, isLocalHost } = require('../tenancy/host');
const { tenancy } = require('../config/env');

function unavailable(res, message, code) {
  return res.status(503).json({ message, code });
}

/**
 * @param {{ registry: () => any, enabled: boolean, rootDomain?: string,
 *           defaultTenant?: string, autoBind?: (req: any) => string|null }} options
 */
function createTenantMiddleware({ registry, enabled = tenancy.enabled, rootDomain = tenancy.rootDomain,
  defaultTenant = tenancy.defaultTenant, autoBind } = {}) {
  return async function tenantMiddleware(req, res, next) {
    if (!enabled) return next();
    const getRegistry = typeof registry === 'function' ? registry : () => registry;
    const tenantId = autoBind ? autoBind(req) : null;
    try {
      const host = normalizeHost(req.hostname);
      let tenant = null;
      if (tenantId) tenant = await getRegistry().byId(tenantId);
      else if (host && !isLocalHost(host)) tenant = await getRegistry().resolveHostName(host, rootDomain);
      else if (host) tenant = await getRegistry().byId(defaultTenant);

      if (!tenant) return res.status(404).json({ message: 'This address is not provisioned for any turf', code: 'TENANT_NOT_FOUND' });
      if (tenant.status !== 'active') return unavailable(res, 'This turf is temporarily unavailable', 'TENANT_UNAVAILABLE');

      req.tenant = tenant;
      res.setHeader('X-Tenant', tenant.id);
      return context.run(tenant, next);
    } catch (error) {
      if (error.code === 'TENANT_UNAVAILABLE' || error.code === 'TENANT_SCHEMA_PENDING') {
        return unavailable(res, 'This turf is temporarily unavailable', error.code);
      }
      return next(error);
    }
  };
}

module.exports = { createTenantMiddleware };
