import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Clock3,
  Eye,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  Radio,
  Send,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Store,
} from 'lucide-react';
import { ApiError } from '../api/apiClient';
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
import { useWishlist } from '../context/WishlistContext';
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
  return profile?.companyName?.trim() || profile?.name?.trim() || null;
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
  const [sellerErrors, setSellerErrors] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getLiveSellingSessions()
      .then(async (data) => {
        if (!active) return;
        setSessions(data);
        const profiles = await Promise.all(data.map(async (session) => {
          try {
            const profile = await getPublicSellerById(session.vendorId);
            return { vendorId: session.vendorId, name: sellerName(profile), error: null };
          } catch (reason: unknown) {
            return {
              vendorId: session.vendorId,
              name: null,
              error: messageFrom(reason, 'Unable to load seller profile.'),
            };
          }
        }));
        if (active) {
          setSellerNames(Object.fromEntries(profiles.flatMap((item) => (
            item.name ? [[item.vendorId, item.name]] : []
          ))));
          setSellerErrors(Object.fromEntries(profiles.flatMap((item) => (
            item.error ? [[item.vendorId, item.error]] : []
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
  }, []);

  return (
    <main className="min-h-screen bg-[#f2f5ff] px-4 py-8 text-[#102248] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <p className="text-sm font-bold uppercase tracking-[0.24em] text-rose-400">BIDZO LIVE</p>
        <h1 className="mt-2 text-3xl font-bold text-[#102248] sm:text-4xl">Live Shopping</h1>
        <p className="mt-2 max-w-2xl text-slate-600">Watch sellers live and shop products featured in their sessions.</p>
      </div>
      {loading ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">Finding live sessions…</p> : null}
      {error ? <p role="alert" className="rounded-2xl border border-rose-200 bg-white p-6 text-rose-700">{error}</p> : null}
      {!loading && !error && sessions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <Radio className="mx-auto h-10 w-10 text-blue-800" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-[#102248]">No one is live right now</h2>
          <p className="mt-2 text-sm text-slate-600">Check back soon for the next live shopping session.</p>
        </div>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {sessions.map((session) => (
          <article key={session.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg">
            <div className="relative flex aspect-video items-center justify-center bg-gradient-to-br from-[#12244d] to-[#071431]">
              <Radio className="h-12 w-12 text-amber-300" aria-hidden="true" />
              <span className={`absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-bold text-white ${session.status === 'LIVE' ? 'bg-rose-600' : 'bg-amber-500'}`}>
                {session.status === 'LIVE' ? 'LIVE' : 'STARTING'}
              </span>
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#102248]">{session.title}</h2>
                  <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
                    <Store className="h-4 w-4" aria-hidden="true" />
                    {sellerNames[session.vendorId] || 'Seller profile unavailable'}
                  </p>
                  {sellerErrors[session.vendorId] ? <p className="mt-1 text-xs text-amber-800">{sellerErrors[session.vendorId]}</p> : null}
                </div>
                <span className="flex shrink-0 items-center gap-1 text-sm text-slate-600" aria-label="Viewer count">
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  {session.viewerCount ?? '—'}
                </span>
              </div>
              {session.description ? <p className="mt-3 line-clamp-2 text-sm text-slate-600">{session.description}</p> : null}
              <Link
                to={`/live-selling/${session.id}`}
                className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-[#102248] hover:bg-amber-300"
              >
                Watch and shop
              </Link>
            </div>
          </article>
        ))}
      </div>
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
  const { getItem, isPending: isWishlistPending, toggle: toggleWishlist } = useWishlist();
  const [session, setSession] = useState<LiveSellingSession | null>(null);
  const [products, setProducts] = useState<EnrichedProduct[]>([]);
  const [seller, setSeller] = useState<PublicSellerProfile | null>(null);
  const [sellerError, setSellerError] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveSellingChatMessage[]>([]);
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
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [deliveryState, setDeliveryState] = useState<DeliveryState>({ status: 'idle' });
  const [showAddressSelector, setShowAddressSelector] = useState(false);
  const [quickActionError, setQuickActionError] = useState<string | null>(null);
  const [countdownNow, setCountdownNow] = useState(Date.now());
  const refreshSequence = useRef(0);
  const hasLoaded = useRef(false);
  const purchasePending = useRef(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  const loadSessionData = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    if (!hasLoaded.current) setLoading(true);
    try {
      const [nextSession, sessionProducts, viewerResult, chat] = await Promise.all([
        getLiveSellingSession(sessionId),
        getLiveSellingSessionProducts(sessionId),
        getLiveSellingViewerCount(sessionId),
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
      let nextSeller: PublicSellerProfile | null = null;
      let nextSellerError: string | null = null;
      try {
        nextSeller = await getPublicSellerById(nextSession.vendorId);
      } catch (reason: unknown) {
        nextSellerError = messageFrom(reason, 'Unable to load seller profile.');
      }
      if (sequence !== refreshSequence.current) return;
      hasLoaded.current = true;
      setSession(nextSession);
      setProducts(enriched);
      setSeller(nextSeller);
      setSellerError(nextSellerError);
      setMessages(chat);
      setViewerCount(viewerResult.viewerCount);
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
  const wishlistParams = selectedProduct
    ? { itemType: 'PRODUCT' as const, productId: selectedProduct.productId }
    : null;
  const wishlistItem = wishlistParams ? getItem(wishlistParams) : undefined;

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
      setRealtimeConnected(true);
      setRealtimeError(null);
      void loadSessionData();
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
        if (event.event === 'session-ended') setRealtimeConnected(false);
      }
      return;
    }
    if (event.event === 'product-pinned') {
      const payload = record(event.data);
      const pinnedId = payload?.id;
      if (typeof pinnedId === 'number' && liveProducts.some((item) => item.id === pinnedId)) {
        setSession((current) => current
          ? { ...current, pinnedSessionProductId: pinnedId }
          : current);
        setSelectedProductId(pinnedId);
      }
    }
    if (event.event === 'product-pinned' || event.event === 'stock-updated') {
      void loadSessionData();
    }
  }, [liveProducts, loadSessionData, onViewerCount]);

  useEffect(() => {
    if (!isCustomer || !session || (session.status !== 'LIVE' && session.status !== 'STARTING')) {
      setRealtimeConnected(false);
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    let retryDelay = 1000;
    let retryTimer: number | undefined;

    const connect = async () => {
      while (active && !controller.signal.aborted) {
        setRealtimeConnected(false);
        try {
          await consumeLiveSellingSessionEvents(
            sessionId,
            handleRealtimeEvent,
            controller.signal,
          );
        } catch (reason: unknown) {
          if (!active || controller.signal.aborted) return;
          setRealtimeError(messageFrom(reason, 'Live updates disconnected.'));
          if (reason instanceof ApiError && [401, 403].includes(reason.status)) return;
        }
        if (!active || controller.signal.aborted) return;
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

  const handleWishlist = async () => {
    if (!selectedProduct || !wishlistParams) return;
    if (!isCustomer) {
      navigate('/login', { state: { role: 'customer', returnTo } });
      return;
    }
    setQuickActionError(null);
    try {
      await toggleWishlist(wishlistParams);
    } catch (reason: unknown) {
      setQuickActionError(messageFrom(reason, 'Unable to update your wishlist.'));
    }
  };

  const handleShare = async () => {
    if (!session) return;
    setQuickActionError(null);
    const url = new URL(`/live-selling/${session.id}`, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title: session.title, url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('Sharing is not available in this browser.');
      }
    } catch (reason: unknown) {
      if (reason instanceof Error && reason.name === 'AbortError') return;
      setQuickActionError(messageFrom(reason, 'Unable to share this session.'));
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
  if (loading && !session) {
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
  const countdownEnd = session.effectiveEndAt || session.scheduledEndAt;
  const canPurchase = isCustomer && isLive && Boolean(selectedProduct?.details?.isDirectBuy)
    && stockRemaining > 0 && deliveryState.status === 'available'
    && !sessionEnded && !checkoutLoading && !paymentOpen;
  const canStartCheckout = isCustomer && isLive && Boolean(selectedProduct?.details?.isDirectBuy)
    && stockRemaining > 0 && !sessionEnded && !checkoutLoading && !paymentOpen
    && (!selectedAddress || deliveryState.status === 'available');

  return (
    <main className="min-h-screen bg-[#f2f5ff] px-3 py-5 text-[#102248] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-[1600px]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/live-selling" className="text-sm font-semibold text-blue-700 hover:text-blue-900">← All Live Shopping</Link>
          <h1 className="mt-2 text-2xl font-bold text-[#102248] sm:text-3xl">{session.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
            <Eye className="h-4 w-4 text-blue-700" aria-hidden="true" />
            {viewerCount === null ? 'Viewers loading' : `${viewerCount} watching`}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
            <Clock3 className="h-4 w-4 text-amber-500" aria-hidden="true" />
            {formatLiveSellingCountdown(countdownEnd, countdownNow)}
          </span>
        </div>
      </div>

      {sessionEnded ? (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900" role="status">
          {session.status === 'FAILED'
            ? 'This live shopping session could not be completed.'
            : session.status === 'CANCELLED'
              ? 'This live shopping session was cancelled.'
              : 'This live shopping session has ended.'}
          {' '}You can still browse the session details, but checkout and chat are closed.
        </div>
      ) : null}
      {sessionEnding ? (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900" role="status">
          This live shopping session is ending. Purchases and chat are closed.
        </div>
      ) : null}
      {!isLive && !sessionEnded && !sessionEnding ? (
        <div className="mb-5 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-900" role="status">
          {session.status === 'STARTING' ? 'The seller is preparing the live stream…' : `Session status: ${session.status.toLowerCase()}.`}
        </div>
      ) : null}
      {refreshError ? <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">{refreshError}</p> : null}

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.8fr)_minmax(300px,0.9fr)]">
        <div className="contents">
          <div className="order-1 min-w-0 xl:col-start-1 xl:row-start-1">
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
            <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
              <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center">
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

          {presenceError ? <p className="order-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 xl:col-start-1 xl:row-start-2" role="alert">{presenceError}</p> : null}

          <section className="order-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 xl:col-span-3 xl:row-start-3">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-800">
                <Store className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm text-slate-500">Seller / store</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-[#102248]">{sessionSellerName || 'Seller profile unavailable'}</p>
                  {seller?.verified ? <BadgeCheck className="h-5 w-5 text-blue-600" aria-label="Verified seller" /> : null}
                </div>
                {seller?.location ? <p className="mt-1 flex items-center gap-1 text-sm text-slate-600"><MapPin className="h-4 w-4" aria-hidden="true" />{seller.location}</p> : null}
                {sellerError ? <p className="mt-1 text-xs text-amber-800" role="status">{sellerError}</p> : null}
              </div>
              {realtimeConnected ? (
                <span className="ml-auto shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">Live updates connected</span>
              ) : isCustomer ? (
                <span className="ml-auto shrink-0 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">{realtimeError ? 'Reconnecting updates…' : 'Connecting updates…'}</span>
              ) : null}
            </div>
            {session.description ? <p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-700">{session.description}</p> : <p className="mt-4 text-sm text-slate-500">No seller or session description was provided.</p>}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
              <span>{seller ? `${seller.productCount} listed products` : sellerError ? 'Seller details unavailable' : 'Seller profile loading'}</span>
              <span>Session {session.status.toLowerCase()}</span>
            </div>
            {realtimeError ? <p className="mt-3 text-sm text-amber-800" role="status">{realtimeError} Refreshing current session state automatically.</p> : null}
          </section>

          <section aria-labelledby="featured-product-heading" className="order-2 min-w-0 rounded-2xl border border-amber-300 bg-white p-4 shadow-sm sm:p-5 xl:col-start-3 xl:row-start-1">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">{pinnedProduct?.id === selectedProduct?.id ? 'Seller pinned' : 'Live product'}</p>
                <h2 id="featured-product-heading" className="mt-1 text-xl font-bold text-[#102248]">Shop this product</h2>
              </div>
              {selectedProduct ? (
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${stockRemaining > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {stockRemaining > 0 ? `${stockRemaining} available` : 'Out of stock'}
                </span>
              ) : null}
            </div>
            {!selectedProduct ? (
              <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
                {products.length === 0
                  ? 'No products are attached to this session yet.'
                  : products.some((product) => product.detailsError)
                    ? 'Product details could not be verified. Shopping is disabled until a Direct Buy product can be confirmed.'
                    : 'No eligible Direct Buy products are available in this session.'}
              </p>
            ) : (
              <>
                <div className="grid min-w-0 gap-4">
                  <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-slate-50">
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
                    <h3 className="break-words text-lg font-semibold text-[#102248]">
                      {selectedProduct.details?.title || 'Product details unavailable'}
                    </h3>
                    {selectedProduct.detailsError ? <p className="mt-2 text-sm text-amber-800" role="alert">{selectedProduct.detailsError}</p> : null}
                    <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-2xl font-bold text-[#102248]">{formatLiveSellingCurrency(livePrice)}</span>
                      {selectedProduct.details?.originalPrice ? (
                        <span className="text-sm text-slate-500 line-through">Original {formatLiveSellingCurrency(selectedProduct.details.originalPrice)}</span>
                      ) : null}
                    </div>
                    <p className="mt-3 text-sm text-slate-600">
                      {selectedProduct.details?.isDirectBuy ? 'Direct Buy product' : 'Product details unavailable'}
                    </p>
                    {isCustomer && !sessionEnded && !sessionEnding ? (
                      <div className="mt-4 space-y-3">
                        <label className="flex items-center gap-3 text-sm text-slate-700">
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
                            className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 disabled:opacity-50"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowAddressSelector((visible) => !visible)}
                          className="text-left text-sm font-semibold text-blue-700 hover:text-blue-900"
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
                        {deliveryState.status === 'checking' ? <p className="text-sm text-slate-600" role="status">Checking delivery availability…</p> : null}
                        {deliveryState.status === 'available' ? <p className="text-sm text-emerald-700" role="status">Delivery is available for this address.</p> : null}
                        {deliveryState.status === 'unavailable' || deliveryState.status === 'error' ? (
                          <p className="text-sm text-rose-700" role="alert">{deliveryState.message}</p>
                        ) : null}
                        {selectedAddress && !hasVerifiedCoordinates(selectedAddress.latitude, selectedAddress.longitude) ? (
                          <p className="text-sm text-amber-800" role="alert">Confirm the saved address location before checkout.</p>
                        ) : null}
                        {purchaseError ? <p className="text-sm text-rose-700" role="alert">{purchaseError}</p> : null}
                        <div className="grid grid-cols-2 gap-2">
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
                            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-400 px-3 py-2 text-sm font-bold text-[#102248] hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {checkoutLoading ? 'Reserving…' : paymentOpen ? 'Payment open' : 'Buy Now'}
                          </button>
                          <button
                            type="button"
                            disabled
                            title="The cart API cannot retain the selected Live Selling variant and live price."
                            aria-describedby="live-cart-unavailable"
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-500 disabled:cursor-not-allowed"
                          >
                            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                            Add to Cart
                          </button>
                        </div>
                        <p id="live-cart-unavailable" className="text-xs text-slate-500">
                          Add to Cart is unavailable for session pricing; the existing cart API accepts product ID only. Buy Now preserves the live variant and price.
                        </p>
                        <p className="text-xs text-slate-500">Stock is reserved for this live product during checkout. Order settlement occurs after Razorpay payment verification.</p>
                      </div>
                    ) : null}
                    {!isCustomer && !sessionEnded && !sessionEnding ? (
                      <Link
                        to="/login"
                        state={{ role: 'customer', returnTo }}
                        className="mt-5 inline-flex rounded-xl bg-[#102248] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-900"
                      >
                        Sign in to shop
                      </Link>
                    ) : null}
                    {isCustomer && sessionEnding ? <p className="mt-4 text-sm text-amber-800">This session is ending; checkout is closed.</p> : null}
                    {isCustomer && !isLive && !sessionEnded && !sessionEnding ? <p className="mt-4 text-sm text-amber-800">Shopping opens when the seller is live.</p> : null}
                  </div>
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="other-products-heading" className="order-3 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 xl:col-start-3 xl:row-start-2">
            <h2 id="other-products-heading" className="text-lg font-semibold text-[#102248]">Other live products</h2>
            {liveProducts.length <= 1 ? <p className="mt-3 text-sm text-slate-500">No other Direct Buy products are available in this session.</p> : (
              <div className="mt-4 grid gap-2">
                {liveProducts.filter((product) => product.id !== selectedProduct?.id).map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setSelectedProductId(product.id)}
                    aria-pressed={selectedProduct?.id === product.id}
                    className={`min-w-0 rounded-xl border p-2 text-left transition ${selectedProduct?.id === product.id ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white hover:border-blue-300'}`}
                  >
                    <div className="flex items-center gap-3">
                      {product.details?.image ? (
                        <img src={product.details.image} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-slate-50 object-contain" />
                      ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-50">
                          <ShoppingBag className="h-5 w-5 text-slate-400" aria-hidden="true" />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-semibold text-[#102248]">{product.details?.title}</span>
                        <span className="mt-1 block text-sm font-bold text-blue-800">{formatLiveSellingCurrency(product.livePrice)}</span>
                        <span className="mt-1 block text-xs text-slate-500">{remainingStock(product)} available</span>
                      </span>
                    </div>
                    {product.id === session.pinnedSessionProductId ? <span className="mt-2 inline-block rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">Pinned by seller</span> : null}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="session-highlights-heading" className="order-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 xl:col-span-2 xl:row-start-4">
            <h2 id="session-highlights-heading" className="text-lg font-semibold text-[#102248]">Session highlights</h2>
            {liveProducts.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No eligible product highlights are available.</p>
            ) : (
              <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
                {liveProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setSelectedProductId(product.id)}
                    aria-pressed={selectedProduct?.id === product.id}
                    className={`w-36 shrink-0 overflow-hidden rounded-xl border text-left ${selectedProduct?.id === product.id ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-200'}`}
                  >
                    {product.details?.image ? (
                      <img src={product.details.image} alt={product.details.title} className="aspect-square w-full bg-slate-50 object-contain" />
                    ) : (
                      <div className="flex aspect-square items-center justify-center bg-slate-50">
                        <ShoppingBag className="h-8 w-8 text-slate-400" aria-hidden="true" />
                      </div>
                    )}
                    <span className="block truncate px-3 pt-2 text-sm font-semibold text-[#102248]">{product.details?.title}</span>
                    <span className="block px-3 pb-3 pt-1 text-sm font-bold text-blue-800">{formatLiveSellingCurrency(product.livePrice)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="quick-actions-heading" className="order-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 xl:col-start-3 xl:row-start-4">
            <h2 id="quick-actions-heading" className="text-lg font-semibold text-[#102248]">Quick actions</h2>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleWishlist()}
                disabled={!selectedProduct || Boolean(wishlistParams && isWishlistPending(wishlistParams))}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#102248] hover:bg-slate-50 disabled:opacity-50"
              >
                <Heart className={`h-4 w-4 ${wishlistItem ? 'fill-rose-500 text-rose-500' : 'text-blue-700'}`} aria-hidden="true" />
                {wishlistItem ? 'Wishlisted' : 'Add to Wishlist'}
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#102248] hover:bg-slate-50"
              >
                <Share2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
                Share
              </button>
              <button
                type="button"
                disabled
                title="No customer report endpoint is available for Live Selling sessions."
                className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-500 disabled:cursor-not-allowed"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                Report unavailable
              </button>
            </div>
            {quickActionError ? <p className="mt-3 text-sm text-rose-700" role="alert">{quickActionError}</p> : null}
          </section>
        </div>

        <aside className="order-4 min-w-0 xl:col-start-2 xl:row-start-1">
          <section aria-labelledby="live-chat-heading" className="flex min-h-[32rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-4">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
              <h2 id="live-chat-heading" className="flex items-center gap-2 font-semibold text-[#102248]">
                <MessageCircle className="h-5 w-5 text-blue-700" aria-hidden="true" />
                Live chat
              </h2>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${realtimeConnected ? 'bg-emerald-50 text-emerald-700' : realtimeError ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                {realtimeConnected ? 'Connected' : realtimeError ? 'Reconnecting' : isCustomer ? 'Connecting' : 'Sign in to connect'}
              </span>
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" aria-live="polite">
              {messages.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">{sessionEnded ? 'No messages were shared in this session.' : 'No messages yet. Start the conversation.'}</p> : null}
              {messages.map((message) => (
                <article key={message.id} className={`rounded-xl p-3 ${message.senderUserId === Number(user?.userId ?? user?.id) ? 'bg-blue-50' : 'bg-white shadow-sm'}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="break-words text-sm font-semibold text-[#102248]">{message.senderName}</p>
                    <time className="shrink-0 text-xs text-slate-500" dateTime={message.sentAt}>{formatTimestamp(message.sentAt)}</time>
                  </div>
                  <p className="mt-1 break-words text-sm leading-5 text-slate-700">{message.messageText}</p>
                </article>
              ))}
            </div>
            {realtimeError ? <p className="border-t border-slate-200 px-4 py-2 text-xs text-amber-800" role="status">Live chat updates are reconnecting; recent messages will refresh on reconnect.</p> : null}
            {chatError ? <p className="px-4 py-2 text-sm text-rose-700" role="alert">{chatError}</p> : null}
            {isCustomer && isLive ? (
              <form onSubmit={(event) => void submitChat(event)} className="flex gap-2 border-t border-slate-200 p-3">
                <input
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value.slice(0, 1000))}
                  maxLength={1000}
                  aria-label="Write a chat message"
                  placeholder="Say hello…"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send chat message"
                  disabled={chatSending || !chatInput.trim()}
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-[#102248] hover:bg-amber-300 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <p className="border-t border-slate-200 px-4 py-4 text-sm text-slate-600">
                {sessionEnded ? 'Chat is closed because this session ended.' : sessionEnding ? 'Chat is closed because this session is ending.' : isCustomer ? 'Chat opens when the seller is live.' : 'Sign in with a customer account to send messages.'}
              </p>
            )}
          </section>
        </aside>
      </div>
      </div>
    </main>
  );
}
