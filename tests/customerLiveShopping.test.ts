import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';
import {
  createLiveSellingCheckout,
  getLiveSellingViewerToken,
  joinLiveSellingSession,
  leaveLiveSellingSession,
  consumeLiveSellingSessionEvents,
} from '../src/api/liveSellingApi';
import {
  formatLiveSellingCountdown,
  isLiveSellingSessionEnded,
  validateLiveSellingViewerToken,
} from '../src/utils/customerLiveShopping';
import type { LiveSellingSession, LiveSellingViewerToken } from '../src/types/liveSelling';

const originalFetch = globalThis.fetch;
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const values = new Map<string, string>();

function setCustomerToken(): void {
  values.set('bidzo_user', JSON.stringify({ token: 'customer-token' }));
}

function response(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    },
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  values.clear();
});

after(() => {
  if (originalLocalStorage) {
    Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('viewer token is constrained to the expected room and customer identity', () => {
  const session: LiveSellingSession = {
    id: 12,
    vendorId: 3,
    title: 'Live sale',
    status: 'LIVE',
    roomName: 'live-selling-12',
  };
  const token: LiveSellingViewerToken = {
    token: 'viewer-token',
    serverUrl: 'wss://live.example.test',
    roomName: 'live-selling-12',
    identity: 'customer-42',
    expiresAt: '2026-12-29T10:00:00',
  };

  assert.equal(validateLiveSellingViewerToken(token, session.roomName, 42), null);
  assert.match(
    validateLiveSellingViewerToken({ ...token, roomName: 'another-room' }, session.roomName, 42) || '',
    /does not match this Live Selling room/,
  );
  assert.match(
    validateLiveSellingViewerToken({ ...token, identity: 'host-42' }, session.roomName, 42) || '',
    /identity does not match/,
  );
  assert.match(
    validateLiveSellingViewerToken({ ...token, serverUrl: 'https://live.example.test' }, session.roomName, 42) || '',
    /invalid LiveKit server URL/,
  );
});

test('ended status and countdown helpers provide terminal and time states', () => {
  const session: LiveSellingSession = {
    id: 12,
    vendorId: 3,
    title: 'Live sale',
    status: 'ENDED',
  };
  assert.equal(isLiveSellingSessionEnded(session), true);
  assert.equal(formatLiveSellingCountdown('2026-12-29T10:01:02.000Z', Date.parse('2026-12-29T10:00:00.000Z')), '1:02');
  assert.equal(formatLiveSellingCountdown(null), 'Time unavailable');
});

test('customer viewer and checkout APIs use the protected contracts and exact checkout body', async () => {
  setCustomerToken();
  const requests: Array<{ url: string; method: string; authorization: string | null; body: string | null }> = [];
  globalThis.fetch = async (input, init = {}) => {
    requests.push({
      url: new URL(String(input)).pathname,
      method: init.method || 'GET',
      authorization: new Headers(init.headers).get('Authorization'),
      body: typeof init.body === 'string' ? init.body : null,
    });
    const url = String(input);
    if (url.includes('/viewer-token')) {
      return response({
        token: 'viewer-token',
        serverUrl: 'wss://live.example.test',
        roomName: 'live-selling-12',
        identity: 'customer-42',
        expiresAt: '2026-12-29T10:00:00',
      });
    }
    if (url.endsWith('/viewers/join') || url.endsWith('/viewers/leave')) {
      return response({ sessionId: 12, viewerCount: url.endsWith('/join') ? 1 : 0 });
    }
    return response({
      reservationId: 30,
      orderId: 31,
      orderNumber: 'LIVE-31',
      paymentId: 32,
      razorpayKeyId: 'key',
      razorpayOrderId: 'razorpay-order',
      razorpayAmount: 5000,
      currency: 'INR',
      unitPrice: 50,
      totalAmount: 50,
      quantity: 1,
      remainingQuantity: 2,
    });
  };

  await getLiveSellingViewerToken(12);
  await joinLiveSellingSession(12);
  await leaveLiveSellingSession(12);
  const checkoutBody = {
    sessionProductId: 90,
    quantity: 1,
    addressId: 5,
    idempotencyKey: 'unique-checkout-key',
  };
  await createLiveSellingCheckout(12, checkoutBody);

  assert.deepEqual(requests.map((request) => request.method), ['POST', 'POST', 'POST', 'POST']);
  assert.deepEqual(requests.map((request) => request.url), [
    '/api/live-selling/sessions/12/viewer-token',
    '/api/live-selling/sessions/12/viewers/join',
    '/api/live-selling/sessions/12/viewers/leave',
    '/api/live-selling/sessions/12/checkout',
  ]);
  assert.ok(requests.every((request) => request.authorization === 'Bearer customer-token'));
  assert.equal(requests[3].body, JSON.stringify(checkoutBody));
});

test('SSE parser forwards named events and structured payloads', async () => {
  setCustomerToken();
  const events: Array<{ event: string; data: unknown }> = [];
  globalThis.fetch = async () => new Response(
    'event: product-pinned\ndata: {"id":90,"sessionId":12}\n\n',
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );

  await assert.rejects(
    consumeLiveSellingSessionEvents(12, (event) => events.push(event), new AbortController().signal),
    /stream closed unexpectedly/,
  );
  assert.deepEqual(events, [{ event: 'product-pinned', data: { id: 90, sessionId: 12 } }]);
});
