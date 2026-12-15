import type { LiveBroadcastStatus } from '../../api/liveBroadcastApi';

function getStatusLabel(status: LiveBroadcastStatus | null, isLoading: boolean): string {
  if (status === 'LIVE') return 'LIVE STREAM';
  if (status === 'STARTING' || (status === null && isLoading)) return 'Connecting';
  if (status === 'RECONNECTING') return 'Reconnecting';
  return 'Offline';
}

function getDotStyle(status: LiveBroadcastStatus | null): string {
  if (status === 'LIVE') return 'bg-red-500 motion-safe:animate-pulse';
  if (status === 'STARTING') return 'bg-blue-400';
  if (status === 'RECONNECTING') return 'bg-amber-400';
  return 'bg-slate-400';
}

export function LiveBroadcastStatusIndicator({
  status,
  isLoading = false,
}: {
  status: LiveBroadcastStatus | null;
  isLoading?: boolean;
}) {
  const label = getStatusLabel(status, isLoading);
  const isLive = status === 'LIVE';

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={`Broadcast status: ${label}`}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
        isLive
          ? 'border-red-400/30 bg-red-500/10 text-red-200'
          : status === 'RECONNECTING'
            ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
            : status === 'STARTING' || (status === null && isLoading)
              ? 'border-blue-400/25 bg-blue-500/10 text-blue-200'
              : 'border-slate-400/20 bg-slate-500/10 text-slate-300'
      }`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${getDotStyle(status)}`} aria-hidden="true" />
      {label}
    </span>
  );
}
