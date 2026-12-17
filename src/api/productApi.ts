import { API_BASE_URL, fetchJson } from './apiClient';
import type { ApiResponse } from '../types';

export interface ProductApiImageResponse {
  id: number;
  url: string;
  altText?: string | null;
  productId?: number | null;
  isPrimary?: boolean;
}

export interface CreateProductImageRequest {
  url: string;
  altText?: string | null;
}

export interface ProductSpecificationResponse {
  name: string;
  value: string;
}

export interface ProductApiResponse {
  id: number;
  name: string;
  description: string;
  price: string | number;
  sku: string;
  status?: string;
  seller?: string | null;
  location?: string | null;
  condition?: string | null;
  brandId?: number | null;
  categoryId?: number | null;
  categoryName?: string | null;
  category?: { id?: number | string | null; name?: string | null } | null;
  availableQuantity?: number | null;
  quantity?: number | null;
  stock?: number | null;
  offerPrice?: number | string | null;
  discountedPrice?: number | string | null;
  originalPrice?: number | string | null;
  discountType?: string | null;
  discountValue?: number | string | null;
  offerEndsAt?: string | null;
  offerActive?: boolean | null;
  sellingType?: string | null;
  vendorId?: number | null;
  image?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
  videoPublicId?: string | null;
  images?: Array<{ url?: string | null; imageUrl?: string | null; isPrimary?: boolean }> | string[] | null;
  specifications?: ProductSpecificationResponse[];
  qna?: Array<{ question: string; answer: string }>;
}

export interface ProductListItem {
  id: number;
  title: string;
  description: string;
  price: string;
  category: string;
  condition: string;
  seller: string;
  rating?: number;
  verified?: boolean;
  image: string;
  location?: string;
  badge?: string;
  reviews?: number;
  sku: string;
  brandId?: number | null;
  categoryId?: number | null;
  categoryName?: string;
  categoryObject?: { id?: number | string | null; name?: string | null } | null;
  availableQuantity?: number | null;
  sellingType?: string;
  vendorId?: number | null;
  isAuction: boolean;
  isDirectBuy: boolean;
  gallery?: string[];
  videoUrl?: string | null;
  videoPublicId?: string | null;
  stock?: number;
  specifications?: Array<{ label: string; value: string }>;
  qna?: Array<{ question: string; answer: string }>;
  auctionId?: number;
  route?: string;
  actionLabel?: string;
  currentBid?: string;
  endsIn?: string;
  offerPrice?: string;
  originalPrice?: string;
  discountType?: string;
  discountValue?: string;
  offerEndsAt?: string | null;
  offerActive?: boolean;
}

export interface BuyNowOrderRequest {
  quantity: number;
  orderAmount?: number;
  addressId: number;
  walletAmountToUse?: number;
  redeemLoyaltyPoints?: number;
  offerId?: number | string;
  couponCode?: string;
}

export interface BuyNowOrderResponse {
  id: number;
  orderId?: number;
  subtotal?: number;
  totalAmount: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscount?: number;
  offerId?: number | string;
  offerDiscount?: number;
  couponCode?: string;
  walletAmount?: number;
  finalPayable?: number;
  remainingAmount?: number;
  razorpayAmount?: number;
  razorpayOrderId?: string;
  paymentRequired?: boolean;
  deliveryAddress?: string;
}

const DEFAULT_PRODUCT_IMAGE = '/logo.png';

function formatPrice(value: string | number): string {
  const raw = typeof value === 'string' ? value : String(value);
  const amount = Number(raw);
  if (Number.isFinite(amount)) {
    return amount.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  }
  return raw;
}

function normalizeSellingType(value?: string | null): 'AUCTION' | 'DIRECT_BUY' | 'UNKNOWN' {
  const normalized = (value || '').trim().toUpperCase();
  if (normalized === 'AUCTION') return 'AUCTION';
  if (normalized === 'DIRECT_BUY') return 'DIRECT_BUY';
  return 'UNKNOWN';
}

export function resolveProductImageUrl(value?: string | null): string {
  if (!value) return DEFAULT_PRODUCT_IMAGE;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/')) return `${API_BASE_URL}${value}`;
  return `${API_BASE_URL}/${value.replace(/^\/+/, '')}`;
}

function findPrimaryProductImage(response: ProductApiResponse): string {
  const directImage = response.imageUrl || response.image || null;
  if (Array.isArray(response.images)) {
    const firstImage = response.images.find((image) => typeof image !== 'string' && image?.isPrimary) || response.images[0];
    if (typeof firstImage === 'string') {
      return resolveProductImageUrl(firstImage);
    }
    if (firstImage && (firstImage.url || firstImage.imageUrl)) {
      return resolveProductImageUrl(firstImage.url || firstImage.imageUrl || null);
    }
  }
  return resolveProductImageUrl(directImage);
}

function mapProductSpecifications(specs?: ProductSpecificationResponse[] | null): Array<{ label: string; value: string }> {
  if (!Array.isArray(specs)) {
    return [];
  }

  return specs
    .filter((spec): spec is ProductSpecificationResponse => Boolean(spec && typeof spec === 'object' && typeof spec.name === 'string' && typeof spec.value === 'string'))
    .map((spec) => ({
      label: spec.name.trim(),
      value: spec.value.trim(),
    }))
    .filter((spec) => Boolean(spec.label) && Boolean(spec.value));
}

