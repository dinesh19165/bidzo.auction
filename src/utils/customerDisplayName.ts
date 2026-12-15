export interface CustomerNameSource {
  displayName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

export interface BidNameRecord {
  id?: number;
  bidId?: number;
  bidderDisplayName?: string | null;
}

function isSafeCustomerName(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  const phoneLikeValue = /^[+\d\s().*-]+$/.test(value) && digits.length >= 4;
  return !value.includes('@')
    && !/^\d+$/.test(value)
    && !/^(?:winner|user|customer|bidder)(?:[\s_-]*id)?[\s:#_-]*\d+$/i.test(value)
    && !phoneLikeValue
    && digits.length < 7;
}

export function getCustomerDisplayName(...sources: CustomerNameSource[]): string {
  for (const source of sources) {
    const firstName = source.firstName?.trim() || '';
    const lastName = source.lastName?.trim() || '';
    const fullName = [firstName, lastName].filter(Boolean).join(' ');
    const candidate = (fullName || source.displayName || '').trim().replace(/\s+/g, ' ');

    if (candidate && isSafeCustomerName(candidate)) {
      return candidate;
    }
  }

  return 'Customer';
}

export function getWinningBidDisplayName(
  winningBidId: number,
  bids: BidNameRecord[],
  ...fallbackNames: CustomerNameSource[]
): string {
  const winningBid = bids.find((bid) => String(bid.bidId ?? bid.id) === String(winningBidId));
  return getCustomerDisplayName(
    { displayName: winningBid?.bidderDisplayName },
    ...fallbackNames,
  );
}

export function isVerifiedAuctionWinner(
  auctionStatus: string,
  authReady: boolean,
  auctionId: number,
  user: { id: string; type?: string; role?: string } | null,
  winner: { auctionId: number; winnerId: number } | null,
): boolean {
  const isCustomer = user?.type?.toUpperCase() === 'CUSTOMER'
    || user?.role?.toUpperCase() === 'CUSTOMER';

  return auctionStatus.toUpperCase() === 'ENDED'
    && authReady
    && isCustomer
    && Boolean(user && winner && winner.auctionId === auctionId)
    && String(user?.id) === String(winner?.winnerId);
}
