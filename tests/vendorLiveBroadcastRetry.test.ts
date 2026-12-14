import assert from 'node:assert/strict';
import test from 'node:test';
import { startLiveBroadcast, type InternalLiveBroadcastStatus } from '../src/api/liveBroadcastApi';
import {
  canManageVendorBroadcast,
  canStartBroadcast,
  isHostTokenEligible,
  startBroadcastAndGetHostToken,
} from '../src/components/live/vendorLiveBroadcastState';

const originalFetch = globalThis.fetch;
const originalLocalStorage = globalThis.localStorage;

function installBrowserStorage() {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
    clear: () => undefined,
    key: () => null,
    length: 0,
  };
}

function startedBroadcast(status: InternalLiveBroadcastStatus['status']): InternalLiveBroadcastStatus {
  return {
    auctionId: 25,
    roomName: 'auction-25',
    status,
    roomSid: 'room-sid',
    startedAt: '2026-12-14T00:00:00Z',
    endedAt: null,
  };
}

test('Go Live is available for NOT_STARTED, FAILED, and STOPPED only', () => {
  for (const status of ['NOT_STARTED', 'FAILED', 'STOPPED'] as const) {
    assert.equal(canStartBroadcast(status), true, `${status} must enable Go Live`);
  }
  for (const status of ['STARTING', 'LIVE', 'RECONNECTING', 'STOPPING', 'STOP_FAILED'] as const) {
    assert.equal(canStartBroadcast(status), false, `${status} must not enable Go Live`);
  }
});

test('FAILED and STOPPED retries call the live start endpoint', async (t) => {
  installBrowserStorage();
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocalStorage;
  });

  for (const currentStatus of ['FAILED', 'STOPPED'] as const) {
    assert.equal(canStartBroadcast(currentStatus), true);
    const calls: Array<{ url: string; method: string | undefined }> = [];
    globalThis.fetch = async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      return new Response(JSON.stringify({ success: true, data: startedBroadcast('STARTING') }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    let tokenRequests = 0;
    const { started, token } = await startBroadcastAndGetHostToken(
      () => startLiveBroadcast(25),
      async () => {
        tokenRequests += 1;
        return { token: 'host-token' };
      },
      () => undefined
    );

    assert.equal(started.status, 'STARTING');
    assert.deepEqual(token, { token: 'host-token' });
    assert.equal(tokenRequests, 1);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, 'POST');
    assert.match(calls[0].url, /\/auctions\/25\/live\/start$/);
  }
});

test('FAILED never requests a host token until start resolves successfully', async () => {
  let resolveStart!: (result: InternalLiveBroadcastStatus) => void;
  let tokenRequests = 0;
  const pendingStart = startBroadcastAndGetHostToken(
    () => new Promise<InternalLiveBroadcastStatus>((resolve) => { resolveStart = resolve; }),
    async () => {
      tokenRequests += 1;
      return { token: 'host-token' };
    },
    () => undefined
  );

  assert.equal(tokenRequests, 0);
  resolveStart(startedBroadcast('FAILED'));
  const result = await pendingStart;

  assert.equal(tokenRequests, 0);
  assert.equal(result.token, null);
  assert.equal(isHostTokenEligible('FAILED'), false);
});

test('only authenticated vendor owners may start', () => {
  assert.equal(canManageVendorBroadcast('vendor', null), true);
  assert.equal(canManageVendorBroadcast(null, null), false);
  assert.equal(canManageVendorBroadcast('customer', null), false);
  assert.equal(canManageVendorBroadcast('vendor', 'Auction belongs to another vendor.'), false);
});

