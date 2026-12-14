const runtimeEnv = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string; DEV?: boolean } }).env ?? {};

export const API_BASE_URL =
  runtimeEnv.VITE_API_BASE_URL ||
  (runtimeEnv.DEV ? '/api' : 'https://api.bidzo.auction/api');
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let sessionExpirationHandled = false;

type AuthExpiryDetail = {
  role?: string;
  type?: string;
};

const EXPIRED_LOGIN_ROLE_KEY = 'bidzo_expired_login_role';

export function resetAuthExpirationHandling(): void {
  sessionExpirationHandled = false;
}

export function handleUnauthorized(options: { redirect?: boolean } = {}): void {
  const token = getStoredAuthToken();
  if (sessionExpirationHandled && !token) {
    localStorage.removeItem('bidzo_user');
    localStorage.removeItem('bidzo_vendor_profile_id');
    return;
  }

  let detail: AuthExpiryDetail = {};
  try {
    const storedUser = JSON.parse(localStorage.getItem('bidzo_user') || 'null');
    detail = { role: storedUser?.role, type: storedUser?.type };
  } catch {
    // Continue with the generic login route when stored auth data is invalid.
  }

  localStorage.removeItem('bidzo_user');
  localStorage.removeItem('bidzo_vendor_profile_id');

  if (sessionExpirationHandled || typeof window === 'undefined') {
    return;
  }

  if (options.redirect !== false) sessionExpirationHandled = true;
  window.dispatchEvent(new CustomEvent<AuthExpiryDetail>('bidzo:session-expired', { detail }));

  if (options.redirect === false) return;

  if (typeof window !== 'undefined') {
    const role = String(detail.role || '').trim().toUpperCase();
    const type = String(detail.type || '').trim().toLowerCase();
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'FRANCHISE_ADMIN'].includes(role) || type === 'admin';
    if (!isAdmin && detail.type === 'vendor') {
      sessionStorage.setItem(EXPIRED_LOGIN_ROLE_KEY, 'vendor');
    }
    window.location.replace(isAdmin ? '/admin/login' : '/login');
  }
}

export function isJwtExpired(token: string): boolean {
  try {
    const payload = token.split('.')[1];
    if (!payload) return false;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - normalized.length % 4) % 4), '=');
    const decoded = JSON.parse(atob(padded));
    return typeof decoded.exp === 'number' && decoded.exp <= Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function getStoredAuthToken(): string | null {
  const raw = localStorage.getItem('bidzo_user');
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw);
    const candidate =
      parsed?.token ??
      parsed?.user?.token ??
      parsed?.accessToken ??
      parsed?.jwt ??
      parsed?.authToken ??
      parsed?.data?.token ??
      parsed?.data?.accessToken ??
      null;

    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate;
    }

    return null;
  } catch {
    return null;
  }
}

export function getApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = API_BASE_URL.replace(/\/+$/, '');

  if (normalizedPath.startsWith('/api')) {
    return `${baseUrl}${normalizedPath.replace(/^\/api/, '')}`;
  }

  return `${baseUrl}${normalizedPath}`;
}

function applyAuthHeaders(headers: Headers, token?: string | null) {
  if (!token) {
    return headers;
  }

  headers.set('Authorization', `Bearer ${token}`);
  return headers;
}

function getResponseErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    for (const key of ['message', 'error', 'detail', 'title']) {
      if (typeof record[key] === 'string' && record[key].trim()) return record[key] as string;
    }
    if (Array.isArray(record.errors)) {
      const messages = record.errors.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()));
      if (messages.length > 0) return messages.join(', ');
    }
  }
  return fallback;
}

function filenameFromContentDisposition(value: string | null, fallback: string): string {
  const encoded = value?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plain = value?.match(/filename="?([^";]+)"?/i)?.[1];
  let filename = fallback;
  try {
    filename = encoded ? decodeURIComponent(encoded) : plain || fallback;
  } catch {
    filename = plain || fallback;
  }
  filename = filename.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
  return filename && filename !== '.' && filename !== '..' ? filename : fallback;
}

export async function fetchAuthenticatedPdf(path: string, fallbackFilename: string): Promise<{ blob: Blob; filename: string }> {
  if (sessionExpirationHandled) throw new ApiError(401, 'Unauthorized');

  const token = getStoredAuthToken();
  if (token && isJwtExpired(token)) {
    handleUnauthorized();
    throw new ApiError(401, 'Unauthorized');
  }
  const headers = new Headers({ Accept: 'application/pdf, application/octet-stream' });
  applyAuthHeaders(headers, token);
  const response = await fetch(getApiUrl(path), { method: 'GET', headers });
  if (response.status === 401) {
    handleUnauthorized();
    throw new ApiError(401, 'Unauthorized');
  }

  const body = response.ok ? null : await response.json().catch(() => null);
  if (response.status === 403) {
    throw new ApiError(403, getResponseErrorMessage(body, "You don't have permission to download this document."));
  }
  if (!response.ok) {
    throw new ApiError(response.status, getResponseErrorMessage(body, response.statusText || 'Unable to download this document.'));
  }

  const blob = await response.blob();
  if (await blob.slice(0, 5).text() !== '%PDF-') {
    throw new Error('The server did not return a valid PDF document.');
  }
  return { blob, filename: filenameFromContentDisposition(response.headers.get('Content-Disposition'), fallbackFilename) };
}

