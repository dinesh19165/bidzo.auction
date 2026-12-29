import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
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
  const chatListRef = useRef<HTMLDivElement | null>(null);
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
    const chatList = chatListRef.current;
    if (chatList) chatList.scrollTop = chatList.scrollHeight;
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
    <main className="min-h-screen bg-[#f2f5ff] px-3 py-4 text-[#102248] sm:px-4 lg:px-3">
      <div className="mx-auto w-full max-w-[1600px]">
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

      <div className="grid min-w-0 items-stretch gap-3 md:grid-cols-[minmax(0,1.55fr)_minmax(240px,0.8fr)] xl:grid-cols-[minmax(560px,60fr)_minmax(240px,18fr)_minmax(280px,22fr)] xl:gap-4">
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
            <section aria-labelledby="live-chat-heading" className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-3">
                <h2 id="live-chat-heading" className="flex items-center gap-2 font-semibold text-[#102248]">
                  <MessageCircle className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
                  Live chat
                </h2>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${realtimeConnected ? 'bg-emerald-50 text-emerald-700' : realtimeError ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                  {realtimeConnected ? 'Connected' : realtimeError ? 'Reconnecting' : isCustomer ? 'Connecting' : 'Sign in'}
                </span>
              </header>
              <div ref={chatListRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3" aria-live="polite">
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
              {realtimeError ? <p className="border-t border-slate-200 px-3 py-1.5 text-xs text-amber-800" role="status">Chat reconnecting; messages refresh when connected.</p> : null}
              {chatError ? <p className="px-3 py-1.5 text-xs text-rose-700" role="alert">{chatError}</p> : null}
              {isCustomer && isLive ? (
                <form onSubmit={(event) => void submitChat(event)} className="flex shrink-0 gap-2 border-t border-slate-200 p-2.5">
                  <input
                    value={chatInput}
                    onChange={(event) => setChatInput(event.target.value.slice(0, 1000))}
                    maxLength={1000}
                    aria-label="Write a chat message"
                    placeholder="Say hello…"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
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

          <section aria-labelledby="featured-product-heading" className={`order-2 flex min-h-0 min-w-0 flex-col rounded-2xl border bg-white p-3.5 shadow-sm sm:p-4 md:order-3 md:col-span-2 md:row-start-2 xl:order-none xl:col-start-3 xl:col-span-1 xl:row-start-1 xl:h-full xl:overflow-hidden ${selectedProduct?.id === session.pinnedSessionProductId ? 'border-amber-400' : 'border-slate-200'}`}>
            <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">{pinnedProduct?.id === selectedProduct?.id ? 'Seller pinned' : pinnedProduct ? 'Pinned product available' : 'Shop the session'}</p>
                <h2 id="featured-product-heading" className="mt-1 text-lg font-bold text-[#102248]">Live Products</h2>
              </div>
              {selectedProduct ? (
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${stockRemaining > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {stockRemaining > 0 ? `${stockRemaining} available` : 'Out of stock'}
                </span>
              ) : null}
            </div>
            <div className="xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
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
                <div className="grid min-w-0 grid-cols-[minmax(5rem,0.38fr)_minmax(0,0.62fr)] items-start gap-3">
                  <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-slate-50">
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
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-xl font-bold text-[#102248]">{formatLiveSellingCurrency(livePrice)}</span>
                      {selectedProduct.details?.originalPrice ? (
                        <span className="text-sm text-slate-500 line-through">Original {formatLiveSellingCurrency(selectedProduct.details.originalPrice)}</span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {selectedProduct.details?.isDirectBuy ? 'Direct Buy product' : 'Product details unavailable'}
                    </p>
                  </div>
                </div>
                {isCustomer && !sessionEnded && !sessionEnding ? (
                      <div className="mt-3 space-y-2">
                        <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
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
                        <div className="grid grid-cols-[minmax(0,1fr)_3rem] gap-2">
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
                            aria-label="Add to Cart unavailable for live session pricing"
                            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-2 py-2 text-slate-500 disabled:cursor-not-allowed"
                          >
                            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <p id="live-cart-unavailable" className="text-[11px] leading-4 text-slate-500">
                          Cart does not support this session price; Buy Now uses the live variant and price.
                        </p>
                        <p className="text-[11px] leading-4 text-slate-500">Stock is reserved at checkout and settled after verified payment.</p>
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
                {isCustomer && sessionEnding ? <p className="mt-3 text-sm text-amber-800">This session is ending; checkout is closed.</p> : null}
                {isCustomer && !isLive && !sessionEnded && !sessionEnding ? <p className="mt-3 text-sm text-amber-800">Shopping opens when the seller is live.</p> : null}
              </>
            )}
            {liveProducts.length > 1 ? (
              <div className="mt-3 border-t border-slate-100 pt-2.5">
                <h3 className="mb-2 text-xs font-semibold text-slate-700">More from this session</h3>
                <div className="space-y-1.5">
                  {liveProducts.filter((product) => product.id !== selectedProduct?.id).slice(0, 2).map((product) => (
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
                        <span className="block truncate text-xs font-semibold text-[#102248]">{product.details?.title || 'Product details unavailable'}</span>
                        <span className="block truncate text-[11px] text-slate-500">{remainingStock(product)} available{product.id === session.pinnedSessionProductId ? ' · Pinned' : ''}</span>
                      </span>
                      <span className="text-xs font-bold text-blue-800">{formatLiveSellingCurrency(product.livePrice)}</span>
                    </button>
                  ))}
                </div>
                {liveProducts.length > 3 ? <p className="mt-1.5 text-[11px] text-slate-500">{liveProducts.length - 3} more in Session Highlights</p> : null}
              </div>
            ) : null}
            </div>
          </section>

      </div>

      <div className="mt-3 grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:auto-rows-[11rem] xl:grid-cols-4">
          <section aria-labelledby="seller-profile-heading" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm xl:h-full xl:overflow-hidden">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-800">
                <Store className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id="seller-profile-heading" className="text-xs font-semibold uppercase tracking-wider text-slate-500">Seller profile</h2>
                <div className="mt-1 flex items-center gap-2">
                  <p className="truncate font-semibold text-[#102248]">{sessionSellerName || 'Seller information unavailable'}</p>
                  {seller?.verified ? <BadgeCheck className="h-4 w-4 shrink-0 text-blue-600" aria-label="Verified seller" /> : null}
                </div>
                {seller?.location ? <p className="mt-1 flex items-center gap-1 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{seller.location}</p> : null}
              </div>
            </div>
            {session.description ? <p className="mt-2 line-clamp-2 whitespace-pre-line text-xs leading-4 text-slate-600">{session.description}</p> : null}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              {seller ? <span>{seller.productCount} listed products</span> : sellerError ? <span>Seller profile unavailable</span> : <span>Seller profile loading</span>}
              <span className="rounded-full bg-slate-100 px-2.5 py-1">Session {session.status.toLowerCase()}</span>
            </div>
          </section>

          <section aria-labelledby="session-highlights-heading" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm xl:h-full xl:overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <h2 id="session-highlights-heading" className="text-sm font-semibold text-[#102248]">Session highlights</h2>
              {liveProducts.length > 3 ? <span className="shrink-0 text-[11px] text-slate-500">+{liveProducts.length - 3}</span> : null}
            </div>
            {liveProducts.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No eligible product highlights are available.</p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {liveProducts.slice(0, 3).map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setSelectedProductId(product.id)}
                    aria-pressed={selectedProduct?.id === product.id}
                    title={product.details?.title || 'Product details unavailable'}
                    className={`min-w-0 overflow-hidden rounded-lg border text-left ${product.id === session.pinnedSessionProductId ? 'border-amber-400 ring-1 ring-amber-100' : selectedProduct?.id === product.id ? 'border-blue-300 ring-1 ring-blue-100' : 'border-slate-200'}`}
                  >
                    <span className="relative block aspect-[4/3] bg-slate-50">
                      {product.details?.image ? (
                        <img src={product.details.image} alt={product.details.title} className="h-full w-full object-contain" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          <ShoppingBag className="h-8 w-8 text-slate-400" aria-hidden="true" />
                        </span>
                      )}
                      {product.id === session.pinnedSessionProductId ? <span className="absolute left-1 top-1 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#102248]">Pinned</span> : null}
                      {isLive ? <span className="absolute bottom-1 left-1 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">Live</span> : null}
                    </span>
                    <span className="block truncate px-1.5 py-1 text-[10px] font-semibold text-[#102248]">{product.details?.title || 'Product unavailable'}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="quick-actions-heading" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm xl:h-full xl:overflow-hidden">
            <h2 id="quick-actions-heading" className="text-sm font-semibold text-[#102248]">Quick actions</h2>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled
                title="The cart API cannot retain the selected Live Selling variant and live price."
                aria-label="Add to Cart unavailable for live session pricing"
                className="inline-flex min-h-[4rem] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-1 py-2 text-center text-[10px] font-semibold leading-3 text-slate-500 disabled:cursor-not-allowed sm:text-[11px]"
              >
                <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden="true" />
                Add to Cart
              </button>
              <button
                type="button"
                onClick={() => void handleWishlist()}
                disabled={!selectedProduct || Boolean(wishlistParams && isWishlistPending(wishlistParams))}
                className="inline-flex min-h-[4rem] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 px-1 py-2 text-center text-[10px] font-semibold leading-3 text-[#102248] hover:bg-slate-50 disabled:opacity-50 sm:text-[11px]"
              >
                <Heart className={`h-5 w-5 shrink-0 ${wishlistItem ? 'fill-rose-500 text-rose-500' : 'text-blue-700'}`} aria-hidden="true" />
                {wishlistItem ? 'Wishlisted' : 'Add to Wishlist'}
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex min-h-[4rem] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 px-1 py-2 text-center text-[10px] font-semibold leading-3 text-[#102248] hover:bg-slate-50 sm:text-[11px]"
              >
                <Share2 className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
                Share
              </button>
              <button
                type="button"
                disabled
                title="No customer report endpoint is available for Live Selling sessions."
                aria-label="Report unavailable for Live Selling sessions"
                className="inline-flex min-h-[4rem] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-1 py-2 text-center text-[10px] font-semibold leading-3 text-slate-500 disabled:cursor-not-allowed sm:text-[11px]"
              >
                <Flag className="h-5 w-5 shrink-0" aria-hidden="true" />
                Report
              </button>
            </div>
            {quickActionError ? <p className="mt-3 text-sm text-rose-700" role="alert">{quickActionError}</p> : null}
          </section>

          <section aria-labelledby="live-promo-heading" className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl bg-[#102248] p-3 text-white shadow-sm xl:h-full">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2 py-1 text-[10px] font-semibold text-amber-300">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                BIDZO Live
              </span>
              <h2 id="live-promo-heading" className="mt-2 text-base font-bold leading-tight">BIDZO Live Shopping</h2>
              <p className="mt-1 text-xs leading-4 text-blue-100">Watch live sessions and shop products selected by sellers.</p>
              </div>
              <ShoppingBag aria-hidden="true" className="mt-1 h-10 w-10 shrink-0 text-amber-300" />
            </div>
            <Link to="/live-selling" className="inline-flex min-h-9 items-center justify-between gap-2 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-[#102248] transition hover:bg-amber-300">
              Shop the Live Deals Now
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </section>
      </div>
      </div>
    </main>
  );
}
