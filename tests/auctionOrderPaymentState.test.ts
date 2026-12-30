import assert from 'node:assert/strict';
import test from 'node:test';
import { findExistingAuctionOrder, getPaymentStatusFromRecords } from '../src/api/orderApi';
import type { OrderResponseDto } from '../src/types';

function order(id: number, auctionId: number): OrderResponseDto {
  const auctionOrder: OrderResponseDto & { auctionId: number } = {
    id,
    auctionId,
    orderDate: '',
    orderNumber: `order-${id}`,
    orderStatus: 'PENDING',
    totalAmount: 100,
    customerId: 1,
  };
  return auctionOrder;
}

test('resolves pending, successful, failed, and refunded backend payment records', () => {
  assert.equal(getPaymentStatusFromRecords([]), 'pending');
  assert.equal(getPaymentStatusFromRecords([{ status: 'FAILED' }]), 'failed');
  assert.equal(getPaymentStatusFromRecords([{ status: 'COMPLETED' }]), 'completed');
  assert.equal(getPaymentStatusFromRecords([{ status: 'REFUNDED' }]), 'refunded');
});

test('reuses the known matching auction order rather than selecting another duplicate', () => {
  const firstOrder = order(11, 7);
  const knownOrder = order(12, 7);

  assert.equal(findExistingAuctionOrder([firstOrder, knownOrder], 7, null, knownOrder.id), knownOrder);
  assert.equal(findExistingAuctionOrder([firstOrder, knownOrder], 7), firstOrder);
  assert.equal(findExistingAuctionOrder([firstOrder, knownOrder], 8), null);
});
