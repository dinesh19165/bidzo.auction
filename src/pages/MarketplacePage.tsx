import { SectionShell } from '../components/SectionShell';
import FilterSidebar from '../components/filters/FilterSidebar';
import { ProductCard } from '../components/cards/MarketplaceCards';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, List, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useLocaleContext } from '../context/LocaleContext';
import { useThemeContext } from '../context/ThemeContext';
import { getCategories, type CategoryRecord } from '../api/categoryApi';
import { searchMarketplace, type MarketplaceSearchOptions, type MarketplaceSearchResult } from '../api/marketplaceSearchApi';
import { API_BASE_URL } from '../api/apiClient';
import { getProductById } from '../api/productApi';
import { EmptyState, SkeletonCard, ErrorState } from '../components/loading/LoadingComponents';
import { Link, useLocation } from 'react-router-dom';
import { CUSTOMER_LOCATION_CHANGED_EVENT, useCustomerLocation } from '../utils/customerLocation';
import { getActiveProductOffers } from '../services/productOfferService';
import { CategoryIcon } from '../components/categories/CategoryIcon';

const ALL_CATEGORIES = '';
const PAGE_SIZE = 20;
type MarketplaceFilters = Omit<MarketplaceSearchOptions, 'page' | 'size'>;

const DEFAULT_FILTERS: MarketplaceFilters = {
  query: '', category: '', minPrice: '', maxPrice: '', seller: '', rating: '',
  verifiedSellersOnly: false, auctionsOnly: false, buyNowOnly: false, sort: 'relevance',
};

function toCardListing(item: MarketplaceSearchResult) {
  const sellingType = String(item.sellingType || '').trim().toUpperCase();
  const isAuction = sellingType === 'AUCTION' || item.type === 'AUCTION';
  const image = item.image && !item.image.includes('placeholder.com') ? item.image : '/logo.png';
  return {
    id: item.id,
    title: item.title || item.vendor?.name || 'Marketplace listing',
    description: item.type === 'VENDOR' ? 'Seller profile' : `${item.type === 'AUCTION' ? 'Auction' : 'Product'} listing`,
    image: image.startsWith('/') && !image.startsWith('/logo') ? `${API_BASE_URL}${image}` : image,
    gallery: (item.images || []).map((value) => value.startsWith('/') && !value.startsWith('/logo') ? `${API_BASE_URL}${value}` : value),
    price: String(isAuction ? (item.currentBid ?? item.price ?? 0) : (item.price ?? 0)),
    category: item.category?.name || 'Marketplace',
    condition: isAuction ? (item.auctionStatus || 'Auction') : 'Available',
    seller: item.vendor?.name || (item.type === 'VENDOR' ? item.title : 'Seller'),
    rating: undefined,
    reviews: undefined,
    verified: false,
    badge: isAuction ? 'LIVE AUCTION' : item.type === 'VENDOR' ? 'SELLER' : 'BUY NOW',
    location: undefined,
    route: isAuction ? `/auctions/${item.id}` : item.type === 'VENDOR' ? `/seller/${item.id}` : `/product/${item.id}`,
    actionLabel: isAuction ? 'Watch Auction' : item.type === 'VENDOR' ? 'View Seller' : 'Buy Now',
    currentBid: item.currentBid === null ? undefined : String(item.currentBid),
    endsIn: item.auctionEndsAt || undefined,
    availableQuantity: item.availableQuantity,
    offerPrice: item.offerPrice == null ? item.discountedPrice : item.offerPrice,
    originalPrice: item.originalPrice,
    discountType: item.discountType || undefined,
    discountValue: item.discountValue == null ? undefined : String(item.discountValue),
    offerEndsAt: item.offerEndsAt,
    offerActive: item.offerActive,
    isAuction,
    auctionId: isAuction ? item.id : undefined,
  };
}

function categoryScopeIds(categories: CategoryRecord[], categoryName: string): Set<string> | null {
  const root = categories.find((item) => item.name.trim().toLowerCase() === categoryName.trim().toLowerCase());
  if (!root) return null;

  const scope = new Set<string>([String(root.id)]);
  let changed = true;
  while (changed) {
    changed = false;
    categories.forEach((item) => {
      if (item.parentId !== null && item.parentId !== undefined && scope.has(String(item.parentId)) && !scope.has(String(item.id))) {
        scope.add(String(item.id));
        changed = true;
      }
    });
  }
  return scope;
}

