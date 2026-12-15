import assert from 'node:assert/strict';
import test from 'node:test';
import {
  firstAvailableImage,
  paginateItems,
  parseWinningAmount,
  summarizeWinningAuctions,
} from '../src/utils/winningAuctions';

test('parses the authoritative winning price for consistent INR formatting', () => {
  assert.equal(parseWinningAmount('₹1,550'), 1550);
  assert.equal(parseWinningAmount('not available'), null);
});

test('summarizes multiple winning auctions and payment states', () => {
  assert.deepEqual(
    summarizeWinningAuctions([
      { finalPrice: '1550', paymentStatus: 'completed' },
      { finalPrice: '35000', paymentStatus: 'pending' },
      { finalPrice: '2500', paymentStatus: 'pending' },
    ]),
    {
      totalWinningValue: 39050,
      paymentPendingCount: 2,
      paymentCompletedCount: 1,
    },
  );
});

test('leaves total value unavailable for an empty winning list', () => {
  assert.deepEqual(summarizeWinningAuctions([]), {
    totalWinningValue: null,
    paymentPendingCount: 0,
    paymentCompletedCount: 0,
  });
});

test('does not present a partial total when an official winning amount is missing', () => {
  const summary = summarizeWinningAuctions([
    { finalPrice: '1550', paymentStatus: 'completed' },
    { finalPrice: '', paymentStatus: 'pending' },
  ]);
  assert.equal(summary.totalWinningValue, null);
});

test('selects the first available image and falls back when all images are missing', () => {
  assert.equal(firstAvailableImage(null, '  ', '/product/image.jpg'), '/product/image.jpg');
  assert.equal(firstAvailableImage(null, undefined, ''), '/logo.png');
});

test('paginates winning auctions without changing order', () => {
  const items = ['one', 'two', 'three', 'four', 'five'];
  assert.deepEqual(paginateItems(items, 2, 2), ['three', 'four']);
});
