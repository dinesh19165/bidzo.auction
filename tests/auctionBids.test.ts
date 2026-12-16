import assert from 'node:assert/strict';
import test from 'node:test';
import type { BidResponse } from '../src/api/bidApi';
import { getAcceptedAuctionBids, getBidTimestamp } from '../src/utils/auctionBids';

function bid(
  id: number,
  amount: string,
  timestamp: Pick<BidResponse, 'createdAt' | 'created_at' | 'placedAt'>,
  status = 'ACCEPTED'
): BidResponse {
  return {
    id,
    amount,
    placedAt: timestamp.placedAt ?? '',
    createdAt: timestamp.createdAt,
    created_at: timestamp.created_at,
    status,
    auctionId: 1,
    userId: id,
  };
}

test('orders accepted bids by backend creation time and identifies the latest amount', () => {
  const bids = [
    bid(1, '555', { placedAt: '2026-01-01T10:00:00Z' }),
    bid(2, '666', { placedAt: '2026-01-01T10:01:00Z' }),
    bid(3, '1000', { placedAt: '2026-01-01T10:02:00Z' }),
    bid(4, '2000', { placedAt: '2026-01-01T10:03:00Z' }),
    bid(5, '9000', { placedAt: '2026-01-01T10:04:00Z' }, 'REJECTED'),
  ];

  const acceptedBids = getAcceptedAuctionBids(bids);

  assert.deepEqual(acceptedBids.map((item) => item.amount), ['2000', '1000', '666', '555']);
  assert.equal(acceptedBids[0].amount, '2000');
});

test('prefers creation timestamps and safely places missing timestamps last', () => {
  const newest = bid(2, '2000', {
    createdAt: '2026-01-01T10:03:00Z',
    created_at: '2026-01-01T09:00:00Z',
    placedAt: '2026-01-01T08:00:00Z',
  });
  const older = bid(1, '1000', {
    created_at: '2026-01-01T10:02:00Z',
    placedAt: '',
  });
  const missing = bid(3, '500', { placedAt: '' });

  assert.equal(getBidTimestamp(newest), '2026-01-01T10:03:00Z');
  assert.deepEqual(getAcceptedAuctionBids([missing, older, newest]).map((item) => item.id), [2, 1, 3]);
  assert.equal(getBidTimestamp(missing), null);
});
