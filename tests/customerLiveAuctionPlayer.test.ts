import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createViewerRetryCoordinator,
  requestViewerTokenIfActive,
} from '../src/components/live/CustomerLiveAuctionPlayer';
import {
  isViewerTokenEligible,
  shouldRequestViewerToken,
  viewerTokenErrorMessage,
} from '../src/components/live/customerLiveAuctionPlayerState';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('viewer token is not requested before the broadcast is live or while unavailable', () => {
  for (const status of ['NOT_STARTED', 'STARTING', 'STOPPING', 'STOP_FAILED', 'STOPPED', 'FAILED'] as const) {
    assert.equal(isViewerTokenEligible(status), false, `${status} must not be token eligible`);
    assert.equal(shouldRequestViewerToken(status, true, false), false, `${status} must not request a token`);
  }
});

test('live and reconnecting broadcasts request a single token for customers only', () => {
  for (const status of ['LIVE', 'RECONNECTING'] as const) {
    assert.equal(shouldRequestViewerToken(status, true, false), true);
    assert.equal(shouldRequestViewerToken(status, false, false), false);
    assert.equal(shouldRequestViewerToken(status, true, true), false);
  }
});

test('a fresh attempt can request a token and registration failures are explained', () => {
  assert.equal(shouldRequestViewerToken('LIVE', true, false), true);
  assert.match(viewerTokenErrorMessage(403, 'fallback'), /not eligible/i);
  assert.match(viewerTokenErrorMessage(400, 'fallback'), /registration or payment/i);
});

test('retry waits for an in-flight periodic status request then requests a viewer token', async () => {
  const pendingStatus = deferred<{ status: 'LIVE' }>();
  let tokenRequests = 0;
  const retry = createViewerRetryCoordinator(
    () => pendingStatus.promise,
    ({ status }) => status === 'LIVE',
    async () => { tokenRequests += 1; },
    () => undefined,
    () => true
  );

  const retryRequest = retry();
  assert.equal(tokenRequests, 0);
  pendingStatus.resolve({ status: 'LIVE' });
  await retryRequest;

  assert.equal(tokenRequests, 1);
});

test('retry obtains a fresh token after the previous attempt', async () => {
  let tokenRequests = 0;
  const retry = createViewerRetryCoordinator(
    async () => ({ status: 'LIVE' as const }),
    ({ status }) => status === 'LIVE',
    async () => { tokenRequests += 1; },
    () => undefined,
    () => true
  );

  await retry();
  await retry();

  assert.equal(tokenRequests, 2);
});

test('concurrent retries share one status and token request', async () => {
  const pendingStatus = deferred<{ status: 'LIVE' }>();
  let statusRequests = 0;
  let tokenRequests = 0;
  const retry = createViewerRetryCoordinator(
    () => {
      statusRequests += 1;
      return pendingStatus.promise;
    },
    ({ status }) => status === 'LIVE',
    async () => { tokenRequests += 1; },
    () => undefined,
    () => true
  );

  const firstRetry = retry();
  const secondRetry = retry();
  assert.equal(firstRetry, secondRetry);
  pendingStatus.resolve({ status: 'LIVE' });
  await Promise.all([firstRetry, secondRetry]);

  assert.equal(statusRequests, 1);
  assert.equal(tokenRequests, 1);
});

test('stale status responses cannot request a token after auction change or unmount', async () => {
  const pendingStatus = deferred<{ status: 'LIVE' }>();
  let active = true;
  let tokenRequests = 0;
  let statusUpdates = 0;
  const retry = createViewerRetryCoordinator(
    () => pendingStatus.promise,
    ({ status }) => status === 'LIVE',
    async () => { tokenRequests += 1; },
    () => { statusUpdates += 1; },
    () => active
  );

  const retryRequest = retry();
  active = false;
  pendingStatus.resolve({ status: 'LIVE' });
  await retryRequest;

  assert.equal(tokenRequests, 0);
  assert.equal(statusUpdates, 0);
});

test('a stale viewer token cannot create a connection after auction change or unmount', async () => {
  const pendingToken = deferred<{ token: string }>();
  let active = true;
  let connections = 0;
  const tokenRequest = requestViewerTokenIfActive(
    () => pendingToken.promise,
    () => active,
    () => { connections += 1; }
  );

  active = false;
  pendingToken.resolve({ token: 'stale-token' });
  await tokenRequest;

  assert.equal(connections, 0);
});