function mapProduct(response: ProductApiResponse, imageOverride?: string): ProductListItem {
  const categoryId = response.categoryId ?? (response.category?.id == null ? null : Number(response.category.id));
  const categoryName = response.categoryName || response.category?.name || undefined;
  const price = formatPrice(response.price);
  const status = response.status || 'ACTIVE';
  const sellingType = normalizeSellingType(response.sellingType);
  const isAuction = sellingType === 'AUCTION';
  const isDirectBuy = sellingType === 'DIRECT_BUY';
  const badge = isAuction ? 'Live Auction' : isDirectBuy ? 'Buy Now' : undefined;

  return {
    id: response.id,
    title: response.name,
    description: response.description || '',
    price,
    category: categoryName || (categoryId != null ? String(categoryId) : ''),
    condition: response.condition ?? '',
    seller: response.seller ?? '',
    vendorId: response.vendorId ?? null,
    rating: undefined,
    verified: undefined,
    image: imageOverride || findPrimaryProductImage(response),
    videoUrl: response.videoUrl || null,
    videoPublicId: response.videoPublicId || null,
    location: response.location ?? '',
    badge,
    reviews: undefined,
    sku: response.sku,
    brandId: response.brandId,
    categoryId,
    categoryName,
    categoryObject: response.category ?? (categoryId == null && !categoryName ? null : { id: categoryId, name: categoryName }),
    availableQuantity: response.availableQuantity ?? response.quantity ?? response.stock ?? null,
    offerPrice: response.offerPrice == null ? (response.discountedPrice == null ? undefined : formatPrice(response.discountedPrice)) : formatPrice(response.offerPrice),
    originalPrice: response.originalPrice == null ? undefined : formatPrice(response.originalPrice),
    discountType: response.discountType || undefined,
    discountValue: response.discountValue == null ? undefined : String(response.discountValue),
    offerEndsAt: response.offerEndsAt || null,
    offerActive: response.offerActive ?? undefined,
    sellingType: sellingType === 'UNKNOWN' ? undefined : sellingType,
    isAuction,
    isDirectBuy,
    specifications: mapProductSpecifications(response.specifications),
    qna: Array.isArray(response.qna)
      ? response.qna.filter((item): item is { question: string; answer: string } => Boolean(
        item
        && typeof item.question === 'string'
        && typeof item.answer === 'string'
        && item.question.trim()
        && item.answer.trim()
      ))
      : [],
  };
}

export async function createProductImage(productId: number, payload: CreateProductImageRequest): Promise<ProductApiImageResponse> {
  const response = await fetchJson<ApiResponse<ProductApiImageResponse>>(`/api/products/${productId}/images`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }, true);

  if (!response?.data) {
    throw new Error(response?.message || 'Failed to save product image');
  }

  return response.data;
}

export async function getProductImages(productId: number): Promise<ProductApiImageResponse[]> {
  const response = await fetchJson<ApiResponse<ProductApiImageResponse[]>>(`/api/products/${productId}/images`, {
    method: 'GET',
  }, false);
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to load product images');
  }
  return response.data;
}

export async function getProducts(): Promise<ProductListItem[]> {
  const response = await fetchJson<ApiResponse<ProductApiResponse[]>>('/api/products', {
    method: 'GET',
  }, false);
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to load products');
  }

  const products = await Promise.all(response.data.map(async (product) => {
    try {
      const productImages = await getProductImages(product.id);
      const primary = productImages.find((image) => (image as ProductApiImageResponse & { isPrimary?: boolean }).isPrimary) || productImages[0];
      const primaryImage = primary?.url ? resolveProductImageUrl(primary.url) : undefined;
      return mapProduct(product, primaryImage);
    } catch {
      return mapProduct(product);
    }
  }));

  return products;
}

export async function getProductById(id: number): Promise<ProductListItem> {
  const response = await fetchJson<ApiResponse<ProductApiResponse>>(`/api/products/${id}`, {
    method: 'GET',
  }, false);
  if (!response?.data) {
    throw new Error(response?.message || 'Failed to load product');
  }

  try {
    const images = await getProductImages(id);
    const primary = images.find((image) => (image as ProductApiImageResponse & { isPrimary?: boolean }).isPrimary) || images[0];
    const primaryImage = primary?.url ? resolveProductImageUrl(primary.url) : undefined;
    const mapped = mapProduct(response.data, primaryImage);
    mapped.gallery = images.length > 0 ? images.map((image) => resolveProductImageUrl(image.url)) : [mapped.image];
    return mapped;
  } catch {
    const mapped = mapProduct(response.data);
    mapped.gallery = [mapped.image];
    return mapped;
  }
}

export async function createBuyNowOrder(productId: number, addressId: number, walletAmountToUse?: number, redeemLoyaltyPoints?: number, offerId?: number | string, couponCode?: string, orderAmount?: number, quantity = 1): Promise<BuyNowOrderResponse> {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Enter a valid purchase quantity.');
  const body: BuyNowOrderRequest = {
    quantity,
    addressId,
    ...(redeemLoyaltyPoints !== undefined && redeemLoyaltyPoints > 0 ? { redeemLoyaltyPoints } : {}),
  };
  if (orderAmount !== undefined && Number.isFinite(orderAmount)) body.orderAmount = orderAmount;
  if (walletAmountToUse !== undefined && walletAmountToUse > 0) body.walletAmountToUse = walletAmountToUse;
  if (offerId !== undefined) body.offerId = offerId;
  if (couponCode?.trim()) body.couponCode = couponCode.trim();
  const response = await fetchJson<ApiResponse<BuyNowOrderResponse>>(`/api/products/${productId}/buy-now`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  
  // Handle different response structures
  const orderData = response?.data;
  
  if (!orderData) {
    throw new Error(response?.message || 'Failed to create buy-now order');
  }
  
  // Ensure we have an order ID
  const normalizedOrderId = orderData.id ?? orderData.orderId;
  if (normalizedOrderId === undefined || normalizedOrderId === null) {
    throw new Error('Invalid order response: missing order ID');
  }
  
  // Normalize the response to have an 'id' field
  return {
    ...orderData,
    id: normalizedOrderId,
  };
}
