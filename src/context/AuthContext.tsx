import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setAuthToken } from '../services/api';

export type UserRole = 'owner' | 'manager' | 'billing_staff' | 'accountant';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  lastLoginAt?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  needsSetup: boolean;
  login: (email: string, password: string) => Promise<void>;
  setupOwner: (payload: { name: string; email: string; phone?: string; password: string }) => Promise<void>;
  register: (payload: { name: string; email: string; phone?: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const statusRes = await api.get('/auth/status');
      const setupFlag = Boolean(statusRes.data?.data?.needsSetup);
      setNeedsSetup(setupFlag);

      if (!setupFlag) {
        try {
          const meRes = await api.get('/auth/me');
          const { token, user: meUser } = meRes.data.data;
          setAuthToken(token);
          setUser(meUser);
        } catch {
          setAuthToken(null);
          setUser(null);
        }
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user: loggedUser } = res.data.data;
    setAuthToken(token);
    setUser(loggedUser);
    setNeedsSetup(false);
  };

  const setupOwner = async (payload: { name: string; email: string; phone?: string; password: string }) => {
    const res = await api.post('/auth/setup-owner', payload);
    const { token, user: createdUser } = res.data.data;
    setAuthToken(token);
    setUser(createdUser);
    setNeedsSetup(false);
  };

  const register = async (payload: { name: string; email: string; phone?: string; password: string }) => {
    const res = await api.post('/auth/register', payload);
    const { token, user: createdUser } = res.data.data;
    setAuthToken(token);
    setUser(createdUser);
    setNeedsSetup(false);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  };

  const refreshUser = async () => {
    const meRes = await api.get('/auth/me');
    const { token, user: meUser } = meRes.data.data;
    setAuthToken(token);
    setUser(meUser);
  };

  const hasRole = (...roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, needsSetup, login, setupOwner, register, logout, refreshUser, hasRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
