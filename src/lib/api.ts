/**
 * Centralized API client for DARNA CHEF.
 *
 * When running on GitHub Pages (https://chef.darnamall.tn or *.github.io),
 * relative `/api/*` requests cannot execute Node.js code. Requests are routed
 * automatically to the configured Cloud Run backend origin.
 */

const DEFAULT_PRODUCTION_BACKEND = 'https://darna-chef-1079084107652.europe-west2.run.app';

export function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    // Static GitHub Pages hosting cannot execute /api/* routes directly.
    if (host === 'chef.darnamall.tn' || host.endsWith('.github.io')) {
      return DEFAULT_PRODUCTION_BACKEND;
    }
  }

  // Same-origin (Cloud Run, local Express dev server, AI Studio preview).
  return '';
}

export const API_BASE_URL = resolveApiBaseUrl();

export type ApiErrorCode =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'GEMINI_NOT_CONFIGURED'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'SERVER';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(message: string, code: ApiErrorCode, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
  authToken?: string | null;
}

export async function apiRequest<T = unknown>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, timeoutMs = 20000, authToken, headers: customHeaders, signal, ...rest } = options;

  const url = endpoint.startsWith('http://') || endpoint.startsWith('https://')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timeoutId);
      throw new ApiError('Request cancelled.', 'NETWORK', 0);
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const headers = new Headers(customHeaders);
  if (body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  try {
    const response = await fetch(url, {
      ...rest,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    let data: Record<string, unknown> = {};
    if (contentType.includes('application/json')) {
      data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    }

    if (!response.ok) {
      const serverErr = typeof data.error === 'string' ? data.error : '';
      const serverMsg = typeof data.message === 'string' ? data.message : serverErr || `HTTP ${response.status}`;

      if (response.status === 401 || serverErr === 'UNAUTHENTICATED') {
        throw new ApiError(serverMsg, 'UNAUTHENTICATED', response.status);
      }
      if (response.status === 403 || serverErr === 'FORBIDDEN') {
        throw new ApiError(serverMsg, 'FORBIDDEN', response.status);
      }
      if (serverErr === 'GEMINI_NOT_CONFIGURED' || response.status === 503) {
        throw new ApiError(serverMsg, 'GEMINI_NOT_CONFIGURED', response.status);
      }
      if (response.status === 404) {
        throw new ApiError(serverMsg, 'NOT_FOUND', response.status);
      }
      if (response.status === 400) {
        throw new ApiError(serverMsg, 'VALIDATION', response.status);
      }
      throw new ApiError(serverMsg, 'SERVER', response.status);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Request timed out.', 'TIMEOUT', 0);
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error.',
      'NETWORK',
      0
    );
  } finally {
    window.clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function buildApiUrl(endpoint: string): string {
  return `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
}

export function buildWsUrl(endpoint: string): string {
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}${path}`;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${path}`;
  }
  return `ws://localhost:3000${path}`;
}
