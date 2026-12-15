import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

export function CountdownTimer({ value }: { value: string }) {
  return <div className="rounded-xl border border-blue-400/20 bg-blue-500/10 px-4 py-3 text-sm font-semibold text-slate-100 shadow-sm shadow-blue-500/10">{value}</div>;
}

export function BidHistory({ bids }: { bids: Array<{ id: number; bidder: string; amount: string; placedAt: string; timeLabel: string }> }) {
  return (
    <ol aria-label="Auction bid history" className="space-y-2">
      {bids.map((bid, index) => (
        <li key={bid.id} className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-3 text-sm ${
          index === 0
            ? 'border-amber-400/40 bg-amber-50/70 text-[var(--text-primary)]'
            : 'border-[var(--border-color)] bg-[var(--surface)] text-[var(--text-secondary)]'
        }`}>
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-xs font-semibold text-[var(--text-secondary)]">{bid.bidder.charAt(0)}</span>
            <div className="min-w-0">
              <span className="block break-words font-medium [overflow-wrap:anywhere]">{bid.bidder}</span>
              <time className="mt-1 block text-xs text-[var(--text-muted)]" dateTime={bid.placedAt}>{bid.timeLabel}</time>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            {index === 0 ? <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">Latest bid</span> : null}
            <span className="font-semibold text-[var(--text-primary)]">{bid.amount}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function BidCard({ title, children }: { title: string; children: ReactNode }) {
  return <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--surface)] p-5 shadow-sm shadow-[var(--shadow-color)]"><h3 className="font-semibold text-[var(--text-primary)]">{title}</h3><div className="mt-4">{children}</div></div>;
}

export function AutoBidCard({ title }: { title: string }) {
  return <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-[var(--border-color)] bg-[var(--surface)] p-5 shadow-sm shadow-[var(--shadow-color)]"><h3 className="font-semibold text-[var(--text-primary)]">{title}</h3><p className="mt-2 text-sm text-[var(--text-muted)]">Enable automatic bidding for faster participation.</p></motion.div>;
}

export function WinnerBanner({ label }: { label: string }) {
  return <div className="rounded-[24px] border border-emerald-500/20 bg-emerald-500/10 p-5 text-emerald-300">{label}</div>;
}
