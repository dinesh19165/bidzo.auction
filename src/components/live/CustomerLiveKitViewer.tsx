import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock3, Eye, Maximize, Volume2, VolumeX } from 'lucide-react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, Track } from 'livekit-client';
import {
  getLiveSellingViewerToken,
  joinLiveSellingSession,
  leaveLiveSellingSession,
} from '../../api/liveSellingApi';
import type { LiveSellingSession, LiveSellingViewerToken } from '../../types/liveSelling';
import { validateLiveSellingViewerToken } from '../../utils/customerLiveShopping';

type Props = {
  session: LiveSellingSession;
  customerId: string | number;
  viewerCount: number | null;
  countdown: string;
  onViewerCount: (count: number) => void;
  onPresenceError: (message: string | null) => void;
};

function LiveSellingRoomContent({
  onConnectionState,
  audioMuted,
}: {
  onConnectionState: (state: ConnectionState) => void;
  audioMuted: boolean;
}) {
  const connectionState = useConnectionState();
  const cameraTracks = useTracks([Track.Source.Camera], { onlySubscribed: true });
  const sellerCamera = cameraTracks.find((track) => !track.participant.isLocal);

  useEffect(() => {
    onConnectionState(connectionState);
  }, [connectionState, onConnectionState]);

  const reconnecting = connectionState === ConnectionState.Reconnecting
    || connectionState === ConnectionState.SignalReconnecting;

  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-950">
      {sellerCamera ? (
        <VideoTrack trackRef={sellerCamera} className="h-full w-full object-contain" />
      ) : (
        <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-300" aria-live="polite">
          {reconnecting
            ? 'Reconnecting to the live stream…'
            : connectionState === ConnectionState.Connected
              ? 'Connected. Waiting for seller video…'
              : connectionState === ConnectionState.Disconnected
                ? 'Disconnected from the live stream.'
                : 'Connecting to the live stream…'}
        </div>
      )}
      <RoomAudioRenderer muted={audioMuted} />
    </div>
  );
}

