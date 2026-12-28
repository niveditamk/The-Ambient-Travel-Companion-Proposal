import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  clearCustomerSession,
  customerPortalApi,
  getStoredCustomer,
  type CustomerUser,
} from '../services/api';

interface CustomerAuthContextValue {
  user: CustomerUser | null;
  loading: boolean;
  logoutNotice: string | null;
  setLogoutNotice: (msg: string | null) => void;
  setUser: (u: CustomerUser | null) => void;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<CustomerUser>;
  register: (payload: {
    fullName: string;
    email: string;
    mobile?: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }) => Promise<{ user: CustomerUser; verificationToken?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<CustomerUser | null>;
}

const CustomerAuthContext = createContext<CustomerAuthContextValue | null>(null);

export function CustomerAuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [user, setUser] = useState<CustomerUser | null>(() => getStoredCustomer());
  const [loading, setLoading] = useState(true);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  const refreshSession = useCallback(async (): Promise<CustomerUser | null> => {
    try {
      const me = await customerPortalApi.getMe();
      setUser(me);
      return me;
    } catch {
      clearCustomerSession();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const revalidate = () => {
      void refreshSession();
    };
    window.addEventListener('pageshow', revalidate);
    window.addEventListener('popstate', revalidate);
    return () => {
      window.removeEventListener('pageshow', revalidate);
      window.removeEventListener('popstate', revalidate);
    };
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string, rememberMe = false) => {
    const res = await customerPortalApi.login(email, password, rememberMe);
    setLogoutNotice(null);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      mobile?: string;
      password: string;
      confirmPassword: string;
      acceptTerms: boolean;
    }) => {
      const res = await customerPortalApi.register(payload);
      setLogoutNotice(null);
      setUser(res.user);
      return { user: res.user, verificationToken: res.verificationToken };
    },
    []
  );

  const logout = useCallback(async () => {
    await customerPortalApi.logout();
    clearCustomerSession();
    setUser(null);
    setLogoutNotice('You have signed out cleanly.');
  }, []);

  return (
    <CustomerAuthContext.Provider
      value={{ user, loading, logoutNotice, setLogoutNotice, setUser, login, register, logout, refreshSession }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth(): CustomerAuthContextValue {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) throw new Error('useCustomerAuth must be used within CustomerAuthProvider');
  return ctx;
}
