import type { LiveBroadcastStatus } from '../../api/liveBroadcastApi';

export function isViewerTokenEligible(status: LiveBroadcastStatus): boolean {
  return status === 'LIVE' || status === 'RECONNECTING';
}

export function shouldRequestViewerToken(
  status: LiveBroadcastStatus,
  isCustomer: boolean,
  tokenAlreadyRequested: boolean
): boolean {
  return isCustomer && !tokenAlreadyRequested && isViewerTokenEligible(status);
}

export function viewerTokenErrorMessage(status: number, fallback: string): string {
  if (status === 401) return 'Your login session has expired. Please sign in to watch this stream.';
  if (status === 403) return 'You are not eligible to watch this auction. Complete customer registration and any required payment, then try again.';
  if (status === 400) return 'The backend could not verify your auction registration or payment. Confirm your registration and try again.';
  return fallback;
}
