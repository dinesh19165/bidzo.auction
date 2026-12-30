import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Clock3,
  Eye,
  MapPin,
  MessageCircle,
  Radio,
  Send,
  ShoppingBag,
  ShoppingCart,
  Store,
} from 'lucide-react';
import { ApiError, getApiUrl } from '../api/apiClient';
import {
  cancelLiveSellingCheckout,
  consumeLiveSellingSessionEvents,
  createLiveSellingCheckout,
  getLiveSellingChat,
  getLiveSellingSession,
  getLiveSellingSessions,
  getLiveSellingSessionProducts,
  getLiveSellingViewerCount,
  sendLiveSellingChatMessage,
} from '../api/liveSellingApi';
import { getProductById, type ProductListItem } from '../api/productApi';
import { checkDeliveryAvailability } from '../api/deliveryApi';
import { getPublicSellerById, type PublicSellerProfile } from '../api/sellerApi';
import { createRazorpayPayment, verifyRazorpayPayment } from '../api/paymentApi';
import type { AddressResponse } from '../api/addressApi';
import DeliveryAddressSelector from '../components/checkout/DeliveryAddressSelector';
import { hasVerifiedCoordinates } from '../components/checkout/DeliveryLocationPicker';
import { CustomerLiveKitViewer } from '../components/live/CustomerLiveKitViewer';
import { useAuth } from '../context/AuthContext';
import { formatLiveSellingCurrency } from '../utils/liveSelling';
import {
  formatLiveSellingCountdown,
  isLiveSellingSessionEnded,
} from '../utils/customerLiveShopping';
import {
  loadRazorpay,
  openRazorpayCheckout,
  type RazorpayPaymentResponse,
} from '../utils/razorpay';
import type {
  LiveSellingChatMessage,
  LiveSellingRealtimeEvent,
  LiveSellingSession,
  LiveSellingSessionProduct,
} from '../types/liveSelling';

type EnrichedProduct = LiveSellingSessionProduct & {
  details: ProductListItem | null;
  detailsError: string | null;
};

type DiscoveryFeaturedProduct = {
  title: string;
  image: string | null;
  livePrice: number | string;
  stock: number;
};

type DeliveryState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available' }
  | { status: 'unavailable'; message: string }
  | { status: 'error'; message: string };

function messageFrom(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object'
    ? value as Record<string, unknown>
    : null;
}

function readChatMessage(value: unknown): LiveSellingChatMessage | null {
  const data = record(value);
  if (!data
    || typeof data.id !== 'number'
    || typeof data.sessionId !== 'number'
    || typeof data.senderUserId !== 'number'
    || typeof data.senderName !== 'string'
    || typeof data.messageText !== 'string'
    || typeof data.sentAt !== 'string') {
    return null;
  }
  return {
    id: data.id,
    sessionId: data.sessionId,
    senderUserId: data.senderUserId,
    senderName: data.senderName,
    messageText: data.messageText,
    sentAt: data.sentAt,
  };
}

function readSession(value: unknown): LiveSellingSession | null {
  const data = record(value);
  const statuses: LiveSellingSession['status'][] = [
    'DRAFT',
    'SCHEDULED',
    'STARTING',
    'LIVE',
    'ENDING',
    'ENDED',
    'CANCELLED',
    'FAILED',
  ];
  const status = statuses.find((candidate) => candidate === data?.status);
  if (!data
    || typeof data.id !== 'number'
    || typeof data.vendorId !== 'number'
    || typeof data.title !== 'string'
    || !status) {
    return null;
  }
  return {
    id: data.id,
    vendorId: data.vendorId,
    title: data.title,
    description: typeof data.description === 'string' ? data.description : null,
    status,
    scheduledStartAt: typeof data.scheduledStartAt === 'string' ? data.scheduledStartAt : null,
    startedAt: typeof data.startedAt === 'string' ? data.startedAt : null,
    scheduledEndAt: typeof data.scheduledEndAt === 'string' ? data.scheduledEndAt : null,
    effectiveEndAt: typeof data.effectiveEndAt === 'string' ? data.effectiveEndAt : null,
    hardEndAt: typeof data.hardEndAt === 'string' ? data.hardEndAt : null,
    endedAt: typeof data.endedAt === 'string' ? data.endedAt : null,
    extensionCount: typeof data.extensionCount === 'number' ? data.extensionCount : null,
    viewerCount: typeof data.viewerCount === 'number' ? data.viewerCount : null,
    pinnedSessionProductId: typeof data.pinnedSessionProductId === 'number'
      ? data.pinnedSessionProductId
      : null,
    roomName: typeof data.roomName === 'string' ? data.roomName : null,
  };
}

function remainingStock(product: LiveSellingSessionProduct): number {
  if (typeof product.remainingQuantity === 'number') {
    return Math.max(0, product.remainingQuantity);
  }
  return Math.max(
    0,
    (product.initialAvailableQuantity ?? 0)
      - (product.reservedQuantity ?? 0)
      - (product.soldQuantity ?? 0),
  );
}

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sellerName(profile: PublicSellerProfile | null): string | null {
  return profile?.name?.trim()
    || profile?.sellerName?.trim()
    || profile?.vendorName?.trim()
    || profile?.ownerName?.trim()
    || profile?.companyName?.trim()
    || profile?.businessName?.trim()
    || profile?.storeName?.trim()
    || null;
}

function sellerStoreName(profile: PublicSellerProfile | null): string | null {
  return profile?.storeName?.trim() || profile?.companyName?.trim() || profile?.businessName?.trim() || null;
}

function sellerImage(profile: PublicSellerProfile | null): string | null {
  const image = profile?.profileImageUrl
    || profile?.profileImage
    || profile?.avatarUrl
    || profile?.avatar
    || profile?.imageUrl
    || profile?.logoUrl;
  return image?.trim() ? getApiUrl(image.trim()) : null;
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime())
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : timestamp;
}

function eventViewerCount(data: unknown): number | null {
  const value = record(data)?.viewerCount;
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : null;
}

