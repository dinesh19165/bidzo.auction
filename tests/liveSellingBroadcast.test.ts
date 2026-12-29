import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { resetAuthExpirationHandling } from '../src/api/apiClient';
import {
  consumeLiveSellingSessionEvents,
  extendLiveSellingSession,
  getLiveSellingChat,
  getLiveSellingHostToken,
  getLiveSellingViewerCount,
  pinLiveSellingSessionProduct,
  sendLiveSellingChatMessage,
} from '../src/api/liveSellingApi';

const originalFetch = globalThis.fetch;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
  resetAuthExpirationHandling();
  globalThis.fetch = originalFetch;
  if (originalStorage) {
    Object.defineProperty(globalThis, 'localStorage', originalStorage);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

function installToken() {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => key === 'bidzo_user'
        ? JSON.stringify({ token: 'live-selling-token' })
        : null,
      removeItem: () => undefined,
    },
  });
}

function successResponse(data: unknown, capture: (input: RequestInfo | URL, init?: RequestInit) => void) {
  globalThis.fetch = async (input, init) => {
    capture(input, init);
    return new Response(JSON.stringify({ success: true, data, message: 'OK' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

test('Live Selling host actions use authenticated vendor session endpoints', async () => {
  installToken();
  const requests: Array<{ url: string; method: string | undefined; headers: Headers }> = [];
  successResponse({}, (input, init) => requests.push({
    url: new URL(String(input)).pathname,
    method: init?.method,
    headers: new Headers(init?.headers),
  }));

  await getLiveSellingHostToken(12);
  await extendLiveSellingSession(12);
  await pinLiveSellingSessionProduct(12, 31);

  assert.deepEqual(requests.map(({ url, method }) => [url, method]), [
    ['/api/vendor/live-selling/sessions/12/host-token', 'POST'],
    ['/api/vendor/live-selling/sessions/12/extend', 'POST'],
    ['/api/vendor/live-selling/sessions/12/products/31/pin', 'POST'],
  ]);
  assert.ok(requests.every(({ headers }) => headers.get('Authorization') === 'Bearer live-selling-token'));
});

test('Live Selling chat and viewer APIs match their backend contracts', async () => {
  installToken();
  const requests: Array<{ url: string; method: string | undefined; body?: string }> = [];
  successResponse([], (input, init) => requests.push({
    url: new URL(String(input)).pathname + new URL(String(input)).search,
    method: init?.method,
    body: typeof init?.body === 'string' ? init.body : undefined,
  }));

  await getLiveSellingViewerCount(12);
  await getLiveSellingChat(12, 2, 20);
  await sendLiveSellingChatMessage(12, 'Hello');

  assert.deepEqual(requests.map(({ url, method, body }) => [url, method, body]), [
    ['/api/live-selling/sessions/12/viewers', 'GET', undefined],
    ['/api/live-selling/sessions/12/chat?page=2&size=20', 'GET', undefined],
    ['/api/live-selling/sessions/12/chat', 'POST', JSON.stringify({ messageText: 'Hello' })],
  ]);
});

test('SSE reader sends the existing bearer token and parses named events', async () => {
  installToken();
  let requestUrl = '';
  let requestHeaders = new Headers();
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestHeaders = new Headers(init?.headers);
    return new Response(
      'event: connected\ndata: {"sessionId":12}\n\nevent: chat\ndata: {"id":5,"messageText":"Hi"}\n\n',
      { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
    );
  };

  const events: Array<{ event: string; data: unknown }> = [];
  await assert.rejects(
    consumeLiveSellingSessionEvents(12, (event) => events.push(event), new AbortController().signal),
    /stream closed unexpectedly/
  );

  assert.match(requestUrl, /\/api\/live-selling\/sessions\/12\/stream$/);
  assert.equal(requestHeaders.get('Accept'), 'text/event-stream');
  assert.equal(requestHeaders.get('Authorization'), 'Bearer live-selling-token');
  assert.deepEqual(events, [
    { event: 'connected', data: { sessionId: 12 } },
    { event: 'chat', data: { id: 5, messageText: 'Hi' } },
  ]);
});