export async function fetchJson<T>(
  path: string,
  init: RequestInit = {},
  useAuth = true,
  options: { redirectOnUnauthorized?: boolean } = {}
): Promise<T> {
  if (useAuth && sessionExpirationHandled) {
    throw new ApiError(401, 'Unauthorized');
  }

  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('Accept', 'application/json');

  const token = useAuth ? getStoredAuthToken() : null;
  if (useAuth && token && isJwtExpired(token)) {
    handleUnauthorized({ redirect: options.redirectOnUnauthorized !== false });
    throw new ApiError(401, 'Unauthorized');
  }
  applyAuthHeaders(headers, token);

  const response = await fetch(getApiUrl(path), {
    ...init,
    headers,
  });

  if (response.status === 401) {
    if (useAuth) {
      handleUnauthorized({ redirect: options.redirectOnUnauthorized !== false });
    }
    throw new ApiError(response.status, 'Unauthorized');
  }
  if (response.status === 403) {
    const body = (await response.json().catch(() => null)) as any;
    throw new ApiError(response.status, getResponseErrorMessage(body, "You don't have permission to perform this action"));
  }

  const body = (await response.json().catch(() => null)) as any;
  if (!response.ok) {
    throw new ApiError(response.status, getResponseErrorMessage(body, response.statusText || 'Request failed'));
  }

  return body as T;
}

export async function uploadFormData<T>(path: string, formData: FormData, method: 'POST' | 'PUT' = 'POST', options: { redirectOnUnauthorized?: boolean } = {}): Promise<T> {
  const redirectOnUnauthorized = options.redirectOnUnauthorized !== false;
  if (sessionExpirationHandled) {
    throw new ApiError(401, 'Unauthorized');
  }

  const token = getStoredAuthToken();
  if (token && isJwtExpired(token)) {
    handleUnauthorized({ redirect: redirectOnUnauthorized });
    throw new ApiError(401, 'Unauthorized');
  }

  const headers = new Headers();
  headers.set('Accept', 'application/json');
  applyAuthHeaders(headers, token);
  const response = await fetch(getApiUrl(path), { method, headers, body: formData });
  if (runtimeEnv.DEV && (path === '/api/search/visual' || path === '/api/search/voice')) {
    console.debug('[Bidzo search] multipart response', { path, status: response.status });
  }

  if (response.status === 401) {
    handleUnauthorized({ redirect: redirectOnUnauthorized });
    throw new ApiError(response.status, 'Unauthorized');
  }

  const body = (await response.json().catch(() => null)) as unknown;
  if (response.status === 403) {
    throw new ApiError(response.status, getResponseErrorMessage(body, "You don't have permission to perform this action"));
  }

  if (!response.ok) {
    throw new ApiError(response.status, getResponseErrorMessage(body, response.statusText || 'Upload failed'));
  }

  return body as T;
}

export async function fetchJsonWithToken<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  if (sessionExpirationHandled) {
    throw new Error('Unauthorized');
  }
  if (isJwtExpired(token)) {
    handleUnauthorized();
    throw new ApiError(401, 'Unauthorized');
  }

  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  applyAuthHeaders(headers, token);

  const response = await fetch(getApiUrl(path), {
    ...init,
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    if (response.status === 401) {
      handleUnauthorized();
    }
    throw new Error('Unauthorized');
  }

  const body = (await response.json().catch(() => null)) as any;
  if (!response.ok) {
    throw new Error(body?.message || response.statusText || 'Request failed');
  }

  return body as T;
}

export async function fetchBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  if (sessionExpirationHandled) {
    throw new Error('Unauthorized');
  }

  const headers = new Headers(init.headers);
  const token = getStoredAuthToken();
  if (token && isJwtExpired(token)) {
    handleUnauthorized();
    throw new ApiError(401, 'Unauthorized');
  }
  applyAuthHeaders(headers, token);
  const response = await fetch(getApiUrl(path), { ...init, headers });
  if (response.status === 401 || response.status === 403) {
    if (response.status === 401) {
      handleUnauthorized();
    }
    throw new Error(response.status === 403 ? "You don't have permission to perform this action" : 'Unauthorized');
  }
  if (!response.ok) throw new Error(response.statusText || 'Request failed');
  return response.blob();
}
