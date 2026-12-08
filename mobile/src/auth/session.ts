import { storage } from '../lib/storage';
import { getSelectedHost } from '../lib/tenant';
import type { Session, StaffRole } from '../api/types';

const SESSION_KEY = 'kickoff.session.v1';

export async function loadSession(): Promise<Session | null> {
  try {
    const raw = await storage.getItemAsync(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    if (!parsed?.token || !parsed?.role) return null;
    // A token is bound to the turf that issued it. Never reuse it if the app
    // has since switched to a different host (or an older build stored no host).
    const host = await getSelectedHost();
    if (!parsed.tenantHost || parsed.tenantHost !== host) {
      await clearSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSession(session: Session): Promise<void> {
  await storage.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await storage.deleteItemAsync(SESSION_KEY);
}

/**
 * Read the role claim for display only. The server is the authority — every
 * admin API verifies the JWT signature and role independently.
 */
export function roleFromToken(token: string): StaffRole {
  try {
    const payload = token.split('.')[1];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let decoded = '';
    for (let i = 0; i < padded.length; i += 4) {
      const a = alphabet.indexOf(padded[i]);
      const b = alphabet.indexOf(padded[i + 1]);
      const c = alphabet.indexOf(padded[i + 2]);
      const d = alphabet.indexOf(padded[i + 3]);
      const value = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
      decoded += String.fromCharCode((value >> 16) & 255);
      if (c >= 0) decoded += String.fromCharCode((value >> 8) & 255);
      if (d >= 0) decoded += String.fromCharCode(value & 255);
    }
    const claim = JSON.parse(decoded)?.role;
    return typeof claim === 'string' ? (claim as StaffRole) : 'staff';
  } catch {
    return 'staff';
  }
}

export function isManagerRole(role: StaffRole): boolean {
  return ['admin', 'owner', 'manager'].includes(role);
}
