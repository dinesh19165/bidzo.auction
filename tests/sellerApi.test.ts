import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getPublicSellerById } from '../src/api/sellerApi';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('public seller profiles map available owner, store, image, and contact fields', async () => {
  let requestUrl = '';
  globalThis.fetch = async (input) => {
    requestUrl = String(input);
    return new Response(JSON.stringify({
      success: true,
      data: {
        id: 42,
        company_name: 'Craft House',
        user: { fullName: 'Asha Rao', avatar_url: '/uploads/asha.jpg' },
        location: 'Pune',
        phone_number: '1234567890',
        verified: true,
        productCount: 3,
        products: [],
      },
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const seller = await getPublicSellerById(42);

  assert.match(requestUrl, /\/api\/public\/sellers\/42$/);
  assert.equal(seller.name, 'Asha Rao');
  assert.equal(seller.companyName, 'Craft House');
  assert.equal(seller.storeName, 'Craft House');
  assert.equal(seller.profileImageUrl, '/uploads/asha.jpg');
  assert.equal(seller.phoneNumber, '1234567890');
  assert.equal(seller.verified, true);
});
