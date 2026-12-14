import { fetchJson } from './apiClient';
import type { ApiResponse } from '../types';

export type LiveBroadcastStatus =
  | 'NOT_STARTED'
  | 'STARTING'
  | 'LIVE'
  | 'RECONNECTING'
  | 'STOPPING'
  | 'STOP_FAILED'
  | 'STOPPED'
  | 'FAILED';

export interface PublicLiveBroadcastStatus {
  auctionId: number;
  status: LiveBroadcastStatus;
  startedAt: string | null;
  endedAt: string | null;
}

export interface InternalLiveBroadcastStatus {
  auctionId: number;
  roomName: string;
  status: LiveBroadcastStatus;
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
}

export interface LiveKitTokenData {
  serverUrl: string;
  roomName: string;
  token: string;
  identity: string;
  expiresAt: string;
}

function liveBroadcastPath(auctionId: number): string {
  return `/api/auctions/${encodeURIComponent(String(auctionId))}/live`;
}

async function requestLiveBroadcastData<T>(
  path: string,
  method: 'GET' | 'POST',
  fallbackMessage: string,
  options: { useAuth?: boolean; redirectOnUnauthorized?: boolean } = {}
): Promise<T> {
  const response = await fetchJson<ApiResponse<T>>(
    path,
    { method },
    options.useAuth !== false,
    { redirectOnUnauthorized: options.redirectOnUnauthorized }
  );
  if (!response?.success || response.data === undefined || response.data === null) {
    throw new Error(response?.message || fallbackMessage);
  }
  return response.data;
}

export function getLiveBroadcastStatus(auctionId: number): Promise<PublicLiveBroadcastStatus> {
  return requestLiveBroadcastData(
    liveBroadcastPath(auctionId),
    'GET',
    'Failed to load live broadcast status',
    { useAuth: false }
  );
}

export function startLiveBroadcast(auctionId: number): Promise<InternalLiveBroadcastStatus> {
  return requestLiveBroadcastData(
    `${liveBroadcastPath(auctionId)}/start`,
    'POST',
    'Failed to start live broadcast'
  );
}

export function getLiveHostToken(auctionId: number): Promise<LiveKitTokenData> {
  return requestLiveBroadcastData(
    `${liveBroadcastPath(auctionId)}/host-token`,
    'POST',
    'Failed to get live broadcast host token'
  );
}

export function getLiveViewerToken(auctionId: number): Promise<LiveKitTokenData> {
  return requestLiveBroadcastData(
    `${liveBroadcastPath(auctionId)}/viewer-token`,
    'POST',
    'Failed to get live broadcast viewer token',
    { redirectOnUnauthorized: false }
  );
}

export function reconnectLiveBroadcast(auctionId: number): Promise<InternalLiveBroadcastStatus> {
  return requestLiveBroadcastData(
    `${liveBroadcastPath(auctionId)}/reconnect`,
    'POST',
    'Failed to reconnect to live broadcast'
  );
}

export function stopLiveBroadcast(auctionId: number): Promise<InternalLiveBroadcastStatus> {
  return requestLiveBroadcastData(
    `${liveBroadcastPath(auctionId)}/stop`,
    'POST',
    'Failed to stop live broadcast'
  );
}
