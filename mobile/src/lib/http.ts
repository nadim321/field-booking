import { getApiBaseUrl } from './config';

/** Requests slower than this are aborted so the UI never hangs forever. */
export const REQUEST_TIMEOUT_MS = 20_000;

let unauthorizedHandler: (() => void) | null = null;

/** Registered by AuthProvider: a 401 means the stored session is no longer valid. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Override the origin (used by the public turf directory on the central host). */
  baseUrl?: string;
};

function requestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Fetch wrapper shared by every mobile API module. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const base = options.baseUrl ?? (await getApiBaseUrl());
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Request-ID': requestId(),
    ...options.headers,
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  // Caller-supplied signals (e.g. OTP polling) keep full control; otherwise
  // impose a default deadline so a dead server cannot leave a spinner forever.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ?? controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('Request timed out. Check your connection and try again.', 0);
    }
    throw new ApiError('Network error. Check your connection and try again.', 0);
  } finally {
    clearTimeout(timeout);
  }

  // Bad credentials are not a session expiry — never sign out on a login 401.
  const isCredentialCheck = /\/auth\/|\/login|otp/i.test(path);

  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // Non-JSON response (maintenance page / proxy error).
    }
  }

  // 401 = expired/invalid token. 403 with this code = a token from another
  // tenant (the user switched turf); both make the stored session unusable.
  const sessionInvalid = response.status === 401 ||
    (response.status === 403 && data?.code === 'TENANT_TOKEN_MISMATCH');
  if (sessionInvalid && !isCredentialCheck) unauthorizedHandler?.();

  if (!response.ok) {
    const message = typeof data?.message === 'string' ? data.message : `Request failed (${response.status})`;
    const code = typeof data?.code === 'string' ? data.code : undefined;
    throw new ApiError(message, response.status, code);
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
