import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Trophy } from 'lucide-react';
import { getCustomerDisplayName } from '../../utils/customerDisplayName';
import {
  subscribeToAuctionBidNotifications,
  type AuctionBidNotificationEvent,
  type AuctionBidNotificationRecord,
} from '../../utils/auctionBidNotifications';

const MAX_VISIBLE_NOTIFICATIONS = 3;
const NOTIFICATION_DURATION_MS = 6200;

type FloatingBid = {
  id: string;
  bidder: string;
  amount: string;
  isHighest: boolean;
};

function formatBidAmount(value: number | string): string {
  const amount = Number(String(value).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(amount)) return `₹${value}`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

function bidId(bid: AuctionBidNotificationRecord): string | null {
  const id = bid.bidId ?? bid.id;
  return typeof id === 'number' && Number.isFinite(id) ? String(id) : null;
}

export function FloatingBidNotifications({ auctionId }: { auctionId: number }) {
  const [notifications, setNotifications] = useState<FloatingBid[]>([]);
  const notificationsRef = useRef<FloatingBid[]>([]);
  const seenIdsRef = useRef(new Set<string>());
  const timeoutIdsRef = useRef(new Map<string, number>());
  const confirmedHighestBidIdRef = useRef<string | null | undefined>(undefined);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    notificationsRef.current = [];
    seenIdsRef.current.clear();
    confirmedHighestBidIdRef.current = undefined;
    for (const timeoutId of timeoutIdsRef.current.values()) window.clearTimeout(timeoutId);
    timeoutIdsRef.current.clear();
    setNotifications([]);

    const unsubscribe = subscribeToAuctionBidNotifications(auctionId, (notificationEvent: AuctionBidNotificationEvent) => {
      if (notificationEvent.highestBidId !== undefined) {
        confirmedHighestBidIdRef.current = notificationEvent.highestBidId;
        const nextHighestBidId = notificationEvent.highestBidId;
        const updated = notificationsRef.current.map((item) => ({
          ...item,
          isHighest: nextHighestBidId !== null && item.id === nextHighestBidId,
        }));
        notificationsRef.current = updated;
        setNotifications(updated);
      }

      const bid = notificationEvent.bid;
      if (!bid) return;
      const id = bidId(bid);
      if (!id || seenIdsRef.current.has(id)) return;
      seenIdsRef.current.add(id);
      if (seenIdsRef.current.size > 200) {
        const oldestId = seenIdsRef.current.values().next().value;
        if (oldestId !== undefined) seenIdsRef.current.delete(oldestId);
      }

      const notification: FloatingBid = {
        id,
        bidder: getCustomerDisplayName({ displayName: bid.bidderDisplayName }),
        amount: formatBidAmount(bid.amount),
        isHighest: notificationEvent.highestBidId !== undefined
          ? notificationEvent.highestBidId === id
          : confirmedHighestBidIdRef.current !== undefined
            ? confirmedHighestBidIdRef.current === id
            : bid.highestBidder === true || String(bid.status ?? '').trim().toUpperCase() === 'WINNING',
      };
      const next = [...notificationsRef.current, notification].slice(-MAX_VISIBLE_NOTIFICATIONS);
      const visibleIds = new Set(next.map((item) => item.id));
      for (const previous of notificationsRef.current) {
        if (!visibleIds.has(previous.id)) {
          const timeoutId = timeoutIdsRef.current.get(previous.id);
          if (timeoutId !== undefined) window.clearTimeout(timeoutId);
          timeoutIdsRef.current.delete(previous.id);
        }
      }
      notificationsRef.current = next;
      setNotifications(next);

      const timeoutId = window.setTimeout(() => {
        timeoutIdsRef.current.delete(id);
        const remaining = notificationsRef.current.filter((item) => item.id !== id);
        notificationsRef.current = remaining;
        setNotifications(remaining);
      }, NOTIFICATION_DURATION_MS);
      timeoutIdsRef.current.set(id, timeoutId);
    });

    return () => {
      unsubscribe();
      for (const timeoutId of timeoutIdsRef.current.values()) window.clearTimeout(timeoutId);
      timeoutIdsRef.current.clear();
      notificationsRef.current = [];
      seenIdsRef.current.clear();
      confirmedHighestBidIdRef.current = undefined;
    };
  }, [auctionId]);

  return (
    <div
      aria-label="Recent accepted bids"
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none absolute bottom-4 left-4 z-20 flex w-[min(76%,22rem)] flex-col gap-1.5 sm:bottom-5 sm:left-5 sm:w-[min(88%,22rem)]"
    >
      <AnimatePresence initial={false}>
        {notifications.map((notification, index) => (
          <motion.div
            key={notification.id}
            layout={!reduceMotion}
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 0.68 + (0.16 * index), y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={reduceMotion
              ? { duration: 0.12 }
              : { layout: { duration: 1.35, ease: 'easeInOut' }, opacity: { duration: 1.35, ease: 'easeInOut' }, y: { duration: 1.35, ease: 'easeInOut' } }}
            className={`min-w-0 rounded-lg border px-2.5 py-1.5 text-white shadow-lg backdrop-blur-md sm:px-3 sm:py-2 ${
              index === notifications.length - 1
                ? 'border-[#FFC247]/55 bg-[#101C35]/95 shadow-[#FFC247]/10 ring-1 ring-[#FFC247]/25'
                : 'border-white/15 bg-[#101C35]/95 shadow-black/30'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="shrink-0 text-[#FFC247]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 truncate text-xs font-bold text-white sm:text-sm">{notification.bidder}</span>
              <span className="shrink-0 text-base font-extrabold tabular-nums text-[#FFC247] sm:text-lg">{notification.amount}</span>
            </div>
            {notification.isHighest ? (
              <span className="ml-6 mt-1 inline-flex items-center gap-1 rounded-full bg-[#F97316] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white sm:text-[11px]">
                <Trophy aria-hidden="true" className="h-3 w-3" />
                Highest Bid
              </span>
            ) : null}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
