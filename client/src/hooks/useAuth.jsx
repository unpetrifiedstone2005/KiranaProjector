import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/auth.js';
import { UNAUTHORIZED_EVENT } from '../api/client.js';

/**
 * Who is logged in, for the whole app.
 *
 * The token itself lives in an httpOnly cookie that JavaScript cannot read, so the
 * app can't "look at the token" to know who's logged in. Instead it asks the
 * server (/auth/me) once on page load, and keeps the answer here.
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true); // true until /auth/me has answered

  useEffect(() => {
    authApi
      .me()
      .then((res) => setUser(res.data))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  // Any API call answering 401 (expired session, deleted user) logs out here
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await authApi.login(email, password);
    setUser(res.data);
    return res.data;
  }, []);

  const setup = useCallback(async (payload) => {
    const res = await authApi.setup(payload);
    setUser(res.data);
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null); // log out locally even if the request fails
    }
  }, []);

  const value = { user, checking, isOwner: user?.role === 'owner', login, setup, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
