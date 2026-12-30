export interface CustomerAuctionListingCandidate {
  effectiveStatus: string;
  backendStatus?: string | null;
  isWinner?: boolean;
  paymentStatus?: string | null;
}

const excludedAuctionStatuses = new Set(['CANCELLED', 'CANCELED', 'FAILED', 'FAILURE']);

export function isExcludedCustomerAuctionStatus(backendStatus?: string | null): boolean {
  return excludedAuctionStatuses.has(String(backendStatus ?? '').trim().toUpperCase());
}

export function filterCustomerAuctionListings<T extends CustomerAuctionListingCandidate>(items: T[]): T[] {
  return items.filter((item) => {
    if (isExcludedCustomerAuctionStatus(item.backendStatus)) return false;

    if (item.effectiveStatus === 'RUNNING') return true;

    return item.effectiveStatus === 'ENDED'
      && item.isWinner === true
      && String(item.paymentStatus ?? '').trim().toUpperCase() === 'PENDING';
  });
}
