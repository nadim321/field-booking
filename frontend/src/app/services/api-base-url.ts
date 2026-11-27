/**
 * API base URL resolution
 * -----------------------
 * Two shapes are supported:
 *   - An absolute URL ("https://api.example.com/api") for a split deployment.
 *   - A same-origin path ("/api") for the normal deployment where Express
 *     serves the built Angular app.
 *
 * The same-origin form matters for multi-tenancy: the tenant is chosen from
 * the browser's Host header, so pointing every tenant at "localhost:5000"
 * would send them all to one tenant. A relative base keeps whatever host the
 * visitor used. In development an Angular dev-server proxy forwards /api to
 * the backend while preserving that Host header.
 */

export function resolveApiBaseUrl(configuredUrl: string): string {
  const trimmed = configuredUrl.trim();
  if (!trimmed) throw new Error('apiBaseUrl must be configured in the Angular environment.');

  // Check the leading shape before trimming trailing slashes: "/" and "//x"
  // must be rejected for what they are, not after normalisation.
  if (trimmed.startsWith('//')) {
    throw new Error('apiBaseUrl must be an absolute HTTP(S) URL or a same-origin path such as /api.');
  }
  const normalized = trimmed.replace(/\/+$/, '');
  if (!normalized) throw new Error('A same-origin apiBaseUrl must be a plain path such as /api.');
  const configured = normalized;

  // Same-origin path: starts with a single "/" and is not protocol-relative.
  if (configured.startsWith('/') && !configured.startsWith('//')) {
    if (configured.includes('?') || configured.includes('#')) {
      throw new Error('A same-origin apiBaseUrl must be a plain path such as /api.');
    }
    return configured;
  }

  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error('apiBaseUrl must be an absolute HTTP(S) URL or a same-origin path such as /api.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('apiBaseUrl must be an absolute HTTP(S) URL without credentials, query, or hash.');
  }

  return configured;
}
