import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearAuthSession, setAuthSession, type AuthUser } from '../services/api';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  logoutNotice: string | null;
  setLogoutNotice: (msg: string | null) => void;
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
      let launchedToken: string | null = null;
      if (typeof window !== 'undefined' && window.location.hash.includes('atc_token=')) {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        launchedToken = hashParams.get('atc_token');
        if (launchedToken) {
          localStorage.setItem('atc_auth_token', launchedToken);
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
      const me = await api.getMe();
      if (launchedToken) {
        setAuthSession(launchedToken, me);
      }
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
    await api.logout();
    setUser(null);
    setLogoutNotice('You have been logged out securely.');
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, logoutNotice, setLogoutNotice, login, logout, refreshSession }}>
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
