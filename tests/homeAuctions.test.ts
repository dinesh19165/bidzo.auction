import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeHomeAuctions } from '../src/utils/homeAuctions';

test('homepage merges limited home auctions with the full auction list without duplicates', () => {
  const merged = mergeHomeAuctions(
    [
      { id: 1, title: 'Featured auction', status: 'RUNNING', image: '/images/item.jpg' },
      { id: 2, title: 'Second live auction', status: 'RUNNING' },
    ],
    [
      { id: 1, title: 'Canonical auction', status: 'RUNNING', image: '/logo.png', seller: 'Vendor 1' },
      { id: 3, title: 'Third live auction', status: 'RUNNING' },
    ],
  );

  assert.deepEqual(merged.map((auction) => auction.id), [1, 2, 3]);
  assert.equal(merged[0].title, 'Canonical auction');
  assert.equal(merged[0].image, '/images/item.jpg');
  assert.equal(merged[0].seller, 'Vendor 1');
});
