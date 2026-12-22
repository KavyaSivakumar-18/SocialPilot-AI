import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('socialpilot_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('socialpilot_token'));
  const [loading, setLoading] = useState(true);

  const persistSession = (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
    if (newToken) {
      localStorage.setItem('socialpilot_token', newToken);
    } else {
      localStorage.removeItem('socialpilot_token');
    }
    if (newUser) {
      localStorage.setItem('socialpilot_user', JSON.stringify(newUser));
    } else {
      localStorage.removeItem('socialpilot_user');
    }
  };

  const refreshUser = useCallback(async () => {
    const savedToken = localStorage.getItem('socialpilot_token');
    if (!savedToken) {
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
      localStorage.setItem('socialpilot_user', JSON.stringify(res.data.user));
      return res.data.user;
    } catch {
      persistSession(null, null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    const onUnauthorized = () => persistSession(null, null);
    window.addEventListener('socialpilot:unauthorized', onUnauthorized);
    return () => window.removeEventListener('socialpilot:unauthorized', onUnauthorized);
  }, [refreshUser]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    persistSession(res.data.token, res.data.user);
    return res.data;
  };

  const register = async (name, email, password, defaultTimezone) => {
    const res = await api.post('/auth/register', { name, email, password, defaultTimezone });
    persistSession(res.data.token, res.data.user);
    return res.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    }
    persistSession(null, null);
  };

  const updateUserLocal = (updated) => {
    setUser((prev) => {
      const merged = { ...(prev || {}), ...updated };
      localStorage.setItem('socialpilot_user', JSON.stringify(merged));
      return merged;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
        refreshUser,
        updateUserLocal,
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
