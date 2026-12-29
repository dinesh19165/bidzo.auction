import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { resetAuthExpirationHandling } from '../src/api/apiClient';
import {
  addLiveSellingSessionProduct,
  getVendorProductVariants,
  removeLiveSellingSessionProduct,
  updateLiveSellingSessionProduct,
} from '../src/api/liveSellingApi';
import type { VendorProductApiResponse } from '../src/api/vendorProductApi';
import type { VendorLiveSellingProductVariant } from '../src/types/liveSelling';
import {
  getLiveSellingDiscount,
  formatLiveSellingCurrency,
  isEligibleLiveSellingProduct,
  toggleSelectedLiveSellingVariant,
  validateLiveSellingPrice,
} from '../src/utils/liveSelling';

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

function mockJsonResponse(
  body: unknown,
  capture?: (input: RequestInfo | URL, init?: RequestInit) => void,
  status = 200,
) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => key === 'bidzo_user' ? JSON.stringify({ token: 'test-session-token' }) : null,
      removeItem: () => undefined,
    },
  });
  globalThis.fetch = async (input, init) => {
    capture?.(input, init);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

function product(overrides: Partial<VendorProductApiResponse> = {}): VendorProductApiResponse {
  return {
    id: 1,
    name: 'Test product',
    price: 100,
    sellingType: 'DIRECT_BUY',
    status: 'PUBLISHED',
    quantity: 3,
    ...overrides,
  };
}

test('Live Selling product candidates exclude auctions and non-published products', () => {
  assert.equal(isEligibleLiveSellingProduct(product()), true);
  assert.equal(isEligibleLiveSellingProduct(product({ sellingType: 'AUCTION' })), false);
  assert.equal(isEligibleLiveSellingProduct(product({ status: 'DRAFT' })), false);
  assert.equal(isEligibleLiveSellingProduct(product({ status: 'DISCONTINUED' })), false);
  assert.equal(isEligibleLiveSellingProduct(product({ status: 'OUT_OF_STOCK' })), false);
});

test('Live Selling prices must be positive and no greater than the regular variant price', () => {
  assert.equal(validateLiveSellingPrice('1'), null);
  assert.equal(validateLiveSellingPrice('0'), 'Live price must be greater than zero.');
  assert.equal(validateLiveSellingPrice('-1'), 'Live price must be greater than zero.');
  assert.equal(validateLiveSellingPrice('not-a-price'), 'Live price must be greater than zero.');
  assert.equal(validateLiveSellingPrice('120', 100), 'Live price cannot exceed the regular price.');
  assert.equal(validateLiveSellingPrice('100', 100), null);
  assert.equal(validateLiveSellingPrice('10', null), 'Regular price is unavailable for this variant.');
  assert.deepEqual(getLiveSellingDiscount('75', 100), { amount: 25, percentage: 25 });
  assert.equal(formatLiveSellingCurrency('99.5'), '₹99.50');
});

test('session product API rejects a missing variant ID before making a request', () => {
  assert.throws(
    () => addLiveSellingSessionProduct(1, { productId: 1, productVariantId: 0, livePrice: 10 }),
    /valid product, product variant, and price greater than zero/
  );
});

test('vendor variant API uses the authenticated vendor endpoint and response contract', async () => {
  let request: { input?: RequestInfo | URL; init?: RequestInit } = {};
  const variant: VendorLiveSellingProductVariant = {
    productId: 7,
    productName: 'Phone',
    productImage: 'https://example.test/phone.png',
    sellingType: 'DIRECT_BUY',
    productStatus: 'PUBLISHED',
    productVariantId: 9,
    sku: 'PHONE-BLACK',
    variantName: 'Black',
    regularPrice: 99,
    availableStock: 4,
  };
  mockJsonResponse({ success: true, data: [variant], message: 'OK' }, (input, init) => {
    request = { input, init };
  });

  assert.deepEqual(await getVendorProductVariants(7), [variant]);
  assert.equal(new URL(String(request.input)).pathname, '/api/vendor/products/7/variants');
  assert.equal(request.init?.method, 'GET');
  assert.equal(new Headers(request.init?.headers).get('Authorization'), 'Bearer test-session-token');
});

test('duplicate variant selection toggles the existing variant instead of adding a duplicate', () => {
  const variant: VendorLiveSellingProductVariant = {
    productId: 7,
    productName: 'Phone',
    sellingType: 'DIRECT_BUY',
    productStatus: 'PUBLISHED',
    productVariantId: 9,
    regularPrice: 99,
    availableStock: 4,
  };
  const selected = toggleSelectedLiveSellingVariant([], variant);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].variant.productVariantId, 9);
  assert.equal(toggleSelectedLiveSellingVariant(selected, variant).length, 0);
});

test('session product API uses the backend add, update, and delete contracts', async () => {
  const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  mockJsonResponse(
    { success: true, data: { id: 12, sessionId: 3, productId: 7, productVariantId: 9, livePrice: 80 } },
    (input, init) => requests.push({ input, init }),
  );
  const request = { productId: 7, productVariantId: 9, livePrice: 80, displayOrder: 1 };
  await addLiveSellingSessionProduct(3, request);
  await updateLiveSellingSessionProduct(3, 12, request);
  mockJsonResponse({ success: true, data: null, message: 'Session product removed' }, (input, init) => {
    requests.push({ input, init });
  });
  await removeLiveSellingSessionProduct(3, 12);

  assert.deepEqual(requests.map(({ input, init }) => [
    new URL(String(input)).pathname,
    init?.method,
  ]), [
    ['/api/vendor/live-selling/sessions/3/products', 'POST'],
    ['/api/vendor/live-selling/sessions/3/products/12', 'PUT'],
    ['/api/vendor/live-selling/sessions/3/products/12', 'DELETE'],
  ]);
  assert.deepEqual(JSON.parse(String(requests[0].init?.body)), request);
});

test('vendor variant API surfaces unauthorized responses through the existing API client', async () => {
  mockJsonResponse({ message: 'Unauthorized' }, undefined, 401);
  await assert.rejects(getVendorProductVariants(7), /Unauthorized/);
});