export function LiveSellingDiscoveryPage() {
  const [sessions, setSessions] = useState<LiveSellingSession[]>([]);
  const [sellerNames, setSellerNames] = useState<Record<number, string>>({});
  const [sellerImages, setSellerImages] = useState<Record<number, string>>({});
  const [sellerErrors, setSellerErrors] = useState<Record<number, string>>({});
  const [featuredProducts, setFeaturedProducts] = useState<Record<number, DiscoveryFeaturedProduct>>({});
  const [featuredProductErrors, setFeaturedProductErrors] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getLiveSellingSessions()
      .then(async (data) => {
        if (!active) return;
        const visibleSessions = data.filter((session) => (
          session.status === 'LIVE' || session.status === 'STARTING' || session.status === 'SCHEDULED'
        ));
        setSessions(visibleSessions);
        const [profiles, featured] = await Promise.all([
          Promise.all(visibleSessions.map(async (session) => {
            try {
              const profile = await getPublicSellerById(session.vendorId);
              return {
                vendorId: session.vendorId,
                name: sellerName(profile),
                image: sellerImage(profile),
                error: null,
              };
            } catch (reason: unknown) {
              return {
                vendorId: session.vendorId,
                name: null,
                image: null,
                error: messageFrom(reason, 'Unable to load seller profile.'),
              };
            }
          })),
          Promise.all(visibleSessions.map(async (session) => {
            try {
              const products = await getLiveSellingSessionProducts(session.id);
              const selected = products.find((product) => product.id === session.pinnedSessionProductId)
                ?? products.find((product) => product.active !== false);
              if (!selected) return { sessionId: session.id, product: null, error: null };
              try {
                const details = await getProductById(selected.productId);
                return {
                  sessionId: session.id,
                  product: {
                    title: details.title,
                    image: details.image || null,
                    livePrice: selected.livePrice,
                    stock: remainingStock(selected),
                  },
                  error: null,
                };
              } catch (reason: unknown) {
                return {
                  sessionId: session.id,
                  product: {
                    title: `Product ${selected.productId}`,
                    image: null,
                    livePrice: selected.livePrice,
                    stock: remainingStock(selected),
                  },
                  error: messageFrom(reason, 'Unable to load featured product details.'),
                };
              }
            } catch (reason: unknown) {
              return {
                sessionId: session.id,
                product: null,
                error: messageFrom(reason, 'Unable to load session products.'),
              };
            }
          })),
        ]);
        if (active) {
          setSellerNames(Object.fromEntries(profiles.flatMap((item) => (
            item.name ? [[item.vendorId, item.name]] : []
          ))));
          setSellerImages(Object.fromEntries(profiles.flatMap((item) => (
            item.image ? [[item.vendorId, item.image]] : []
          ))));
          setSellerErrors(Object.fromEntries(profiles.flatMap((item) => (
            item.error ? [[item.vendorId, item.error]] : []
          ))));
          setFeaturedProducts(Object.fromEntries(featured.flatMap((item) => (
            item.product ? [[item.sessionId, item.product]] : []
          ))));
          setFeaturedProductErrors(Object.fromEntries(featured.flatMap((item) => (
            item.error ? [[item.sessionId, item.error]] : []
          ))));
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(messageFrom(reason, 'Unable to load live shopping sessions.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey]);

  const liveSessions = sessions.filter((session) => session.status !== 'SCHEDULED');
  const upcomingSessions = sessions.filter((session) => session.status === 'SCHEDULED');

  const renderSessionCard = (session: LiveSellingSession, upcoming: boolean) => {
    const featured = featuredProducts[session.id];
    const posterImage = featured?.image || sellerImages[session.vendorId];
    const scheduledStart = session.scheduledStartAt ? new Date(session.scheduledStartAt) : null;
    return (
      <article key={session.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-xl">
        <div className="relative flex aspect-video items-center justify-center overflow-hidden bg-gradient-to-br from-[#12244d] to-[#071431]">
          {posterImage ? <img src={posterImage} alt={featured?.image ? featured.title : `${sellerNames[session.vendorId] || 'Seller'} live session`} className="absolute inset-0 h-full w-full object-cover" /> : <Radio className="h-12 w-12 text-amber-300" aria-hidden="true" />}
          {posterImage ? <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-slate-950/10" /> : null}
          <span className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white ${upcoming ? 'bg-amber-500' : session.status === 'LIVE' ? 'bg-rose-600' : 'bg-blue-700'}`}>
            {!upcoming && session.status === 'LIVE' ? <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> : null}
            {upcoming ? 'UPCOMING' : session.status === 'LIVE' ? 'LIVE' : 'STARTING'}
          </span>
          {!upcoming ? <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-white" aria-label="Viewer count"><Eye className="h-3.5 w-3.5" aria-hidden="true" />{session.viewerCount ?? '—'}</span> : null}
        </div>
        <div className="p-4">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-base font-semibold text-[#102248]">{session.title}</h2>
              <p className="mt-1 flex items-center gap-2 truncate text-sm text-slate-600">
                <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
                {sellerNames[session.vendorId] || 'Seller profile unavailable'}
              </p>
              {sellerErrors[session.vendorId] ? <p className="mt-1 text-xs text-amber-800">{sellerErrors[session.vendorId]}</p> : null}
            </div>
          </div>
          {upcoming && scheduledStart && Number.isFinite(scheduledStart.getTime()) ? (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              Starts {scheduledStart.toLocaleString()}
            </p>
          ) : null}
          {featured ? (
            <div className="mt-3 flex min-w-0 items-center gap-3 rounded-xl bg-slate-50 p-2.5">
              {featured.image ? <img src={featured.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : null}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Featured product</p>
                <p className="truncate text-sm font-semibold text-[#102248]">{featured.title}</p>
                <p className="text-xs text-slate-600">{formatLiveSellingCurrency(featured.livePrice)} · {featured.stock} available</p>
              </div>
            </div>
          ) : null}
          {featuredProductErrors[session.id] ? <p className="mt-2 text-xs text-amber-800">{featuredProductErrors[session.id]}</p> : null}
          {upcoming ? (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-900">Coming soon</p>
          ) : (
            <Link
              to={`/live-selling/${session.id}`}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-[#102248] transition hover:bg-amber-300"
            >
              Join Live
            </Link>
          )}
        </div>
      </article>
    );
  };

  return (
    <main className="min-h-screen bg-[#f2f5ff] px-4 py-8 text-[#102248] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl">
      <header className="relative mb-8 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r from-[#071a3d] via-[#123a78] to-[#f97316] p-6 text-white shadow-xl sm:p-8">
        <span aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border-[26px] border-white/10" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-1/3 h-32 w-48 rounded-full bg-orange-300/20 blur-3xl" />
        <div className="relative z-10 flex min-w-0 items-center justify-between gap-6">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-red-300/30 bg-red-600 px-3 py-1.5 text-[10px] font-extrabold tracking-[0.16em] text-white">
              <Radio aria-hidden="true" className="h-4 w-4" />BIDZO LIVE
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Live Shopping</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-50 sm:text-base">Watch sellers live and shop products featured in their sessions.</p>
          </div>
          <span aria-hidden="true" className="relative hidden h-28 w-36 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-xl backdrop-blur sm:flex sm:h-32 sm:w-40">
            <Radio className="h-14 w-14 text-orange-200" />
            <ShoppingBag className="absolute -bottom-3 -right-3 h-12 w-12 rounded-xl border border-white/20 bg-[#0d3975] p-2.5 text-white shadow-lg" />
          </span>
        </div>
      </header>
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <article key={index} aria-hidden="true" className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="aspect-video animate-pulse rounded-xl bg-slate-200" />
              <div className="space-y-3 p-2 pt-4">
                <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
                <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
              </div>
            </article>
          ))}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-white p-6 text-rose-700">
          <p>{error}</p>
          <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-4 min-h-11 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800">Retry</button>
        </div>
      ) : null}
      {!loading && !error && sessions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <Radio className="mx-auto h-10 w-10 text-blue-800" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-[#102248]">No one is live right now</h2>
          <p className="mt-2 text-sm text-slate-600">Check back soon for the next live shopping session.</p>
        </div>
      ) : null}
      {!loading && !error && liveSessions.length > 0 ? (
        <section aria-labelledby="live-sessions-heading" className="mb-8">
          <h2 id="live-sessions-heading" className="mb-4 text-xl font-bold text-[#102248]">Live now</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{liveSessions.map((session) => renderSessionCard(session, false))}</div>
        </section>
      ) : null}
      {!loading && !error && upcomingSessions.length > 0 ? (
        <section aria-labelledby="upcoming-sessions-heading">
          <h2 id="upcoming-sessions-heading" className="mb-4 text-xl font-bold text-[#102248]">Upcoming live sessions</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{upcomingSessions.map((session) => renderSessionCard(session, true))}</div>
        </section>
      ) : null}
      </div>
    </main>
  );
}

export function CustomerLiveShoppingPage() {
  const { sessionId: rawSessionId } = useParams();
  const sessionId = Number(rawSessionId);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authReady } = useAuth();
  const [session, setSession] = useState<LiveSellingSession | null>(null);
  const [products, setProducts] = useState<EnrichedProduct[]>([]);
  const [seller, setSeller] = useState<PublicSellerProfile | null>(null);
  const [sellerError, setSellerError] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveSellingChatMessage[]>([]);
  const chatListRef = useRef<HTMLDivElement | null>(null);
  const autoScrollChatRef = useRef(true);
  const [viewerCount, setViewerCount] = useState<number | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<AddressResponse | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatSending, setChatSending] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected'>('connecting');
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [deliveryState, setDeliveryState] = useState<DeliveryState>({ status: 'idle' });
  const [showAddressSelector, setShowAddressSelector] = useState(false);
  const [countdownNow, setCountdownNow] = useState(Date.now());
  const refreshSequence = useRef(0);
  const hasLoaded = useRef(false);
  const liveProductsRef = useRef<EnrichedProduct[]>([]);
  const realtimeEverConnected = useRef(false);
  const purchasePending = useRef(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const loadSessionData = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    if (!hasLoaded.current) setLoading(true);
    try {
      const nextSession = await getLiveSellingSession(sessionId);
      if (sequence !== refreshSequence.current) return;
      setSession(nextSession);
      const [sessionProducts, viewerResult, chat] = await Promise.all([
        getLiveSellingSessionProducts(sessionId),
        getLiveSellingViewerCount(sessionId)
          .then((result) => ({ result, error: null }))
          .catch((reason: unknown) => ({
            result: null,
            error: messageFrom(reason, 'Unable to load Live Selling viewers.'),
          })),
        getLiveSellingChat(sessionId),
      ]);
      const enriched = await Promise.all(sessionProducts.map(async (item): Promise<EnrichedProduct> => {
        try {
          return { ...item, details: await getProductById(item.productId), detailsError: null };
        } catch (reason: unknown) {
          return {
            ...item,
            details: null,
            detailsError: messageFrom(reason, 'Unable to load product details.'),
          };
        }
      }));
      if (sequence !== refreshSequence.current) return;
      hasLoaded.current = true;
      setSession(nextSession);
      setProducts(enriched);
      liveProductsRef.current = enriched.filter((item) => item.details?.isDirectBuy === true);
      setMessages(chat);
      setViewerCount(viewerResult.result?.viewerCount ?? null);
      setPresenceError(viewerResult.error);
      setSelectedProductId((current) => {
        const directBuyProducts = enriched.filter((item) => item.details?.isDirectBuy);
        const pinned = nextSession.pinnedSessionProductId;
        if (pinned && directBuyProducts.some((item) => item.id === pinned)) return pinned;
        if (current && directBuyProducts.some((item) => item.id === current)) return current;
        return directBuyProducts[0]?.id ?? null;
      });
      setPageError(null);
      setRefreshError(null);
    } catch (reason: unknown) {
      if (sequence !== refreshSequence.current) return;
      const message = messageFrom(reason, 'Unable to load this live shopping session.');
      if (hasLoaded.current) setRefreshError(message);
      else setPageError(message);
    } finally {
      if (sequence === refreshSequence.current) setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    hasLoaded.current = false;
    setSession(null);
    setProducts([]);
    setSeller(null);
    setSellerError(null);
    liveProductsRef.current = [];
    realtimeEverConnected.current = false;
    setRealtimeStatus('connecting');
    setRealtimeError(null);
    autoScrollChatRef.current = true;
    setMessages([]);
    setPageError(null);
    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
      setPageError('A valid Live Selling session is required.');
      setLoading(false);
      return undefined;
    }
    void loadSessionData();
    return () => {
      refreshSequence.current += 1;
    };
  }, [loadSessionData, sessionId]);

  const sellerVendorId = session?.vendorId;
  const sellerSessionId = session?.id;

  useEffect(() => {
    if (sellerSessionId !== sessionId || sellerVendorId === undefined) return undefined;
    let active = true;
    setSeller(null);
    setSellerError(null);
    getPublicSellerById(sellerVendorId)
      .then((profile) => {
        if (active) {
          setSeller(profile);
          setSellerError(null);
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setSellerError(messageFrom(reason, 'Unable to load seller profile.'));
        }
      });
    return () => {
      active = false;
    };
  }, [sellerSessionId, sellerVendorId, sessionId]);

  useEffect(() => {
    if (!session || isLiveSellingSessionEnded(session) || session.status === 'ENDING') return undefined;
    const timer = window.setInterval(() => setCountdownNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  const liveProducts = useMemo(
    () => products.filter((item) => item.details?.isDirectBuy === true),
    [products],
  );
  const pinnedProduct = useMemo(() => liveProducts.find(
    (item) => item.id === session?.pinnedSessionProductId,
  ), [liveProducts, session?.pinnedSessionProductId]);
  const selectedProduct = liveProducts.find((item) => item.id === selectedProductId) ?? pinnedProduct ?? liveProducts[0] ?? null;
  const isCustomer = authReady && user?.type === 'customer';
  const returnTo = `${location.pathname}${location.search}`;
  const sessionEnded = session ? isLiveSellingSessionEnded(session) : false;
  const sessionEnding = session?.status === 'ENDING';
  const isLive = session?.status === 'LIVE';
  const stockRemaining = selectedProduct ? remainingStock(selectedProduct) : 0;
  const livePrice = selectedProduct?.livePrice ?? null;
  useEffect(() => {
    const chatList = chatListRef.current;
    if (chatList && autoScrollChatRef.current) {
      chatList.scrollTop = chatList.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    setQuantity((current) => Math.min(Math.max(1, current), Math.max(1, stockRemaining)));
  }, [selectedProduct?.id, stockRemaining]);

  useEffect(() => {
    if (!isCustomer || !selectedAddress || !selectedProduct) {
      setDeliveryState({ status: 'idle' });
      return undefined;
    }
    const controller = new AbortController();
    if (!hasVerifiedCoordinates(selectedAddress.latitude, selectedAddress.longitude)) {
      setDeliveryState({
        status: 'error',
        message: 'This address needs a confirmed delivery location before checkout.',
      });
      return () => controller.abort();
    }
    setDeliveryState({ status: 'checking' });
    checkDeliveryAvailability(
      { productId: selectedProduct.productId, pincode: selectedAddress.postalCode },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setDeliveryState(result.deliveryAvailable
          ? { status: 'available' }
          : { status: 'unavailable', message: result.message || 'Delivery is not available for this address.' });
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setDeliveryState({
            status: 'error',
            message: messageFrom(reason, 'Unable to check delivery availability.'),
          });
        }
      });
    return () => controller.abort();
  }, [isCustomer, selectedAddress, selectedProduct?.id, selectedProduct?.productId]);

  const onViewerCount = useCallback((count: number) => {
    setViewerCount(Math.max(0, count));
    setSession((current) => current ? { ...current, viewerCount: Math.max(0, count) } : current);
  }, []);

  const handleRealtimeEvent = useCallback((event: LiveSellingRealtimeEvent) => {
    if (event.event === 'connected') {
      const recovering = realtimeEverConnected.current;
      realtimeEverConnected.current = true;
      setRealtimeStatus('connected');
      setRealtimeError(null);
      if (recovering) void loadSessionData();
      return;
    }
    if (event.event === 'chat') {
      const message = readChatMessage(event.data);
      if (message) {
        setMessages((current) => current.some((item) => item.id === message.id)
          ? current
          : [...current, message].slice(-100));
      }
      return;
    }
    if (event.event === 'viewer-count') {
      const count = eventViewerCount(event.data);
      if (count !== null) onViewerCount(count);
      return;
    }
    if (event.event === 'session-status' || event.event === 'session-ended') {
      const updatedSession = readSession(event.data);
      if (updatedSession) {
        setSession(updatedSession);
        if (event.event === 'session-ended') setRealtimeStatus('disconnected');
      }
      return;
    }
    if (event.event === 'product-pinned') {
      const payload = record(event.data);
      const pinnedId = payload?.id;
      if (typeof pinnedId === 'number' && liveProductsRef.current.some((item) => item.id === pinnedId)) {
        setSession((current) => current
          ? { ...current, pinnedSessionProductId: pinnedId }
          : current);
        setSelectedProductId(pinnedId);
      }
    }
    if (event.event === 'product-pinned' || event.event === 'stock-updated') {
      void loadSessionData();
    }
  }, [loadSessionData, onViewerCount]);

  useEffect(() => {
    if (!isCustomer || !session || session.id !== sessionId
      || (session.status !== 'LIVE' && session.status !== 'STARTING')) {
      setRealtimeStatus('disconnected');
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    let retryDelay = 1000;
    let retryTimer: number | undefined;

    const connect = async () => {
      while (active && !controller.signal.aborted) {
        setRealtimeStatus(realtimeEverConnected.current ? 'reconnecting' : 'connecting');
        try {
          await consumeLiveSellingSessionEvents(
            sessionId,
            handleRealtimeEvent,
            controller.signal,
          );
        } catch (reason: unknown) {
          if (!active || controller.signal.aborted) return;
          setRealtimeError(messageFrom(reason, 'Live updates disconnected.'));
          if (reason instanceof ApiError && [401, 403].includes(reason.status)) {
            setRealtimeStatus('disconnected');
            return;
          }
        }
        if (!active || controller.signal.aborted) return;
        setRealtimeStatus(realtimeEverConnected.current ? 'reconnecting' : 'connecting');
        await new Promise<void>((resolve) => {
          const finish = () => {
            controller.signal.removeEventListener('abort', stopWaiting);
            resolve();
          };
          const timer = window.setTimeout(finish, retryDelay);
          const stopWaiting = () => {
            window.clearTimeout(timer);
            finish();
          };
          controller.signal.addEventListener('abort', stopWaiting, { once: true });
          retryTimer = timer;
          retryDelay = Math.min(retryDelay * 2, 15_000);
        });
        retryTimer = undefined;
      }
    };

    void connect();
    return () => {
      active = false;
      controller.abort();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [handleRealtimeEvent, isCustomer, session?.status, sessionId]);

  useEffect(() => {
    if (!session || sessionEnded) return undefined;
    const interval = window.setInterval(() => {
      void getLiveSellingSession(sessionId)
        .then((latest) => setSession(latest))
        .catch((reason: unknown) => setRefreshError(messageFrom(reason, 'Unable to refresh session status.')));
    }, 20_000);
    return () => window.clearInterval(interval);
  }, [sessionId, sessionEnded, session?.status]);

  const submitChat = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isCustomer || !session || !isLive || chatSending || !chatInput.trim()) return;
    setChatSending(true);
    setChatError(null);
    try {
      const message = await sendLiveSellingChatMessage(session.id, chatInput.trim());
      setMessages((current) => current.some((item) => item.id === message.id)
        ? current
        : [...current, message].slice(-100));
      setChatInput('');
    } catch (reason: unknown) {
      setChatError(messageFrom(reason, 'Unable to send your message.'));
    } finally {
      setChatSending(false);
    }
  };

  const beginCheckout = async () => {
    if (!isCustomer || !session || !selectedProduct || !selectedAddress
      || !selectedProduct.details?.isDirectBuy || !isLive || stockRemaining < 1
      || !Number.isInteger(quantity) || quantity < 1 || quantity > stockRemaining
      || !hasVerifiedCoordinates(selectedAddress.latitude, selectedAddress.longitude)
      || checkoutLoading || paymentOpen || purchasePending.current) {
      return;
    }
    purchasePending.current = true;
    setCheckoutLoading(true);
    setPurchaseError(null);
    let createdOrderId: number | null = null;
    let paymentVerified = false;
    try {
      const delivery = await checkDeliveryAvailability({
        productId: selectedProduct.productId,
        pincode: selectedAddress.postalCode,
      });
      if (!delivery.deliveryAvailable) {
        setDeliveryState({
          status: 'unavailable',
          message: delivery.message || 'Delivery is not available for this address.',
        });
        throw new Error(delivery.message || 'Delivery is not available for this address.');
      }
      const fingerprint = `${selectedProduct.id}:${quantity}:${selectedAddress.id}`;
      if (idempotencyRef.current?.fingerprint !== fingerprint) {
        idempotencyRef.current = { fingerprint, key: newIdempotencyKey() };
      }
      const checkout = await createLiveSellingCheckout(session.id, {
        sessionProductId: selectedProduct.id,
        quantity,
        addressId: selectedAddress.id,
        idempotencyKey: idempotencyRef.current.key,
      });
      createdOrderId = checkout.orderId;
      setProducts((current) => current.map((product) => product.id === selectedProduct.id
        ? { ...product, remainingQuantity: checkout.remainingQuantity }
        : product));

      let payment: {
        razorpayKeyId?: string | null;
        razorpayOrderId?: string | null;
        amount?: number | null;
        currency?: string | null;
      } = {
        razorpayKeyId: checkout.razorpayKeyId,
        razorpayOrderId: checkout.razorpayOrderId,
        amount: checkout.razorpayAmount,
        currency: checkout.currency,
      };
      if (!payment.razorpayKeyId || !payment.razorpayOrderId
        || payment.amount == null || !payment.currency) {
        const retryPayment = await createRazorpayPayment(checkout.orderId);
        payment = {
          razorpayKeyId: retryPayment.razorpayKeyId,
          razorpayOrderId: retryPayment.razorpayOrderId,
          amount: retryPayment.amount,
          currency: retryPayment.currency,
        };
      }
      if (!(await loadRazorpay()) || !window.Razorpay) {
        throw new Error('Razorpay Checkout could not be loaded.');
      }
      if (!payment.razorpayKeyId || !payment.razorpayOrderId
        || payment.amount == null || !payment.currency) {
        throw new Error('The Live Selling checkout did not include valid payment details.');
      }
      openRazorpayCheckout({
        key: payment.razorpayKeyId,
        order_id: payment.razorpayOrderId,
        amount: payment.amount,
        currency: payment.currency,
        name: 'Bidzo Live Shopping',
        description: selectedProduct.details.title,
        prefill: { name: user?.name, email: user?.email, contact: user?.phone },
        handler: async (response: RazorpayPaymentResponse) => {
          try {
            await verifyRazorpayPayment(checkout.orderId, {
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
            });
            paymentVerified = true;
            idempotencyRef.current = null;
            setPaymentOpen(false);
            navigate(`/customer/orders/${checkout.orderId}`);
          } catch (reason: unknown) {
            setPurchaseError(messageFrom(reason, 'Payment verification failed.'));
            setPaymentOpen(false);
            if (reason instanceof ApiError && [400, 409].includes(reason.status)) {
              try {
                await cancelLiveSellingCheckout(session.id, checkout.orderId);
                idempotencyRef.current = null;
                void loadSessionData();
              } catch (releaseReason: unknown) {
                setPurchaseError(`${messageFrom(reason, 'Payment verification failed.')} Reservation release failed: ${messageFrom(releaseReason, 'Please contact support.')}`);
              }
            }
          } finally {
            purchasePending.current = false;
          }
        },
        modal: {
          ondismiss: () => {
            setPaymentOpen(false);
            if (paymentVerified) return;
            void cancelLiveSellingCheckout(session.id, checkout.orderId)
              .then(() => {
                idempotencyRef.current = null;
                setPurchaseError('Payment was cancelled. The live stock reservation has been released.');
                void loadSessionData();
              })
              .catch((reason: unknown) => {
                setPurchaseError(`Payment was cancelled, but the reservation could not be released: ${messageFrom(reason, 'Please retry or contact support.')}`);
              })
              .finally(() => {
                purchasePending.current = false;
              });
          },
        },
      });
      setPaymentOpen(true);
    } catch (reason: unknown) {
      const failureMessage = messageFrom(reason, 'Unable to start Live Selling checkout.');
      let displayedMessage = failureMessage;
      if (createdOrderId !== null) {
        try {
          await cancelLiveSellingCheckout(session.id, createdOrderId);
          idempotencyRef.current = null;
          void loadSessionData();
        } catch (releaseReason: unknown) {
          displayedMessage = `${failureMessage} Reservation release failed: ${messageFrom(releaseReason, 'Please retry or contact support.')}`;
        }
      }
      setPurchaseError(displayedMessage);
    } finally {
      setCheckoutLoading(false);
      if (!paymentOpen) purchasePending.current = false;
    }
  };

  if (!authReady) {
    return <main className="min-h-[60vh] bg-[#f2f5ff] px-4 py-12 text-center text-slate-600">Checking your sign-in status…</main>;
  }
  if (loading && (!session || session.id !== sessionId)) {
    return <main className="min-h-[60vh] bg-[#f2f5ff] px-4 py-12 text-center text-slate-600">Loading live shopping session…</main>;
  }
  if (pageError || !session) {
    return (
      <main className="min-h-[60vh] bg-[#f2f5ff] px-4 py-12">
        <div className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-[#102248]">Unable to open live shopping</h1>
          <p role="alert" className="mt-2 text-rose-700">{pageError || 'This session is unavailable.'}</p>
          <Link to="/live-selling" className="mt-4 inline-flex rounded-lg bg-[#102248] px-4 py-2 text-sm font-semibold text-white">Browse live sessions</Link>
        </div>
      </main>
    );
  }

  const sessionSellerName = sellerName(seller);
  const sessionSellerStore = sellerStoreName(seller);
  const sessionSellerImage = sellerImage(seller);
  const countdownEnd = session.effectiveEndAt || session.scheduledEndAt;
  const canPurchase = isCustomer && isLive && Boolean(selectedProduct?.details?.isDirectBuy)
    && stockRemaining > 0 && deliveryState.status === 'available'
    && !sessionEnded && !checkoutLoading && !paymentOpen;
  const canStartCheckout = isCustomer && isLive && Boolean(selectedProduct?.details?.isDirectBuy)
    && stockRemaining > 0 && !sessionEnded && !checkoutLoading && !paymentOpen
    && (!selectedAddress || deliveryState.status === 'available');

  return (
    <main className="min-h-screen overflow-x-clip bg-[#f2f5ff] px-3 py-4 text-[#102248] sm:px-4 lg:px-3 xl:h-[calc(100dvh-4rem)] xl:min-h-0 xl:overflow-hidden">
      <div className="mx-auto w-full max-w-[1600px] xl:flex xl:h-full xl:min-h-0 xl:flex-col">
      {sessionEnded ? (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
          {session.status === 'FAILED'
            ? 'This live shopping session could not be completed.'
            : session.status === 'CANCELLED'
              ? 'This live shopping session was cancelled.'
              : 'This live shopping session has ended.'}
          {' '}You can still browse the session details, but checkout and chat are closed.
        </div>
      ) : null}
      {sessionEnding ? (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
          This live shopping session is ending. Purchases and chat are closed.
        </div>
      ) : null}
      {!isLive && !sessionEnded && !sessionEnding ? (
        <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900" role="status">
          {session.status === 'STARTING' ? 'The seller is preparing the live stream…' : `Session status: ${session.status.toLowerCase()}.`}
        </div>
      ) : null}
      {refreshError ? <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900" role="status">{refreshError}</p> : null}
      {presenceError ? <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900" role="status">{presenceError}</p> : null}

      <div className="grid min-w-0 items-stretch gap-3 md:grid-cols-[minmax(0,1.55fr)_minmax(240px,0.8fr)] xl:min-h-0 xl:flex-1 xl:grid-rows-1 xl:grid-cols-[minmax(560px,60fr)_minmax(240px,18fr)_minmax(280px,22fr)] xl:gap-4">
          <div className="order-1 min-w-0 md:col-start-1 md:row-start-1 xl:col-start-1 xl:row-start-1">
          {isCustomer && (session.status === 'LIVE' || session.status === 'STARTING') ? (
            <CustomerLiveKitViewer
              key={`${session.id}-${user?.id}`}
              session={session}
              customerId={user?.userId ?? user?.id ?? ''}
              viewerCount={viewerCount}
              countdown={formatLiveSellingCountdown(countdownEnd, countdownNow)}
              onViewerCount={onViewerCount}
              onPresenceError={setPresenceError}
            />
          ) : (
            <section className="h-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
              <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
                <p className="max-w-full truncate text-sm font-semibold text-slate-300">{session.title}</p>
                {sessionEnded ? (
                  <>
                    <Radio className="h-10 w-10 text-slate-500" aria-hidden="true" />
                    <p className="text-lg font-semibold text-white">Live session ended</p>
                  </>
                ) : !user ? (
                  <>
                    <Radio className="h-10 w-10 text-rose-400" aria-hidden="true" />
                    <p className="text-lg font-semibold text-white">Sign in as a customer to watch live</p>
                    <Link
                      to="/login"
                      state={{ role: 'customer', returnTo }}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
                    >
                      Log in to watch
                    </Link>
                  </>
                ) : user.type !== 'customer' ? (
                  <p className="text-slate-300">Live Shopping viewing is available to customer accounts.</p>
                ) : (
                  <p className="text-slate-300">This session is not currently live.</p>
                )}
              </div>
            </section>
          )}
          </div>

          <aside className="order-3 min-w-0 md:order-2 md:col-start-2 md:row-start-1 xl:order-none xl:col-start-2 xl:row-start-1">
            <section aria-labelledby="live-chat-heading" className="flex h-[min(26rem,calc(100dvh_-_9rem))] min-h-[18rem] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:h-full md:min-h-0 xl:min-h-0">
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-3">
                <h2 id="live-chat-heading" className="flex items-center gap-2 font-semibold text-[#102248]">
                  <MessageCircle className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
                  Live chat
                </h2>
                <span
                  role="status"
                  aria-live="polite"
                  className={`min-w-[6.5rem] shrink-0 rounded-full px-2 py-1 text-center text-[11px] font-semibold ${
                    realtimeStatus === 'connected'
                      ? 'bg-emerald-50 text-emerald-700'
                      : realtimeStatus === 'reconnecting'
                        ? 'bg-amber-50 text-amber-800'
                        : realtimeStatus === 'disconnected'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {realtimeStatus === 'connecting'
                    ? 'Connecting…'
                    : realtimeStatus === 'connected'
                      ? 'Connected'
                      : realtimeStatus === 'reconnecting'
                        ? 'Reconnecting…'
                        : 'Disconnected'}
                </span>
              </header>
              <div
                ref={chatListRef}
                onScroll={(event) => {
                  const list = event.currentTarget;
                  autoScrollChatRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
                }}
                className="min-h-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain bg-slate-50 p-3"
                aria-live="polite"
              >
                {messages.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">{sessionEnded ? 'No messages were shared in this session.' : 'No messages yet. Start the conversation.'}</p> : null}
                {messages.map((message) => (
                  <article key={message.id} className={`rounded-xl p-2.5 ${message.senderUserId === Number(user?.userId ?? user?.id) ? 'bg-blue-50' : 'bg-white shadow-sm'}`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-semibold text-[#102248]">{message.senderName}</p>
                      <time className="shrink-0 text-[11px] text-slate-500" dateTime={message.sentAt}>{formatTimestamp(message.sentAt)}</time>
                    </div>
                    <p className="mt-1 break-words text-sm leading-5 text-slate-700">{message.messageText}</p>
                  </article>
                ))}
              </div>
              {realtimeError ? <p className="shrink-0 border-t border-slate-200 px-3 py-1.5 text-xs text-amber-800" role="status">{realtimeError}</p> : null}
              {chatError ? <p className="shrink-0 px-3 py-1.5 text-xs text-rose-700" role="alert">{chatError}</p> : null}
              {isCustomer && isLive ? (
                <form onSubmit={(event) => void submitChat(event)} className="flex shrink-0 gap-2 border-t border-slate-200 p-2.5">
                  <input
                    value={chatInput}
                    onChange={(event) => setChatInput(event.target.value.slice(0, 1000))}
                    maxLength={1000}
                    aria-label="Write a chat message"
                    placeholder="Say hello…"
                    className="min-w-0 flex-1 scroll-mb-20 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none md:scroll-mb-0"
                  />
                  <button
                    type="submit"
                    aria-label="Send chat message"
                    disabled={chatSending || !chatInput.trim()}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-[#102248] hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <p className="shrink-0 border-t border-slate-200 px-3 py-3 text-sm text-slate-600">
                  {sessionEnded ? 'Chat is closed because this session ended.' : sessionEnding ? 'Chat is closed because this session is ending.' : isCustomer ? 'Chat opens when the seller is live.' : 'Sign in with a customer account to send messages.'}
                </p>
              )}
            </section>
          </aside>

          <section aria-labelledby="featured-product-heading" className={`order-2 flex min-h-0 min-w-0 flex-col rounded-2xl border bg-white p-3 shadow-sm sm:p-4 md:order-3 md:col-span-2 md:row-start-2 xl:order-none xl:col-start-3 xl:col-span-1 xl:row-start-1 xl:h-full xl:overflow-hidden ${selectedProduct?.id === session.pinnedSessionProductId ? 'border-amber-400' : 'border-slate-200'}`}>
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700">{pinnedProduct?.id === selectedProduct?.id ? 'Seller pinned' : pinnedProduct ? 'Pinned product available' : 'Shop the session'}</p>
                <h2 id="featured-product-heading" className="mt-0.5 text-base font-bold text-[#102248]">Live Products</h2>
              </div>
              {selectedProduct ? (
                <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${stockRemaining > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {stockRemaining > 0 ? `${stockRemaining} available` : 'Out of stock'}
                </span>
              ) : null}
            </div>
            <div className="min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
            {!selectedProduct ? (
              <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                {products.length === 0
                  ? 'No products are attached to this session yet.'
                  : products.some((product) => product.detailsError)
                    ? 'Product details could not be verified. Shopping is disabled until a Direct Buy product can be confirmed.'
                    : 'No eligible Direct Buy products are available in this session.'}
              </p>
            ) : (
              <>
                <div className="grid min-w-0 grid-cols-[minmax(4rem,0.35fr)_minmax(0,0.65fr)] items-start gap-2">
                  <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-slate-50">
                    {selectedProduct.details?.image ? (
                      <img
                        src={selectedProduct.details.image}
                        alt={selectedProduct.details.title}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <ShoppingBag className="h-12 w-12 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold leading-5 text-[#102248]">
                      {selectedProduct.details?.title || 'Product details unavailable'}
                    </h3>
                    {selectedProduct.detailsError ? <p className="mt-1 text-xs text-amber-800" role="alert">{selectedProduct.detailsError}</p> : null}
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="text-lg font-bold text-[#102248]">{formatLiveSellingCurrency(livePrice)}</span>
                      {selectedProduct.details?.originalPrice ? (
                        <span className="text-[11px] text-slate-500 line-through">Original {formatLiveSellingCurrency(selectedProduct.details.originalPrice)}</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">{selectedProduct.details?.isDirectBuy ? 'Direct Buy product' : 'Product details unavailable'}</p>
                  </div>
                </div>
                {isCustomer && !sessionEnded && !sessionEnding ? (
                      <div className="mt-2 space-y-1.5">
                        <label className="flex items-center justify-between gap-3 text-xs text-slate-700">
                          Quantity
                          <input
                            type="number"
                            min={1}
                            max={stockRemaining}
                            value={quantity}
                            disabled={!isLive || stockRemaining < 1}
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              if (Number.isInteger(value)) setQuantity(Math.min(Math.max(1, value), Math.max(1, stockRemaining)));
                            }}
                            className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 disabled:opacity-50"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowAddressSelector((visible) => !visible)}
                          className="inline-flex min-h-11 items-center text-left text-xs font-semibold text-blue-700 hover:text-blue-900 xl:min-h-8"
                        >
                          {selectedAddress ? 'Change delivery address' : 'Choose delivery address'}
                        </button>
                        {showAddressSelector ? (
                          <DeliveryAddressSelector
                            compact
                            selectedAddressId={selectedAddress?.id}
                            onSelect={(address) => {
                              setSelectedAddress(address);
                              setShowAddressSelector(false);
                              setPurchaseError(null);
                            }}
                          />
                        ) : null}
                        {deliveryState.status === 'checking' ? <p className="text-xs text-slate-600" role="status">Checking delivery availability…</p> : null}
                        {deliveryState.status === 'available' ? <p className="text-xs text-emerald-700" role="status">Delivery is available for this address.</p> : null}
                        {deliveryState.status === 'unavailable' || deliveryState.status === 'error' ? (
                          <p className="text-xs text-rose-700" role="alert">{deliveryState.message}</p>
                        ) : null}
                        {selectedAddress && !hasVerifiedCoordinates(selectedAddress.latitude, selectedAddress.longitude) ? (
                          <p className="text-xs text-amber-800" role="alert">Confirm the saved address location before checkout.</p>
                        ) : null}
                        {purchaseError ? <p className="text-xs text-rose-700" role="alert">{purchaseError}</p> : null}
                        <div className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-2 bg-white py-1 xl:sticky xl:bottom-0 xl:z-10 xl:backdrop-blur-sm">
                          <button
                            type="button"
                            disabled={!canStartCheckout}
                            onClick={() => {
                              if (!selectedAddress) {
                                setShowAddressSelector(true);
                                return;
                              }
                              if (canPurchase) void beginCheckout();
                            }}
                            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-[#102248] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {checkoutLoading ? 'Reserving…' : paymentOpen ? 'Payment open' : 'Buy Now'}
                          </button>
                          <button
                            type="button"
                            disabled
                            title="The cart API cannot retain the selected Live Selling variant and live price."
                            aria-describedby="live-cart-unavailable"
                            aria-label="Add to Cart unavailable for live session pricing"
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-2 py-2 text-slate-500 disabled:cursor-not-allowed"
                          >
                            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <p id="live-cart-unavailable" className="text-[10px] leading-4 text-slate-500">
                          Cart does not support this session price; Buy Now uses the live variant and price.
                        </p>
                        <p className="text-[10px] leading-4 text-slate-500">Stock is reserved at checkout and settled after verified payment.</p>
                      </div>
                    ) : null}
                {!isCustomer && !sessionEnded && !sessionEnding ? (
                      <Link
                        to="/login"
                        state={{ role: 'customer', returnTo }}
                        className="mt-3 inline-flex rounded-xl bg-[#102248] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
                      >
                        Sign in to shop
                      </Link>
                    ) : null}
                {isCustomer && sessionEnding ? <p className="mt-3 text-sm text-amber-800">This session is ending; checkout is closed.</p> : null}
                {isCustomer && !isLive && !sessionEnded && !sessionEnding ? <p className="mt-3 text-sm text-amber-800">Shopping opens when the seller is live.</p> : null}
              </>
            )}
            {liveProducts.length > 1 ? (
              <div className="mt-3 border-t border-slate-100 pt-2.5">
                <h3 className="mb-2 text-xs font-semibold text-slate-700">Choose a product</h3>
                <div className="max-h-40 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
                  {liveProducts.filter((product) => product.id !== selectedProduct?.id).map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => setSelectedProductId(product.id)}
                      aria-pressed={selectedProduct?.id === product.id}
                      className={`grid w-full min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border p-1.5 text-left ${product.id === session.pinnedSessionProductId ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white hover:border-blue-300'}`}
                    >
                      {product.details?.image
                        ? <img src={product.details.image} alt="" className="h-10 w-10 rounded-md bg-slate-50 object-contain" />
                        : <span className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-50"><ShoppingBag className="h-4 w-4 text-slate-400" aria-hidden="true" /></span>}
                      <span className="min-w-0">
                        <span className="line-clamp-2 break-words text-xs font-semibold leading-4 text-[#102248]">{product.details?.title || 'Product details unavailable'}</span>
                        <span className="block truncate text-[11px] text-slate-500">{remainingStock(product)} available{product.id === session.pinnedSessionProductId ? ' · Pinned' : ''}</span>
                      </span>
                      <span className="text-xs font-bold text-blue-800">{formatLiveSellingCurrency(product.livePrice)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <section aria-labelledby="seller-profile-heading" className="mt-3 border-t border-slate-100 pt-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-blue-800">
                  {sessionSellerImage
                    ? <img src={sessionSellerImage} alt="" className="h-full w-full object-cover" />
                    : sessionSellerName
                      ? <span className="text-xs font-bold" aria-hidden="true">{sessionSellerName.trim().slice(0, 1).toUpperCase()}</span>
                      : <Store className="h-4 w-4" aria-hidden="true" />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 id="seller-profile-heading" className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Seller profile</h3>
                  <p className="truncate text-xs font-semibold text-[#102248]">
                    {sessionSellerName || (seller ? 'Seller' : sellerError ? 'Seller profile could not be loaded' : 'Loading seller profile…')}
                    {seller?.verified ? <BadgeCheck className="ml-1 inline h-3.5 w-3.5 text-blue-600" aria-label="Verified seller" /> : null}
                  </p>
                </div>
              </div>
              {sessionSellerStore && sessionSellerStore !== sessionSellerName
                ? <p className="mt-1 truncate text-[11px] text-slate-600"><Store className="mr-1 inline h-3 w-3" aria-hidden="true" />{sessionSellerStore}</p>
                : null}
              {seller?.location ? <p className="mt-1 truncate text-[11px] text-slate-600"><MapPin className="mr-1 inline h-3 w-3" aria-hidden="true" />{seller.location}</p> : null}
              {seller?.description ? <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{seller.description}</p> : null}
              {(seller?.email || seller?.phone || seller?.phoneNumber)
                ? <p className="mt-1 truncate text-[11px] text-slate-600">{[seller.email, seller.phone || seller.phoneNumber].filter(Boolean).join(' · ')}</p>
                : null}
              {sellerError ? <p className="mt-1 line-clamp-2 text-[11px] text-amber-800" role="status">{sellerError}</p> : null}
              {seller ? <p className="mt-1 text-[10px] text-slate-500">{seller.productCount} listed products</p> : null}
              <Link to="/live-selling" className="mt-1 inline-flex min-h-9 items-center text-[11px] font-semibold text-blue-700 hover:text-blue-900">Browse other live sessions</Link>
            </section>
            </div>
          </section>

      </div>

      </div>
    </main>
  );
}
