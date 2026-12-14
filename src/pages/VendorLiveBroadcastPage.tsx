import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, MediaDeviceFailure, Track, type LocalTrack, type Room } from 'livekit-client';
import { AlertCircle, ArrowLeft, Camera, CameraOff, Mic, MicOff, Radio, RefreshCw, Square } from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import { Badge, PrimaryButton, SecondaryButton } from '../components/common/Buttons';
import { ErrorState, SkeletonCard } from '../components/loading/LoadingComponents';
import VendorSidebar from '../components/layout/VendorSidebar';
import { VendorLiveBidActivity } from '../components/live/VendorLiveBidActivity';
import { getAuctionById, type AuctionResponse } from '../api/auctionApi';
import { useAuth } from '../context/AuthContext';
import {
  getLiveBroadcastStatus,
  getLiveHostToken,
  reconnectLiveBroadcast,
  startLiveBroadcast,
  stopLiveBroadcast,
  type LiveBroadcastStatus,
  type LiveKitTokenData,
} from '../api/liveBroadcastApi';
import {
  canManageVendorBroadcast,
  canStartBroadcast,
  isHostTokenEligible,
  startBroadcastAndGetHostToken,
} from '../components/live/vendorLiveBroadcastState';

type BroadcastAction = 'start' | 'reconnect' | 'stop';

const statusStyles: Record<LiveBroadcastStatus, string> = {
  NOT_STARTED: 'border-slate-400/20 bg-slate-500/10 text-slate-300',
  STARTING: 'border-blue-400/25 bg-blue-500/10 text-blue-200',
  LIVE: 'border-rose-400/25 bg-rose-500/10 text-rose-200',
  RECONNECTING: 'border-amber-400/25 bg-amber-500/10 text-amber-200',
  STOPPING: 'border-amber-400/25 bg-amber-500/10 text-amber-200',
  STOP_FAILED: 'border-rose-400/25 bg-rose-500/10 text-rose-200',
  STOPPED: 'border-slate-400/20 bg-slate-500/10 text-slate-300',
  FAILED: 'border-rose-400/25 bg-rose-500/10 text-rose-200',
};

function connectionLabel(state: ConnectionState): string {
  if (state === ConnectionState.Connected) return 'Connected';
  if (state === ConnectionState.Connecting) return 'Connecting';
  if (state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) return 'Reconnecting';
  return 'Disconnected';
}

function mediaFailureMessage(
  kind: MediaDeviceKind | undefined,
  failure: MediaDeviceFailure | undefined
): string {
  const device = kind === 'audioinput' ? 'Microphone' : 'Camera';
  if (failure === MediaDeviceFailure.PermissionDenied) return `${device} permission denied. Allow access in your browser settings.`;
  if (failure === MediaDeviceFailure.NotFound) return `No ${device.toLowerCase()} device was found. Connect a device and try again.`;
  if (failure === MediaDeviceFailure.DeviceInUse) return `${device} is unavailable because another application is using it.`;
  return `${device} could not be started. Check its permissions and availability.`;
}

function mediaToggleFailureMessage(reason: unknown, device: 'Camera' | 'Microphone'): string {
  const errorName = reason instanceof Error ? reason.name : '';
  if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
    return `${device} permission denied. Allow access in your browser settings.`;
  }
  if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
    return `No ${device.toLowerCase()} device was found. Connect a device and try again.`;
  }
  if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
    return `${device} is unavailable. Check whether another application is using it.`;
  }
  return `Unable to change ${device.toLowerCase()} state. Check its permissions and try again.`;
}

