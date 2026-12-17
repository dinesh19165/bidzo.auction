import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Maximize } from 'lucide-react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, Track } from 'livekit-client';
import { ApiError } from '../../api/apiClient';
import { useAuth } from '../../context/AuthContext';
import {
  getLiveBroadcastStatus,
  getLiveViewerToken,
  type LiveBroadcastStatus,
  type LiveKitTokenData,
} from '../../api/liveBroadcastApi';
import { LiveBroadcastStatusIndicator } from './LiveBroadcastStatusIndicator';
import { FloatingBidNotifications } from './FloatingBidNotifications';
import {
  isViewerTokenEligible,
  viewerTokenErrorMessage,
} from './customerLiveAuctionPlayerState';

export function createViewerRetryCoordinator<TStatus>(
  getStatus: () => Promise<TStatus>,
  isEligible: (status: TStatus) => boolean,
  requestFreshToken: () => Promise<void>,
  onStatus: (status: TStatus) => void,
  isActive: () => boolean
): () => Promise<void> {
  let retryRequest: Promise<void> | null = null;

  return () => {
    if (retryRequest) return retryRequest;

    const request = (async () => {
      const status = await getStatus();
      if (!isActive()) return;
      onStatus(status);
      if (isEligible(status) && isActive()) {
        await requestFreshToken();
      }
    })().finally(() => {
      if (retryRequest === request) retryRequest = null;
    });

    retryRequest = request;
    return request;
  };
}

export async function requestViewerTokenIfActive<TToken>(
  requestToken: () => Promise<TToken>,
  isActive: () => boolean,
  onToken: (token: TToken) => void
): Promise<void> {
  const token = await requestToken();
  if (isActive()) onToken(token);
}

function viewerAccessError(error: unknown): string {
  if (error instanceof ApiError) {
    return viewerTokenErrorMessage(error.status, error.message);
  }
  return error instanceof Error ? error.message : 'Unable to connect to the live stream.';
}

function statusMessage(status: LiveBroadcastStatus): string {
  switch (status) {
    case 'NOT_STARTED':
      return 'Auction live stream not started';
    case 'STARTING':
      return 'Stream is starting';
    case 'LIVE':
      return 'Live stream';
    case 'RECONNECTING':
      return 'Stream is reconnecting';
    case 'STOPPING':
      return 'Stream is ending';
    case 'STOP_FAILED':
    case 'FAILED':
      return 'Stream unavailable';
    case 'STOPPED':
      return 'Stream ended';
  }
}

function CustomerLiveRoom({
  auctionId,
  onConnectionState,
}: {
  auctionId: number;
  onConnectionState: (state: ConnectionState) => void;
}) {
  const connectionState = useConnectionState();
  const cameraTracks = useTracks([Track.Source.Camera], { onlySubscribed: true });
  const vendorCamera = cameraTracks.find((track) => !track.participant.isLocal);

  useEffect(() => {
    onConnectionState(connectionState);
  }, [connectionState, onConnectionState]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-950">
      {vendorCamera ? (
        <VideoTrack trackRef={vendorCamera} className="h-full w-full object-contain" />
      ) : (
        <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-300">
          {connectionState === ConnectionState.Connected
            ? 'Connected. Waiting for vendor video…'
            : connectionState === ConnectionState.Reconnecting
              || connectionState === ConnectionState.SignalReconnecting
              ? 'Reconnecting to the live stream…'
              : connectionState === ConnectionState.Disconnected
                ? 'Disconnected from the live stream. Retry to reconnect.'
                : 'Connecting to the live stream…'}
        </div>
      )}
      <FloatingBidNotifications auctionId={auctionId} />
      <RoomAudioRenderer />
    </div>
  );
}

