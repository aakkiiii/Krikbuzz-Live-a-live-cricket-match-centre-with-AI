import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import * as authApi from '../services/authApi.js';

const AuthContext = createContext(null);
const storageKey = 'krikbuzz-session';

function loadSession() {
  try {
    return JSON.parse(window.sessionStorage.getItem(storageKey) || 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession);
  const save = useCallback((next) => {
    window.sessionStorage.setItem(storageKey, JSON.stringify(next));
    setSession(next);
    return next;
  }, []);
  const signIn = useCallback(async (email, password) => save(await authApi.login(email, password)), [save]);
  const signUp = useCallback(async (email, password, name) => save(await authApi.signup(email, password, name)), [save]);
  const signOut = useCallback(() => {
    window.sessionStorage.removeItem(storageKey);
    setSession(null);
  }, []);
  const value = useMemo(() => ({ session, signIn, signUp, signOut }), [session, signIn, signUp, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
