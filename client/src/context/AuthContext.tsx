import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, markSession, SESSION_EXPIRED_EVENT } from '@/services/api';
import type { User } from '@/services/types';
import { useTheme } from './ThemeContext';

type RegisterInput = { name: string; email: string; password: string; confirmPassword: string; acceptTerms: boolean };
type Ctx = {
  user: User | null;
  loading: boolean;
  expired: boolean;
  recoveryCodes: string[] | null;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
  clearRecoveryCodes: () => void;
};
const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);
  const [recoveryCodes, setCodes] = useState<string[] | null>(null);
  const qc = useQueryClient();
  const { setTheme } = useTheme();

  const adopt = useCallback((u: User | null) => {
    setUserState(u);
    markSession(u !== null);
    if (u) { setExpired(false); setTheme(u.theme); }
  }, [setTheme]);

  const refreshUser = useCallback(async () => {
    const d = await api.get<{ user: User }>('/me');
    adopt(d.user);
  }, [adopt]);

  useEffect(() => {
    let alive = true;
    api.get<{ user: User }>('/me')
      .then((d) => alive && adopt(d.user))
      .catch((e) => { if (!(e instanceof ApiError) || e.status !== 401) console.warn('Could not load session'); })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [adopt]);

  useEffect(() => {
    const onExpired = () => { markSession(false); setUserState(null); setExpired(true); qc.clear(); };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [qc]);

  const login = useCallback(async (email: string, password: string) => {
    const d = await api.post<{ user: User }>('/auth/login', { email, password });
    qc.clear();
    adopt(d.user);
  }, [adopt, qc]);

  const register = useCallback(async (input: RegisterInput) => {
    const d = await api.post<{ user: User; recoveryCodes: string[] }>('/auth/register', input);
    qc.clear();
    setCodes(d.recoveryCodes);
    adopt(d.user);
  }, [adopt, qc]);

  const clearSession = useCallback(() => { adopt(null); setExpired(false); setCodes(null); qc.clear(); }, [adopt, qc]);
  const logout = useCallback(async () => { try { await api.post('/auth/logout'); } finally { clearSession(); } }, [clearSession]);
  const logoutAll = useCallback(async () => { try { await api.post('/auth/logout-all'); } finally { clearSession(); } }, [clearSession]);

  const value = useMemo<Ctx>(() => ({
    user, loading, expired, recoveryCodes, login, register, logout, logoutAll, refreshUser, setUser: (u) => adopt(u), clearRecoveryCodes: () => setCodes(null),
  }), [user, loading, expired, recoveryCodes, login, register, logout, logoutAll, refreshUser, adopt]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = (): Ctx => {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth must be inside AuthProvider');
  return c;
};
