import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from '../lib/api';
import { useTheme } from './ThemeContext';
import type { AppId, SoulUser, StorageSummary, SystemConfig, UserPreferences } from '../types/workspace';

interface AuthContextValue {
  user: SoulUser | null;
  preferences: UserPreferences;
  storage: StorageSummary;
  systemConfig: SystemConfig;
  loading: boolean;
  needsBootstrap: boolean;
  refreshSession: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (data: { email: string; username: string; displayName: string; password: string }) => Promise<{ verificationPendingToken?: string }>;
  bootstrapAdmin: (data: { email: string; username: string; displayName: string; password: string }) => Promise<void>;
  enterGuestWorkspace: () => Promise<void>;
  logout: (skipRemote?: boolean) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  toggleFavoriteDoc: (doc: { id: string; app: AppId; title: string }) => void;
  recordAppOpen: (appId: AppId) => void;
}

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  pinnedApps: ['mail', 'writer', 'sheets', 'slides', 'drive', 'calendar', 'tasks', 'ai'],
  appOrder: ['mail', 'writer', 'sheets', 'slides', 'database', 'drive', 'calendar', 'connect', 'notes', 'forms', 'tasks', 'pdf', 'contacts', 'whiteboard', 'ai'],
  recentApps: [],
  favoriteDocs: [],
  activeWorkspace: 'SOUL Core',
  notificationPrefs: { email: true, tasks: true, calendar: true, connect: true },
};

const DEFAULT_STORAGE: StorageSummary = {
  driveBytes: 0,
  docsBytes: 0,
  totalBytes: 0,
  quotaBytes: 1073741824,
};

const DEFAULT_SYSTEM: SystemConfig = {
  workspaceName: 'Soumadip Orbit Universal Labs',
  disabledApps: [],
  capabilities: {
    pollinationsEnabled: true,
    geminiConfigured: false,
    smtpConfigured: false,
    supabaseConfigured: false,
    postgresConfigured: false,
  },
};

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setTheme } = useTheme();
  const [user, setUser] = useState<SoulUser | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFS);
  const [storage, setStorage] = useState<StorageSummary>(DEFAULT_STORAGE);
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(DEFAULT_SYSTEM);
  const [loading, setLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const [sys, boot] = await Promise.all([
        apiFetch<SystemConfig>('/api/system/config'),
        apiFetch<{ needsBootstrap: boolean }>('/api/auth/bootstrap-status'),
      ]);
      setSystemConfig(sys);
      setNeedsBootstrap(boot.needsBootstrap);
    } catch {
      // ignore initial config failures
    }

    try {
      const me = await apiFetch<{
        authenticated: boolean;
        user: SoulUser | null;
        preferences?: UserPreferences;
        storage?: StorageSummary;
      }>('/api/auth/session');
      if (me.authenticated && me.user) {
        setUser(me.user);
        if (me.preferences) setPreferences(me.preferences);
        if (me.storage) setStorage(me.storage);
        if (me.preferences?.theme) {
          setTheme(me.preferences.theme);
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const applyAuthSessionPayload = (res: {
    token: string;
    user: SoulUser;
    preferences?: UserPreferences;
    storage?: StorageSummary;
  }) => {
    setAuthToken(res.token);
    setUser(res.user);
    if (res.preferences) {
      setPreferences(res.preferences);
      if (res.preferences.theme) {
        setTheme(res.preferences.theme);
      }
    }
    if (res.storage) {
      setStorage(res.storage);
    }
  };

  const login = async (identifier: string, password: string) => {
    const res = await apiFetch<{
      token: string;
      user: SoulUser;
      preferences?: UserPreferences;
      storage?: StorageSummary;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    applyAuthSessionPayload(res);
  };

  const register = async (data: { email: string; username: string; displayName: string; password: string }) => {
    const res = await apiFetch<{
      token: string;
      user: SoulUser;
      preferences?: UserPreferences;
      storage?: StorageSummary;
      verificationPendingToken?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setNeedsBootstrap(false);
    applyAuthSessionPayload(res);
    return { verificationPendingToken: res.verificationPendingToken };
  };

  const bootstrapAdmin = async (data: { email: string; username: string; displayName: string; password: string }) => {
    const res = await apiFetch<{
      token: string;
      user: SoulUser;
      preferences?: UserPreferences;
      storage?: StorageSummary;
    }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setNeedsBootstrap(false);
    applyAuthSessionPayload(res);
  };

  const enterGuestWorkspace = async () => {
    const res = await apiFetch<{
      token: string;
      user: SoulUser;
      preferences?: UserPreferences;
      storage?: StorageSummary;
    }>('/api/auth/guest', {
      method: 'POST',
    });
    applyAuthSessionPayload(res);
  };

  const logout = async (skipRemote = false) => {
    if (!skipRemote) {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setAuthToken(null);
    setUser(null);
    await refreshSession();
  };

  const updatePreferences = async (patch: Partial<UserPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    if (patch.theme) setTheme(patch.theme);
    if (!user) return;
    try {
      const saved = await apiFetch<UserPreferences>('/api/workspace/preferences', {
        method: 'PUT',
        body: JSON.stringify(next),
      });
      setPreferences(saved);
    } catch {
      // keep optimistic state if offline
    }
  };

  const toggleFavoriteDoc = (doc: { id: string; app: AppId; title: string }) => {
    const current = preferences.favoriteDocs || [];
    const exists = current.some((f) => f.id === doc.id && f.app === doc.app);
    const next = exists
      ? current.filter((f) => !(f.id === doc.id && f.app === doc.app))
      : [doc, ...current].slice(0, 20);
    updatePreferences({ favoriteDocs: next });
  };

  const recordAppOpen = (appId: AppId) => {
    if (appId === 'home' || appId === 'settings') return;
    const filtered = preferences.recentApps.filter((a) => a !== appId);
    const nextRecent = [appId, ...filtered].slice(0, 6);
    updatePreferences({ recentApps: nextRecent });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        preferences,
        storage,
        systemConfig,
        loading,
        needsBootstrap,
        refreshSession,
        login,
        register,
        bootstrapAdmin,
        enterGuestWorkspace,
        logout,
        updatePreferences,
        toggleFavoriteDoc,
        recordAppOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
