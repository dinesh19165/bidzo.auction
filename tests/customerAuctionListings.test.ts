import assert from 'node:assert/strict';
import test from 'node:test';
import { filterCustomerAuctionListings } from '../src/utils/customerAuctionListings';

test('shows only active auctions and the current customer’s ended wins with pending payment', () => {
  const candidates = [
    { id: 1, effectiveStatus: 'RUNNING', backendStatus: 'LIVE' },
    { id: 2, effectiveStatus: 'RUNNING', backendStatus: 'RUNNING', paymentStatus: 'COMPLETED' },
    { id: 3, effectiveStatus: 'SCHEDULED', backendStatus: 'SCHEDULED', isWinner: true, paymentStatus: 'PENDING' },
    { id: 4, effectiveStatus: 'ENDED', backendStatus: 'ENDED', isWinner: true, paymentStatus: 'pending' },
    { id: 5, effectiveStatus: 'ENDED', backendStatus: 'ENDED', isWinner: true, paymentStatus: 'COMPLETED' },
    { id: 6, effectiveStatus: 'ENDED', backendStatus: 'ENDED', isWinner: true, paymentStatus: 'FAILED' },
    { id: 7, effectiveStatus: 'ENDED', backendStatus: 'ENDED', isWinner: true, paymentStatus: 'REFUNDED' },
    { id: 8, effectiveStatus: 'ENDED', backendStatus: 'ENDED', isWinner: true, paymentStatus: 'UNAVAILABLE' },
    { id: 9, effectiveStatus: 'ENDED', backendStatus: 'ENDED', isWinner: false, paymentStatus: 'PENDING' },
    { id: 10, effectiveStatus: 'ENDED', backendStatus: 'ENDED', paymentStatus: 'PENDING' },
    { id: 11, effectiveStatus: 'CANCELLED', backendStatus: 'CANCELLED', isWinner: true, paymentStatus: 'PENDING' },
    { id: 12, effectiveStatus: 'ENDED', backendStatus: 'CANCELED', isWinner: true, paymentStatus: 'PENDING' },
    { id: 13, effectiveStatus: 'ENDED', backendStatus: 'FAILED', isWinner: true, paymentStatus: 'PENDING' },
    { id: 14, effectiveStatus: 'ENDED', backendStatus: 'FAILURE', isWinner: true, paymentStatus: 'PENDING' },
    { id: 15, effectiveStatus: 'RUNNING', backendStatus: 'FAILED' },
    { id: 16, effectiveStatus: 'RUNNING', backendStatus: 'CANCELLED' },
  ];

  assert.deepEqual(
    filterCustomerAuctionListings(candidates).map((item) => item.id),
    [1, 2, 4],
  );
});
