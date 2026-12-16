import assert from 'node:assert/strict';
import test from 'node:test';
import { getAuctionPaymentState } from '../src/api/orderApi';

const originalFetch = globalThis.fetch;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function mockAuctionPaymentApi(orderStatus: string, payments: Array<{ status: string }>) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null },
  });

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    let data: unknown;

    if (url.pathname === '/api/orders/my') {
      data = [{
        id: 7,
        auctionId: 26,
        orderStatus,
        orderDate: '2026-01-01',
        orderNumber: 'ORDER-7',
        totalAmount: 365,
        customerId: 1,
      }];
    } else if (url.pathname === '/api/auctions/26') {
      data = {
        id: 26,
        title: 'Test auction',
        description: '',
        startAt: '2025-01-01T00:00:00Z',
        endAt: '2025-01-02T00:00:00Z',
        startingPrice: '100',
        status: 'ENDED',
        productId: 5,
      };
    } else if (url.pathname === '/api/orders/7/payments') {
      data = payments;
    } else {
      throw new Error(`Unexpected API request: ${url.pathname}`);
    }

    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

function restoreGlobals() {
  globalThis.fetch = originalFetch;
  if (originalStorage) {
    Object.defineProperty(globalThis, 'localStorage', originalStorage);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
}

test('does not treat a confirmed order as paid without a successful payment record', async () => {
  mockAuctionPaymentApi('CONFIRMED', []);

  try {
    const state = await getAuctionPaymentState(26);
    assert.equal(state.orderConfirmed, true);
    assert.equal(state.paid, false);
    assert.equal(state.canPay, true);
  } finally {
    restoreGlobals();
  }
});

test('treats a successful payment record as paid even when the order is pending', async () => {
  mockAuctionPaymentApi('PENDING', [{ status: 'COMPLETED' }]);

  try {
    const state = await getAuctionPaymentState(26);
    assert.equal(state.orderConfirmed, false);
    assert.equal(state.paid, true);
    assert.equal(state.canPay, false);
  } finally {
    restoreGlobals();
  }
});

test('keeps a failed payment in the ended, unpaid state', async () => {
  mockAuctionPaymentApi('PENDING', [{ status: 'FAILED' }]);

  try {
    const state = await getAuctionPaymentState(26);
    assert.equal(state.paymentStatus, 'failed');
    assert.equal(state.paid, false);
    assert.equal(state.canPay, true);
  } finally {
    restoreGlobals();
  }
});
