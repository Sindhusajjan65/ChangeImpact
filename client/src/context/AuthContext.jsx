import { createContext, useContext, useEffect, useState } from 'react';
import {
  TOKEN_STORAGE_KEY,
  getCurrentUserRequest,
  loginRequest,
  registerRequest,
} from '../services/api';

const AuthContext = createContext(null);

/**
 * AuthProvider wraps the React app and shares login state across all pages:
 * - user: current user object (or null if logged out)
 * - token: JWT string (or null)
 * - authLoading: true while checking a saved token on initial page load
 * - isAuthenticated: true when both token and user are valid
 * - login / register / logout helper functions
 */
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function verifySavedToken() {
      const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!savedToken) {
        if (isMounted) {
          setUser(null);
          setToken(null);
          setAuthLoading(false);
        }
        return;
      }

      try {
        const result = await getCurrentUserRequest();
        if (isMounted) {
          setUser(result.data.user);
          setToken(savedToken);
        }
      } catch {
        // Token is invalid, expired, or user was deleted — clear stale session
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        if (isMounted) {
          setUser(null);
          setToken(null);
        }
      } finally {
        if (isMounted) {
          setAuthLoading(false);
        }
      }
    }

    verifySavedToken();

    return () => {
      isMounted = false;
    };
  }, []);

  function saveSession(newToken, newUser) {
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  }

  async function register(name, email, password) {
    const result = await registerRequest({ name, email, password });
    saveSession(result.data.token, result.data.user);
    return result.data.user;
  }

  async function login(email, password) {
    const result = await loginRequest({ email, password });
    saveSession(result.data.token, result.data.user);
    return result.data.user;
  }

  function logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }

  const value = {
    user,
    token,
    authLoading,
    isAuthenticated: Boolean(user && token),
    register,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Custom hook for consuming AuthContext cleanly inside components:
 *   const { user, isAuthenticated, login, logout } = useAuth();
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an <AuthProvider>.');
  }
  return context;
}
