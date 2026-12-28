import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearAuthSession, type AuthUser } from '../services/api';
import { sseClient } from '../services/sse';
import { getPortalHomePath } from '../components/routing/RoleGuard';

export { getPortalHomePath };

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  logoutNotice: string | null;
  setLogoutNotice: (msg: string | null) => void;
  setUser: (u: AuthUser | null) => void;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const me = await api.getMe();
      setUser(me);
      return me;
    } catch {
      clearAuthSession();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();

    // Re-validate session when navigating via browser Back/Forward cache after logout
    const handlePageShow = () => {
      void refreshSession();
    };
    const handlePopState = () => {
      void refreshSession();
    };
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string, rememberMe = false) => {
    const res = await api.login(email, password, rememberMe);
    setLogoutNotice(null);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    sseClient.disconnect();
    await api.logout();
    clearAuthSession();
    setUser(null);
    setLogoutNotice('You have been logged out securely.');
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, logoutNotice, setLogoutNotice, setUser, login, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