export function MarketplacePage() {
  const routeLocation = useLocation();
  const initialParams = new URLSearchParams(routeLocation.search);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialParams.get('categoryId') || ALL_CATEGORIES);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [seller, setSeller] = useState('');
  const [rating, setRating] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [auctionOnly, setAuctionOnly] = useState(false);
  const [buyNowOnly, setBuyNowOnly] = useState(false);
  const [condition, setCondition] = useState('');
  const [location, setLocation] = useState('');
  const [sort, setSort] = useState('relevance');
  const [page, setPage] = useState(0);
  const [grid, setGrid] = useState(true);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [appliedFilters, setAppliedFilters] = useState<MarketplaceFilters>(DEFAULT_FILTERS);
  const [results, setResults] = useState<ReturnType<typeof toCardListing>[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestGeneration = useRef(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const customerLocation = useCustomerLocation();
  const [locationFilterEnabled, setLocationFilterEnabled] = useState(false);

  useEffect(() => {
    const handleLocationChange = (event: Event) => {
      setLocationFilterEnabled(Boolean((event as CustomEvent).detail));
      setPage(0);
    };
    window.addEventListener(CUSTOMER_LOCATION_CHANGED_EVENT, handleLocationChange);
    return () => window.removeEventListener(CUSTOMER_LOCATION_CHANGED_EVENT, handleLocationChange);
  }, []);

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFiltersOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filtersOpen]);

  useEffect(() => {
    const params = new URLSearchParams(routeLocation.search);
    const nextCategory = params.get('categoryId') || ALL_CATEGORIES;
    const nextQuery = params.get('q') || '';
    setCategory(nextCategory);
    setQuery(nextQuery);
    setPage(0);
    setAppliedFilters((current) => ({ ...current, query: nextQuery, category: categories.find((item) => String(item.id) === nextCategory)?.name || '' }));
  }, [routeLocation.search, categories]);

  useEffect(() => {
    let active = true;
    getCategories().then((items) => {
      if (active) setCategories(items);
    }).catch((error: unknown) => {
      if (!active) return;
      setCategories([]);
      setCategoriesError(error instanceof Error ? error.message : 'Unable to load categories.');
    }).finally(() => {
      if (active) setCategoriesLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const generation = ++requestGeneration.current;
    let active = true;
    const requestFilters = { ...appliedFilters };
    setLoading(true);
    setError(null);
    setResults([]);
    const activeLocation = locationFilterEnabled ? customerLocation : null;
    searchMarketplace({ ...requestFilters, page, size: PAGE_SIZE, latitude: activeLocation?.latitude, longitude: activeLocation?.longitude, radiusKm: 25 }).then(async (data) => {
      if (!active || generation !== requestGeneration.current) return;
      let responseContent = data.content;
      let responseTotal = data.totalElements;
      let responsePages = data.totalPages;
      if (requestFilters.category) {
        const categoryIds = categoryScopeIds(categories, requestFilters.category);
        const pages = await Promise.all(
          Array.from({ length: data.totalPages }, (_, pageNumber) => pageNumber === page
            ? Promise.resolve(data)
            : searchMarketplace({ ...requestFilters, page: pageNumber, size: PAGE_SIZE, latitude: activeLocation?.latitude, longitude: activeLocation?.longitude, radiusKm: 25 }))
        );
        const uniqueResults = new Map<string, MarketplaceSearchResult>();
        pages.flatMap((pageData) => pageData.content).forEach((item) => {
          if (item.type === 'VENDOR' || !item.category || (categoryIds && !categoryIds.has(String(item.category.id)))) return;
          uniqueResults.set(`${item.type}-${item.id}`, item);
        });
        const filteredResults = [...uniqueResults.values()];
        responseTotal = filteredResults.length;
        responsePages = Math.ceil(filteredResults.length / PAGE_SIZE);
        responseContent = filteredResults.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      }
      const offers = await getActiveProductOffers();
      const enrichedContent = await Promise.all(responseContent.map(async (item) => {
        const offer = offers.get(String(item.id));
        const itemWithOffer = offer ? { ...item, offerPrice: offer.discountedPrice, originalPrice: offer.price, discountType: offer.discountType, discountValue: offer.discountValue, offerEndsAt: offer.offerEndsAt, offerActive: true } : item;
        if (item.type !== 'PRODUCT') return itemWithOffer;

        try {
          const product = await getProductById(item.id);
          return { ...itemWithOffer, sellingType: product.sellingType || null, images: product.gallery || [] };
        } catch {
          return itemWithOffer;
        }
      }));
      if (!active || generation !== requestGeneration.current) return;
      const directBuyContent = enrichedContent.filter((item) =>
        item.type === 'PRODUCT' && String(item.sellingType || '').trim().toUpperCase() !== 'AUCTION'
      );
      setResults(directBuyContent.map(toCardListing));
      setTotalElements(responseTotal);
      setTotalPages(responsePages);
    }).catch((err: unknown) => { if (active && generation === requestGeneration.current) setError(requestFilters.category ? 'Unable to load products for this category.' : (err instanceof Error ? err.message : 'Unable to load marketplace listings')); })
      .finally(() => { if (active && generation === requestGeneration.current) setLoading(false); });
    return () => { active = false; };
  }, [appliedFilters, categories, locationFilterEnabled, page, customerLocation?.latitude, customerLocation?.longitude]);

  const { translate, currencySymbol } = useLocaleContext();
  const { theme } = useThemeContext();

  const resetFilters = () => {
    setCategory(ALL_CATEGORIES);
    setMinPrice('');
    setMaxPrice('');
    setSeller('');
    setRating('');
    setVerifiedOnly(false);
    setAuctionOnly(false);
    setBuyNowOnly(false);
    setCondition('');
    setLocation('');
    setSort('relevance');
    setQuery('');
    setPage(0);
    setAppliedFilters(DEFAULT_FILTERS);
  };

  const applyFilters = () => {
    setPage(0);
    const selectedCategory = categories.find((item) => String(item.id) === category);
    setAppliedFilters({ query, category: selectedCategory?.name || '', minPrice, maxPrice, seller, rating, verifiedSellersOnly: verifiedOnly, auctionsOnly: auctionOnly, buyNowOnly, sort });
  };

  const applyFiltersAndClose = () => {
    applyFilters();
    setFiltersOpen(false);
  };

  const handleCategoryChange = (value: string) => {
    setCategory(value);
    setPage(0);
    const selectedCategory = categories.find((item) => String(item.id) === value);
    setAppliedFilters((current) => ({ ...current, category: selectedCategory?.name || '' }));
  };

  const selectedCategory = useMemo(
    () => categories.find((item) => String(item.id) === category) ?? null,
    [categories, category],
  );
  const childCategories = useMemo(
    () => selectedCategory
      ? categories.filter((item) => String(item.parentId ?? '') === String(selectedCategory.id))
      : [],
    [categories, selectedCategory],
  );

  const activeFilters = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

    if (query) {
      chips.push({ key: 'query', label: `“${query}”`, onRemove: () => { setQuery(''); setAppliedFilters((current) => ({ ...current, query: '' })); setPage(0); } });
    }
    if (selectedCategory) {
      chips.push({ key: 'category', label: selectedCategory.name, onRemove: () => handleCategoryChange(ALL_CATEGORIES) });
    }
    if (seller) {
      chips.push({ key: 'seller', label: seller, onRemove: () => { setSeller(''); setAppliedFilters((current) => ({ ...current, seller: '' })); setPage(0); } });
    }
    if (rating) {
      chips.push({ key: 'rating', label: `★ ${rating}+`, onRemove: () => { setRating(''); setAppliedFilters((current) => ({ ...current, rating: '' })); setPage(0); } });
    }
    if (verifiedOnly) {
      chips.push({ key: 'verified', label: translate('verifiedSellersOnly'), onRemove: () => { setVerifiedOnly(false); setAppliedFilters((current) => ({ ...current, verifiedSellersOnly: false })); setPage(0); } });
    }
    if (auctionOnly) {
      chips.push({ key: 'auction', label: translate('liveAuctions'), onRemove: () => { setAuctionOnly(false); setAppliedFilters((current) => ({ ...current, auctionsOnly: false })); setPage(0); } });
    }
    if (buyNowOnly) {
      chips.push({ key: 'buyNow', label: translate('buyNow'), onRemove: () => { setBuyNowOnly(false); setAppliedFilters((current) => ({ ...current, buyNowOnly: false })); setPage(0); } });
    }
    if (condition) {
      chips.push({ key: 'condition', label: condition, onRemove: () => setCondition('') });
    }
    if (location) {
      chips.push({ key: 'location', label: location, onRemove: () => setLocation('') });
    }
    if (minPrice || maxPrice) {
      const priceLabel = minPrice && maxPrice ? `${translate('minPrice')} ${currencySymbol}${minPrice} - ${translate('maxPrice')} ${currencySymbol}${maxPrice}` : minPrice ? `${translate('minPrice')} ${currencySymbol}${minPrice}` : `${translate('maxPrice')} ${currencySymbol}${maxPrice}`;
      chips.push({ key: 'price', label: priceLabel, onRemove: () => { setMinPrice(''); setMaxPrice(''); setAppliedFilters((current) => ({ ...current, minPrice: '', maxPrice: '' })); setPage(0); } });
    }

    return chips;
  }, [auctionOnly, buyNowOnly, condition, location, maxPrice, minPrice, query, rating, selectedCategory, seller, verifiedOnly]);

  const visiblePages = useMemo(() => {
    if (totalPages <= 3) return Array.from({ length: totalPages }, (_, index) => index);
    if (page === 0) return [0, 1, 2];
    if (page === totalPages - 1) return [totalPages - 3, totalPages - 2, totalPages - 1];
    return [page - 1, page, page + 1];
  }, [page, totalPages]);

  return (
    <SectionShell title="Marketplace" subtitle="Browse categories and curated listings">
      <div className="min-w-0 space-y-4">
          {selectedCategory && childCategories.length > 0 ? (
            <section aria-labelledby="marketplace-subcategories-heading" className="rounded-2xl border border-white/10 bg-slate-900/50 px-3 py-3 text-white sm:px-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="marketplace-subcategories-heading" className="text-sm font-semibold sm:text-base">{selectedCategory.name}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Browse all products or choose a subcategory.</p>
                </div>
              </div>
              <nav aria-label={`${selectedCategory.name} subcategories`} className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                <Link
                  to={`/marketplace?categoryId=${encodeURIComponent(String(selectedCategory.id))}`}
                  aria-current="page"
                  className="flex min-h-14 min-w-0 items-center gap-2 rounded-xl border border-orange-400/40 bg-orange-500 px-2 py-2 text-xs font-semibold text-white transition hover:bg-orange-600 sm:min-h-16 sm:px-3"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                    <CategoryIcon iconUrl={selectedCategory.iconUrl} className="h-full w-full object-contain" imageClassName="p-1" />
                  </span>
                  <span className="line-clamp-2 min-w-0 break-words leading-4">All {selectedCategory.name}</span>
                </Link>
                {childCategories.map((child) => (
                  <Link
                    key={child.id}
                    to={`/marketplace?categoryId=${encodeURIComponent(String(child.id))}`}
                    className="flex min-h-14 min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2 py-2 text-xs text-slate-200 transition hover:border-blue-300/40 hover:bg-blue-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] sm:min-h-16 sm:px-3"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white">
                      <CategoryIcon iconUrl={child.iconUrl} className="h-full w-full object-contain" imageClassName="p-1" />
                    </span>
                    <span className="line-clamp-2 min-w-0 break-words font-medium leading-4">{child.name}</span>
                  </Link>
                ))}
              </nav>
            </section>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-slate-400">{totalElements} {translate('results')}</p>
              <div className="h-6 w-px bg-white/5" />
              <div className="text-sm text-slate-300">{translate('view')}</div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-sm text-slate-300">
                <button type="button" onClick={() => setGrid(true)} className={`rounded-full p-2 transition ${grid ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`} aria-label={translate('gridView')}>
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setGrid(false)} className={`rounded-full p-2 transition ${!grid ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`} aria-label={translate('listView')}>
                  <List className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={filtersOpen}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-200 transition hover:border-blue-300/40 hover:bg-blue-500/10 hover:text-white"
              >
                <SlidersHorizontal className="h-4 w-4 text-blue-300" />
                Filter
              </button>
            </div>
            <div className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-300">
              <Sparkles className="mr-2 h-4 w-4 text-amber-300" />
              {translate('curatedMarketplacePicks')}
            </div>
          </div>

          {activeFilters.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[24px] border border-white/10 bg-slate-900/70 px-4 py-3">
              {activeFilters.map((chip) => (
                <button key={chip.key} type="button" onClick={chip.onRemove} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-slate-200 transition hover:bg-white/10">
                  <span>{chip.label}</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              ))}
              <button type="button" onClick={resetFilters} className="ml-1 text-sm text-slate-400 transition hover:text-white">Clear All</button>
            </div>
          ) : null}

          {loading ? (
            <div className={`${grid ? 'grid grid-cols-1 gap-4 justify-items-center md:grid-cols-2 xl:grid-cols-3' : 'space-y-4'}`}>
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className={`${grid ? 'w-full max-w-full sm:max-w-[340px] min-w-0' : 'rounded-[24px] border border-white/10 bg-slate-900/70 p-4 min-w-0'}`}>
                  <SkeletonCard />
                </div>
              ))}
            </div>
          ) : error ? (
            <ErrorState title="Product load failed" description={error} />
          ) : results.length === 0 ? (
            <EmptyState title={locationFilterEnabled && customerLocation ? 'No products available in this location' : 'No products found'} description={locationFilterEnabled && customerLocation ? 'Change location to explore products nearby.' : 'Try clearing filters or adjusting search criteria.'} />
          ) : (
            <div className={`${grid ? 'grid grid-cols-1 gap-4 justify-items-center md:grid-cols-2 xl:grid-cols-3' : 'space-y-4'}`}>
              {results.map((product) => (
                <div key={`${product.isAuction ? 'auction' : 'listing'}-${product.id}`} className={`${grid ? 'w-full max-w-full sm:max-w-[340px] min-w-0' : 'rounded-[24px] border border-white/10 bg-slate-900/70 p-4 min-w-0'}`}>
                  <ProductCard
                    id={product.id}
                    title={product.title}
                    description={product.description}
                    image={product.image}
                    images={product.gallery}
                    price={product.price}
                    category={product.category}
                    condition={product.condition}
                    seller={product.seller}
                    rating={product.rating}
                    reviews={product.reviews}
                    verified={product.verified}
                    badge={product.badge}
                    location={product.location}
                    actionLink={product.route || `/product/${product.id}`}
                    actionLabel={product.actionLabel}
                    currentBid={product.currentBid || (product.isAuction ? product.price : undefined)}
                    endsIn={product.endsIn}
                    availableQuantity={product.availableQuantity}
                    offerPrice={product.offerPrice}
                    originalPrice={product.originalPrice}
                    discountType={product.discountType}
                    discountValue={product.discountValue}
                    offerEndsAt={product.offerEndsAt}
                    offerActive={product.offerActive}
                    wishlistItemType={product.isAuction ? 'AUCTION' : 'PRODUCT'}
                    wishlistProductId={product.isAuction ? undefined : product.id}
                    wishlistAuctionId={product.isAuction ? product.auctionId : undefined}
                    showAddToCart={!product.isAuction}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-4 rounded-[24px] border border-white/10 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-slate-400">Displaying {totalElements === 0 ? 0 : page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalElements)} of {totalElements} Listings</div>
            <div className="inline-flex items-center gap-2 text-sm text-slate-300">
              <button type="button" onClick={() => setPage(Math.max(0, page - 1))} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 transition hover:bg-white/10 disabled:opacity-50" disabled={page === 0 || totalPages === 0}>
                <ArrowLeft className="h-4 w-4" /> {translate('previous')}
              </button>
              {visiblePages.map((pageNumber) => (
                <button key={pageNumber} type="button" onClick={() => setPage(pageNumber)} className={`h-10 w-10 rounded-full border transition ${page === pageNumber ? 'border-blue-400/40 bg-blue-500/15 text-white' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}>
                  {pageNumber + 1}
                </button>
              ))}
              <button type="button" onClick={() => setPage(Math.min(totalPages - 1, page + 1))} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 transition hover:bg-white/10 disabled:opacity-50" disabled={totalPages === 0 || page >= totalPages - 1}>
                {translate('next')} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
      </div>
      {filtersOpen ? (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/65 lg:items-stretch lg:justify-end lg:p-4" onClick={() => setFiltersOpen(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="marketplace-filter-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-slate-950 shadow-2xl lg:h-full lg:max-h-none lg:max-w-[440px] lg:rounded-3xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
              <h2 id="marketplace-filter-dialog-title" className="text-base font-semibold text-white">Filters</h2>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <FilterSidebar
                query={query}
                setQuery={setQuery}
                category={category}
                setCategory={handleCategoryChange}
                minPrice={minPrice}
                setMinPrice={setMinPrice}
                maxPrice={maxPrice}
                setMaxPrice={setMaxPrice}
                seller={seller}
                setSeller={setSeller}
                rating={rating}
                setRating={setRating}
                verifiedOnly={verifiedOnly}
                setVerifiedOnly={setVerifiedOnly}
                auctionOnly={auctionOnly}
                setAuctionOnly={setAuctionOnly}
                buyNowOnly={buyNowOnly}
                setBuyNowOnly={setBuyNowOnly}
                condition={condition}
                setCondition={setCondition}
                location={location}
                setLocation={setLocation}
                sort={sort}
                setSort={setSort}
                categories={categories}
                categoriesLoading={categoriesLoading}
                categoriesError={categoriesError}
                applyFilters={applyFiltersAndClose}
                resetFilters={resetFilters}
              />
            </div>
          </section>
        </div>
      ) : null}
    </SectionShell>
  );
}
