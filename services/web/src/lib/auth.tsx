import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, type Me, type Session, setUnauthorizedHandler, tokenStore } from './api';

interface AuthState {
  user: Me | null;
  /** True while a saved token is being checked on page load. */
  loading: boolean;
  login: (username: string, password: string) => Promise<Me>;
  /** Store a session from the API (login, or the email verification link). */
  startSession: (session: Session) => Me;
  logout: () => void;
  setUser: (user: Me) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const startSession = useCallback((session: Session) => {
    tokenStore.set(session.access_token);
    setUser(session.user);
    return session.user;
  }, []);

  const login = useCallback(
    async (username: string, password: string) => startSession(await api.login(username, password)),
    [startSession],
  );

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    const ctrl = new AbortController();
    // Restore the session after a refresh.
    api
      .me(ctrl.signal)
      .then(setUser)
      .catch((err: Error) => {
        if (err.name !== 'AbortError') logout();
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [logout]);

  const value = useMemo(
    () => ({ user, loading, login, startSession, logout, setUser }),
    [user, loading, login, startSession, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