export function CustomerLiveKitViewer({
  session,
  customerId,
  viewerCount,
  countdown,
  onViewerCount,
  onPresenceError,
}: Props) {
  const [tokenData, setTokenData] = useState<LiveSellingViewerToken | null>(null);
  const [tokenVersion, setTokenVersion] = useState(0);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState(ConnectionState.Disconnected);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [tokenAttempt, setTokenAttempt] = useState(0);
  const [audioMuted, setAudioMuted] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const sessionId = session.id;
  const sessionRoomName = session.roomName;
  const roomOptions = useMemo(() => ({ adaptiveStream: true }), []);

  useEffect(() => {
    let active = true;
    setTokenData(null);
    setTokenError(null);
    setConnectionState(ConnectionState.Connecting);
    setConnected(false);
    getLiveSellingViewerToken(sessionId)
      .then((token) => {
        if (!active) return;
        const validationError = validateLiveSellingViewerToken(token, sessionRoomName, customerId);
        if (validationError) {
          setTokenError(validationError);
          setConnectionState(ConnectionState.Disconnected);
          return;
        }
        setTokenData(token);
        setTokenVersion((version) => version + 1);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setTokenError(reason instanceof Error ? reason.message : 'Unable to request viewer access.');
        setConnectionState(ConnectionState.Disconnected);
      });
    return () => {
      active = false;
    };
  }, [customerId, sessionId, sessionRoomName, tokenAttempt]);

  useEffect(() => {
    if (!connected) return undefined;
    let active = true;
    let registering = false;
    let registered = false;
    const registerPresence = async () => {
      if (!active || registering) return;
      registering = true;
      try {
        const count = await joinLiveSellingSession(sessionId);
        if (!active) {
          await leaveLiveSellingSession(sessionId);
          return;
        }
        registered = true;
        onViewerCount(count.viewerCount);
        setPresenceError(null);
        onPresenceError(null);
      } catch (reason: unknown) {
        if (active) {
          const message = reason instanceof Error
            ? reason.message
            : 'Unable to update viewer presence.';
          setPresenceError(message);
          onPresenceError(message);
        }
      } finally {
        registering = false;
      }
    };
    void registerPresence();
    const heartbeat = window.setInterval(() => void registerPresence(), 60_000);
    return () => {
      active = false;
      window.clearInterval(heartbeat);
      if (registered) {
        void leaveLiveSellingSession(sessionId)
          .then((count) => onViewerCount(count.viewerCount))
          .catch((reason: unknown) => {
            onPresenceError(reason instanceof Error
              ? reason.message
              : 'Unable to register viewer departure.');
          });
      }
    };
  }, [connected, onPresenceError, onViewerCount, sessionId]);

  const updateConnectionState = useCallback((state: ConnectionState) => {
    setConnectionState(state);
  }, []);

  const statusText = connectionState === ConnectionState.Connected
    ? 'Connected'
    : connectionState === ConnectionState.Reconnecting
      || connectionState === ConnectionState.SignalReconnecting
      ? 'Reconnecting'
      : connectionState === ConnectionState.Disconnected
        ? 'Disconnected'
        : 'Connecting';

  return (
    <section aria-label="Live Shopping video" className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-xl">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold tracking-wide text-white ${session.status === 'LIVE' ? 'bg-rose-600' : 'bg-amber-500'}`}>
          <span className="h-2 w-2 rounded-full bg-white" />
          {session.status === 'LIVE' ? 'LIVE' : 'STARTING'}
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Eye className="h-4 w-4" aria-hidden="true" />
            {viewerCount ?? '—'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Clock3 className="h-4 w-4 text-amber-300" aria-hidden="true" />
            {countdown}
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-slate-300" role="status" aria-live="polite">
            <span className={`h-2 w-2 rounded-full ${connectionState === ConnectionState.Connected ? 'bg-emerald-400' : connectionState === ConnectionState.Disconnected ? 'bg-rose-400' : 'bg-amber-400'}`} />
            {statusText}
          </span>
        </div>
      </div>
      <div ref={frameRef} className="relative bg-slate-950">
        {tokenData ? (
          <LiveKitRoom
            key={`${session.id}-${tokenVersion}`}
            serverUrl={tokenData.serverUrl}
            token={tokenData.token}
            connect
            audio={false}
            video={false}
            screen={false}
            options={roomOptions}
            onConnected={() => {
              setConnected(true);
              setConnectionState(ConnectionState.Connected);
              setTokenError(null);
            }}
            onDisconnected={() => {
              setConnected(false);
              setConnectionState(ConnectionState.Disconnected);
            }}
            onError={(error) => {
              setConnected(false);
              setConnectionState(ConnectionState.Disconnected);
              setTokenError(error.message || 'Unable to connect to the live stream.');
            }}
            className="overflow-hidden"
          >
            <LiveSellingRoomContent onConnectionState={updateConnectionState} audioMuted={audioMuted} />
          </LiveKitRoom>
        ) : (
          <div className="flex aspect-video items-center justify-center px-6 text-center text-sm text-slate-300" role={tokenError ? 'alert' : 'status'}>
            {tokenError || 'Requesting secure viewer access…'}
          </div>
        )}
        <button
          type="button"
          aria-label="View live shopping fullscreen"
          title="View fullscreen"
          onClick={() => {
            setFullscreenError(null);
            const requestFullscreen = frameRef.current?.requestFullscreen;
            if (!requestFullscreen) {
              setFullscreenError('Fullscreen is not available in this browser.');
              return;
            }
            void requestFullscreen.call(frameRef.current).catch((reason: unknown) => {
              setFullscreenError(reason instanceof Error ? reason.message : 'Unable to open fullscreen.');
            });
          }}
          className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950/75 text-white hover:bg-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <Maximize aria-hidden="true" className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label={audioMuted ? 'Unmute live audio' : 'Mute live audio'}
          aria-pressed={audioMuted}
          title={audioMuted ? 'Unmute' : 'Mute'}
          onClick={() => setAudioMuted((muted) => !muted)}
          className="absolute right-14 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950/75 text-white hover:bg-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {audioMuted ? <VolumeX aria-hidden="true" className="h-5 w-5" /> : <Volume2 aria-hidden="true" className="h-5 w-5" />}
        </button>
      </div>
      {tokenError || presenceError || fullscreenError ? (
        <div className="space-y-2 p-4">
          {tokenError ? <p role="alert" className="text-sm text-rose-200">{tokenError}</p> : null}
          {presenceError ? <p role="alert" className="text-sm text-amber-200">{presenceError}</p> : null}
          {fullscreenError ? <p role="status" className="text-sm text-amber-200">{fullscreenError}</p> : null}
          {tokenError ? (
            <button
              type="button"
              onClick={() => setTokenAttempt((attempt) => attempt + 1)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Retry connection
            </button>
          ) : null}
        </div>
      ) : null}
      {connectionState === ConnectionState.Reconnecting
        || connectionState === ConnectionState.SignalReconnecting ? (
          <p className="px-4 pb-3 text-sm text-amber-200" role="status">Reconnecting to the live stream…</p>
        ) : null}
      {connectionState === ConnectionState.Disconnected && !tokenError ? (
        <div className="px-4 pb-4">
          <p className="mb-2 text-sm text-amber-200" role="status">The live stream disconnected.</p>
          <button
            type="button"
            onClick={() => setTokenAttempt((attempt) => attempt + 1)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Reconnect
          </button>
        </div>
      ) : null}
    </section>
  );
}
