"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiRequest, authRequest, restoreSession, setAccessToken } from "@/lib/api";
import type { ApiEnvelope, AuthResponse, AuthUser } from "@/types/auth";

type AuthContextValue = { user: AuthUser | null; loading: boolean; login: (email: string, password: string) => Promise<void>; logout: () => Promise<void>; refreshUser: () => Promise<void>; };
const AuthContext = createContext<AuthContextValue | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshUser = useCallback(async () => {
    const session = await restoreSession();
    if (!session) { setUser(null); return; }
    setUser(session.user);
  }, []);
  useEffect(() => { let active = true; restoreSession().then((session) => { if (active) setUser(session?.user ?? null); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  const login = useCallback(async (email: string, password: string) => {
    const result = await authRequest<ApiEnvelope<AuthResponse>>("/api/auth/login", { email, password });
    setAccessToken(result.data.accessToken); setUser(result.data.user);
  }, []);
  const logout = useCallback(async () => {
    try { await authRequest("/api/auth/logout"); } finally { setAccessToken(null); setUser(null); if (typeof window !== "undefined") window.localStorage.removeItem("saane.organizationId"); }
  }, []);
  const value = useMemo(() => ({ user, loading, login, logout, refreshUser }), [user, loading, login, logout, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error("useAuth must be used inside AuthProvider."); return value; }
