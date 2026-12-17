import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Trophy } from 'lucide-react';
import { getCustomerDisplayName } from '../../utils/customerDisplayName';
import {
  subscribeToAuctionBidNotifications,
  type AuctionBidNotificationRecord,
} from '../../utils/auctionBidNotifications';

const MAX_VISIBLE_NOTIFICATIONS = 3;
const NOTIFICATION_DURATION_MS = 5500;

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
    maximumFractionDigits: 0,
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
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    notificationsRef.current = [];
    seenIdsRef.current.clear();
    for (const timeoutId of timeoutIdsRef.current.values()) window.clearTimeout(timeoutId);
    timeoutIdsRef.current.clear();
    setNotifications([]);

    const unsubscribe = subscribeToAuctionBidNotifications(auctionId, (bid) => {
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
        isHighest: bid.highestBidder === true || String(bid.status ?? '').trim().toUpperCase() === 'WINNING',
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
    };
  }, [auctionId]);

  if (notifications.length === 0) return null;

  return (
    <div
      aria-label="Recent accepted bids"
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none absolute bottom-3 left-3 z-20 flex w-[min(76%,24rem)] flex-col gap-1.5 sm:bottom-4 sm:left-4 sm:w-[min(88%,24rem)]"
    >
      <AnimatePresence initial={false}>
        {notifications.map((notification) => (
          <motion.div
            key={notification.id}
            layout={!reduceMotion}
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97, backgroundColor: 'rgba(249, 115, 22, 0.6)' }}
            animate={{ opacity: 1, y: 0, scale: 1, backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={reduceMotion ? { duration: 0.12 } : { duration: 0.32, ease: 'easeOut' }}
            className="flex min-w-0 items-center gap-2 rounded-lg border border-white/15 px-2.5 py-2 text-white shadow-lg shadow-black/20 backdrop-blur-md"
          >
            <motion.span
              aria-hidden="true"
              initial={reduceMotion ? false : { y: 3, opacity: 0.6 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: reduceMotion ? 0.12 : 0.3 }}
              className="shrink-0 text-orange-300"
            >
              <ArrowUpRight className="h-4 w-4" />
            </motion.span>
            <span className="min-w-0 flex-1 truncate text-xs font-medium sm:text-sm">{notification.bidder}</span>
            <span className="shrink-0 text-xs font-bold tabular-nums sm:text-sm">{notification.amount}</span>
            {notification.isHighest ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-1.5 py-1 text-[10px] font-semibold text-amber-200">
                <Trophy aria-hidden="true" className="h-3 w-3" />
                <span className="hidden sm:inline">Highest</span>
              </span>
            ) : null}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
