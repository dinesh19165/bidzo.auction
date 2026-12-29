import type { LiveSellingSession, LiveSellingViewerToken } from '../types/liveSelling';

export function validateLiveSellingViewerToken(
  token: LiveSellingViewerToken,
  sessionRoomName: LiveSellingSession['roomName'],
  customerId: string | number,
): string | null {
  if (!token.token || !token.serverUrl || !token.roomName || !token.identity) {
    return 'The backend did not return complete viewer connection details.';
  }
  if (!sessionRoomName || token.roomName !== sessionRoomName) {
    return 'The viewer token does not match this Live Selling room.';
  }
  if (token.identity !== `customer-${customerId}`) {
    return 'The viewer token identity does not match your customer account.';
  }
  try {
    const serverUrl = new URL(token.serverUrl);
    if (!['ws:', 'wss:'].includes(serverUrl.protocol) || !serverUrl.host) {
      return 'The backend returned an invalid LiveKit server URL.';
    }
  } catch {
    return 'The backend returned an invalid LiveKit server URL.';
  }
  return null;
}

export function isLiveSellingSessionEnded(session: LiveSellingSession): boolean {
  return session.status === 'ENDED'
    || session.status === 'CANCELLED'
    || session.status === 'FAILED';
}

export function formatLiveSellingCountdown(
  endAt: string | null | undefined,
  now = Date.now(),
): string {
  if (!endAt) return 'Time unavailable';
  const end = new Date(endAt).getTime();
  if (!Number.isFinite(end)) return 'Time unavailable';
  const remaining = Math.max(0, end - now);
  const totalSeconds = Math.floor(remaining / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}
