/**
 * Host → tenant resolution
 * ------------------------
 * Pure functions so they can be unit-tested without a database or a server.
 *
 * Precedence: an exact custom-domain match wins, then a subdomain of the
 * configured root domain. Localhost and bare IPs resolve to the default
 * tenant so local development keeps working without DNS.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Lower-cases a Host header and drops the port, brackets and trailing dot. */
function normalizeHost(value) {
  if (typeof value !== 'string') return null;
  let host = value.trim().toLowerCase();
  if (!host) return null;
  // IPv6 literal: [::1]:5000 → [::1]
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    if (end === -1) return null;
    host = host.slice(0, end + 1);
  } else {
    const colon = host.indexOf(':');
    if (colon !== -1) host = host.slice(0, colon);
  }
  host = host.replace(/\.$/, '');
  if (!host || host.length > 253) return null;
  if (!/^[a-z0-9[\]_.:-]+$/.test(host)) return null;
  return host;
}

function isLocalHost(host) {
  return LOCAL_HOSTS.has(host);
}

/** root.example.com → "root" (the apex is not a tenant). */
function apexOf(host) {
  const parts = host.split('.');
  return parts.slice(-2).join('.');
}

/**
 * Resolves a host against a root domain.
 * Returns the subdomain label, `null` for the apex, or `undefined` when the
 * host does not belong to the root domain at all.
 */
function subdomainOf(host, rootDomain) {
  const root = normalizeHost(rootDomain);
  if (!root) return undefined;
  if (host === root) return null;
  if (!host.endsWith('.' + root)) return undefined;
  const label = host.slice(0, -(root.length + 1));
  if (!label || label.includes('.')) return undefined; // only one level deep
  return label;
}

/**
 * @param {{ host: string, rootDomain?: string, customDomains?: Map<string,string>|Set<string> }} input
 * @returns {{ kind: 'local'|'custom'|'subdomain', slug: string|null, host: string } | null}
 */
function resolveHost({ host, rootDomain, customDomains = new Map() } = {}) {
  const normalized = normalizeHost(host);
  if (!normalized) return null;
  if (isLocalHost(normalized)) return { kind: 'local', slug: null, host: normalized };
  const lookup = (value) => (typeof customDomains.get === 'function' ? customDomains.get(value) : undefined);
  const custom = lookup(normalized);
  if (custom) return { kind: 'custom', slug: custom, host: normalized };
  const label = subdomainOf(normalized, rootDomain);
  if (label) return { kind: 'subdomain', slug: label, host: normalized };
  return null;
}

module.exports = { normalizeHost, isLocalHost, apexOf, subdomainOf, resolveHost, LOCAL_HOSTS };
