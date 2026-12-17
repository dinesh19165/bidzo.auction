import { getEffectiveAuctionStatus } from '../api/auctionApi';
import type { AuctionResponse } from '../api/homeApi';

export type HomeAuctionStatus = 'SCHEDULED' | 'RUNNING';

function isUsableAuctionImage(value?: string | null): boolean {
  const normalized = value?.trim().toLowerCase() || '';
  return Boolean(normalized) && !normalized.endsWith('/logo.png') && !normalized.includes('logo.png');
}

export function mergeHomeAuctions(auctions: AuctionResponse[], additionalAuctions: AuctionResponse[]): AuctionResponse[] {
  const merged = new Map<string, AuctionResponse>();
  for (const auction of [...auctions, ...additionalAuctions]) {
    const key = String(auction.id);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, auction);
      continue;
    }

    merged.set(key, {
      ...existing,
      ...auction,
      productName: auction.productName || existing.productName,
      vendorName: auction.vendorName || existing.vendorName,
      seller: auction.seller || existing.seller,
      image: isUsableAuctionImage(auction.image) ? auction.image : existing.image,
      imageUrl: isUsableAuctionImage(auction.imageUrl) ? auction.imageUrl : existing.imageUrl,
    });
  }
  return [...merged.values()];
}

export function getHomeAuctionStatus(auction: AuctionResponse, now = Date.now()): HomeAuctionStatus | null {
  const backendStatus = String(auction.status ?? '').trim().toUpperCase();
  const end = auction.endAt ? new Date(auction.endAt).getTime() : Number.NaN;
  if (!Number.isFinite(end) || end <= now) return null;

  const start = auction.startAt ? new Date(auction.startAt).getTime() : Number.NaN;
  const effectiveStatus = getEffectiveAuctionStatus(auction.status, auction.startAt, auction.endAt);

  if (effectiveStatus === 'RUNNING' && ['RUNNING', 'LIVE', 'OPEN'].includes(backendStatus) && (!Number.isFinite(start) || start <= now)) return 'RUNNING';
  if (effectiveStatus === 'SCHEDULED' && ['SCHEDULED', 'UPCOMING'].includes(backendStatus) && Number.isFinite(start) && start > now) return 'SCHEDULED';
  return null;
}

export function filterHomeAuctions(auctions: AuctionResponse[], status: HomeAuctionStatus, now = Date.now()): AuctionResponse[] {
  return auctions.filter((auction) => getHomeAuctionStatus(auction, now) === status);
}

export function filterEndingSoonHomeAuctions(auctions: AuctionResponse[], now = Date.now()): AuctionResponse[] {
  return filterHomeAuctions(auctions, 'RUNNING', now)
    .sort((left, right) => new Date(left.endAt || '').getTime() - new Date(right.endAt || '').getTime());
}