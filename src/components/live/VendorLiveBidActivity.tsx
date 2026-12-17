import { useEffect, useState } from 'react';
import { AlertCircle, Clock3, Gavel, RefreshCw, Trophy } from 'lucide-react';
import {
  getVendorAuctionBidActivity,
  type VendorAuctionBidActivity,
} from '../../api/bidApi';
import { getCustomerDisplayName } from '../../utils/customerDisplayName';
import { observeAcceptedAuctionBids } from '../../utils/auctionBidNotifications';

const REFRESH_INTERVAL_MS = 5000;

function formatBidAmount(value: number | string | null): string {
  if (value === null) return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `₹${value}`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatBidTimestamp(value: string | null): string {
  if (!value) return 'Time unavailable';
  const [datePart, timePart] = value.split('T');
  if (!datePart || !timePart) return value;

  const [year, month, day] = datePart.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) return value.replace('T', ' ');

  const formattedDate = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  return `${formattedDate}, ${timePart.replace(/(?:Z|[+-]\d{2}:\d{2})$/i, '')}`;
}

function findLatestBidId(bids: VendorAuctionBidActivity['bids']): number | null {
  let latestBidId: number | null = null;
  let latestTimestamp = Number.NEGATIVE_INFINITY;

  for (const bid of bids) {
    const timestamp = bid.placedAt ? Date.parse(bid.placedAt) : Number.NaN;
    if (Number.isFinite(timestamp) && timestamp > latestTimestamp) {
      latestBidId = bid.bidId;
      latestTimestamp = timestamp;
    }
  }

  return latestBidId ?? bids[0]?.bidId ?? null;
}

export function VendorLiveBidActivity({ auctionId }: { auctionId: number }) {
  const [activity, setActivity] = useState<VendorAuctionBidActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;

    const refresh = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getVendorAuctionBidActivity(auctionId);
        if (active) {
          setActivity(result);
          observeAcceptedAuctionBids(auctionId, result.bids, result.highestBid);
          setError(null);
        }
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error
            ? reason.message
            : 'Unable to connect to live bid activity.');
        }
      } finally {
        requestInFlight = false;
        if (active) setLoading(false);
      }
    };

    setLoading(true);
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [auctionId, retryCount]);

  const hasConnection = activity !== null && error === null;
  const latestBidId = activity ? findLatestBidId(activity.bids) : null;

  return (
    <section
      aria-label="Live bid activity"
      aria-busy={loading && activity === null}
      className="rounded-[24px] border border-white/10 bg-slate-900/70 p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-200">
            <Gavel className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold text-white">Live bid activity</h2>
            <p className="text-xs text-slate-400">Refreshes automatically every 5 seconds</p>
          </div>
        </div>
        <span className={`mt-1 flex shrink-0 items-center gap-1.5 text-xs ${hasConnection ? 'text-emerald-200' : error ? 'text-rose-200' : 'text-slate-400'}`}>
          <span className={`h-2 w-2 rounded-full ${hasConnection ? 'bg-emerald-400' : error ? 'bg-rose-400' : 'bg-slate-500'}`} />
          {hasConnection ? 'Connected' : error ? 'Connection error' : 'Connecting'}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs text-slate-400">Highest bid</p>
          <p className="mt-1 truncate text-lg font-semibold text-amber-200">
            {activity ? formatBidAmount(activity.highestBid) : loading ? 'Loading…' : '—'}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs text-slate-400">Total bids</p>
          <p className="mt-1 text-lg font-semibold text-white">
            {activity?.totalBids ?? (loading ? '…' : '—')}
          </p>
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 text-sm text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{activity ? `Bid activity could not be refreshed: ${error}` : `Could not connect to bid activity: ${error}`}</p>
          </div>
          <button
            type="button"
            className="mt-3 inline-flex items-center gap-2 font-medium text-white hover:text-rose-100"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            <RefreshCw className="h-4 w-4" />
            Retry connection
          </button>
        </div>
      ) : null}

      {loading && !activity ? (
        <div role="status" className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Loading bids…
        </div>
      ) : null}

      {!loading && !activity && !error ? (
        <p role="status" className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
          Bid activity is not available yet.
        </p>
      ) : null}

      {activity ? (
        activity.bids.length === 0 ? (
          <div role="status" className="mt-5 rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-8 text-center">
            <Trophy className="mx-auto h-6 w-6 text-slate-500" />
            <p className="mt-2 text-sm font-medium text-slate-200">No bids yet</p>
            <p className="mt-1 text-xs text-slate-400">Customer bids will appear here as they arrive.</p>
          </div>
        ) : (
          <ol aria-live="polite" className="mt-5 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
            {activity.bids.map((bid) => (
              <li
                key={bid.bidId}
                className={`rounded-xl border p-3 ${bid.bidId === latestBidId
                  ? 'border-blue-300/40 bg-blue-400/[0.08]'
                  : bid.highestBidder
                    ? 'border-amber-300/35 bg-amber-400/[0.08]'
                    : 'border-white/10 bg-white/[0.03]'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {getCustomerDisplayName({ displayName: bid.bidderDisplayName })}
                    </p>
                  </div>
                  <p className={`shrink-0 text-sm font-semibold ${bid.highestBidder ? 'text-amber-200' : 'text-white'}`}>
                    {formatBidAmount(bid.amount)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Clock3 className="h-3.5 w-3.5" />
                    {formatBidTimestamp(bid.placedAt)}
                  </span>
                  {bid.bidId === latestBidId ? (
                    <span className="text-xs font-medium text-blue-200">Latest bid</span>
                  ) : null}
                  {bid.highestBidder ? (
                    <span className="inline-flex items-center gap-1 text-amber-200">
                      <Trophy className="h-3.5 w-3.5" />
                      Highest bidder
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )
      ) : null}

      {loading && activity ? (
        <p className="mt-3 text-right text-xs text-slate-400">Refreshing…</p>
      ) : null}
    </section>
  );
}
