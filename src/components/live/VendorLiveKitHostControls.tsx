import { useEffect, type ReactNode } from 'react';
import {
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, MediaDeviceFailure, Track, type LocalTrack, type Room } from 'livekit-client';
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { SecondaryButton } from '../common/Buttons';

export function connectionLabel(state: ConnectionState): string {
  if (state === ConnectionState.Connected) return 'Connected';
  if (state === ConnectionState.Connecting) return 'Connecting';
  if (state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) return 'Reconnecting';
  return 'Disconnected';
}

export function mediaFailureMessage(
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

export async function disconnectLocalLiveKitRoom(
  room: Room | null,
  onTrackStopFailure?: () => void
): Promise<void> {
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
        onTrackStopFailure?.();
      }
    }
  }

  if (cleanupFailed) throw new Error('Unable to confirm complete local media cleanup.');
}

export function VendorLiveKitHostControls({
  overlay,
  cameraLabel = 'Your camera',
  compact = false,
  busy,
  mediaErrors,
  onConnectionState,
  onError,
  onMediaState,
  onRoomReady,
}: {
  overlay?: ReactNode;
  cameraLabel?: string;
  compact?: boolean;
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
    <div className={compact ? 'space-y-2' : 'space-y-4'}>
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-slate-950">
        {cameraTrack ? (
          <VideoTrack trackRef={cameraTrack} className={`h-full w-full ${compact ? 'object-contain' : 'object-cover'}`} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Camera preview unavailable
          </div>
        )}
        <div className="absolute left-3 top-3 rounded-lg bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-white">
          {cameraLabel}
        </div>
        {overlay}
      </div>
      <div className={`grid ${compact ? 'gap-2 text-xs' : 'gap-3 text-sm'} sm:grid-cols-2`} aria-live="polite">
        <div className={`rounded-xl border border-white/10 bg-white/5 ${compact ? 'p-2' : 'p-3'}`}>
          <p className="text-slate-400">Camera</p>
          <p className={`${compact ? '' : 'mt-1 '}${mediaErrors.camera ? 'text-rose-200' : 'text-white'}`}>
            {mediaErrors.camera || (cameraPublished ? 'Published' : isCameraEnabled ? 'Waiting for camera track' : 'Off')}
          </p>
        </div>
        <div className={`rounded-xl border border-white/10 bg-white/5 ${compact ? 'p-2' : 'p-3'}`}>
          <p className="text-slate-400">Microphone</p>
          <p className={`${compact ? '' : 'mt-1 '}${mediaErrors.microphone ? 'text-rose-200' : 'text-white'}`}>
            {mediaErrors.microphone || (microphonePublished ? 'Published' : isMicrophoneEnabled ? 'Waiting for microphone track' : 'Off')}
          </p>
        </div>
      </div>
      <div className={`flex flex-wrap ${compact ? 'gap-2' : 'gap-3'}`}>
        <SecondaryButton type="button" className={compact ? '!min-h-11 !px-2.5 !py-1 text-xs xl:!min-h-9' : undefined} onClick={() => void toggleCamera()} disabled={busy || connectionState !== ConnectionState.Connected}>
          {isCameraEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
          {isCameraEnabled ? 'Turn camera off' : 'Turn camera on'}
        </SecondaryButton>
        <SecondaryButton type="button" className={compact ? '!min-h-11 !px-2.5 !py-1 text-xs xl:!min-h-9' : undefined} onClick={() => void toggleMicrophone()} disabled={busy || connectionState !== ConnectionState.Connected}>
          {isMicrophoneEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          {isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}
        </SecondaryButton>
      </div>
      <RoomAudioRenderer />
    </div>
  );
}
