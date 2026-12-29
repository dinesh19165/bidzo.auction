import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Clock3,
  Eye,
  Maximize,
  Package,
  Pin,
  Radio,
  RefreshCw,
  Send,
  Square,
} from 'lucide-react';
import { LiveKitRoom } from '@livekit/components-react';
import { ConnectionState, type Room } from 'livekit-client';
import { SectionShell } from '../components/SectionShell';
import { Badge, PrimaryButton, SecondaryButton } from '../components/common/Buttons';
import { Card } from '../components/common/Card';
import VendorSidebar from '../components/layout/VendorSidebar';
import { ErrorState, SkeletonCard } from '../components/loading/LoadingComponents';
import { ApiError } from '../api/apiClient';
import {
  consumeLiveSellingSessionEvents,
  endLiveSellingSession,
  extendLiveSellingSession,
  getLiveSellingChat,
  getLiveSellingHostToken,
  getLiveSellingSessionProducts,
  getLiveSellingViewerCount,
  getVendorLiveSellingSessions,
  getVendorProductVariants,
  pinLiveSellingSessionProduct,
  sendLiveSellingChatMessage,
  startLiveSellingSession,
} from '../api/liveSellingApi';
import type {
  LiveSellingChatMessage,
  LiveSellingRealtimeEvent,
  LiveSellingSession,
  LiveSellingSessionProduct,
  LiveSellingHostToken,
  VendorLiveSellingProductVariant,
} from '../types/liveSelling';
import { formatLiveSellingCurrency, getLiveSellingDiscount } from '../utils/liveSelling';
import {
  connectionLabel,
  disconnectLocalLiveKitRoom,
  mediaFailureMessage,
  VendorLiveKitHostControls,
} from '../components/live/VendorLiveKitHostControls';
import { useAuth } from '../context/AuthContext';

type BroadcastAction = 'start' | 'reconnect' | 'extend' | 'end';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function chatMessageFromEvent(value: Record<string, unknown>): LiveSellingChatMessage | null {
  if (typeof value.id !== 'number'
    || typeof value.sessionId !== 'number'
    || typeof value.senderUserId !== 'number'
    || typeof value.senderName !== 'string'
    || typeof value.messageText !== 'string'
    || typeof value.sentAt !== 'string') {
    return null;
  }
  return {
    id: value.id,
    sessionId: value.sessionId,
    senderUserId: value.senderUserId,
    senderName: value.senderName,
    messageText: value.messageText,
    sentAt: value.sentAt,
  };
}

function sessionProductFromEvent(value: Record<string, unknown>): LiveSellingSessionProduct | null {
  if (typeof value.id !== 'number'
    || typeof value.sessionId !== 'number'
    || typeof value.productId !== 'number'
    || typeof value.productVariantId !== 'number'
    || (typeof value.livePrice !== 'number' && typeof value.livePrice !== 'string')) {
    return null;
  }
  const product: LiveSellingSessionProduct = {
    id: value.id,
    sessionId: value.sessionId,
    productId: value.productId,
    productVariantId: value.productVariantId,
    livePrice: value.livePrice,
  };
  if (typeof value.displayOrder === 'number' || value.displayOrder === null) product.displayOrder = value.displayOrder;
  if (typeof value.pinned === 'boolean' || value.pinned === null) product.pinned = value.pinned;
  if (typeof value.active === 'boolean' || value.active === null) product.active = value.active;
  if (typeof value.initialAvailableQuantity === 'number' || value.initialAvailableQuantity === null) {
    product.initialAvailableQuantity = value.initialAvailableQuantity;
  }
  if (typeof value.reservedQuantity === 'number' || value.reservedQuantity === null) product.reservedQuantity = value.reservedQuantity;
  if (typeof value.soldQuantity === 'number' || value.soldQuantity === null) product.soldQuantity = value.soldQuantity;
  if (typeof value.remainingQuantity === 'number' || value.remainingQuantity === null) product.remainingQuantity = value.remainingQuantity;
  return product;
}

