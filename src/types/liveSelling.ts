export type LiveSellingSessionStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'STARTING'
  | 'LIVE'
  | 'ENDING'
  | 'ENDED'
  | 'CANCELLED'
  | 'FAILED';

export interface LiveSellingSession {
  id: number;
  vendorId: number;
  title: string;
  description?: string | null;
  status: LiveSellingSessionStatus;
  scheduledStartAt?: string | null;
  startedAt?: string | null;
  scheduledEndAt?: string | null;
  effectiveEndAt?: string | null;
  hardEndAt?: string | null;
  endedAt?: string | null;
  extensionCount?: number | null;
  viewerCount?: number | null;
  pinnedSessionProductId?: number | null;
  roomName?: string | null;
}

export interface LiveSellingSessionRequest {
  title: string;
  description?: string | null;
  scheduledStartAt?: string | null;
}

export interface LiveSellingSessionProduct {
  id: number;
  sessionId: number;
  productId: number;
  productVariantId: number;
  livePrice: number | string;
  displayOrder?: number | null;
  pinned?: boolean | null;
  active?: boolean | null;
  initialAvailableQuantity?: number | null;
  reservedQuantity?: number | null;
  soldQuantity?: number | null;
  remainingQuantity?: number | null;
}

export interface LiveSellingHostToken {
  serverUrl: string;
  roomName: string;
  token: string;
  identity: string;
  expiresAt: string;
}

export type LiveSellingViewerToken = LiveSellingHostToken;

export interface LiveSellingCheckoutRequest {
  sessionProductId: number;
  quantity: number;
  addressId: number;
  idempotencyKey: string;
}

export interface LiveSellingCheckoutResponse {
  reservationId: number;
  orderId: number;
  orderNumber: string;
  paymentId: number | null;
  razorpayKeyId: string | null;
  razorpayOrderId: string | null;
  razorpayAmount: number | null;
  currency: string;
  unitPrice: number | string;
  totalAmount: number | string;
  quantity: number;
  remainingQuantity: number;
}

export interface LiveSellingChatMessage {
  id: number;
  sessionId: number;
  senderUserId: number;
  senderName: string;
  messageText: string;
  sentAt: string;
}

export interface LiveSellingViewerCount {
  sessionId: number;
  viewerCount: number;
}

export interface LiveSellingRealtimeEvent {
  event: string;
  data: unknown;
}

export interface LiveSellingSessionProductRequest {
  productId: number;
  productVariantId: number;
  livePrice: number;
  displayOrder?: number;
}

export interface VendorLiveSellingProductVariant {
  productId: number;
  productName: string;
  productImage?: string | null;
  sellingType: string;
  productStatus: string;
  productVariantId: number;
  sku?: string | null;
  variantName?: string | null;
  regularPrice: number | string | null;
  availableStock: number;
}

export interface SelectedLiveSellingVariant {
  variant: VendorLiveSellingProductVariant;
  livePrice: string;
}
