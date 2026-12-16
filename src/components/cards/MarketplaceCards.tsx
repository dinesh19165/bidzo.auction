import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Clock3, Eye, Gavel, Heart, Share2, ShoppingCart, Sparkles, Star, Store, Trophy, Users } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, useCallback, type ReactNode, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import ReactDOM from 'react-dom';
import { showToast } from '../ui/toast';
import { useLocaleContext } from '../../context/LocaleContext';
import { useCartContext } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { StockBadge } from '../common/StockBadge';
import { OfferPrice } from '../common/OfferPrice';
import { parseWinningAmount } from '../../utils/winningAuctions';
import { formatCurrency as formatAuctionCurrency } from '../../utils/formatters';

interface ProductCardProps {
  id: string | number;
  title: string;
  description: string;
  image: string;
  images?: string[];
  price: string;
  category: string;
  condition: string;
  seller: string;
  rating?: number;
  reviews?: number;
  oldPrice?: string;
  discount?: string;
  verified?: boolean;
  currentBid?: string;
  endsIn?: string;
  badge?: string;
  location?: string;
  actionLabel?: string;
  actionLink?: string;
  createdAt?: string | null;
  showSellerMeta?: boolean;
  compact?: boolean;
  wishlistItemType?: 'PRODUCT' | 'AUCTION';
  wishlistProductId?: number;
  wishlistAuctionId?: number;
  showAddToCart?: boolean;
  availableQuantity?: number | null;
  offerPrice?: string | number | null;
  originalPrice?: string | number | null;
  discountType?: string | null;
  discountValue?: string | number | null;
  offerEndsAt?: string | null;
  offerActive?: boolean | null;
  containImage?: boolean;
}

function parseCountdown(value?: string) {
  if (!value) return 0;
  const text = value.trim();
  const hours = text.match(/(\d+)h/i);
  const minutes = text.match(/(\d+)m/i);
  const seconds = text.match(/(\d+)s/i);
  if (hours || minutes || seconds) {
    return (Number(hours?.[1] || 0) * 3600) + (Number(minutes?.[1] || 0) * 60) + Number(seconds?.[1] || 0);
  }

  const parts = text.split(':').map((part) => Number(part));
  if (parts.length === 3 && parts.every((part) => Number.isFinite(part))) {
    return (parts[0] * 3600) + (parts[1] * 60) + parts[2];
  }
  return 0;
}