export function CustomerLiveAuctionPlayer({ auctionId }: { auctionId: number }) {
  const { user, authReady } = useAuth();
  const location = useLocation();
  const [broadcastStatus, setBroadcastStatus] = useState<LiveBroadcastStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<LiveKitTokenData | null>(null);
  const [credentialsAuctionId, setCredentialsAuctionId] = useState<number | null>(null);
  const [credentialsVersion, setCredentialsVersion] = useState(0);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState(ConnectionState.Disconnected);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const playerFrameRef = useRef<HTMLDivElement | null>(null);
  const retryRef = useRef<(() => Promise<void>) | null>(null);
  const returnTo = `${location.pathname}${location.search}`;
  const roomOptions = useMemo(() => ({ adaptiveStream: true, dynacast: true }), []);

  useEffect(() => {
    let active = true;
    const canRequestViewerToken = authReady && user?.type === 'customer';
    let statusRequest: Promise<Awaited<ReturnType<typeof getLiveBroadcastStatus>>> | null = null;
    let statusPollInFlight = false;
    let tokenRequest: Promise<void> | null = null;
    let retryRequest: Promise<void> | null = null;
    let tokenRequested = false;
    let hasStatus = false;

    setBroadcastStatus(null);
    setStatusLoading(true);
    setStatusError(null);
    setCredentials(null);
    setCredentialsAuctionId(null);
    setCredentialsVersion(0);
    setTokenLoading(false);
    setTokenError(null);
    setConnectionState(ConnectionState.Disconnected);
    setConnectionError(null);

    const requestViewerToken = (forceFresh = false): Promise<void> => {
      if (!active) return Promise.resolve();
      if (tokenRequest) return tokenRequest;
      if (tokenRequested && !forceFresh) return Promise.resolve();

      tokenRequested = true;
      setCredentials(null);
      setCredentialsAuctionId(null);
      setTokenLoading(true);
      setTokenError(null);
      setConnectionError(null);
      setConnectionState(ConnectionState.Connecting);

      const request = requestViewerTokenIfActive(
        () => getLiveViewerToken(auctionId),
        () => active,
        (tokenData) => {
        if (!tokenData.serverUrl || !tokenData.token) {
          throw new Error('The backend did not return valid viewer connection details.');
        }
        setCredentials(tokenData);
        setCredentialsAuctionId(auctionId);
        setCredentialsVersion((version) => version + 1);
        setConnectionState(ConnectionState.Connecting);
        }
      )
        .catch((error: unknown) => {
        if (active) {
          setTokenError(viewerAccessError(error));
          setConnectionState(ConnectionState.Disconnected);
        }
        })
        .finally(() => {
        if (tokenRequest === request) tokenRequest = null;
        if (active) setTokenLoading(false);
        });

      tokenRequest = request;
      return request;
    };

    const fetchBroadcastStatus = () => {
      if (statusRequest) return statusRequest;
      const request = getLiveBroadcastStatus(auctionId).finally(() => {
        if (statusRequest === request) statusRequest = null;
      });
      statusRequest = request;
      return request;
    };

    const applyBroadcastStatus = async (
      result: Awaited<ReturnType<typeof getLiveBroadcastStatus>>,
      forceFreshToken = false
    ) => {
      if (!active) return;

      hasStatus = true;
      setBroadcastStatus(result.status);
      setStatusError(null);

      if (isViewerTokenEligible(result.status) && canRequestViewerToken) {
        if (forceFreshToken) tokenRequested = false;
        if (forceFreshToken || !tokenRequested) {
          await requestViewerToken(forceFreshToken);
        }
      } else {
        tokenRequested = false;
        setCredentials(null);
        setCredentialsAuctionId(null);
        setTokenError(null);
        setConnectionError(null);
        setConnectionState(ConnectionState.Disconnected);
      }
    };

    const refreshStatus = async () => {
      if (!active || statusPollInFlight) return;
      statusPollInFlight = true;
      if (!hasStatus) setStatusLoading(true);

      try {
        await applyBroadcastStatus(await fetchBroadcastStatus());
      } catch (error) {
        if (active) setStatusError(viewerAccessError(error));
      } finally {
        statusPollInFlight = false;
        if (active) setStatusLoading(false);
      }
    };

    const retry = createViewerRetryCoordinator<Awaited<ReturnType<typeof getLiveBroadcastStatus>>>(
      fetchBroadcastStatus,
      (result) => canRequestViewerToken && isViewerTokenEligible(result.status),
      () => requestViewerToken(true),
      (result) => {
        hasStatus = true;
        setBroadcastStatus(result.status);
        setStatusError(null);
        if (!isViewerTokenEligible(result.status)) {
          tokenRequested = false;
          setCredentials(null);
          setCredentialsAuctionId(null);
          setTokenError(null);
          setConnectionError(null);
          setConnectionState(ConnectionState.Disconnected);
        }
      },
      () => active
    );

    retryRef.current = () => {
      if (retryRequest) return retryRequest;
      setStatusLoading(true);
      setStatusError(null);
      setTokenError(null);
      setConnectionError(null);
      const request = retry().catch((error: unknown) => {
        if (active) setStatusError(viewerAccessError(error));
      }).finally(() => {
        if (retryRequest === request) retryRequest = null;
        if (active) setStatusLoading(false);
      });
      retryRequest = request;
      return request;
    };
    void refreshStatus();
    const interval = window.setInterval(() => void refreshStatus(), 5000);

    return () => {
      active = false;
      retryRef.current = null;
      window.clearInterval(interval);
    };
  }, [auctionId, authReady, user?.id, user?.type]);

  if (!authReady) {
    return <PlayerPanel message="Checking your sign-in status…" status={broadcastStatus} statusLoading={statusLoading} />;
  }

  if (!user) {
    return (
      <PlayerPanel message="Sign in with a customer account to watch the live auction." status={broadcastStatus} statusLoading={statusLoading}>
        <Link
          to="/login"
          state={{ role: 'customer', returnTo }}
          className="mt-3 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
        >
          Log in to watch
        </Link>
      </PlayerPanel>
    );
  }

  if (user.type !== 'customer') {
    return <PlayerPanel message="Live auction viewing is available to customer accounts." status={broadcastStatus} statusLoading={statusLoading} />;
  }

  const message = statusLoading && !broadcastStatus
    ? 'Checking live stream status…'
    : statusError && !broadcastStatus
      ? statusError
      : broadcastStatus
        ? statusMessage(broadcastStatus)
        : 'Live stream status is unavailable.';

  const canRetry = Boolean(
    statusError
    || tokenError
    || connectionError
    || (credentials && credentialsAuctionId === auctionId && connectionState === ConnectionState.Disconnected)
  );

  return (
    <section
      aria-label="Customer live auction video"
      className="rounded-2xl border border-slate-200 bg-slate-900 p-3 text-white shadow-sm sm:p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Live auction</h2>
        <LiveBroadcastStatusIndicator status={broadcastStatus} isLoading={statusLoading} />
      </div>

      <div ref={playerFrameRef} className="auction-live-player-frame relative overflow-hidden rounded-xl bg-slate-950">
        {broadcastStatus && isViewerTokenEligible(broadcastStatus) && credentials && credentialsAuctionId === auctionId ? (
          <LiveKitRoom
            key={`${auctionId}-${credentialsVersion}`}
            serverUrl={credentials.serverUrl}
            token={credentials.token}
            connect
            audio={false}
            video={false}
            screen={false}
            options={roomOptions}
            onConnected={() => {
              setConnectionState(ConnectionState.Connected);
              setConnectionError(null);
            }}
            onDisconnected={() => {
              setConnectionState(ConnectionState.Disconnected);
            }}
            onError={(error) => {
              setConnectionState(ConnectionState.Disconnected);
              setConnectionError(viewerAccessError(error));
            }}
            className="overflow-hidden rounded-xl"
          >
            <CustomerLiveRoom auctionId={auctionId} onConnectionState={setConnectionState} />
          </LiveKitRoom>
        ) : (
          <div className="flex aspect-video items-center justify-center px-4 pb-12 text-center text-sm text-slate-300" aria-live="polite">
            {statusError || tokenError || connectionError || (tokenLoading
              ? 'Requesting secure viewer access…'
              : statusLoading && !broadcastStatus
                ? message
                : message)}
          </div>
        )}
        <button
          type="button"
          aria-label="View live auction fullscreen"
          title="View fullscreen"
          onClick={() => {
            setFullscreenError(null);
            const requestFullscreen = playerFrameRef.current?.requestFullscreen;
            if (!requestFullscreen) {
              setFullscreenError('Fullscreen is not available in this browser.');
              return;
            }
            void requestFullscreen.call(playerFrameRef.current).catch((error: unknown) => {
              setFullscreenError(viewerAccessError(error));
            });
          }}
          className="absolute bottom-3 right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950/75 text-white transition hover:bg-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Maximize aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      {fullscreenError ? <p className="mt-2 text-sm text-rose-200" role="status">{fullscreenError}</p> : null}

      {broadcastStatus === 'RECONNECTING' && !connectionError ? (
        <p className="mt-3 text-sm text-amber-200" role="status">Reconnecting to the broadcast…</p>
      ) : null}
      {credentials && credentialsAuctionId === auctionId && connectionState === ConnectionState.Connected && broadcastStatus !== 'RECONNECTING' ? (
        <p className="mt-3 text-sm text-emerald-200" role="status">
          {credentials ? 'Connected to the live stream.' : message}
        </p>
      ) : null}
      {connectionState === ConnectionState.Disconnected && credentials && credentialsAuctionId === auctionId && !connectionError ? (
        <p className="mt-3 text-sm text-amber-200" role="status">
          The live stream disconnected. Retry to reconnect.
        </p>
      ) : null}

      {statusError || tokenError || connectionError ? (
        <p className="mt-3 text-sm text-rose-200" role="alert">
          {statusError || tokenError || connectionError}
        </p>
      ) : null}

      {((tokenError && /sign in|login session/i.test(tokenError)) || statusError && /sign in|login session/i.test(statusError)) ? (
        <Link
          to="/login"
          state={{ role: 'customer', returnTo }}
          className="mt-3 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
        >
          Log in to continue
        </Link>
      ) : canRetry ? (
        <button
          type="button"
          onClick={() => void retryRef.current?.()}
          disabled={statusLoading || tokenLoading}
          className="mt-3 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {connectionState === ConnectionState.Disconnected && credentials && credentialsAuctionId === auctionId ? 'Reconnect' : 'Retry'}
        </button>
      ) : null}
    </section>
  );
}

function PlayerPanel({
  message,
  status,
  statusLoading,
  children,
}: {
  message: string;
  status: LiveBroadcastStatus | null;
  statusLoading: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-label="Customer live auction video"
      className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Live auction</h2>
        <LiveBroadcastStatusIndicator status={status} isLoading={statusLoading} />
      </div>
      <p className="mt-2 text-sm text-slate-300" role="status">{message}</p>
      {children}
    </section>
  );
}
