import type { ApiEnvelope, AuthResponse } from "@/types/auth";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");
let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;

export function setAccessToken(token: string | null) { accessToken = token; }
export function getAccessToken() { return accessToken; }
export class ApiError extends Error {
  status: number; code?: string;
  constructor(message: string, status: number, code?: string) { super(message); this.name = "ApiError"; this.status = status; this.code = code; }
}

async function parseResponse<T>(response: Response): Promise<T> {
  let body: any = null;
  try { body = await response.json(); } catch { /* response may be empty */ }
  if (!response.ok || body?.success === false) {
    throw new ApiError(body?.error?.message || `Request failed (${response.status}).`, response.status, body?.error?.code);
  }
  return body as T;
}

async function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/refresh`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" } });
        const body = await parseResponse<ApiEnvelope<AuthResponse>>(response);
        setAccessToken(body.data.accessToken);
        return body.data;
      } catch { setAccessToken(null); return null; }
      finally { refreshPromise = null; }
    })();
  }
  return refreshPromise;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const organizationId = typeof window !== "undefined" ? window.localStorage.getItem("saane.organizationId") : null;
  if (organizationId) headers.set("X-Organization-Id", organizationId);
  const response = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: "include" });
  if (response.status === 401 && retry && accessToken && !path.includes("/auth/")) {
    const refreshed = await refreshSession();
    if (refreshed) return apiRequest<T>(path, options, false);
  }
  return parseResponse<T>(response);
}

export async function authRequest<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${API_URL}${path}`, { method, credentials: "include", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return parseResponse<T>(response);
}

export async function restoreSession(): Promise<AuthResponse | null> { return refreshSession(); }
