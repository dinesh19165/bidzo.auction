import { ApiError, fetchJson, getApiUrl, getStoredAuthToken, handleUnauthorized } from './apiClient';
import type { ApiResponse } from '../types';
import type {
  LiveSellingChatMessage,
  LiveSellingCheckoutRequest,
  LiveSellingCheckoutResponse,
  LiveSellingHostToken,
  LiveSellingRealtimeEvent,
  LiveSellingSession,
  LiveSellingSessionProduct,
  LiveSellingSessionProductRequest,
  LiveSellingSessionRequest,
  LiveSellingViewerCount,
  LiveSellingViewerToken,
  VendorLiveSellingProductVariant,
} from '../types/liveSelling';

async function requestLiveSellingData<T>(
  path: string,
  init: RequestInit,
  fallbackMessage: string
): Promise<T> {
  const response = await fetchJson<ApiResponse<T>>(path, init);
  if (!response?.success || response.data === undefined || response.data === null) {
    throw new Error(response?.message || fallbackMessage);
  }
  return response.data;
}

function sessionPath(sessionId: number): string {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  return `/api/vendor/live-selling/sessions/${encodeURIComponent(String(sessionId))}`;
}

function validateSessionProductRequest(payload: LiveSellingSessionProductRequest): void {
  if (!Number.isSafeInteger(payload.productId) || payload.productId <= 0
    || !Number.isSafeInteger(payload.productVariantId) || payload.productVariantId <= 0
    || !Number.isFinite(payload.livePrice) || payload.livePrice <= 0) {
    throw new Error('A valid product, product variant, and price greater than zero are required.');
  }
}

export function getVendorLiveSellingSessions(): Promise<LiveSellingSession[]> {
  return requestLiveSellingData(
    '/api/vendor/live-selling/sessions',
    { method: 'GET' },
    'Unable to load Live Selling sessions.'
  );
}

export function getLiveSellingSessions(): Promise<LiveSellingSession[]> {
  return requestLiveSellingData(
    '/api/live-selling/sessions',
    { method: 'GET' },
    'Unable to load live shopping sessions.'
  );
}

export function getVendorProductVariants(productId: number): Promise<VendorLiveSellingProductVariant[]> {
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw new Error('A valid vendor product is required.');
  }
  return requestLiveSellingData(
    `/api/vendor/products/${encodeURIComponent(String(productId))}/variants`,
    { method: 'GET' },
    'Unable to load eligible product variants.'
  );
}

export function getLiveSellingSession(sessionId: number): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}`,
    { method: 'GET' },
    'Unable to load this Live Selling session.'
  );
}

export function getLiveSellingSessionProducts(sessionId: number): Promise<LiveSellingSessionProduct[]> {
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/products`,
    { method: 'GET' },
    'Unable to load this session’s products.'
  );
}

export function getLiveSellingViewerToken(sessionId: number): Promise<LiveSellingViewerToken> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/viewer-token`,
    { method: 'POST' },
    'Unable to get customer viewer access.'
  );
}

export function joinLiveSellingSession(sessionId: number): Promise<LiveSellingViewerCount> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/viewers/join`,
    { method: 'POST' },
    'Unable to register as a live viewer.'
  );
}

export function leaveLiveSellingSession(sessionId: number): Promise<LiveSellingViewerCount> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/viewers/leave`,
    { method: 'POST' },
    'Unable to register viewer departure.'
  );
}

export function createLiveSellingCheckout(
  sessionId: number,
  payload: LiveSellingCheckoutRequest
): Promise<LiveSellingCheckoutResponse> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0
    || !Number.isSafeInteger(payload.sessionProductId) || payload.sessionProductId <= 0
    || !Number.isSafeInteger(payload.quantity) || payload.quantity <= 0
    || !Number.isSafeInteger(payload.addressId) || payload.addressId <= 0
    || !payload.idempotencyKey.trim()) {
    throw new Error('A valid live product, quantity, address, and checkout key are required.');
  }
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/checkout`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Unable to reserve this live product.'
  );
}

export async function cancelLiveSellingCheckout(
  sessionId: number,
  orderId: number
): Promise<void> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0
    || !Number.isSafeInteger(orderId) || orderId <= 0) {
    throw new Error('A valid live checkout is required.');
  }
  const response = await fetchJson<ApiResponse<unknown>>(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/checkout/${encodeURIComponent(String(orderId))}/cancel`,
    { method: 'POST' }
  );
  if (!response?.success) {
    throw new Error(response?.message || 'Unable to release the live reservation.');
  }
}

export function createLiveSellingSession(payload: LiveSellingSessionRequest): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    '/api/vendor/live-selling/sessions',
    { method: 'POST', body: JSON.stringify(payload) },
    'Unable to create the Live Selling session.'
  );
}

export function updateLiveSellingSession(
  sessionId: number,
  payload: LiveSellingSessionRequest
): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    sessionPath(sessionId),
    { method: 'PUT', body: JSON.stringify(payload) },
    'Unable to update the Live Selling session.'
  );
}

export function scheduleLiveSellingSession(
  sessionId: number,
  scheduledStartAt: string
): Promise<LiveSellingSession> {
  const query = new URLSearchParams({ scheduledStartAt });
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/schedule?${query.toString()}`,
    { method: 'POST' },
    'Unable to schedule the Live Selling session.'
  );
}

