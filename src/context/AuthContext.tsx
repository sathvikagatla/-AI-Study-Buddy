import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types';
import { useTheme } from './ThemeContext';

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  academicLevel: string;
  preferredSubjects: string[];
}

interface AuthContextValue {
  user: UserProfile | null;
  initializing: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  resetDemo: () => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const { setTheme } = useTheme();

  // Restore HttpOnly cookie session across page refreshes without touching localStorage
  useEffect(() => {
    let cancelled = false;
    apiRequest<{ user: UserProfile }>('/api/auth/me')
      .then((data) => {
        if (cancelled) return;
        setUser(data.user);
        if (data.user.theme) setTheme(data.user.theme);
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [setTheme]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAuthToken(data.token);
      setUser(data.user);
      if (data.user.theme) setTheme(data.user.theme);
    },
    [setTheme]
  );

  const loginDemo = useCallback(async () => {
    const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/demo', {
      method: 'POST',
    });
    setAuthToken(data.token);
    setUser(data.user);
    if (data.user.theme) setTheme(data.user.theme);
  }, [setTheme]);

  const resetDemo = useCallback(async () => {
    await apiRequest('/api/demo/reset', { method: 'POST' });
  }, []);

  const register = useCallback(
    async (input: RegisterInput) => {
      const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: input,
      });
      setAuthToken(data.token);
      setUser(data.user);
      if (data.user.theme) setTheme(data.user.theme);
    },
    [setTheme]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless of network errors
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      const data = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        body: patch,
      });
      setUser(data.user);
      if (data.user.theme) setTheme(data.user.theme);
      return data.user;
    },
    [setTheme]
  );

  const deleteAccount = useCallback(async () => {
    await apiRequest('/api/auth/account', {
      method: 'DELETE',
      body: { confirmation: 'DELETE' },
    });
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: Boolean(user),
        login,
        loginDemo,
        resetDemo,
        register,
        logout,
        updateProfile,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
