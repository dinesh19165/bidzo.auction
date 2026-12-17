import { motion } from 'framer-motion';
import { Sparkles, Trophy } from 'lucide-react';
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
            ? 'border-orange-300 bg-orange-50 text-[var(--text-primary)]'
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
            {index === 0 ? <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">Latest bid</span> : null}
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

export function WinnerCelebration({
  winnerName,
  productName,
  finalPrice,
}: {
  winnerName: string;
  productName: string;
  finalPrice: string;
}) {
  return (
    <div role="status" aria-live="polite" className="winner-celebration mb-4 rounded-[24px] border border-amber-300/50 px-4 py-6 text-center text-white shadow-lg sm:px-6">
      <div aria-hidden="true" className="winner-celebration__sparkles" />
      <div aria-hidden="true" className="winner-celebration__confetti">
        {Array.from({ length: 16 }, (_, index) => (
          <span
            key={index}
            className={`winner-confetti ${index % 2 === 0 ? 'winner-confetti--left' : 'winner-confetti--right'}`}
            style={{
              top: `${8 + ((index * 19) % 76)}%`,
              animationDelay: `${(index % 8) * 90}ms`,
            }}
          />
        ))}
      </div>
      <div className="relative z-10">
        <Trophy aria-hidden="true" className="winner-celebration__trophy mx-auto h-12 w-12 text-amber-300 sm:h-14 sm:w-14" />
        <p className="mt-3 text-xs font-bold tracking-[0.22em] text-amber-200 sm:text-sm">CONGRATULATIONS!</p>
        <p className="mt-1 text-lg font-extrabold tracking-wide text-white sm:text-2xl">YOU WON THIS AUCTION!</p>
        <p className="mt-3 inline-flex max-w-full items-center justify-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-amber-100 sm:text-base">
          <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="break-words">{winnerName}</span>
        </p>
        <p className="mt-3 text-sm text-blue-100">{productName} · {finalPrice}</p>
      </div>
    </div>
  );
}
