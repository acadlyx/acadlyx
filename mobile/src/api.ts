import * as SecureStore from "expo-secure-store";
import type {
  AuthTokens,
  AuthUser,
  LoginResult,
  StudentDashboardData,
  StudentPortalData,
  StudentTimetableEntry,
} from "./types";

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://acadlyx-api.onrender.com"
).replace(/\/+$/, "");
const API_ROOT = API_BASE_URL + "/api/v1";

const ACCESS_TOKEN_KEY = "acadlyx_student_access_token";
const REFRESH_TOKEN_KEY = "acadlyx_student_refresh_token";
const REQUEST_TIMEOUT_MS = 30000;

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: { message?: string };
}

function endpoint(path: string): string {
  return API_ROOT + (path.startsWith("/") ? path : "/" + path);
}

function withTimeout(signal?: AbortSignal): {
  controller: AbortController;
  timeout: ReturnType<typeof setTimeout>;
  removeParentListener: () => void;
} {
  const controller = new AbortController();
  let removeParentListener: () => void = () => {};

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      const listener = () => controller.abort();
      signal.addEventListener("abort", listener, { once: true });
      removeParentListener = () => signal.removeEventListener("abort", listener);
    }
  }

  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  return { controller, timeout, removeParentListener };
}

async function parseEnvelope<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok) {
    const message = body?.error?.message || "Request failed (" + response.status + ")";
    throw new ApiError(message, response.status);
  }
  if (!body || body.success !== true || !("data" in body)) {
    throw new Error("The ACADLYX API returned an unexpected response.");
  }
  return body.data;
}

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export class AuthenticationError extends Error {
  constructor(message = "Your session has expired. Please sign in again.") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export async function readSavedTokens(): Promise<AuthTokens | null> {
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  ]);
  if (!accessToken || !refreshToken) return null;
  return { accessToken, refreshToken, expiresIn: "" };
}

export async function saveTokens(tokens: AuthTokens): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
}

export async function clearSavedTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}

let refreshInFlight: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    if (!refreshToken) return false;

    try {
      const response = await fetch(endpoint("/auth/refresh"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      const data = await parseEnvelope<{ tokens: AuthTokens; user: AuthUser }>(response);
      if (!data.tokens?.accessToken || !data.tokens?.refreshToken) {
        await clearSavedTokens();
        return false;
      }
      await saveTokens(data.tokens);
      return true;
    } catch {
      await clearSavedTokens();
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  if (!token) throw new AuthenticationError();

  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const { controller, timeout, removeParentListener } = withTimeout(init.signal || undefined);
  let response: Response;

  try {
    response = await fetch(endpoint(path), {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("The request timed out or was cancelled. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    removeParentListener();
  }

  if (response.status === 401 && allowRefresh && path !== "/auth/refresh") {
    const refreshed = await refreshSession();
    if (!refreshed) throw new AuthenticationError();
    return request<T>(path, init, false);
  }

  return parseEnvelope<T>(response);
}

async function publicRequest<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(endpoint(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseEnvelope<T>(response);
}

export async function signIn(identifier: string, password: string): Promise<LoginResult> {
  const data = await publicRequest<LoginResult>("/auth/login", { identifier, password });
  if (data.mfaRequired) return data;
  if (!data.user || !data.tokens) throw new Error("The login response was incomplete.");
  await saveTokens(data.tokens);
  return data;
}

export async function verifyMfa(challengeToken: string, code: string): Promise<AuthUser> {
  const data = await publicRequest<{ user: AuthUser; tokens: AuthTokens }>(
    "/auth/mfa/verify",
    { challengeToken, code },
  );
  await saveTokens(data.tokens);
  return data.user;
}

export async function getCurrentUser(): Promise<AuthUser> {
  return request<AuthUser>("/auth/me");
}

export async function signOut(): Promise<void> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  try {
    if (refreshToken) {
      await fetch(endpoint("/auth/logout"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
    }
  } finally {
    await clearSavedTokens();
  }
}

export async function getStudentDashboard(): Promise<StudentDashboardData> {
  return request<StudentDashboardData>("/students/me/dashboard");
}

export async function getMyStudentPortal(): Promise<StudentPortalData> {
  return request<StudentPortalData>("/portal/me");
}

export async function getMyTimetable(): Promise<StudentTimetableEntry[]> {
  return request<StudentTimetableEntry[]>("/students/me/timetable");
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await request("/portal/notifications/" + encodeURIComponent(notificationId), {
    method: "PATCH",
    headers: { "X-Idempotency-Key": "student-mobile-" + Date.now() + "-" + Math.random().toString(36).slice(2) },
    body: JSON.stringify({ read: true }),
  });
}

export async function markAllNotificationsRead(): Promise<void> {
  await request("/portal/notifications/read-all", {
    method: "POST",
    headers: { "X-Idempotency-Key": "student-mobile-read-all-" + Date.now() },
    body: JSON.stringify({}),
  });
}

export function isStudent(user: AuthUser): boolean {
  return Array.isArray(user.roles) && user.roles.some((role) => role.toUpperCase() === "STUDENT");
}