import type { VendorProductApiResponse } from '../api/vendorProductApi';
import type {
  LiveSellingSession,
  LiveSellingSessionStatus,
  SelectedLiveSellingVariant,
  VendorLiveSellingProductVariant,
} from '../types/liveSelling';

export function isEligibleLiveSellingProduct(product: VendorProductApiResponse): boolean {
  const sellingType = String(product.sellingType ?? '').trim().toUpperCase();
  const status = String(product.status ?? '').trim().toUpperCase();
  return sellingType === 'DIRECT_BUY'
    && status === 'PUBLISHED';
}

export function countSessionsByStatus(sessions: LiveSellingSession[], status: LiveSellingSessionStatus): number {
  return sessions.filter((session) => session.status === status).length;
}

export function validateLiveSellingPrice(value: string, regularPrice?: number | string | null): string | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'Live price must be greater than zero.';
  }
  if (regularPrice !== undefined) {
    const regular = Number(regularPrice);
    if (!Number.isFinite(regular) || regular <= 0) {
      return 'Regular price is unavailable for this variant.';
    }
    if (amount > regular) {
      return 'Live price cannot exceed the regular price.';
    }
  }
  return null;
}

export function getLiveSellingDiscount(
  livePrice: number | string,
  regularPrice: number | string | null
): { amount: number; percentage: number } {
  const live = Number(livePrice);
  const regular = Number(regularPrice);
  if (!Number.isFinite(live) || !Number.isFinite(regular) || regular <= 0 || live >= regular) {
    return { amount: 0, percentage: 0 };
  }
  const amount = regular - live;
  return { amount, percentage: (amount / regular) * 100 };
}

export function formatLiveSellingCurrency(value: number | string | null): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function toggleSelectedLiveSellingVariant(
  selected: SelectedLiveSellingVariant[],
  variant: VendorLiveSellingProductVariant
): SelectedLiveSellingVariant[] {
  if (selected.some((item) => item.variant.productVariantId === variant.productVariantId)) {
    return selected.filter((item) => item.variant.productVariantId !== variant.productVariantId);
  }
  return [...selected, { variant, livePrice: String(variant.regularPrice ?? '') }];
}
