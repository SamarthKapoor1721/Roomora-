import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTH_TIMEOUT_MS, api, tokenStore, warmAi } from './api';

export type Role = 'SUPER_ADMIN' | 'OWNER' | 'TENANT' | 'STAFF';
type SignupRole = Extract<Role, 'OWNER' | 'TENANT'>;
type SignupDetails = { email: string; password: string; fullName: string; role: SignupRole };
export type SignupChallenge = { challengeId: string; email: string; resendAfter: string };
export const accountRoleLabels: Record<Role, string> = {
  TENANT: 'Tenant', OWNER: 'Property owner', STAFF: 'Staff', SUPER_ADMIN: 'Super admin',
};

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  phone?: string | null;
  staffType?: string | null;
  googleConnected?: boolean;
  hasPassword?: boolean;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  googleLogin: (credential: string) => Promise<User>;
  register: (input: SignupDetails) => Promise<SignupChallenge>;
  registerGoogle: (credential: string, role: SignupRole) => Promise<SignupChallenge>;
  resendSignup: (challengeId: string) => Promise<SignupChallenge>;
  confirmSignup: (challengeId: string, code: string) => Promise<User>;
  logout: () => Promise<void>;
  setPassword: (password: string) => Promise<User>;
  updateProfile: (fullName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!tokenStore.access) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me', { timeout: AUTH_TIMEOUT_MS })
      .then((res) => {
        if (!cancelled) {
          setUser(res.data.data);
          warmAi();
        }
      })
      .catch(() => {
        tokenStore.clear();
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password }, { timeout: AUTH_TIMEOUT_MS });
    const { accessToken, refreshToken, user: u } = res.data.data;
    tokenStore.set(accessToken, refreshToken);
    setUser(u);
    warmAi();
    return u as User;
  }, []);

  const googleLogin = useCallback(async (credential: string) => {
    const res = await api.post('/auth/google', { credential }, { timeout: AUTH_TIMEOUT_MS });
    const { accessToken, refreshToken, user: u } = res.data.data;
    tokenStore.set(accessToken, refreshToken);
    setUser(u);
    warmAi();
    return u as User;
  }, []);

  const register = useCallback(async (input: SignupDetails): Promise<SignupChallenge> =>
    (await api.post('/auth/register', input, { timeout: AUTH_TIMEOUT_MS })).data.data, []);

  const registerGoogle = useCallback(async (credential: string, role: SignupRole): Promise<SignupChallenge> =>
    (await api.post('/auth/register/google', { credential, role }, { timeout: AUTH_TIMEOUT_MS })).data.data, []);

  const resendSignup = useCallback(async (challengeId: string): Promise<SignupChallenge> =>
    (await api.post('/auth/register/resend', { challengeId }, { timeout: AUTH_TIMEOUT_MS })).data.data, []);

  const confirmSignup = useCallback(async (challengeId: string, code: string) => {
    const res = await api.post('/auth/register/verify', { challengeId, code }, { timeout: AUTH_TIMEOUT_MS });
    const { accessToken, refreshToken, user: u } = res.data.data;
    tokenStore.set(accessToken, refreshToken);
    setUser(u);
    warmAi();
    return u as User;
  }, []);

  const setPassword = useCallback(async (password: string) => {
    const res = await api.post('/auth/set-password', { password }, { timeout: AUTH_TIMEOUT_MS });
    setUser(res.data.data);
    return res.data.data as User;
  }, []);

  const updateProfile = useCallback(async (fullName: string) => {
    const res = await api.patch('/users/me', { fullName });
    setUser((current) => current ? { ...current, ...res.data.data } : current);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (tokenStore.refresh) await api.post('/auth/logout', { refreshToken: tokenStore.refresh });
    } catch {
      /* ignore */
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, googleLogin, register, registerGoogle, resendSignup, confirmSignup, logout, setPassword, updateProfile }),
    [user, loading, login, googleLogin, register, registerGoogle, resendSignup, confirmSignup, logout, setPassword, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
