"use client";

/**
 * PARASITE — Authentication Context & Session Provider
 * ====================================================
 * Manages client-side authentication state, JWT storage,
 * user rehydration on page refresh, and login/logout handlers.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import type {
  ChangePasswordPayload,
  LoginPayload,
  RegisterPayload,
  User,
} from "@/types";
import {
  changePassword as apiChangePassword,
  getCurrentUser,
  getStoredToken,
  loginUser,
  registerUser,
  setStoredToken,
  updateUserProfile,
} from "./api";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  isInitialized: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateProfile: (displayName: string) => Promise<void>;
  changePassword: (payload: ChangePasswordPayload) => Promise<{ message: string }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);

  // Rehydrate session from stored JWT token on mount
  const rehydrate = useCallback(async () => {
    const stored = getStoredToken();
    if (!stored) {
      setUser(null);
      setToken(null);
      setLoading(false);
      setIsInitialized(true);
      return;
    }

    setToken(stored);
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } catch (err) {
      console.warn("Session expired or invalid, clearing credentials:", err);
      setStoredToken(null);
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
      setIsInitialized(true);
    }
  }, []);

  useEffect(() => {
    rehydrate();
  }, [rehydrate]);

  const login = async (payload: LoginPayload) => {
    setLoading(true);
    try {
      const res = await loginUser(payload);
      setToken(res.access_token);
      setUser(res.user);
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload: RegisterPayload) => {
    setLoading(true);
    try {
      const res = await registerUser(payload);
      setToken(res.access_token);
      setUser(res.user);
    } finally {
      setLoading(false);
    }
  };

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setToken(null);
    router.push("/login");
  }, [router]);

  const refreshUser = async () => {
    try {
      const freshUser = await getCurrentUser();
      setUser(freshUser);
    } catch (err) {
      console.warn("Could not refresh user session:", err);
    }
  };

  const updateProfile = async (displayName: string) => {
    const updated = await updateUserProfile({ display_name: displayName });
    setUser(updated);
  };

  const changePassword = async (payload: ChangePasswordPayload) => {
    return await apiChangePassword(payload);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isInitialized,
        login,
        register,
        logout,
        refreshUser,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
