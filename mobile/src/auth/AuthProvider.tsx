import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { OtpVerifyResult, Session, StaffLoginResult } from '../api/types';
import { ApiError, setUnauthorizedHandler } from '../lib/http';
import { getSelectedHost } from '../lib/tenant';
import { clearSession, loadSession, roleFromToken, saveSession } from './session';

type AuthContextValue = {
  session: Session | null;
  ready: boolean;
  signInCustomer: (result: OtpVerifyResult) => Promise<void>;
  signInStaff: (result: StaffLoginResult) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadSession().then((stored) => {
      if (active) {
        setSession(stored);
        setReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Any authenticated request coming back 401 invalidates the stored session.
  // This centralises logout instead of relying on each screen to notice.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearSession().then(() => setSession(null));
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const signInCustomer = useCallback(async (result: OtpVerifyResult) => {
    const next: Session = {
      role: 'customer', token: result.token, tenantHost: await getSelectedHost(), customer: result.customer,
    };
    await saveSession(next);
    setSession(next);
  }, []);

  const signInStaff = useCallback(async (result: StaffLoginResult) => {
    const next: Session = {
      role: 'staff',
      token: result.token,
      tenantHost: await getSelectedHost(),
      staff: { ...result.admin, role: roleFromToken(result.token) },
    };
    await saveSession(next);
    setSession(next);
  }, []);

  /** Single active session — role switch must sign out first, then re-login. */
  const signOut = useCallback(async () => {
    await clearSession();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({ session, ready, signInCustomer, signInStaff, signOut }),
    [session, ready, signInCustomer, signInStaff, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}
