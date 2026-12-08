/**
 * Public turf directory
 * ---------------------
 * Powers the in-app turf picker. This endpoint is deliberately registered
 * *before* tenant resolution: a customer has not selected a turf yet, so the
 * request has no tenant context and must be able to list every active turf.
 *
 * Only public metadata (id, name, host) leaves the control plane. Database
 * names, storage targets and tenant credentials are never exposed.
 */

const config = require('../config/env');
const db = require('../database');

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:|$)/i;

/** Hosts that are not DNS names (dev boxes) keep http; everything else uses https. */
function originFor(host) {
  const value = String(host || '').trim();
  if (!value) return null;
  return `${LOCAL_HOST.test(value) ? 'http' : 'https'}://${value.replace(/\/+$/, '')}`;
}

/**
 * @param req Express request (used for the single-tenant fallback host).
 * @param injected Optional overrides so the pure logic can be unit-tested.
 */
async function listForRequest(req, injected = {}) {
  const tenancy = injected.tenancy !== undefined ? injected.tenancy : db.tenancy();
  const requestHost = String(req?.get?.('host') || req?.hostname || '').trim();
  const siteUrl = injected.publicSiteUrl !== undefined ? injected.publicSiteUrl : config.publicSiteUrl;
  const fallbackHost = siteUrl ? new URL(siteUrl).host : requestHost;

  // Single-tenant installs keep working unchanged: the app sees one turf.
  if (!tenancy) {
    return [{
      id: 'default',
      name: 'Kickoff Arena',
      host: req?.protocol ? `${req.protocol}://${requestHost}` : originFor(fallbackHost),
    }];
  }

  const [tenants, domains] = await Promise.all([
    tenancy.controlPlane.listTenants(),
    tenancy.controlPlane.domains(),
  ]);

  // A custom domain always wins; a tenant without one falls back to its
  // subdomain under the first configured root domain.
  const hosts = new Map();
  for (const [host, tenantId] of domains) {
    if (!hosts.has(tenantId)) hosts.set(tenantId, host);
  }
  const roots = Array.isArray(injected.rootDomains)
    ? injected.rootDomains
    : (config.tenancy.rootDomains?.length ? config.tenancy.rootDomains : [fallbackHost]);

  return tenants
    .filter(t => t && t.status === 'active')
    .map(t => {
      const custom = hosts.get(t.id);
      const subdomain = `${t.slug}.${roots[0]}`;
      const host = custom || (t.id === 'default' ? fallbackHost : subdomain);
      return { id: t.id, name: t.name, host: originFor(host) };
    })
    .filter(t => t.host !== null);
}

module.exports = { listForRequest, originFor };
