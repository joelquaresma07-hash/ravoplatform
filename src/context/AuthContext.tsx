import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest, getStoredToken, setStoredToken } from '../lib/api.ts';
import type { Capabilities, PlanTier, User } from '../types.ts';

type ThemeMode = 'light' | 'dark';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  localOnlyMode: boolean;
  apiUnavailable: boolean;
  capabilities: Capabilities | null;
  theme: ThemeMode;
  toggleTheme: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  enterLocalMode: (displayName?: string) => void;
  switchPlan: (plan: PlanTier) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const THEME_KEY = 'ravo_theme';
const USER_CACHE_KEY = 'ravo_studio_user_cache';
const LOCAL_MODE_KEY = 'ravo_studio_local_mode';

function isLocalModeSaved(): boolean {
  try {
    return localStorage.getItem(LOCAL_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

function setLocalModeSaved(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(LOCAL_MODE_KEY, '1');
    } else {
      localStorage.removeItem(LOCAL_MODE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

function buildLocalUser(displayName?: string): User {
  return {
    id: 'local-device',
    email: 'local@dispositivo',
    name: displayName?.trim() || 'Criador Local',
    plan: 'free',
    createdAt: new Date().toISOString(),
  };
}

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
  const [localOnlyMode, setLocalOnlyMode] = useState<boolean>(() => !getStoredToken() && isLocalModeSaved());
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [user, setUser] = useState<User | null>(() => {
    if (getStoredToken()) return getCachedUser();
    if (isLocalModeSaved()) return getCachedUser() ?? buildLocalUser();
    return null;
  });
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
      if (isLocalModeSaved()) {
        const localUser = getCachedUser() ?? buildLocalUser();
        setCachedUser(localUser);
        setLocalOnlyMode(true);
        setUser(localUser);
      } else {
        setLocalOnlyMode(false);
        setCachedUser(null);
        setUser(null);
      }
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>('/api/auth/me');
      setLocalModeSaved(false);
      setLocalOnlyMode(false);
      setApiUnavailable(false);
      setCachedUser(me);
      setUser(me);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setStoredToken(null);
        setCachedUser(null);
        setUser(null);
      } else {
        if (err instanceof ApiError && err.status === 503) {
          setApiUnavailable(true);
        }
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
      .then((caps) => {
        setApiUnavailable(false);
        setCapabilities(caps);
      })
      .catch((err) => {
        const noBackend = (err instanceof ApiError && err.status === 503) || err instanceof TypeError;
        if (noBackend) {
          setApiUnavailable(true);
          if (!getStoredToken()) {
            const localUser = getCachedUser() ?? buildLocalUser();
            setLocalModeSaved(true);
            setLocalOnlyMode(true);
            setCachedUser(localUser);
            setUser(localUser);
            setLoading(false);
          }
        }
      });
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setLocalModeSaved(false);
    setLocalOnlyMode(false);
    setStoredToken(res.token);
    setCachedUser(res.user);
    setUser(res.user);
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    setLocalModeSaved(false);
    setLocalOnlyMode(false);
    setStoredToken(res.token);
    setCachedUser(res.user);
    setUser(res.user);
  }, []);

  const loginDemo = useCallback(async () => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/demo', {
      method: 'POST',
    });
    setLocalModeSaved(false);
    setLocalOnlyMode(false);
    setStoredToken(res.token);
    setCachedUser(res.user);
    setUser(res.user);
  }, []);

  const enterLocalMode = useCallback((displayName?: string) => {
    const localUser = buildLocalUser(displayName);
    setStoredToken(null);
    setLocalModeSaved(true);
    setLocalOnlyMode(true);
    setCachedUser(localUser);
    setUser(localUser);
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
    setLocalModeSaved(false);
    setLocalOnlyMode(false);
    setCachedUser(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        localOnlyMode,
        apiUnavailable,
        capabilities,
        theme,
        toggleTheme,
        login,
        register,
        loginDemo,
        enterLocalMode,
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
