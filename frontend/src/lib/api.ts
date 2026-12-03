/**
 * Central API configuration and fast client request layer.
 *
 * GET requests are briefly cached and de-duplicated in memory. Mutations
 * invalidate the cache and automatically receive an idempotency key so
 * retries from the same request are safe. Callers may provide a stable
 * X-Idempotency-Key when a user action can be retried across renders/network
 * recovery.
 */

const defaultApiUrl = process.env.NODE_ENV === "production" ? "https://acadlyx-api.onrender.com" : "http://localhost:5001";
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || defaultApiUrl).replace(/\/$/, "");
export const API_VERSION = "v1";

const PUBLIC_REQUEST_TIMEOUT_MS = 30_000;
const GET_CACHE_TTL_MS = 5_000;
// Keep the browser cache bounded when users visit many distinct filtered URLs.
const GET_CACHE_MAX_ENTRIES = 200;

type CachedResponse = { expiresAt: number; value: unknown };
const getCache = new Map<string, CachedResponse>();
const getInflight = new Map<string, Promise<unknown>>();
let cacheGeneration = 0;

function createIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(bytes);
  const suffix = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `acadlyx-${Date.now().toString(36)}-${suffix || Math.random().toString(36).slice(2)}`;
}

export function createMutationKey(prefix = "mutation"): string {
  return `${prefix}:${createIdempotencyKey()}`;
}

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}/api/${API_VERSION}${cleanPath}`;
}

export interface ApiSuccess<T> {
  success: true;
  [key: string]: unknown;
  data?: T;
}

export interface ApiError {
  success: false;
  error: { message: string; requestId?: string };
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(message: string, status: number, code = "REQUEST_FAILED", requestId?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export class ApiRequestTimeoutError extends Error {
  constructor(message = "The server took too long to respond. Please try again.") {
    super(message);
    this.name = "ApiRequestTimeoutError";
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit, timeoutMs = PUBLIC_REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let removeParentAbortListener: (() => void) | null = null;
  if (init?.signal) {
    if (init.signal.aborted) controller.abort();
    else {
      const handleParentAbort = () => controller.abort();
      init.signal.addEventListener("abort", handleParentAbort, { once: true });
      removeParentAbortListener = () => init.signal?.removeEventListener("abort", handleParentAbort);
    }
  }

  try {
    return await fetch(input, { ...init, cache: init?.cache ?? "no-store", signal: controller.signal });
  } catch (error) {
    if (timedOut && error instanceof Error && error.name === "AbortError") throw new ApiRequestTimeoutError();
    throw error;
  } finally {
    window.clearTimeout(timer);
    removeParentAbortListener?.();
  }
}

export function invalidateApiCache(pathPrefix?: string): void {
  cacheGeneration += 1;

  const matchesPath = (key: string) => !pathPrefix || key.includes(pathPrefix);

  for (const key of getCache.keys()) {
    if (matchesPath(key)) getCache.delete(key);
  }

  // An in-flight GET can be older than a successful mutation. Remove its
  // deduplication entry as well so the next read starts a fresh request.
  // The original caller may still receive its response, but it cannot be
  // reused by later callers after invalidation.
  for (const key of getInflight.keys()) {
    if (matchesPath(key)) getInflight.delete(key);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const url = apiUrl(path);
  const incomingHeaders = new Headers(init?.headers);
  // Never cache/dedupe a response whose identity may depend on credentials.
  // Callers must explicitly opt out of credentials for public, cacheable GETs.
  const cacheable =
    method === "GET" &&
    !init?.body &&
    init?.credentials === "omit" &&
    !incomingHeaders.has("Authorization") &&
    !incomingHeaders.has("Cookie");
  const cacheKey = `${method}:${url}`;

  if (cacheable) {
    const cached = getCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;
    if (cached) getCache.delete(cacheKey);

    const existing = getInflight.get(cacheKey);
    if (existing) return existing as Promise<T>;
  }

  const request = (async () => {
    const requestGeneration = cacheGeneration;
    if (!incomingHeaders.has("Content-Type") && init?.body) {
      incomingHeaders.set("Content-Type", "application/json");
    }

    if (!cacheable && !incomingHeaders.has("X-Idempotency-Key")) {
      incomingHeaders.set("X-Idempotency-Key", createIdempotencyKey());
    }

    const res = await fetchWithTimeout(url, {
      ...init,
      headers: incomingHeaders,
    });

    const body = (await res.json().catch(() => null)) as (ApiError & { error?: { code?: string; message?: string; requestId?: string } }) | null;
    if (!res.ok) {
      const requestId = body?.error?.requestId || res.headers.get("X-Request-ID") || undefined;
      throw new ApiRequestError(body?.error?.message || `Request failed: ${res.status}`, res.status, body?.error?.code || "REQUEST_FAILED", requestId);
    }

    if (!cacheable) invalidateApiCache();
    if (cacheable && requestGeneration === cacheGeneration) {
      const now = Date.now();
      // Expired entries are otherwise only removed when that exact URL is
      // requested again, allowing a long-lived tab to accumulate stale keys.
      for (const [key, entry] of getCache) {
        if (entry.expiresAt <= now) getCache.delete(key);
      }
      // Refresh insertion order and cap memory even if all entries are live.
      getCache.delete(cacheKey);
      while (getCache.size >= GET_CACHE_MAX_ENTRIES) {
        const oldestKey = getCache.keys().next().value;
        if (oldestKey === undefined) break;
        getCache.delete(oldestKey);
      }
      getCache.set(cacheKey, { expiresAt: now + GET_CACHE_TTL_MS, value: body });
    }
    return body as T;
  })();

  if (cacheable) {
    getInflight.set(cacheKey, request);
    try {
      return await request;
    } finally {
      // Do not let an older invalidated request remove a newer request that
      // was started for the same key after the invalidation.
      if (getInflight.get(cacheKey) === request) {
        getInflight.delete(cacheKey);
      }
    }
  }

  return request;
}