export function cancelLiveSellingSession(sessionId: number): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/cancel`,
    { method: 'POST' },
    'Unable to cancel the Live Selling session.'
  );
}

export function startLiveSellingSession(sessionId: number): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/start`,
    { method: 'POST' },
    'Unable to start the Live Selling session.'
  );
}

export function endLiveSellingSession(sessionId: number): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/end`,
    { method: 'POST' },
    'Unable to end the Live Selling session.'
  );
}

export function extendLiveSellingSession(sessionId: number): Promise<LiveSellingSession> {
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/extend`,
    { method: 'POST' },
    'Unable to extend the Live Selling session.'
  );
}

export function getLiveSellingHostToken(sessionId: number): Promise<LiveSellingHostToken> {
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/host-token`,
    { method: 'POST' },
    'Unable to get the Live Selling host token.'
  );
}

export function pinLiveSellingSessionProduct(
  sessionId: number,
  sessionProductId: number
): Promise<LiveSellingSessionProduct> {
  if (!Number.isSafeInteger(sessionProductId) || sessionProductId <= 0) {
    throw new Error('A valid session product is required.');
  }
  return requestLiveSellingData(
    `${sessionPath(sessionId)}/products/${encodeURIComponent(String(sessionProductId))}/pin`,
    { method: 'POST' },
    'Unable to pin this session product.'
  );
}

export function getLiveSellingViewerCount(sessionId: number): Promise<LiveSellingViewerCount> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/viewers`,
    { method: 'GET' },
    'Unable to load Live Selling viewers.'
  );
}

export function getLiveSellingChat(
  sessionId: number,
  page = 0,
  size = 100
): Promise<LiveSellingChatMessage[]> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/chat?${query.toString()}`,
    { method: 'GET' },
    'Unable to load Live Selling chat.'
  );
}

export function sendLiveSellingChatMessage(
  sessionId: number,
  messageText: string
): Promise<LiveSellingChatMessage> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  return requestLiveSellingData(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/chat`,
    { method: 'POST', body: JSON.stringify({ messageText }) },
    'Unable to send the Live Selling chat message.'
  );
}

export async function consumeLiveSellingSessionEvents(
  sessionId: number,
  onEvent: (event: LiveSellingRealtimeEvent) => void,
  signal: AbortSignal
): Promise<void> {
  if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
    throw new Error('A valid Live Selling session is required.');
  }
  const token = getStoredAuthToken();
  if (!token) {
    handleUnauthorized();
    throw new ApiError(401, 'Unauthorized');
  }

  const response = await fetch(getApiUrl(
    `/api/live-selling/sessions/${encodeURIComponent(String(sessionId))}/stream`
  ), {
    method: 'GET',
    headers: {
      Accept: 'text/event-stream',
      Authorization: `Bearer ${token}`,
    },
    signal,
  });
  if (response.status === 401) {
    handleUnauthorized();
    throw new ApiError(401, 'Unauthorized');
  }
  if (!response.ok) {
    throw new ApiError(response.status, response.statusText || 'Unable to connect to Live Selling updates.');
  }
  if (!response.body) {
    throw new Error('Live Selling updates are unavailable in this browser.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = 'message';
  let dataLines: string[] = [];

  const dispatch = () => {
    if (dataLines.length === 0) {
      eventName = 'message';
      return;
    }
    const rawData = dataLines.join('\n');
    let data: unknown = rawData;
    try {
      data = JSON.parse(rawData);
    } catch {
      data = rawData;
    }
    onEvent({ event: eventName, data });
    eventName = 'message';
    dataLines = [];
  };

  const processLine = (line: string) => {
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return;
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'event') eventName = value || 'message';
    if (field === 'data') dataLines.push(value);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      processLine(buffer.slice(0, newline).replace(/\r$/, ''));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer) processLine(buffer.replace(/\r$/, ''));
  dispatch();
  if (!signal.aborted) {
    throw new Error('Live Selling updates stream closed unexpectedly.');
  }
}

export function addLiveSellingSessionProduct(
  sessionId: number,
  payload: LiveSellingSessionProductRequest
): Promise<LiveSellingSessionProduct> {
  const path = sessionPath(sessionId);
  validateSessionProductRequest(payload);
  return requestLiveSellingData(
    `${path}/products`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Unable to add this product to the session.'
  );
}

export function updateLiveSellingSessionProduct(
  sessionId: number,
  sessionProductId: number,
  payload: LiveSellingSessionProductRequest
): Promise<LiveSellingSessionProduct> {
  if (!Number.isSafeInteger(sessionProductId) || sessionProductId <= 0) {
    throw new Error('A valid session product is required.');
  }
  const path = sessionPath(sessionId);
  validateSessionProductRequest(payload);
  return requestLiveSellingData(
    `${path}/products/${encodeURIComponent(String(sessionProductId))}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Unable to update this session product.'
  );
}

export async function removeLiveSellingSessionProduct(
  sessionId: number,
  sessionProductId: number
): Promise<void> {
  if (!Number.isSafeInteger(sessionProductId) || sessionProductId <= 0) {
    throw new Error('A valid session product is required.');
  }
  const path = sessionPath(sessionId);
  const response = await fetchJson<ApiResponse<unknown>>(
    `${path}/products/${encodeURIComponent(String(sessionProductId))}`,
    { method: 'DELETE' }
  );
  if (!response?.success) {
    throw new Error(response?.message || 'Unable to remove this session product.');
  }
}
