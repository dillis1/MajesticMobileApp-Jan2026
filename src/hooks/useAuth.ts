import { useState, useEffect, useCallback } from 'react';
import {
  login as webLogin,
  signup as webSignup,
  loginWithGoogle as webLoginWithGoogle,
  signOut,
  validateToken,
  WebUser,
} from '../services/WebSyncService';

export interface UseAuthResult {
  isLoggedIn: boolean;
  user: WebUser | null;
  loading: boolean;
  submitting: boolean;
  error: string | null;
  setError: (e: string | null) => void;
  login: (email: string, password: string) => Promise<boolean>;
  signupAndLogin: (email: string, password: string, username?: string) => Promise<boolean>;
  loginWithGoogle: (idToken: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

export function useAuth(): UseAuthResult {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser] = useState<WebUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const u = await validateToken();
        if (!u) await signOut();
        if (mounted) {
          setIsLoggedIn(!!u);
          setUser(u);
        }
      } catch {
        await signOut();
        if (mounted) {
          setIsLoggedIn(false);
          setUser(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    setError(null);
    setSubmitting(true);
    try {
      const { user: u } = await webLogin(email, password);
      setIsLoggedIn(true);
      setUser(u);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Login failed');
      return false;
    } finally {
      setSubmitting(false);
    }
  }, []);

  const signupAndLogin = useCallback(async (
    email: string,
    password: string,
    username?: string,
  ): Promise<boolean> => {
    setError(null);
    setSubmitting(true);
    try {
      const { user: u } = await webSignup(email, password, username);
      setIsLoggedIn(true);
      setUser(u);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Signup failed');
      return false;
    } finally {
      setSubmitting(false);
    }
  }, []);

  const loginWithGoogle = useCallback(async (idToken: string): Promise<boolean> => {
    setError(null);
    setSubmitting(true);
    try {
      const { user: u } = await webLoginWithGoogle(idToken);
      setIsLoggedIn(true);
      setUser(u);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google sign-in failed. Please try again.');
      return false;
    } finally {
      setSubmitting(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut();
    setIsLoggedIn(false);
    setUser(null);
  }, []);

  return { isLoggedIn, user, loading, submitting, error, setError, login, signupAndLogin, loginWithGoogle, logout };
}