function formatCountdown(totalSeconds: number) {
  if (totalSeconds <= 0) return 'Auction Ended';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

export const ProductCard = memo(function ProductCard({
  id,
  title,
  description,
  image,
  images = [],
  price,
  category,
  condition,
  seller,
  rating,
  reviews,
  oldPrice,
  discount,
  verified,
  currentBid,
  endsIn,
  badge,
  location,
  actionLabel,
  actionLink,
  createdAt,
  showSellerMeta = true,
  compact = false,
  wishlistItemType,
  wishlistProductId,
  wishlistAuctionId,
  showAddToCart = false,
  availableQuantity,
  offerPrice,
  originalPrice,
  discountType,
  discountValue,
  offerEndsAt,
  offerActive,
  containImage = false,
}: ProductCardProps) {
  const [quickOpen, setQuickOpen] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isWishlisted, isPending, toggle } = useWishlist();
  const wishlistParams = wishlistItemType ? { itemType: wishlistItemType, productId: wishlistProductId, auctionId: wishlistAuctionId } : null;
  const favorited = wishlistParams ? isWishlisted(wishlistParams) : false;
  const favoritePending = wishlistParams ? isPending(wishlistParams) : false;
  const { addItem } = useCartContext();
  const [cartPending, setCartPending] = useState(false);

  const addToCart = useCallback(async () => {
    if (cartPending) return;
    setCartPending(true);
    try {
      await addItem(Number(id));
      showToast('Added to cart', `${title} is ready for checkout.`, 'success');
    } catch (error) {
      showToast('Unable to add to cart', error instanceof Error ? error.message : 'Please try again.', 'warning');
    } finally {
      setCartPending(false);
    }
  }, [addItem, cartPending, id, title]);

  const toggleFavorite = useCallback(async (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (favoritePending) return;
    if (!wishlistParams) return;
    if (!user || (user.type !== 'customer' && user.role !== 'CUSTOMER')) {
      showToast('Sign in to save items', 'Log in as a customer to use your wishlist.', 'info');
      navigate('/login');
      return;
    }
    try {
      await toggle(wishlistParams);
      showToast(favorited ? 'Removed from favourites' : 'Added to favourites', favorited ? 'The listing is no longer in your saved collection.' : 'Saved for your next bidding session.', favorited ? 'info' : 'success');
    } catch (error) {
      showToast('Unable to update favourites', error instanceof Error ? error.message : 'Please try again.', 'warning');
    }
  }, [favoritePending, favorited, navigate, toggle, user, wishlistParams]);

  const openQuickView = useCallback(() => setQuickOpen(true), []);
  const closeQuickView = useCallback(() => setQuickOpen(false), []);
  const [countdown, setCountdown] = useState(() => parseCountdown(endsIn));
  const isAuction = useMemo(() => (badge || '').toLowerCase().includes('auction'), [badge]);
  const galleryImages = useMemo(() => Array.from(new Set([image, ...images].filter(Boolean))), [image, images]);

  useEffect(() => setActiveImage(0), [image, images]);

  const moveImage = useCallback((direction: 1 | -1) => {
    setActiveImage((current) => (current + direction + galleryImages.length) % galleryImages.length);
  }, [galleryImages.length]);

  const handleImagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleImagePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || galleryImages.length < 2) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaY) >= 12 && Math.abs(deltaY) > Math.abs(deltaX)) {
      suppressClickRef.current = true;
      return;
    }
    if (Math.abs(deltaX) >= 35 && Math.abs(deltaX) > Math.abs(deltaY)) {
      moveImage(deltaX < 0 ? 1 : -1);
      suppressClickRef.current = true;
    }
  };

  const handleImageClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    navigate(actionLink ?? `/product/${id}`);
  };

  useEffect(() => {
    const initialSeconds = parseCountdown(endsIn);
    if (initialSeconds <= 0) {
      setCountdown(0);
      return;
    }

    setCountdown(initialSeconds);
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [endsIn]);

  const { formatCurrency, translate } = useLocaleContext();
  const priceLabel = translate(isAuction ? 'currentBid' : 'price');
  const rawPrice = (isAuction ? (currentBid || price) : price).replace(/,/g, '');
  const priceValue = Number.isFinite(Number(rawPrice)) && rawPrice !== '' ? formatCurrency(rawPrice) : 'Price unavailable';
  const productUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return actionLink ?? `/product/${id}`;
    }

    try {
      return new URL(actionLink ?? `/product/${id}`, window.location.origin).toString();
    } catch {
      return actionLink ?? `/product/${id}`;
    }
  }, [actionLink, id]);

  const handleShare = useCallback(async (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    try {
      if (navigator.share) {
        await navigator.share({
          title,
          text: `Check out ${title} on Bidzo`,
          url: productUrl,
        });
        showToast('Product shared', 'The product link has been opened in your sharing sheet.', 'success');
        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(productUrl);
        showToast('Product link copied', 'The product link has been copied to your clipboard.', 'success');
        return;
      }

      throw new Error('Clipboard API unavailable');
    } catch (error) {
      const message = error instanceof Error && error.name === 'AbortError'
        ? 'Share was cancelled.'
        : 'Unable to share this product right now. Please try again.';

      showToast(
        error instanceof Error && error.name === 'AbortError' ? 'Share cancelled' : 'Unable to share product',
        message,
        error instanceof Error && error.name === 'AbortError' ? 'info' : 'warning',
      );
    }
  }, [productUrl, title]);

  useEffect(() => {
    if (!quickOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeQuickView();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickOpen, closeQuickView]);

  return (
    <>
      <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="product-card-shell group relative flex w-full max-w-full flex-col overflow-hidden rounded-xl border shadow-lg transition-all duration-200 hover:border-blue-400/40"
    >
      <div className="flex min-w-0 flex-col gap-2 p-3">
        <div
          className="product-card-image group/image relative aspect-[4/3] w-full shrink-0 touch-pan-y overflow-hidden rounded-lg"
          onPointerDown={handleImagePointerDown}
          onPointerUp={handleImagePointerUp}
          onPointerCancel={handleImagePointerUp}
          onClick={handleImageClick}
          role="link"
          tabIndex={0}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handleImageClick(); } }}
          aria-label={`View ${title}`}
        >
          <div className="flex h-full transition-transform duration-200 ease-out" style={{ transform: `translateX(-${activeImage * (100 / galleryImages.length)}%)`, width: `${galleryImages.length * 100}%`, maxWidth: 'none' }}>
            {galleryImages.map((galleryImage) => <img key={galleryImage} src={galleryImage} alt={title} loading="lazy" decoding="async" draggable={false} className={`product-card-image-media h-full min-w-0 shrink-0 ${containImage ? 'product-card-image-media-contain object-contain object-center' : 'object-cover'}`} style={{ width: `${100 / galleryImages.length}%`, maxWidth: 'none' }} />)}
          </div>
          <div className="product-card-image-hover pointer-events-none absolute inset-0 bg-slate-950/5 opacity-0" />
          {galleryImages.length > 1 ? <>
            <button type="button" aria-label="Previous product image" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); moveImage(-1); }} className="absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/70 text-white opacity-0 shadow-lg transition-opacity group-hover/image:opacity-100 md:flex" tabIndex={-1}><ArrowLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Next product image" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); moveImage(1); }} className="absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/70 text-white opacity-0 shadow-lg transition-opacity group-hover/image:opacity-100 md:flex" tabIndex={-1}><ArrowRight className="h-4 w-4" /></button>
          </> : null}
          {galleryImages.length > 1 ? <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5" aria-label="Image gallery position">
            {galleryImages.slice(0, 7).map((galleryImage, index) => <button key={galleryImage} type="button" aria-label={`Show image ${index + 1}`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); setActiveImage(index); }} className={`h-1.5 rounded-full transition-all ${index === activeImage ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />)}
          </div> : null}
        </div>
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          {badge ? (
            <span className="rounded-md bg-slate-950/75 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200">{badge}</span>
          ) : null}
          {isAuction ? <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-emerald-200"><Sparkles className="h-3 w-3" /> Live</span> : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleFavorite}
              disabled={favoritePending}
              aria-label="Add to Favorites"
              className={`rounded-lg p-1.5 text-slate-200 transition-colors duration-200 disabled:cursor-wait disabled:opacity-60 ${favorited ? 'scale-105' : ''} focus-visible:outline-none`}
            >
              <Heart className={`h-4 w-4 transition-all duration-200 ${favorited ? 'fill-current text-rose-500 drop-shadow-[0_6px_14px_rgba(220,38,38,0.22)]' : 'text-slate-200 group-hover:text-rose-400'}`} />
            </button>

            <button
              type="button"
              onClick={openQuickView}
              aria-label="Quick View"
              className="rounded-lg p-1.5 text-slate-200 transition-colors duration-200 hover:bg-blue-500/20 hover:text-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        </div>
          {verified ? <span className="absolute bottom-1 left-1 rounded bg-slate-950/80 p-1 text-emerald-300"><CheckCircle2 className="h-3 w-3" /></span> : null}

        <div className="product-card-body flex min-w-0 flex-col">
          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <h3 className="product-card-title min-w-0 truncate text-sm font-semibold leading-5">{title}</h3>
            <div className="flex shrink-0 items-baseline gap-1.5">
              <OfferPrice price={priceValue} offerPrice={offerPrice} originalPrice={originalPrice || oldPrice} discountType={discountType} discountValue={discountValue || discount} offerEndsAt={offerEndsAt} offerActive={offerActive} />
            </div>
          </div>
          <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-[0.1em] text-slate-400">{category}</p>
          <p className="product-card-description mt-0.5 line-clamp-1 break-words text-[11px] leading-4 text-slate-400">{description || condition}</p>
          {showSellerMeta && seller ? <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10px] text-slate-400">
            <span className="truncate">{seller}</span>
            {rating !== undefined ? <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-300"><Star className="h-2.5 w-2.5" />{rating}</span> : null}
            {reviews !== undefined ? <span className="shrink-0">({reviews})</span> : null}
          </div> : null}
          <div className="mt-1 flex min-w-0 flex-wrap items-center justify-between gap-1.5">
            <div className="min-w-0">
              {discount ? <p className="truncate text-[9px] font-medium text-emerald-300">{discount}</p> : null}
            </div>
            {isAuction ? <span className="inline-flex shrink-0 items-center gap-1 text-[9px] text-blue-200"><Clock3 className="h-3 w-3" />{countdown > 0 ? formatCountdown(countdown) : 'Ended'}</span> : <StockBadge availableQuantity={availableQuantity} className="text-[9px]" />}
          </div>
        </div>
      </div>

      {showAddToCart ? <div className="product-card-actions border-t px-3 py-2"><button type="button" onClick={addToCart} disabled={cartPending} className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 text-[10px] font-medium text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-60"><ShoppingCart className="h-3 w-3" />{cartPending ? 'Adding...' : 'Add'}</button></div> : null}
    </motion.article>
      {quickOpen && ReactDOM.createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={closeQuickView} />
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.18 }} className="relative z-10 mx-4 max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900/95 p-4 shadow-2xl sm:p-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-lg bg-slate-800/50 p-2">
                <img src={image} alt={title} className="h-48 w-full rounded-md object-cover sm:h-72" />
              </div>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold text-white">{title}</h2>
                  <div className="flex items-center gap-2 text-sm text-slate-400">
                    {verified ? <CheckCircle2 className="h-5 w-5 text-emerald-300" /> : null}
                  </div>
                </div>

                <div>
                  <p className="text-2xl font-semibold text-white">{priceValue}</p>
                  <p className="mt-1 text-sm uppercase tracking-[0.12em] text-slate-400">{priceLabel}</p>
                </div>

                <p className="text-sm text-slate-300">{description}</p>

                <div className="rounded-3xl border border-white/10 bg-slate-950/70 p-3">
                  <p className="text-sm font-medium text-white">Seller</p>
                  <p className="text-sm text-slate-300">{seller}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-2 text-sm text-amber-300"><Star className="h-4 w-4" />{rating ?? '—'}</div>
                  <div className="text-sm text-slate-400">{reviews ?? 0} Reviews</div>
                  <div className="text-sm text-slate-400">{category}</div>
                  <div className="text-sm text-slate-400">{condition}</div>
                  <div className="text-sm text-slate-400">{location}</div>
                </div>

                <div className="flex items-center gap-3">
                  <Link to={actionLink ?? `/customer/product/${id}`} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500">
                    {isAuction ? translate('placeBid') : actionLabel || translate('buyNow')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button onClick={closeQuickView} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10">{translate('close')}</button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>,
        document.body,
      )}
    </>
  );
});

interface AuctionCardProps {
  id: string | number;
  title: string;
  image: string;
  status: string;
  currentBid: string;
  winningAmount?: string | number | null;
  isWinner?: boolean;
  paymentStatus?: 'completed' | 'pending' | 'failed' | 'refunded' | 'unavailable';
  startingPrice?: string | number;
  startAt?: string;
  endsIn: string;
  seller?: string;
  verified?: boolean;
  watchers?: number;
  participants?: number;
  condition?: string;
  rating?: number;
}

export function AuctionCard({ id, title, image, status, currentBid, winningAmount, isWinner = false, paymentStatus, startingPrice, startAt, endsIn, seller='Bidzo Seller', verified=true, participants=0, condition='Excellent' }: AuctionCardProps) {
  const { translate, formatCurrency } = useLocaleContext();
  const hasWinningAmount = winningAmount !== undefined && winningAmount !== null;
  const isWonAuction = isWinner && paymentStatus === 'completed';
  const startDateLabel = startAt && Number.isFinite(Date.parse(startAt))
    ? new Date(startAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
  const parsedWinningAmount = hasWinningAmount
    ? parseWinningAmount(winningAmount)
    : null;
  const amountLabel = isWinner
    ? 'Winning Amount'
    : status === 'Upcoming'
      ? 'Starting Price'
      : status === 'Ended'
        ? 'Final Amount'
        : translate('currentBid');
  const amountValue = isWinner
    ? !hasWinningAmount || parsedWinningAmount === null ? 'Amount unavailable' : formatAuctionCurrency(parsedWinningAmount)
    : status === 'Upcoming'
      ? startingPrice === undefined ? 'Price unavailable' : formatCurrency(startingPrice)
      : formatCurrency(currentBid);
  const paymentStatusLabel = paymentStatus === 'pending'
    ? 'Payment Pending'
    : paymentStatus === 'failed'
      ? 'Payment Failed'
      : paymentStatus === 'refunded'
        ? 'Payment Refunded'
        : 'Payment status unavailable';
  const stateLabel = isWonAuction ? 'Ended' : isWinner ? paymentStatusLabel : status;
  const badgeTone = isWonAuction
    ? 'auction-card-won-badge'
    : status === 'Live'
      ? 'auction-card-live-badge'
      : status === 'Upcoming'
        ? 'auction-card-upcoming-badge'
        : 'auction-card-ended-badge';
  return (
    <motion.article whileHover={{ y: -4, scale: 1.01 }} transition={{ duration: 0.2 }} className="auction-card-overlay group relative isolate h-[380px] w-full min-w-0 max-w-[390px] overflow-hidden rounded-[20px] border border-white/80 shadow-[0_14px_32px_-18px_rgba(15,23,42,0.55)] transition-shadow duration-300 hover:shadow-[0_20px_38px_-16px_rgba(37,99,235,0.4)]">
      <img src={image} alt={title} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]" />
      <div aria-hidden="true" className="auction-card-gradient absolute inset-0" />
      <div className="absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
        <span className={`auction-card-badge ${badgeTone} inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide shadow-lg`}>
          {isWonAuction ? <Trophy aria-hidden="true" className="h-3.5 w-3.5" /> : status === 'Live' ? <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-white" /> : null}
          {isWonAuction ? 'WON' : status}
        </span>
        <div className="flex max-w-[58%] flex-col items-end gap-1 text-right">
          <span className="auction-card-status inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold shadow-lg">
            <Clock3 aria-hidden="true" className="auction-card-status-icon h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{stateLabel}</span>
          </span>
          {status === 'Live' && endsIn ? <span className="auction-card-timing rounded-full px-2.5 py-1 text-[10px] font-medium backdrop-blur-sm">{endsIn}</span> : null}
          {status === 'Upcoming' && startDateLabel ? <span className="auction-card-timing inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium backdrop-blur-sm"><CalendarDays aria-hidden="true" className="h-3 w-3" />{startDateLabel}</span> : null}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-5">
        <h3 className="auction-card-title line-clamp-2 min-h-[3.5rem] break-words text-xl font-bold leading-snug drop-shadow-sm">{title}</h3>
        <div className="mt-2 flex min-w-0 items-center gap-2">
          <Store aria-hidden="true" className="auction-card-white-icon h-4 w-4 shrink-0" />
          <div className="min-w-0">
            <p className="auction-card-seller truncate text-[15px] font-semibold">{seller}</p>
            <p className="auction-card-muted-text truncate text-[11px]">{condition}{verified ? ' · Verified' : ''}</p>
          </div>
        </div>
        <div className="auction-card-divider mt-3 flex items-end justify-between gap-3 border-t pt-3">
          <div className="min-w-0 flex-1">
            <p className="auction-card-white-text inline-flex items-center gap-1.5 whitespace-nowrap text-[15px] font-medium"><Gavel aria-hidden="true" className="auction-card-white-icon h-4 w-4" />{participants} bids</p>
            <p className="auction-card-white-text mt-1 text-[15px] font-medium">{amountLabel}</p>
            <p className={`break-words text-2xl font-extrabold leading-tight ${isWonAuction ? 'auction-card-winning-amount' : 'auction-card-white-text'}`}>{amountValue}</p>
            {isWonAuction ? <p className="mt-1 text-xs font-semibold text-emerald-200">Payment Completed</p> : null}
          </div>
          <Link to={`/auctions/${id}`} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-950/30 transition duration-200 hover:-translate-y-0.5 hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950">
            {translate('viewDetails')}
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}

export function CategoryCard({ title, description, icon }: { title: string; description: string; icon?: ReactNode }) {
  return (
    <motion.div whileHover={{ y: -3 }} className="w-full max-w-full rounded-[28px] border border-white/10 bg-slate-900/80 p-5 shadow-xl shadow-slate-950/30 transition duration-300">
      <div className="flex items-center gap-3">
        <div className="rounded-3xl bg-blue-500/10 p-3 text-blue-300">{icon}</div>
        <div>
          <h3 className="font-semibold text-white">{title}</h3>
          <p className="mt-1 text-sm text-slate-400">{description}</p>
        </div>
      </div>
    </motion.div>
  );
}

export function SellerCard({ name, specialty, rating }: { name: string; specialty: string; rating: string }) {
  return (
    <div className="w-full max-w-full rounded-[28px] border border-white/10 bg-slate-900/80 p-5 shadow-xl shadow-slate-950/30 transition duration-300">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-white">{name}</p>
          <p className="mt-1 text-sm text-slate-400">{specialty}</p>
        </div>
        <span className="rounded-full bg-amber-500/10 px-3 py-1 text-sm text-amber-300">★ {rating}</span>
      </div>
    </div>
  );
}

export function ReviewCard({
  quote,
  author,
  rating,
  imageUrl,
  title,
  productName,
  productImageUrl,
  createdAt,
}: {
  quote?: string;
  author: string;
  rating: number;
  imageUrl?: string;
  title?: string;
  productName?: string;
  productImageUrl?: string;
  createdAt?: string | null;
}) {
  const safeRating = Math.min(5, Math.max(1, Number.isFinite(rating) ? Math.round(rating) : 5));
  const formattedDate = createdAt ? new Date(createdAt).toLocaleDateString() : null;

  return (
    <article className="homepage-theme-card flex h-full min-h-0 min-w-0 w-full flex-col rounded-xl border p-3 transition duration-300 hover:-translate-y-0.5 hover:border-sky-300 sm:p-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{author}</p>
          <p className="mt-1 text-sm leading-none text-amber-500" aria-label={`${safeRating} out of 5 stars`}>{'★'.repeat(safeRating)}</p>
        </div>
        {imageUrl ? <img src={imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-slate-200" /> : null}
      </div>

      {formattedDate ? <p className="homepage-theme-subtle-text mt-1.5 text-xs">{formattedDate}</p> : null}
      {title ? <p className="mt-2 break-words text-sm font-semibold leading-5">{title}</p> : null}
      {quote ? <p className="mt-2 break-words text-sm leading-5">“{quote}”</p> : null}

      {(productName || productImageUrl) ? (
        <div className="mt-3 flex min-w-0 items-center gap-2 border-t border-slate-100 pt-2">
          {productImageUrl ? <img src={productImageUrl} alt={productName || 'Product'} className="h-8 w-8 shrink-0 rounded-lg object-cover" /> : null}
          <p className="min-w-0 truncate text-xs font-medium">{productName || 'Product review'}</p>
        </div>
      ) : null}
    </article>
  );
}

export function StatisticCard({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className={`w-full max-w-full rounded-[28px] border border-white/10 bg-slate-900/80 p-6 shadow-xl shadow-slate-950/30 transition duration-300 ${accent || ''}`}>
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-3 text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}
