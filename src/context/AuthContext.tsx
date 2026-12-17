import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  authApi,
  registerUnauthorizedHandler,
  setAccessToken,
  systemApi,
} from '../services/api.ts';
import type { AuthUser, HealthResponse, NotificationItem } from '../types/index.ts';

interface AuthContextValue {
  user: AuthUser | null;
  health: HealthResponse | null;
  needsAdminClaim: boolean;
  initializing: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshHealthAndSession: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    department?: string;
    jobTitle?: string;
  }) => Promise<AuthUser>;
  claimAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    department?: string;
    jobTitle?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [needsAdminClaim, setNeedsAdminClaim] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await authApi.getNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  const refreshHealthAndSession = useCallback(async () => {
    setInitializing(true);
    try {
      const healthData = await systemApi.getHealth();
      setHealth(healthData);

      if (healthData.database.state !== 'connected') {
        setUser(null);
        setAccessToken(null);
        setNeedsAdminClaim(false);
        return;
      }

      const bootstrap = await authApi.getBootstrapStatus();
      setNeedsAdminClaim(bootstrap.needsAdminClaim);

      try {
        const session = await authApi.refresh();
        setAccessToken(session.accessToken);
        setUser(session.user);
      } catch {
        setAccessToken(null);
        setUser(null);
      }
    } catch {
      setHealth({
        status: 'setup_required',
        database: {
          state: 'error',
          message: 'Unable to reach AccessPro 360 API server.',
        },
        timestamp: new Date().toISOString(),
      });
    } finally {
      setInitializing(false);
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setAccessToken(null);
      setUser(null);
      setNotifications([]);
      setUnreadCount(0);
    });
    void refreshHealthAndSession();
  }, [refreshHealthAndSession]);

  useEffect(() => {
    if (user) {
      void refreshNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [user, refreshNotifications]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      department?: string;
      jobTitle?: string;
    }) => {
      const res = await authApi.register(payload);
      setAccessToken(res.accessToken);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const claimAdmin = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      department?: string;
      jobTitle?: string;
    }) => {
      const res = await authApi.claimAdmin(payload);
      setAccessToken(res.accessToken);
      setUser(res.user);
      setNeedsAdminClaim(false);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    await authApi.markNotificationRead(id);
    if (id === 'all') {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } else {
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
  }, []);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user?.role?.permissions) return false;
      return user.role.permissions.includes(permission);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        health,
        needsAdminClaim,
        initializing,
        notifications,
        unreadCount,
        refreshHealthAndSession,
        refreshNotifications,
        markNotificationRead,
        login,
        register,
        claimAdmin,
        logout,
        setUser,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
