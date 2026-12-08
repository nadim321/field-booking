import { Platform } from 'react-native';
import { storage } from './storage';

const SELECTED_HOST_KEY = 'kickoff.tenant.host.v1';
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|10\.0\.2\.2)$/i;

/**
 * The origin baked into the bundle is only a fallback. In multi-tenant mode
 * the customer picks a turf and we store that turf's host here; every API
 * call then follows the selection instead of the build-time env var.
 */
export function defaultApiOrigin(): string {
  const configured = Platform.OS === 'web'
    ? process.env.EXPO_PUBLIC_API_ORIGIN_WEB?.trim()
    : process.env.EXPO_PUBLIC_API_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return Platform.OS === 'android' ? 'http://10.0.2.2:5000' : 'http://localhost:5000';
}

/** The origin bundled at build time is implicitly trusted (http allowed there). */
function trustedHostname(): string | null {
  try {
    return new URL(defaultApiOrigin()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Validate a host before it is allowed to become the app's API origin.
 * HTTPS is preferred everywhere; plain http stays available for local dev and
 * for the operator's own bundled origin (some shared hosts still lack SSL).
 */
export function normalizeHost(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname.replace(/\/+$/, '')) return null;
    const hostname = url.hostname.toLowerCase();
    const isLocal = LOCAL_HOST.test(hostname);
    const isTrusted = hostname === trustedHostname();
    if (!isLocal && !isTrusted && url.protocol !== 'https:' && process.env.NODE_ENV === 'production') return null;
    return `${url.protocol}//${url.host}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

// Cached for the lifetime of the app process — every API call reads this.
let cachedHost: string | null = null;

export async function getSelectedHost(): Promise<string> {
  if (cachedHost) return cachedHost;
  const stored = await storage.getItemAsync(SELECTED_HOST_KEY);
  cachedHost = (stored && normalizeHost(stored)) || defaultApiOrigin();
  return cachedHost;
}

export async function setSelectedHost(value: string): Promise<void> {
  const host = normalizeHost(value);
  if (!host) throw new Error('Invalid turf address');
  await storage.setItemAsync(SELECTED_HOST_KEY, host);
  cachedHost = host;
}

export async function clearSelectedHost(): Promise<void> {
  await storage.deleteItemAsync(SELECTED_HOST_KEY);
  cachedHost = null;
}
