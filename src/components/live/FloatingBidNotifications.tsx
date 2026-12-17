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
      className="pointer-events-none absolute bottom-3 left-3 z-30 flex flex-col gap-2 sm:bottom-5 sm:left-5"
      style={{ width: 'min(460px, calc(100% - 24px))' }}
    >
      <AnimatePresence initial={false}>
        {notifications.map((notification, index) => {
          return (
            <motion.div
              key={notification.id}
              layout={!reduceMotion}
              initial={reduceMotion ? false : { y: 24 }}
              animate={{ y: 0 }}
              exit={reduceMotion ? { y: -4 } : { y: -12 }}
              transition={reduceMotion
                ? { duration: 0.12 }
                : { layout: { duration: 1.35, ease: 'easeInOut' }, y: { duration: 1.35, ease: 'easeInOut' } }}
              className={`relative isolate flex min-h-[56px] min-w-0 items-center rounded-xl border px-3 py-2 shadow-xl sm:min-h-[76px] sm:px-4 sm:py-3 ${
                index === notifications.length - 1 ? 'ring-1 ring-[#FFC247]/30' : ''
              }`}
              style={{ borderColor: '#344563' }}
            >
              <motion.span
                aria-hidden="true"
                className="absolute inset-0 z-0 rounded-[inherit]"
                style={{ backgroundColor: 'rgba(16, 28, 53, 0.98)' }}
                initial={reduceMotion ? false : { opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={reduceMotion ? { opacity: 0.94 } : { opacity: 0.9 }}
                transition={reduceMotion ? { duration: 0.12 } : { duration: 1.35, ease: 'easeInOut' }}
              />
              <div className="relative z-10 flex min-w-0 w-full flex-col justify-center gap-1">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span aria-hidden="true" className="mt-0.5 shrink-0 text-[#D7E3F5]">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                  <span
                    className="floating-bid-notification-name min-w-0 flex-1 whitespace-normal break-words text-[13px] font-bold leading-snug sm:text-base lg:text-lg [overflow-wrap:anywhere]"
                    style={{ color: '#FFFFFF' }}
                  >
                    {notification.bidder}
                  </span>
                  <span
                    className="shrink-0 whitespace-nowrap text-[17px] font-extrabold leading-tight tabular-nums text-[#FFC247] sm:text-xl lg:text-2xl"
                    style={{ color: '#FFC247' }}
                  >
                    {notification.amount}
                  </span>
                </div>
                {notification.isHighest ? (
                  <span
                    className="ml-[26px] inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide sm:text-xs"
                    style={{ backgroundColor: '#F97316', color: '#FFFFFF' }}
                  >
                    <Trophy aria-hidden="true" className="h-3 w-3" />
                    Highest Bid
                  </span>
                ) : null}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