function VendorRoomControls({
  busy,
  mediaErrors,
  onConnectionState,
  onError,
  onMediaState,
  onRoomReady,
}: {
  busy: boolean;
  mediaErrors: { camera: string | null; microphone: string | null };
  onConnectionState: (state: ConnectionState) => void;
  onError: (message: string) => void;
  onMediaState: (cameraPublished: boolean, microphonePublished: boolean) => void;
  onRoomReady: (room: Room | null, sourceRoom: Room) => void;
}) {
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const { isCameraEnabled, isMicrophoneEnabled, localParticipant, microphoneTrack } = useLocalParticipant();
  const cameraTrack = useTracks([Track.Source.Camera]).find((track) => track.participant.isLocal);
  const cameraPublished = Boolean(isCameraEnabled && cameraTrack?.publication.track);
  const microphonePublished = Boolean(isMicrophoneEnabled && microphoneTrack?.track);

  useEffect(() => {
    onRoomReady(room, room);
    return () => onRoomReady(null, room);
  }, [onRoomReady, room]);

  useEffect(() => {
    onConnectionState(connectionState);
  }, [connectionState, onConnectionState]);

  useEffect(() => {
    onMediaState(cameraPublished, microphonePublished);
  }, [cameraPublished, microphonePublished, onMediaState]);

  const toggleCamera = async () => {
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch (reason) {
      onError(mediaToggleFailureMessage(reason, 'Camera'));
    }
  };

  const toggleMicrophone = async () => {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch (reason) {
      onError(mediaToggleFailureMessage(reason, 'Microphone'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-slate-950">
        {cameraTrack ? (
          <VideoTrack trackRef={cameraTrack} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Camera preview unavailable
          </div>
        )}
        <div className="absolute bottom-3 left-3 rounded-lg bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-white">
          Your camera
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
          <p className="text-slate-400">Camera</p>
          <p className={mediaErrors.camera ? 'mt-1 text-rose-200' : 'mt-1 text-white'}>
            {mediaErrors.camera || (cameraPublished ? 'Published' : isCameraEnabled ? 'Waiting for camera track' : 'Off')}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
          <p className="text-slate-400">Microphone</p>
          <p className={mediaErrors.microphone ? 'mt-1 text-rose-200' : 'mt-1 text-white'}>
            {mediaErrors.microphone || (microphonePublished ? 'Published' : isMicrophoneEnabled ? 'Waiting for microphone track' : 'Off')}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <SecondaryButton type="button" onClick={() => void toggleCamera()} disabled={busy || connectionState !== ConnectionState.Connected}>
          {isCameraEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
          {isCameraEnabled ? 'Turn camera off' : 'Turn camera on'}
        </SecondaryButton>
        <SecondaryButton type="button" onClick={() => void toggleMicrophone()} disabled={busy || connectionState !== ConnectionState.Connected}>
          {isMicrophoneEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          {isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}
        </SecondaryButton>
      </div>
      <RoomAudioRenderer />
    </div>
  );
}

export function VendorLiveBroadcastPage() {
  const { auctionId: auctionIdParam } = useParams();
  const auctionId = Number(auctionIdParam);
  const { user } = useAuth();
  const [auction, setAuction] = useState<AuctionResponse | null>(null);
  const [status, setStatus] = useState<LiveBroadcastStatus | null>(null);
  const [credentials, setCredentials] = useState<LiveKitTokenData | null>(null);
  const [connectionState, setConnectionState] = useState(ConnectionState.Disconnected);
  const [mediaPublished, setMediaPublished] = useState({ camera: false, microphone: false });
  const [mediaErrors, setMediaErrors] = useState<{ camera: string | null; microphone: string | null }>({ camera: null, microphone: null });
  const [loading, setLoading] = useState(true);
  const [auctionError, setAuctionError] = useState<string | null>(null);
  const [ownershipError, setOwnershipError] = useState<string | null>(null);
  const [ownershipWarning, setOwnershipWarning] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);
  const [stopNotice, setStopNotice] = useState<'confirmed' | 'pending' | 'unconfirmed' | null>(null);
  const [localMediaCleanupFailed, setLocalMediaCleanupFailed] = useState(false);
  const [action, setAction] = useState<BroadcastAction | null>(null);
  const [roomVersion, setRoomVersion] = useState(0);
  const actionInProgress = useRef(false);
  const roomRef = useRef<Room | null>(null);
  const statusRequestActive = useRef(false);
  const statusRequestVersion = useRef(0);

  const refreshStatus = useCallback(async () => {
    if (statusRequestActive.current) return;
    statusRequestActive.current = true;
    const requestVersion = ++statusRequestVersion.current;
    setStatusLoading(true);
    try {
      const result = await getLiveBroadcastStatus(auctionId);
      if (requestVersion === statusRequestVersion.current) {
        setStatus(result.status);
        setStatusError(null);
      }
    } catch (reason) {
      if (requestVersion === statusRequestVersion.current) {
        setStatusError(reason instanceof Error ? reason.message : 'Unable to load broadcast status.');
      }
    } finally {
      if (requestVersion === statusRequestVersion.current) {
        statusRequestActive.current = false;
        setStatusLoading(false);
      }
    }
  }, [auctionId]);

  useEffect(() => {
    if (!Number.isSafeInteger(auctionId) || auctionId <= 0) {
      setAuctionError('Invalid auction identifier.');
      setLoading(false);
      return;
    }

    let active = true;
    let interval: number | undefined;

    const loadAuction = async () => {
      try {
        const result = await getAuctionById(auctionId);
        if (!active) return;

        const authenticatedVendorId = [user?.vendorProfileId, user?.vendorId]
          .find((value) => value !== undefined && value !== null && String(value).trim() !== '');
        const auctionVendorId = result.vendorId;
        if (authenticatedVendorId !== undefined && authenticatedVendorId !== null && auctionVendorId !== undefined && auctionVendorId !== null) {
          if (String(authenticatedVendorId).trim() !== String(auctionVendorId).trim()) {
            setOwnershipError('You do not have access to manage broadcasts for this vendor auction.');
            return;
          }
          setOwnershipWarning('Frontend ownership check passed. Backend ownership authorization is still required.');
        } else {
          setOwnershipWarning('Auction ownership could not be verified in the frontend. Backend authorization is required.');
        }

        setAuction(result);
        await refreshStatus();
        if (active) {
          interval = window.setInterval(() => void refreshStatus(), 15000);
        }
      } catch (reason) {
        if (active) {
          setAuctionError(reason instanceof Error ? reason.message : 'Unable to load auction details.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadAuction();

    return () => {
      active = false;
      if (interval !== undefined) window.clearInterval(interval);
      statusRequestVersion.current += 1;
      statusRequestActive.current = false;
    };
  }, [auctionId, refreshStatus, user?.vendorId, user?.vendorProfileId]);

  useEffect(() => {
    if (stopNotice && status === 'STOPPED' && stopNotice !== 'confirmed') {
      setStopNotice('confirmed');
    } else if (stopNotice && status === 'STOP_FAILED' && stopNotice !== 'unconfirmed') {
      setStopNotice('unconfirmed');
    }
  }, [status, stopNotice]);

  const onRoomReady = useCallback((room: Room | null, sourceRoom: Room) => {
    if (room) {
      roomRef.current = room;
    } else if (roomRef.current === sourceRoom) {
      roomRef.current = null;
    }
  }, []);

  const onConnectionState = useCallback((nextState: ConnectionState) => {
    setConnectionState(nextState);
  }, []);

  const onLiveKitError = useCallback((error: Error) => {
    setBroadcastError(error.message || 'LiveKit connection failed.');
  }, []);

  const onMediaState = useCallback((cameraPublished: boolean, microphonePublished: boolean) => {
    setMediaPublished({ camera: cameraPublished, microphone: microphonePublished });
    setMediaErrors((current) => ({
      camera: cameraPublished ? null : current.camera,
      microphone: microphonePublished ? null : current.microphone,
    }));
  }, []);

  const beginAction = (nextAction: BroadcastAction): boolean => {
    if (actionInProgress.current) return false;
    actionInProgress.current = true;
    setAction(nextAction);
    setBroadcastError(null);
    return true;
  };

  const finishAction = () => {
    actionInProgress.current = false;
    setAction(null);
  };

  const disconnectCurrentRoom = async () => {
    const room = roomRef.current;
    if (!room) return;

    const localTracks = Array.from(room.localParticipant.trackPublications.values())
      .map((publication) => publication.track)
      .filter((track): track is LocalTrack => track !== undefined);

    let cleanupFailed = false;
    try {
      await room.disconnect(true);
    } catch {
      cleanupFailed = true;
    } finally {
      for (const track of localTracks) {
        try {
          track.stop();
        } catch {
          cleanupFailed = true;
          setBroadcastError((current) => current || 'Some local media tracks could not be stopped.');
        }
      }
      if (roomRef.current === room) roomRef.current = null;
    }
    if (cleanupFailed) throw new Error('Unable to confirm complete local media cleanup.');
  };

  const handleStart = async () => {
    if (!canManageVendorBroadcast(user?.type, ownershipError) || !canStartBroadcast(status) || !beginAction('start')) return;
    setConnectionState(ConnectionState.Connecting);

    try {
      const { started, token } = await startBroadcastAndGetHostToken(
        () => startLiveBroadcast(auctionId),
        () => getLiveHostToken(auctionId),
        setStatus
      );
      if (!token) {
        setConnectionState(ConnectionState.Disconnected);
        setBroadcastError(`Broadcast is ${started.status}; a host token was not requested.`);
        return;
      }

      const tokenData = token;
      if (!tokenData.serverUrl || !tokenData.token) {
        throw new Error('The backend did not return valid LiveKit connection details.');
      }
      setStopNotice(null);
      setLocalMediaCleanupFailed(false);
      setMediaErrors({ camera: null, microphone: null });
      setMediaPublished({ camera: false, microphone: false });
      setCredentials(tokenData);
    } catch (reason) {
      setConnectionState(ConnectionState.Disconnected);
      setBroadcastError(reason instanceof Error ? reason.message : 'Unable to start the broadcast.');
    } finally {
      finishAction();
    }
  };

  const handleReconnect = async () => {
    if (!status || !isHostTokenEligible(status) || !beginAction('reconnect')) return;

    try {
      const reconnected = await reconnectLiveBroadcast(auctionId);
      setStatus(reconnected.status);
      if (!isHostTokenEligible(reconnected.status)) {
        setBroadcastError(`Broadcast is ${reconnected.status}; a host token was not requested.`);
        return;
      }

      const tokenData = await getLiveHostToken(auctionId);
      if (!tokenData.serverUrl || !tokenData.token) {
        throw new Error('The backend did not return valid LiveKit connection details.');
      }

      await disconnectCurrentRoom();
      setConnectionState(ConnectionState.Connecting);
      setRoomVersion((version) => version + 1);
      setLocalMediaCleanupFailed(false);
      setMediaErrors({ camera: null, microphone: null });
      setMediaPublished({ camera: false, microphone: false });
      setCredentials(tokenData);
    } catch (reason) {
      setBroadcastError(reason instanceof Error ? reason.message : 'Unable to reconnect to the broadcast.');
    } finally {
      finishAction();
    }
  };

  const handleStop = async () => {
    if (!status || status === 'NOT_STARTED' || status === 'STOPPING' || status === 'STOPPED' || !beginAction('stop')) return;
    let stopOutcome: 'confirmed' | 'pending' | 'unconfirmed' = 'unconfirmed';
    setLocalMediaCleanupFailed(false);

    try {
      const stopped = await stopLiveBroadcast(auctionId);
      setStatus(stopped.status);
      stopOutcome = stopped.status === 'STOPPED' ? 'confirmed' : stopped.status === 'STOPPING' ? 'pending' : 'unconfirmed';
      if (stopped.status !== 'STOPPED') {
        setBroadcastError(stopped.status === 'STOP_FAILED'
          ? 'Backend could not confirm the stop. Local media will be stopped; retry Stop when available.'
          : `Backend returned ${stopped.status}. Local media will be stopped; backend stop is not yet confirmed.`);
      }
    } catch (reason) {
      setBroadcastError(reason instanceof Error ? reason.message : 'Unable to stop the broadcast.');
    } finally {
      try {
        await disconnectCurrentRoom();
      } catch {
        setLocalMediaCleanupFailed(true);
        setBroadcastError((current) => current || 'Local media disconnection failed. The backend stop result is shown separately.');
      }
      setCredentials(null);
      setConnectionState(ConnectionState.Disconnected);
      setMediaPublished({ camera: false, microphone: false });
      setRoomVersion((version) => version + 1);
      setStopNotice(stopOutcome);
      void refreshStatus();
      finishAction();
    }
  };

  const canReconnect = Boolean(
    status
    && isHostTokenEligible(status)
    && connectionState === ConnectionState.Disconnected
    && !statusError
    && !statusLoading
  );
  const canStop = Boolean(status && status !== 'NOT_STARTED' && status !== 'STOPPING' && status !== 'STOPPED');
  const mediaStatus = mediaErrors.camera || mediaErrors.microphone
    ? 'Publishing issue'
    : mediaPublished.camera && mediaPublished.microphone
      ? 'Camera and microphone publishing'
      : credentials
        ? 'Media not fully published'
        : 'Not connected';
  const connectionText = connectionLabel(connectionState);
  const connectionStyle = connectionState === ConnectionState.Connected
    ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
    : connectionState === ConnectionState.Reconnecting
      || connectionState === ConnectionState.SignalReconnecting
      || connectionState === ConnectionState.Connecting
      ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
      : 'border-slate-400/20 bg-slate-500/10 text-slate-300';

  const roomOptions = useMemo(() => ({ adaptiveStream: true, dynacast: true }), []);

  if (loading) {
    return (
      <SectionShell title="Live broadcast" subtitle="Preparing vendor broadcast controls">
        <SkeletonCard />
      </SectionShell>
    );
  }

  if (ownershipError) {
    return (
      <SectionShell title="Live broadcast" subtitle="Vendor auction broadcast controls">
        <ErrorState title="Auction access denied" description={ownershipError} />
        <Link to="/vendor/auction-analytics" className="mt-4 inline-flex items-center gap-2 text-sm text-blue-300 hover:text-blue-200">
          <ArrowLeft className="h-4 w-4" /> Back to auctions
        </Link>
      </SectionShell>
    );
  }

  if (auctionError || !auction) {
    return (
      <SectionShell title="Live broadcast" subtitle="Vendor auction broadcast controls">
        <ErrorState title="Auction unavailable" description={auctionError || 'Unable to load auction details.'} />
        <Link to="/vendor/auction-analytics" className="mt-4 inline-flex items-center gap-2 text-sm text-blue-300 hover:text-blue-200">
          <ArrowLeft className="h-4 w-4" /> Back to auctions
        </Link>
      </SectionShell>
    );
  }

  return (
    <SectionShell
      title="Live broadcast"
      subtitle="Manage video independently from auction bidding and lifecycle."
      breadcrumbs={[
        { label: 'Vendor', to: '/dashboards/vendor' },
        { label: 'Auction analytics', to: '/vendor/auction-analytics' },
        { label: 'Live broadcast' },
      ]}
    >
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-5">
          <Link to="/vendor/auction-analytics" className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to vendor auctions
          </Link>

          <section className="rounded-[24px] border border-white/10 bg-slate-900/70 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Auction #{auction.id}</p>
                <h1 className="mt-2 break-words text-2xl font-semibold text-white">{auction.title}</h1>
              </div>
              <div className="flex flex-wrap gap-2">
                {status ? (
                  <Badge className={statusStyles[status]}>Backend: {status.replace(/_/g, ' ')}</Badge>
                ) : (
                  <Badge>Broadcast status checking</Badge>
                )}
                <Badge className={connectionStyle}>Connection: {connectionText}</Badge>
              </div>
            </div>
            {credentials ? (
              <Badge className={`mt-3 ${mediaStatus === 'Camera and microphone publishing' ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/25 bg-amber-500/10 text-amber-200'}`}>
                Media: {mediaStatus}
              </Badge>
            ) : null}
            {ownershipWarning ? <p role="status" className="mt-4 text-sm text-amber-200">{ownershipWarning}</p> : null}
            {statusError ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <p role="alert" className="text-sm text-amber-200">{statusError}</p>
                <SecondaryButton type="button" onClick={() => void refreshStatus()} disabled={statusLoading}>
                  {statusLoading ? 'Checking status...' : 'Retry Status'}
                </SecondaryButton>
              </div>
            ) : null}
            {stopNotice === 'confirmed' ? (
              <p role="status" className="mt-4 text-sm text-emerald-200">
                Backend stop confirmed. {localMediaCleanupFailed ? 'Local media cleanup could not be confirmed.' : 'Local media is disconnected.'}
              </p>
            ) : stopNotice === 'pending' ? (
              <p role="status" className="mt-4 text-sm text-amber-200">
                Backend stop is pending confirmation. {localMediaCleanupFailed ? 'Local media cleanup could not be confirmed.' : 'Local media is disconnected.'}
              </p>
            ) : stopNotice === 'unconfirmed' ? (
              <p role="alert" className="mt-4 text-sm text-rose-200">
                {localMediaCleanupFailed ? 'Local media cleanup could not be confirmed.' : 'Local media is disconnected.'} The backend broadcast may still be active. Retry Stop when available.
              </p>
            ) : null}
          </section>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
            <section className="rounded-[24px] border border-white/10 bg-slate-900/70 p-4 sm:p-6">
              {credentials ? (
                <LiveKitRoom
                  key={roomVersion}
                  serverUrl={credentials.serverUrl}
                  token={credentials.token}
                  connect
                  audio
                  video
                  options={roomOptions}
                  onConnected={() => setConnectionState(ConnectionState.Connected)}
                  onDisconnected={() => setConnectionState(ConnectionState.Disconnected)}
                  onError={onLiveKitError}
                  onMediaDeviceFailure={(_failure, kind) => {
                    const message = mediaFailureMessage(kind, _failure);
                    setMediaErrors((current) => kind === 'audioinput'
                      ? { ...current, microphone: message }
                      : { ...current, camera: message });
                  }}
                  className="space-y-4"
                >
                  <VendorRoomControls
                    busy={action !== null}
                    mediaErrors={mediaErrors}
                    onConnectionState={onConnectionState}
                    onError={setBroadcastError}
                    onMediaState={onMediaState}
                    onRoomReady={onRoomReady}
                  />
                </LiveKitRoom>
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-2xl border border-dashed border-white/15 bg-slate-950/70 px-6 text-center text-sm text-slate-400">
                  Camera and microphone preview will appear after you go live.
                </div>
              )}
            </section>

            <div className="space-y-5">
              <section className="space-y-4 rounded-[24px] border border-white/10 bg-slate-900/70 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-200">
                    <Radio className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-semibold text-white">Broadcast controls</h2>
                    <p className="text-sm text-slate-400">Video controls do not change the auction.</p>
                  </div>
                </div>

                {broadcastError ? (
                  <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 text-sm text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{broadcastError}</span>
                  </div>
                ) : null}

                <div className="space-y-3">
                  <PrimaryButton
                    type="button"
                    onClick={() => void handleStart()}
                    disabled={action !== null || statusLoading || Boolean(statusError) || !canManageVendorBroadcast(user?.type, ownershipError) || !canStartBroadcast(status)}
                    icon={<Radio className="h-4 w-4" />}
                  >
                    {action === 'start' ? 'Starting broadcast...' : 'Go Live'}
                  </PrimaryButton>
                  {canReconnect ? (
                    <SecondaryButton
                      type="button"
                      onClick={() => void handleReconnect()}
                      disabled={action !== null}
                      icon={<RefreshCw className={`h-4 w-4 ${action === 'reconnect' ? 'animate-spin' : ''}`} />}
                    >
                      {action === 'reconnect' ? 'Reconnecting...' : 'Reconnect'}
                    </SecondaryButton>
                  ) : null}
                  {canStop ? (
                    <SecondaryButton
                      type="button"
                      onClick={() => void handleStop()}
                      disabled={action !== null}
                      icon={<Square className="h-4 w-4" />}
                      className="border-rose-400/25 text-rose-200 hover:bg-rose-500/10"
                    >
                      {action === 'stop' ? 'Stopping broadcast...' : 'Stop Broadcast'}
                    </SecondaryButton>
                  ) : null}
                </div>

                <p className="text-xs leading-5 text-slate-400">
                  Stopping the broadcast disconnects video and audio only. It does not end or cancel this auction.
                </p>
              </section>
              <VendorLiveBidActivity auctionId={auction.id} />
            </div>
          </div>
        </main>
      </div>
    </SectionShell>
  );
}
