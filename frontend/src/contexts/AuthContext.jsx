import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { refreshSession, setAccessToken, setSessionExpiredHandler } from '../services/api';
import i18n from '../i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMeta = useCallback(async () => {
    const res = await api.get('/meta');
    setMeta(res.data.data);
  }, []);

  const establish = useCallback(
    async (data) => {
      setAccessToken(data.accessToken);
      setUser(data.user);
      if (data.user.locale && !localStorage.getItem('samar.lang')) i18n.changeLanguage(data.user.locale);
      await loadMeta();
    },
    [loadMeta]
  );

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setAccessToken(null);
    });
    // Restore session from refresh cookie on load
    refreshSession()
      .then(establish)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [establish]);

  const login = useCallback(
    async (email, password) => {
      const res = await api.post('/auth/login', { email, password });
      await establish(res.data);
      return res.data.user;
    },
    [establish]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      const res = await api.post('/auth/change-password', { currentPassword, newPassword });
      await establish(res.data);
    },
    [establish]
  );

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.user);
  }, []);

  const value = useMemo(() => {
    const perms = new Set(user ? user.permissions : []);
    return {
      user,
      meta,
      loading,
      login,
      logout,
      changePassword,
      refreshUser,
      setUser,
      /** can('finance:view') or can(['a','b']) => any-of */
      can: (p) => (Array.isArray(p) ? p.some((x) => perms.has(x)) : perms.has(p)),
      enums: meta ? meta.enums : {},
    };
  }, [user, meta, loading, login, logout, changePassword, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
