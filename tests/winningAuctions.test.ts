import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterUnpaidWinningAuctions,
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
      { finalPrice: '500', paymentStatus: 'failed' },
    ]),
    {
      totalWinningValue: 39550,
      paymentPendingCount: 2,
      paymentFailedCount: 1,
      paymentCompletedCount: 1,
    },
  );
});

test('leaves total value unavailable for an empty winning list', () => {
  assert.deepEqual(summarizeWinningAuctions([]), {
    totalWinningValue: null,
    paymentPendingCount: 0,
    paymentFailedCount: 0,
    paymentCompletedCount: 0,
  });
});

test('keeps only unpaid winning auctions, including failed payments that can be retried', () => {
  const items = [
    { id: 1, paymentStatus: 'pending' as const },
    { id: 2, paymentStatus: 'failed' as const },
    { id: 3, paymentStatus: 'completed' as const },
    { id: 4, paymentStatus: 'refunded' as const },
    { id: 5, paymentStatus: 'unavailable' as const },
  ];
  assert.deepEqual(filterUnpaidWinningAuctions(items).map((item) => item.id), [1, 2]);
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