function sessionStatusClass(status: LiveSellingSession['status']): string {
  if (status === 'LIVE') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (status === 'STARTING') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (status === 'ENDING') return 'border-amber-200 bg-amber-50 text-amber-800';
  if (status === 'ENDED') return 'border-slate-200 bg-slate-100 text-slate-700';
  if (status === 'FAILED' || status === 'CANCELLED') return 'border-rose-200 bg-rose-50 text-rose-800';
  return 'border-blue-200 bg-blue-50 text-blue-800';
}

function countdownLabel(endAt: string | null | undefined, now: number): string {
  if (!endAt) return '--:--:--';
  const endTime = new Date(endAt).getTime();
  if (!Number.isFinite(endTime)) return '--:--:--';
  const seconds = Math.max(0, Math.ceil((endTime - now) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return [hours, minutes, remainingSeconds].map((part) => String(part).padStart(2, '0')).join(':');
}

function messageTime(sentAt: string): string {
  const date = new Date(sentAt);
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function mergeMessage(
  current: LiveSellingChatMessage[],
  incoming: LiveSellingChatMessage
): LiveSellingChatMessage[] {
  if (current.some((message) => message.id === incoming.id)) return current;
  return [...current, incoming].sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
}

export function VendorLiveSellingBroadcastPage() {
  const { sessionId: sessionIdParam } = useParams();
  const sessionId = Number(sessionIdParam);
  const validSessionId = Number.isSafeInteger(sessionId) && sessionId > 0;
  const { user, authReady } = useAuth();
  const [session, setSession] = useState<LiveSellingSession | null>(null);
  const [products, setProducts] = useState<LiveSellingSessionProduct[]>([]);
  const [variants, setVariants] = useState<Record<number, VendorLiveSellingProductVariant>>({});
  const [chat, setChat] = useState<LiveSellingChatMessage[]>([]);
  const [viewerCount, setViewerCount] = useState(0);
  const [messageDraft, setMessageDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [productError, setProductError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [cleanupError, setCleanupError] = useState<string | null>(null);
  const [chatSending, setChatSending] = useState(false);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [action, setAction] = useState<BroadcastAction | null>(null);
  const [connectionState, setConnectionState] = useState(ConnectionState.Disconnected);
  const [mediaErrors, setMediaErrors] = useState<{ camera: string | null; microphone: string | null }>({
    camera: null,
    microphone: null,
  });
  const [mediaPublished, setMediaPublished] = useState({ camera: false, microphone: false });
  const [credentials, setCredentials] = useState<LiveSellingHostToken | null>(null);
  const [roomVersion, setRoomVersion] = useState(0);
  const [now, setNow] = useState(Date.now());
  const activeRef = useRef(false);
  const roomRef = useRef<Room | null>(null);
  const cleaningRoomsRef = useRef(new WeakSet<Room>());
  const videoFrameRef = useRef<HTMLDivElement | null>(null);
  const roomOptions = useMemo(() => ({ adaptiveStream: true, dynacast: true }), []);

  const refreshSession = useCallback(async () => {
    const sessions = await getVendorLiveSellingSessions();
    const ownedSession = sessions.find((item) => item.id === sessionId);
    if (!ownedSession) throw new Error('This session was not found in your vendor account.');
    if (activeRef.current) {
      setSession(ownedSession);
      setLoadError(null);
    }
    return ownedSession;
  }, [sessionId]);

  const refreshProducts = useCallback(async () => {
    try {
      const sessionProducts = await getLiveSellingSessionProducts(sessionId);
      const productIds = [...new Set(sessionProducts.map((item) => item.productId))];
      const results = await Promise.all(productIds.map(async (productId) => {
        try {
          return { productId, rows: await getVendorProductVariants(productId), error: null };
        } catch (reason) {
          return {
            productId,
            rows: [] as VendorLiveSellingProductVariant[],
            error: reason instanceof Error ? reason.message : 'Unable to load product details.',
          };
        }
      }));
      if (!activeRef.current) return;
      const nextVariants: Record<number, VendorLiveSellingProductVariant> = {};
      const errors: string[] = [];
      for (const result of results) {
        for (const variant of result.rows) nextVariants[variant.productVariantId] = variant;
        if (result.error) errors.push(`Product #${result.productId}: ${result.error}`);
      }
      setProducts(sessionProducts);
      setVariants(nextVariants);
      setProductError(errors.length > 0 ? errors.join(' ') : null);
    } catch (reason) {
      if (activeRef.current) {
        setProductError(reason instanceof Error ? reason.message : 'Unable to load session products.');
      }
    }
  }, [sessionId]);

  const refreshViewerCount = useCallback(async () => {
    try {
      const result = await getLiveSellingViewerCount(sessionId);
      if (activeRef.current) setViewerCount(result.viewerCount);
    } catch (reason) {
      if (activeRef.current) {
        setRealtimeError(reason instanceof Error ? reason.message : 'Unable to load viewer count.');
      }
    }
  }, [sessionId]);

  const refreshChat = useCallback(async () => {
    try {
      const messages = await getLiveSellingChat(sessionId, 0, 100);
      if (activeRef.current) {
        setChat((current) => messages.reduce(mergeMessage, current.length === 0 ? [] : current));
        setChatError(null);
      }
    } catch (reason) {
      if (activeRef.current) {
        setChatError(reason instanceof Error ? reason.message : 'Unable to load chat messages.');
      }
    }
  }, [sessionId]);

  useEffect(() => {
    if (!validSessionId) {
      setLoadError('Invalid Live Selling session ID.');
      setLoading(false);
      return;
    }

    activeRef.current = true;
    setLoading(true);
    void Promise.all([
      refreshSession().catch((reason: unknown) => {
        if (activeRef.current) setLoadError(reason instanceof Error ? reason.message : 'Unable to load this session.');
      }),
      refreshProducts(),
      refreshViewerCount(),
      refreshChat(),
    ]).finally(() => {
      if (activeRef.current) setLoading(false);
    });

    const sessionTimer = window.setInterval(() => {
      void refreshSession().catch((reason: unknown) => {
        if (activeRef.current) setLoadError(reason instanceof Error ? reason.message : 'Unable to refresh this session.');
      });
      void refreshViewerCount();
      void refreshProducts();
    }, 15000);
    const clockTimer = window.setInterval(() => setNow(Date.now()), 1000);

    return () => {
      activeRef.current = false;
      window.clearInterval(sessionTimer);
      window.clearInterval(clockTimer);
    };
  }, [refreshChat, refreshProducts, refreshSession, refreshViewerCount, validSessionId]);

  const handleRealtimeEvent = useCallback((event: LiveSellingRealtimeEvent) => {
    if (event.event === 'connected') {
      setRealtimeConnected(true);
      setRealtimeError(null);
      return;
    }

    if (!isRecord(event.data)) return;
    if (event.event === 'chat') {
      const message = chatMessageFromEvent(event.data);
      if (message) {
        setChat((current) => mergeMessage(current, message));
      }
    } else if (event.event === 'viewer-count') {
      const count = event.data.viewerCount;
      if (typeof count === 'number' && Number.isFinite(count)) setViewerCount(count);
    } else if (event.event === 'product-pinned' || event.event === 'stock-updated') {
      const updatedProduct = sessionProductFromEvent(event.data);
      if (updatedProduct) {
        setProducts((current) => current.map((item) => {
          if (item.id === updatedProduct.id) return { ...item, ...updatedProduct };
          return event.event === 'product-pinned' ? { ...item, pinned: false } : item;
        }));
        if (event.event === 'product-pinned') {
          setSession((current) => current
            ? { ...current, pinnedSessionProductId: updatedProduct.id }
            : current);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!session || (session.status !== 'LIVE' && session.status !== 'STARTING')) {
      setRealtimeConnected(false);
      return;
    }
    const controller = new AbortController();
    let retryTimer: number | undefined;
    let active = true;

    const connect = async () => {
      while (active && !controller.signal.aborted) {
        setRealtimeConnected(false);
        try {
          await consumeLiveSellingSessionEvents(sessionId, handleRealtimeEvent, controller.signal);
        } catch (reason) {
          if (!active || controller.signal.aborted) return;
          setRealtimeError(reason instanceof Error ? reason.message : 'Live updates disconnected.');
          if (reason instanceof ApiError && (reason.status === 401 || reason.status === 403)) return;
        }
        if (!active || controller.signal.aborted) return;
        retryTimer = window.setTimeout(() => {
          retryTimer = undefined;
          void connect();
        }, 3000);
        return;
      }
    };

    void connect();
    return () => {
      active = false;
      controller.abort();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [handleRealtimeEvent, session?.status, sessionId]);

  const disconnectRoom = useCallback(async (room = roomRef.current) => {
    if (!room || cleaningRoomsRef.current.has(room)) return;
    cleaningRoomsRef.current.add(room);
    try {
      await disconnectLocalLiveKitRoom(room, () => {
        setCleanupError('Some local media tracks could not be stopped.');
      });
    } finally {
      if (roomRef.current === room) roomRef.current = null;
    }
  }, []);

  const onRoomReady = useCallback((room: Room | null, sourceRoom: Room) => {
    if (room) {
      roomRef.current = room;
    } else if (roomRef.current === sourceRoom) {
      void disconnectRoom(sourceRoom).catch((reason: unknown) => {
        console.error('Unable to clean up Live Selling media after room unmount.', reason);
        setCleanupError(reason instanceof Error ? reason.message : 'Unable to clean up local media.');
      });
    }
  }, [disconnectRoom]);

  useEffect(() => {
    if (!session || session.status === 'LIVE' || session.status === 'STARTING' || !credentials) return;
    void disconnectRoom().then(() => setCredentials(null)).catch((reason: unknown) => {
      setCleanupError(reason instanceof Error ? reason.message : 'Unable to clean up local media.');
      setCredentials(null);
    });
  }, [credentials, disconnectRoom, session]);

  const acceptHostToken = (token: LiveSellingHostToken, currentSession: LiveSellingSession) => {
    if (!token.serverUrl || !token.token || !token.roomName) {
      throw new Error('The backend did not return valid LiveKit connection details.');
    }
    if (currentSession.roomName && token.roomName !== currentSession.roomName) {
      throw new Error('The host token room does not match this Live Selling session.');
    }
    setCredentials(token);
    setRoomVersion((version) => version + 1);
    setConnectionState(ConnectionState.Connecting);
    setMediaErrors({ camera: null, microphone: null });
    setMediaPublished({ camera: false, microphone: false });
    setBroadcastError(null);
  };

  const startBroadcast = async () => {
    if (!session || action !== null || products.length === 0 || productError) return;
    setAction('start');
    setBroadcastError(null);
    try {
      let currentSession = session;
      if (currentSession.status !== 'LIVE' && currentSession.status !== 'STARTING') {
        currentSession = await startLiveSellingSession(sessionId);
        setSession(currentSession);
      }
      if (currentSession.status !== 'LIVE' && currentSession.status !== 'STARTING') {
        throw new Error(`The backend returned session status ${currentSession.status}; host video was not started.`);
      }
      acceptHostToken(await getLiveSellingHostToken(sessionId), currentSession);
    } catch (reason) {
      setConnectionState(ConnectionState.Disconnected);
      setBroadcastError(reason instanceof Error ? reason.message : 'Unable to start the Live Selling broadcast.');
    } finally {
      setAction(null);
    }
  };

  const reconnect = async () => {
    if (!session || action !== null || (session.status !== 'LIVE' && session.status !== 'STARTING')) return;
    setAction('reconnect');
    setBroadcastError(null);
    try {
      await disconnectRoom();
      const token = await getLiveSellingHostToken(sessionId);
      acceptHostToken(token, session);
    } catch (reason) {
      setConnectionState(ConnectionState.Disconnected);
      setBroadcastError(reason instanceof Error ? reason.message : 'Unable to reconnect to the Live Selling broadcast.');
    } finally {
      setAction(null);
    }
  };

  const endBroadcast = async () => {
    if (!session || action !== null || (session.status !== 'LIVE' && session.status !== 'STARTING')) return;
    if (!window.confirm('End this Live Selling session and disconnect the broadcast?')) return;
    setAction('end');
    setBroadcastError(null);
    let backendEnded = false;
    try {
      setSession(await endLiveSellingSession(sessionId));
      backendEnded = true;
    } catch (reason) {
      setBroadcastError(reason instanceof Error
        ? `${reason.message} Local media will still be disconnected; retry End if the session remains live.`
        : 'Unable to end the session. Local media will still be disconnected.');
    } finally {
      try {
        await disconnectRoom();
      } catch (reason) {
        setCleanupError(reason instanceof Error ? reason.message : 'Unable to clean up local media.');
      }
      setCredentials(null);
      setConnectionState(ConnectionState.Disconnected);
      setMediaPublished({ camera: false, microphone: false });
      if (backendEnded) void refreshSession();
      setAction(null);
    }
  };

  const extend = async () => {
    if (!session || action !== null || session.status !== 'LIVE') return;
    setAction('extend');
    setBroadcastError(null);
    try {
      setSession(await extendLiveSellingSession(sessionId));
    } catch (reason) {
      setBroadcastError(reason instanceof Error ? reason.message : 'Unable to extend the session.');
    } finally {
      setAction(null);
    }
  };

  const pinProduct = async (item: LiveSellingSessionProduct) => {
    if (action !== null || busyProductId !== null || !session
      || (session.status !== 'LIVE' && session.status !== 'STARTING')) return;
    setBusyProductId(item.id);
    setProductError(null);
    try {
      const pinned = await pinLiveSellingSessionProduct(sessionId, item.id);
      setProducts((current) => current.map((product) => product.id === pinned.id
        ? { ...product, ...pinned }
        : { ...product, pinned: false }));
      setSession((current) => current ? { ...current, pinnedSessionProductId: pinned.id } : current);
    } catch (reason) {
      setProductError(reason instanceof Error ? reason.message : 'Unable to pin this product.');
    } finally {
      setBusyProductId(null);
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const messageText = messageDraft.trim();
    if (!messageText || messageText.length > 1000 || chatSending) return;
    setChatSending(true);
    setChatError(null);
    try {
      const message = await sendLiveSellingChatMessage(sessionId, messageText);
      setChat((current) => mergeMessage(current, message));
      setMessageDraft('');
    } catch (reason) {
      setChatError(reason instanceof Error ? reason.message : 'Unable to send the chat message.');
    } finally {
      setChatSending(false);
    }
  };

  if (!authReady) {
    return <SectionShell title="Live Selling studio" subtitle="Checking vendor access"><SkeletonCard /></SectionShell>;
  }
  if (!user || user.type !== 'vendor') return <Navigate to="/vendor/live-selling" replace />;
  if (!validSessionId) {
    return <SectionShell title="Live Selling studio" subtitle="Vendor broadcast controls">
      <ErrorState title="Invalid session" description="A valid Live Selling session ID is required." />
    </SectionShell>;
  }
  if (loading) {
    return <SectionShell title="Live Selling studio" subtitle="Preparing the vendor broadcast">
      <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]"><VendorSidebar /><div className="space-y-5"><SkeletonCard /><SkeletonCard /></div></div>
    </SectionShell>;
  }
  if (loadError || !session) {
    return <SectionShell title="Live Selling studio" subtitle="Vendor broadcast controls">
      <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <VendorSidebar />
        <div>
          <ErrorState title="Session unavailable" description={loadError || 'Unable to load this session.'} />
          <Link to="/vendor/live-selling" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-700">
            <ArrowLeft className="h-4 w-4" /> Back to Live Selling
          </Link>
        </div>
      </div>
    </SectionShell>;
  }

  const isLive = session.status === 'LIVE' || session.status === 'STARTING';
  const isTerminal = session.status === 'ENDED' || session.status === 'CANCELLED' || session.status === 'FAILED';
  const extensionsUsed = session.extensionCount ?? 0;
  const extensionsLeft = Math.max(0, 2 - extensionsUsed);
  const countdown = countdownLabel(session.effectiveEndAt, now);
  const connectionText = connectionLabel(connectionState);
  const connectionClass = connectionState === ConnectionState.Connected
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : connectionState === ConnectionState.Connecting
      || connectionState === ConnectionState.Reconnecting
      || connectionState === ConnectionState.SignalReconnecting
      ? 'border-amber-200 bg-amber-50 text-amber-800'
      : 'border-slate-200 bg-slate-100 text-slate-700';
  const canStart = !isTerminal && (session.status === 'DRAFT' || session.status === 'SCHEDULED')
    && (!session.scheduledStartAt || new Date(session.scheduledStartAt).getTime() <= now);
  const pinnedProductId = session.pinnedSessionProductId
    ?? products.find((item) => item.pinned)?.id
    ?? null;
  const pinnedProduct = products.find((item) => item.id === pinnedProductId) ?? null;
  const pinnedVariant = pinnedProduct ? variants[pinnedProduct.productVariantId] : undefined;

  return (
    <SectionShell
      title="Live Selling studio"
      subtitle="Host your Live Selling session and manage products, viewers, and chat."
      breadcrumbs={[
        { label: 'Vendor', to: '/dashboards/vendor' },
        { label: 'Live Selling', to: '/vendor/live-selling' },
        { label: session.title },
        { label: 'Broadcast studio' },
      ]}
    >
      <div className="grid min-w-0 gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <VendorSidebar />
        <main className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link to={`/vendor/live-selling/${session.id}`} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900">
              <ArrowLeft className="h-4 w-4" /> Session details
            </Link>
            <div className="flex flex-wrap gap-2">
              <Badge className={sessionStatusClass(session.status)}>{session.status}</Badge>
              {session.status === 'LIVE' ? <Badge className="border-rose-200 bg-rose-50 text-rose-800">LIVE</Badge> : null}
              <Badge className={connectionClass}>Connection: {connectionText}</Badge>
            </div>
          </div>

          {(broadcastError || cleanupError) ? (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{[broadcastError, cleanupError].filter(Boolean).join(' ')}</span>
            </div>
          ) : null}

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.8fr)]">
            <section className="min-w-0 space-y-4">
              <Card className="overflow-hidden p-0">
                <div ref={videoFrameRef} className="relative bg-slate-950 p-3 sm:p-4">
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
                      onError={(error) => {
                        setConnectionState(ConnectionState.Disconnected);
                        setBroadcastError(error.message || 'LiveKit connection failed.');
                      }}
                      onMediaDeviceFailure={(failure, kind) => {
                        const message = mediaFailureMessage(kind, failure);
                        setMediaErrors((current) => kind === 'audioinput'
                          ? { ...current, microphone: message }
                          : { ...current, camera: message });
                      }}
                      className="space-y-4"
                    >
                      <VendorLiveKitHostControls
                        cameraLabel="Live Selling camera"
                        busy={action !== null}
                        mediaErrors={mediaErrors}
                        onConnectionState={setConnectionState}
                        onError={setBroadcastError}
                        onMediaState={(camera, microphone) => {
                          setMediaPublished({ camera, microphone });
                          setMediaErrors((current) => ({
                            camera: camera ? null : current.camera,
                            microphone: microphone ? null : current.microphone,
                          }));
                        }}
                        onRoomReady={onRoomReady}
                      />
                    </LiveKitRoom>
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-white/20 px-5 text-center text-sm text-slate-300">
                      Camera preview appears after you connect to this Live Selling room.
                    </div>
                  )}
                  <div className="absolute right-6 top-6 z-10 flex gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/80 px-2.5 py-1.5 text-xs font-semibold text-white">
                      <Eye className="h-3.5 w-3.5" /> {viewerCount} viewers
                    </span>
                    <button
                      type="button"
                      aria-label="View broadcast fullscreen"
                      title="View fullscreen"
                      onClick={() => {
                        setFullscreenError(null);
                        const requestFullscreen = videoFrameRef.current?.requestFullscreen;
                        if (!requestFullscreen) {
                          setFullscreenError('Fullscreen is not available in this browser.');
                          return;
                        }
                        void requestFullscreen.call(videoFrameRef.current).catch((reason: unknown) => {
                          setFullscreenError(reason instanceof Error ? reason.message : 'Unable to enter fullscreen.');
                        });
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/80 text-white hover:bg-slate-800"
                    >
                      <Maximize className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="absolute left-6 top-6 z-10 flex items-center gap-2">
                    <span className={`rounded-lg px-2.5 py-1.5 text-xs font-bold tracking-wider ${session.status === 'LIVE' ? 'bg-rose-600 text-white' : 'bg-slate-950/80 text-slate-200'}`}>
                      {session.status === 'LIVE' ? 'LIVE' : session.status}
                    </span>
                  </div>
                  {fullscreenError ? <p role="status" className="px-2 pb-2 text-sm text-rose-700">{fullscreenError}</p> : null}
                </div>
              </Card>

              <Card>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Session #{session.id}</p>
                    <h1 className="mt-1 break-words text-xl font-bold text-slate-950">{session.title}</h1>
                    {session.description ? <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{session.description}</p> : null}
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                    <Clock3 className="h-4 w-4 text-blue-700" />
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-slate-500">Time remaining</p>
                      <p className="font-mono text-lg font-bold tabular-nums text-slate-950">{countdown}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {!isLive && !isTerminal ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void startBroadcast()}
                      disabled={action !== null || !canStart || products.length === 0 || Boolean(productError)}
                      icon={<Radio className="h-4 w-4" />}
                    >
                      {action === 'start' ? 'Starting broadcast…' : 'Start Broadcast'}
                    </PrimaryButton>
                  ) : null}
                  {isLive && !credentials ? (
                    <PrimaryButton type="button" onClick={() => void startBroadcast()} disabled={action !== null || products.length === 0 || Boolean(productError)} icon={<Radio className="h-4 w-4" />}>
                      {action === 'start' ? 'Connecting…' : 'Connect to Broadcast'}
                    </PrimaryButton>
                  ) : null}
                  {isLive && credentials && connectionState === ConnectionState.Disconnected ? (
                    <SecondaryButton type="button" onClick={() => void reconnect()} disabled={action !== null} icon={<RefreshCw className="h-4 w-4" />}>
                      {action === 'reconnect' ? 'Reconnecting…' : 'Reconnect'}
                    </SecondaryButton>
                  ) : null}
                  {isLive ? (
                    <SecondaryButton type="button" onClick={() => void endBroadcast()} disabled={action !== null} icon={<Square className="h-4 w-4" />} className="border-rose-200 text-rose-700 hover:bg-rose-50">
                      {action === 'end' ? 'Ending…' : 'End Broadcast'}
                    </SecondaryButton>
                  ) : null}
                  {session.status === 'LIVE' ? (
                    <SecondaryButton type="button" onClick={() => void extend()} disabled={action !== null || extensionsLeft === 0} icon={<Clock3 className="h-4 w-4" />}>
                      {action === 'extend' ? 'Extending…' : 'Extend by 15 minutes'}
                    </SecondaryButton>
                  ) : null}
                  <span className="text-xs text-slate-500">{extensionsLeft} of 2 extensions available</span>
                  {mediaPublished.camera || mediaPublished.microphone ? (
                    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                      {mediaPublished.camera && mediaPublished.microphone
                        ? 'Camera and microphone publishing'
                        : mediaPublished.camera ? 'Camera publishing' : 'Microphone publishing'}
                    </Badge>
                  ) : null}
                </div>
                {session.status === 'SCHEDULED' && session.scheduledStartAt && new Date(session.scheduledStartAt).getTime() > now
                  ? <p className="mt-3 text-sm text-amber-800">This session can start at its scheduled time.</p>
                  : null}
                {products.length === 0 && !productError && !isLive
                  ? <p className="mt-3 text-sm text-amber-800">Add at least one eligible Direct Buy variant before starting the broadcast.</p>
                  : null}
                {productError ? <p role="alert" className="mt-3 text-sm text-rose-700">{productError}</p> : null}
                {realtimeError ? <p role="status" className="mt-3 text-sm text-amber-800">Live updates: {realtimeError}</p> : null}
                {isLive ? <p className="mt-2 text-xs text-slate-500">Live updates {realtimeConnected ? 'connected' : 'reconnecting'}; session and viewer data also refresh from the backend.</p> : null}
              </Card>

              <Card>
                <div className="mb-4 flex items-center gap-2">
                  <Package className="h-5 w-5 text-blue-700" />
                  <div>
                    <h2 className="font-semibold text-slate-950">Live products</h2>
                    <p className="text-xs text-slate-500">Pin a session product to feature it for viewers.</p>
                  </div>
                </div>
                {products.length === 0 ? (
                  <p className="text-sm text-slate-600">{productError || 'No products are attached to this session.'}</p>
                ) : (
                  <div className="space-y-3">
                    {products.map((item) => {
                      const variant = variants[item.productVariantId];
                      const regularPrice = variant?.regularPrice ?? null;
                      const discount = getLiveSellingDiscount(item.livePrice, regularPrice);
                      const isPinned = item.id === pinnedProductId || item.pinned === true;
                      return (
                        <article key={item.id} className={`rounded-xl border p-3 sm:p-4 ${isPinned ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200'}`}>
                          <div className="flex flex-col gap-3 sm:flex-row">
                            <img
                              src={variant?.productImage || '/logo.png'}
                              alt=""
                              className="h-16 w-16 shrink-0 rounded-lg bg-slate-100 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-semibold text-slate-950">{variant?.productName ?? `Product #${item.productId}`}</h3>
                                {isPinned ? <Badge className="border-blue-200 bg-blue-100 text-blue-800">Pinned</Badge> : null}
                              </div>
                              <p className="mt-1 text-xs text-slate-600">
                                {variant?.variantName || `Variant #${item.productVariantId}`}
                                {variant?.sku ? ` · SKU ${variant.sku}` : ''}
                              </p>
                              <p className="mt-2 text-xs text-slate-500">
                                Regular {regularPrice === null ? 'unavailable' : formatLiveSellingCurrency(regularPrice)}
                                {' · '}Available now {item.remainingQuantity ?? '—'}
                                {' · '}Sold {item.soldQuantity ?? 0}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                              <span className="text-lg font-bold text-slate-950">{formatLiveSellingCurrency(item.livePrice)}</span>
                              {regularPrice === null ? (
                                <span className="text-xs text-slate-500">Discount unavailable</span>
                              ) : discount.amount > 0 ? (
                                <span className="text-xs font-semibold text-emerald-700">
                                  Save {formatLiveSellingCurrency(discount.amount)} ({discount.percentage.toFixed(1)}%)
                                </span>
                              ) : (
                                <span className="text-xs text-slate-500">No discount</span>
                              )}
                            </div>
                          </div>
                          <div className="mt-3 flex justify-end">
                            <SecondaryButton
                              type="button"
                              disabled={!isLive || isPinned || action !== null || busyProductId !== null}
                              onClick={() => void pinProduct(item)}
                              icon={<Pin className="h-4 w-4" />}
                            >
                              {busyProductId === item.id ? 'Pinning…' : isPinned ? 'Currently pinned' : 'Pin / switch product'}
                            </SecondaryButton>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </Card>
            </section>

            <Card className="flex min-h-[26rem] min-w-0 flex-col">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-950">Live chat</h2>
                  <p className="text-xs text-slate-500">
                    {realtimeConnected ? 'Connected to session updates' : 'Connecting to session updates…'}
                  </p>
                </div>
                <Badge className={realtimeConnected ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}>
                  {realtimeConnected ? 'Connected' : 'Reconnecting'}
                </Badge>
              </div>
              {chatError ? <p role="alert" className="mb-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{chatError}</p> : null}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-3" aria-live="polite">
                {chat.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">{isLive ? 'No messages yet.' : 'Chat messages will appear here.'}</p>
                ) : chat.map((message) => (
                  <article key={message.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{message.senderName || 'Customer'}</p>
                      <time className="shrink-0 text-[11px] text-slate-500" dateTime={message.sentAt}>{messageTime(message.sentAt)}</time>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{message.messageText}</p>
                  </article>
                ))}
              </div>
              <form onSubmit={(event) => void sendMessage(event)} className="mt-3 flex gap-2">
                <label className="sr-only" htmlFor="live-selling-chat-message">Message</label>
                <input
                  id="live-selling-chat-message"
                  value={messageDraft}
                  onChange={(event) => setMessageDraft(event.target.value)}
                  maxLength={1000}
                  placeholder="Send a message…"
                  disabled={!isLive || chatSending}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                />
                <PrimaryButton type="submit" disabled={!isLive || chatSending || !messageDraft.trim()} icon={<Send className="h-4 w-4" />}>
                  {chatSending ? 'Sending…' : 'Send'}
                </PrimaryButton>
              </form>
              {!isLive ? <p className="mt-2 text-xs text-slate-500">Chat can be sent while the session is live.</p> : null}
            </Card>
          </div>
        </main>
      </div>
    </SectionShell>
  );
}
