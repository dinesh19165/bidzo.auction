import type { LiveBroadcastStatus } from '../../api/liveBroadcastApi';

const hostTokenEligibleStatuses = new Set<LiveBroadcastStatus>([
  'STARTING',
  'LIVE',
  'RECONNECTING',
]);

export function canStartBroadcast(status: LiveBroadcastStatus | null): boolean {
  return status === 'NOT_STARTED' || status === 'FAILED' || status === 'STOPPED';
}

export function canManageVendorBroadcast(
  userType: string | null | undefined,
  ownershipError: string | null
): boolean {
  return userType === 'vendor' && !ownershipError;
}

export function isHostTokenEligible(status: LiveBroadcastStatus): boolean {
  return hostTokenEligibleStatuses.has(status);
}

export async function startBroadcastAndGetHostToken<TStarted extends { status: LiveBroadcastStatus }, TToken>(
  start: () => Promise<TStarted>,
  getHostToken: () => Promise<TToken>,
  onStarted: (status: LiveBroadcastStatus) => void
): Promise<{ started: TStarted; token: TToken | null }> {
  const started = await start();
  onStarted(started.status);
  const token = isHostTokenEligible(started.status) ? await getHostToken() : null;
  return { started, token };
}
