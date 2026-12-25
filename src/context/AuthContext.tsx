import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { createApiClient } from '../../packages/shared/apiClient.ts';
import type { UserProfile, UserRole } from '../../packages/shared/types.ts';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  api: ReturnType<typeof createApiClient>;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'reset';
  openAuthModal: (mode?: 'login' | 'register' | 'reset') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (input: { name: string; email: string; password: string; role: UserRole; phone?: string }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Token stays strictly in React memory (never persisted in localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'reset'>('login');

  const api = useMemo(
    () =>
      createApiClient({
        getToken: () => tokenRef.current,
      }),
    []
  );

  const applySession = useCallback((nextToken: string | null, nextUser: UserProfile | null) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const openAuthModal = useCallback((mode: 'login' | 'register' | 'reset' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.auth.login({ email, password });
      applySession(res.token, res.user);
      setAuthModalOpen(false);
      return res.user;
    },
    [api, applySession]
  );

  const register = useCallback(
    async (input: { name: string; email: string; password: string; role: UserRole; phone?: string }) => {
      const res = await api.auth.register(input);
      applySession(res.token, res.user);
      setAuthModalOpen(false);
      return res.user;
    },
    [api, applySession]
  );

  const logout = useCallback(async () => {
    if (tokenRef.current) {
      try {
        await api.auth.logout();
      } catch {
        // Always clear client session on logout
      }
    }
    applySession(null, null);
  }, [api, applySession]);

  const refreshMe = useCallback(async () => {
    if (!tokenRef.current) return;
    try {
      const res = await api.auth.me();
      setUser(res.user);
    } catch {
      applySession(null, null);
    }
  }, [api, applySession]);

  const value = useMemo(
    () => ({
      user,
      token,
      api,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      logout,
      setUser,
      refreshMe,
    }),
    [user, token, api, authModalOpen, authModalMode, openAuthModal, closeAuthModal, login, register, logout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
