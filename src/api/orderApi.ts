import { fetchJson } from './apiClient';
import type { ApiResponse, OrderRequestDto, OrderResponseDto } from '../types';
import { getPaymentsForOrder } from './paymentApi';
import { getAuctionById, type AuctionResponse } from './auctionApi';

export interface AuctionPaymentState {
  paid: boolean;
  paymentStatus: 'completed' | 'pending' | 'failed' | 'refunded';
  orderConfirmed: boolean;
  hasOrder: boolean;
  canPay: boolean;
  orderId: number | null;
  order: OrderResponseDto | null;
}

export type OrderPaymentStatus = AuctionPaymentState['paymentStatus'] | 'unavailable';

export function isPaidStatus(value: unknown): boolean {
  return ['PAID', 'COMPLETED', 'SUCCESS', 'PAYMENT_COMPLETED'].includes(String(value ?? '').trim().toUpperCase());
}

export function getPaymentStatusFromRecords(payments: Array<{ status: unknown }>): AuctionPaymentState['paymentStatus'] {
  const statuses = payments.map((payment) => String(payment.status ?? '').trim().toUpperCase());
  if (statuses.includes('REFUNDED')) return 'refunded';
  if (statuses.some(isPaidStatus)) return 'completed';
  if (statuses.some((status) => ['FAILED', 'FAILURE', 'DECLINED', 'CANCELLED', 'CANCELED'].includes(status))) return 'failed';
  return 'pending';
}

export function isConfirmedOrderStatus(value: unknown): boolean {
  return ['CONFIRMED', 'PAID', 'COMPLETED', 'SUCCESS', 'PAYMENT_COMPLETED'].includes(String(value ?? '').trim().toUpperCase());
}

function orderBelongsToAuction(order: OrderResponseDto, auctionId: number, productId?: number | null): boolean {
  const candidate = order as OrderResponseDto & { auctionId?: number | string | null; productId?: number | string | null };
  if (candidate.auctionId != null) return String(candidate.auctionId) === String(auctionId);
  if (productId == null) return false;
  if (String(candidate.productId ?? '') === String(productId)) return true;
  return Boolean(order.items?.some((item) => String(item.productId ?? '') === String(productId)));
}

export function findExistingAuctionOrder(
  orders: OrderResponseDto[],
  auctionId: number,
  productId?: number | null,
  knownOrderId?: number | null,
): OrderResponseDto | null {
  const knownOrder = knownOrderId == null
    ? undefined
    : orders.find((order) => order.id === knownOrderId && orderBelongsToAuction(order, auctionId, productId));
  return knownOrder ?? orders.find((order) => orderBelongsToAuction(order, auctionId, productId)) ?? null;
}

export async function getOrderPaymentStatus(orderId: number): Promise<AuctionPaymentState['paymentStatus']> {
  return getPaymentStatusFromRecords(await getPaymentsForOrder(orderId));
}

export async function getAuctionPaymentState(auctionId: number, knownOrderId?: number | null): Promise<AuctionPaymentState> {
  const [orders, auction] = await Promise.all([getOrders(), getAuctionById(auctionId)]);
  return resolveAuctionPaymentState(auctionId, auction.productId ?? null, orders, knownOrderId);
}

export async function getAuctionPaymentStates(
  auctions: Array<Pick<AuctionResponse, 'id' | 'productId'>>,
): Promise<Map<number, AuctionPaymentState | null>> {
  const orders = await getOrders();
  const states = await Promise.all(auctions.map(async (auction) => {
    try {
      return [
        auction.id,
        await resolveAuctionPaymentState(auction.id, auction.productId ?? null, orders),
      ] as const;
    } catch (error) {
      console.warn(`Could not load payment state for auction ${auction.id}`, error);
      return [auction.id, null] as const;
    }
  }));
  return new Map(states);
}

async function resolveAuctionPaymentState(
  auctionId: number,
  productId: number | null,
  orders: OrderResponseDto[],
  knownOrderId?: number | null,
): Promise<AuctionPaymentState> {
  const matchingOrder = findExistingAuctionOrder(orders, auctionId, productId, knownOrderId);
  if (!matchingOrder) return { paid: false, paymentStatus: 'pending', orderConfirmed: false, hasOrder: false, canPay: true, orderId: null, order: null };
  const orderConfirmed = isConfirmedOrderStatus(matchingOrder.orderStatus);
  const paymentStatus = await getOrderPaymentStatus(matchingOrder.id);
  const paymentCompleted = paymentStatus === 'completed';
  return { paid: paymentCompleted, paymentStatus, orderConfirmed, hasOrder: true, canPay: !paymentCompleted, orderId: matchingOrder.id, order: matchingOrder };
}

export async function getOrders(): Promise<OrderResponseDto[]> {
  const response = await fetchJson<ApiResponse<OrderResponseDto[]>>('/api/orders/my', {
    method: 'GET',
  });
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to load orders');
  }
  return response.data;
}

export async function getOrderById(orderId: number): Promise<OrderResponseDto> {
  const response = await fetchJson<ApiResponse<OrderResponseDto>>(`/api/orders/${orderId}`, {
    method: 'GET',
  });
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to load order details');
  }
  return response.data;
}

export async function cancelOrder(orderId: number): Promise<OrderResponseDto | null> {
  const response = await fetchJson<ApiResponse<OrderResponseDto>>(`/api/orders/${orderId}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status: 'CANCELLED' }),
  });
  return response?.data ?? null;
}

export async function createOrder(request: OrderRequestDto): Promise<OrderResponseDto> {
  const response = await fetchJson<ApiResponse<OrderResponseDto>>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(request),
  });
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to create order');
  }
  return response.data;
}

export async function createAuctionOrder(auctionId: number, addressId: number): Promise<OrderResponseDto> {
  const response = await fetchJson<ApiResponse<OrderResponseDto>>(`/api/auctions/${auctionId}/order`, {
    method: 'POST',
    body: JSON.stringify({ addressId }),
  });
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to create auction order');
  }
  return response.data;
}
