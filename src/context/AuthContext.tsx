import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest, getStoredToken, setStoredToken } from '../lib/api.ts';
import type { Capabilities, PlanTier, User } from '../types.ts';

type ThemeMode = 'light' | 'dark';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  capabilities: Capabilities | null;
  theme: ThemeMode;
  toggleTheme: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  switchPlan: (plan: PlanTier) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const THEME_KEY = 'ravo_theme';
const USER_CACHE_KEY = 'ravo_studio_user_cache';

function getCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function setCachedUser(u: User | null): void {
  try {
    if (u) {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(u));
    } else {
      localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => (getStoredToken() ? getCachedUser() : null));
  const [loading, setLoading] = useState(true);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setCachedUser(null);
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>('/api/auth/me');
      setCachedUser(me);
      setUser(me);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setStoredToken(null);
        setCachedUser(null);
        setUser(null);
      } else {
        const cached = getCachedUser();
        setUser(cached);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
    void apiRequest<Capabilities>('/api/capabilities')
      .then(setCapabilities)
      .catch(() => {
        // offline fallback display
      });
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setStoredToken(res.token);
    setCachedUser(res.user);
    setUser(res.user);
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    setStoredToken(res.token);
    setCachedUser(res.user);
    setUser(res.user);
  }, []);

  const loginDemo = useCallback(async () => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/demo', {
      method: 'POST',
    });
    setStoredToken(res.token);
    setCachedUser(res.user);
    setUser(res.user);
  }, []);

  const switchPlan = useCallback(async (plan: PlanTier) => {
    const updated = await apiRequest<User>('/api/auth/plan', {
      method: 'POST',
      body: { plan },
    });
    setUser((prev) => {
      const next = prev ? { ...prev, plan: updated.plan } : null;
      setCachedUser(next);
      return next;
    });
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setCachedUser(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        capabilities,
        theme,
        toggleTheme,
        login,
        register,
        loginDemo,
        switchPlan,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  }
  return ctx;
}
