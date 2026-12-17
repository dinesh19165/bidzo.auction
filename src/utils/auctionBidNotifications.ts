export interface AuctionBidNotificationRecord {
  id?: number;
  bidId?: number;
  amount: number | string;
  status?: string | null;
  placedAt?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
  timestamp?: string | null;
  bidderDisplayName?: string | null;
  highestBidder?: boolean | null;
}

export interface AuctionBidNotificationEvent {
  auctionId: number;
  bid: AuctionBidNotificationRecord;
}

const AUCTION_BID_NOTIFICATION_EVENT = 'bidzo:accepted-auction-bid';
const MAX_TRACKED_AUCTIONS = 50;
const MAX_TRACKED_BIDS = 5000;
const observedBidIds = new Map<number, Set<string>>();
const publishedBidIds = new Map<number, Set<string>>();

export function isAcceptedAuctionBid(bid: AuctionBidNotificationRecord): boolean {
  const status = String(bid.status ?? '').trim().toUpperCase();
  return (!status || status === 'ACCEPTED' || status === 'WINNING')
    && amountValue(bid.amount) > 0;
}

function getBidId(bid: AuctionBidNotificationRecord): string | null {
  const id = bid.bidId ?? bid.id;
  return typeof id === 'number' && Number.isFinite(id) ? String(id) : null;
}

function amountValue(value: number | string): number {
  const parsed = Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

function getTimestamp(bid: AuctionBidNotificationRecord): number {
  const value = bid.placedAt ?? bid.createdAt ?? bid.created_at ?? bid.timestamp;
  if (!value) return Number.NaN;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : Number.NaN;
}

function rememberAuction(
  map: Map<number, Set<string>>,
  auctionId: number,
  ids: Set<string>,
): void {
  map.delete(auctionId);
  map.set(auctionId, ids);
  while (map.size > MAX_TRACKED_AUCTIONS) {
    const oldestAuctionId = map.keys().next().value;
    if (oldestAuctionId === undefined) break;
    map.delete(oldestAuctionId);
  }
}

function addTrackedId(ids: Set<string>, id: string): void {
  ids.add(id);
  while (ids.size > MAX_TRACKED_BIDS) {
    const oldestId = ids.values().next().value;
    if (oldestId === undefined) break;
    ids.delete(oldestId);
  }
}

function publish(auctionId: number, bid: AuctionBidNotificationRecord): void {
  if (typeof window === 'undefined' || !Number.isSafeInteger(auctionId) || auctionId <= 0 || !isAcceptedAuctionBid(bid)) return;
  const id = getBidId(bid);
  if (!id) return;

  const published = publishedBidIds.get(auctionId) ?? new Set<string>();
  if (published.has(id)) return;
  addTrackedId(published, id);
  rememberAuction(publishedBidIds, auctionId, published);

  const observed = observedBidIds.get(auctionId);
  if (observed) addTrackedId(observed, id);

  window.dispatchEvent(new CustomEvent<AuctionBidNotificationEvent>(AUCTION_BID_NOTIFICATION_EVENT, {
    detail: { auctionId, bid },
  }));
}

export function publishAcceptedAuctionBid(
  auctionId: number,
  bid: AuctionBidNotificationRecord,
): void {
  publish(auctionId, bid);
}

export function observeAcceptedAuctionBids(
  auctionId: number,
  bids: AuctionBidNotificationRecord[],
  reportedHighestBid?: number | string | null,
): void {
  if (!Number.isSafeInteger(auctionId) || auctionId <= 0) return;

  const acceptedBids = bids.filter((bid) => isAcceptedAuctionBid(bid) && getBidId(bid));
  const knownIds = observedBidIds.get(auctionId);
  if (!knownIds) {
    rememberAuction(observedBidIds, auctionId, new Set(acceptedBids.map((bid) => getBidId(bid)!)));
    return;
  }

  const highestAmount = reportedHighestBid === null || reportedHighestBid === undefined
    ? acceptedBids.reduce((highest, bid) => Math.max(highest, amountValue(bid.amount)), Number.NEGATIVE_INFINITY)
    : amountValue(reportedHighestBid);
  const newBids = acceptedBids
    .filter((bid) => !knownIds.has(getBidId(bid)!))
    .sort((left, right) => {
      const leftTimestamp = getTimestamp(left);
      const rightTimestamp = getTimestamp(right);
      if (Number.isFinite(leftTimestamp) && Number.isFinite(rightTimestamp) && leftTimestamp !== rightTimestamp) {
        return leftTimestamp - rightTimestamp;
      }
      return Number(getBidId(left)) - Number(getBidId(right));
    });

  for (const bid of newBids) {
    const id = getBidId(bid);
    if (!id) continue;
    addTrackedId(knownIds, id);
    publish(auctionId, {
      ...bid,
      highestBidder: bid.highestBidder === true
        || String(bid.status ?? '').trim().toUpperCase() === 'WINNING'
        || amountValue(bid.amount) === highestAmount,
    });
  }
  rememberAuction(observedBidIds, auctionId, knownIds);
}

export function subscribeToAuctionBidNotifications(
  auctionId: number,
  listener: (bid: AuctionBidNotificationRecord) => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const handleEvent = (event: Event) => {
    const notification = (event as CustomEvent<AuctionBidNotificationEvent>).detail;
    if (notification?.auctionId === auctionId && isAcceptedAuctionBid(notification.bid)) {
      listener(notification.bid);
    }
  };
  window.addEventListener(AUCTION_BID_NOTIFICATION_EVENT, handleEvent);
  return () => window.removeEventListener(AUCTION_BID_NOTIFICATION_EVENT, handleEvent);
}
