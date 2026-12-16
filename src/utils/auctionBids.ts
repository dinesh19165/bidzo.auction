import type { BidResponse } from '../api/bidApi';

export function getBidTimestamp(bid: BidResponse): string | null {
  const candidates = [bid.createdAt, bid.created_at, bid.placedAt, bid.timestamp];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    if (Number.isFinite(Date.parse(candidate))) return candidate;
  }
  return null;
}

export function sortBidsNewestFirst(bids: readonly BidResponse[]): BidResponse[] {
  return [...bids].sort((a, b) => {
    const timestampA = getBidTimestamp(a);
    const timestampB = getBidTimestamp(b);
    if (timestampA && timestampB) {
      return Date.parse(timestampB) - Date.parse(timestampA) || b.id - a.id;
    }
    if (timestampA) return -1;
    if (timestampB) return 1;
    return b.id - a.id;
  });
}

export function getAcceptedAuctionBids(bids: readonly BidResponse[]): BidResponse[] {
  return sortBidsNewestFirst(bids.filter((bid) => {
    const status = String(bid.status || '').toUpperCase();
    return status === 'ACCEPTED' || status === 'WINNING';
  }));
}
