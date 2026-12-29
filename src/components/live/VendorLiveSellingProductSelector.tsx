import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { getVendorProductVariants } from '../../api/liveSellingApi';
import { getVendorProducts, getProductImage, type VendorProductApiResponse } from '../../api/vendorProductApi';
import { Card } from '../common/Card';
import { EmptyState, ErrorState, SkeletonCard } from '../loading/LoadingComponents';
import type {
  SelectedLiveSellingVariant,
  VendorLiveSellingProductVariant,
} from '../../types/liveSelling';
import {
  getLiveSellingDiscount,
  formatLiveSellingCurrency,
  isEligibleLiveSellingProduct,
  toggleSelectedLiveSellingVariant,
  validateLiveSellingPrice,
} from '../../utils/liveSelling';

type Props = {
  selected: SelectedLiveSellingVariant[];
  onChange: (selected: SelectedLiveSellingVariant[]) => void;
  existingVariantIds?: number[];
  disabled?: boolean;
  compact?: boolean;
};

type Filter = 'ALL' | 'SELECTED' | 'NOT_SELECTED';

function productKey(product: VendorProductApiResponse): string {
  return `${product.name} ${product.sku ?? ''} ${product.id}`.toLowerCase();
}

function numberPrice(value: number | string | null): number | null {
  if (value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function VendorLiveSellingProductSelector({
  selected,
  onChange,
  existingVariantIds = [],
  disabled = false,
  compact = false,
}: Props) {
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [expandedProductId, setExpandedProductId] = useState<number | null>(null);
  const [variantsByProduct, setVariantsByProduct] = useState<Record<number, VendorLiveSellingProductVariant[]>>({});
  const [loadingByProduct, setLoadingByProduct] = useState<Record<number, boolean>>({});
  const [errorByProduct, setErrorByProduct] = useState<Record<number, string>>({});

  const loadProducts = async () => {
    setProductsLoading(true);
    setProductsError(null);
    try {
      setProducts(await getVendorProducts());
    } catch (reason) {
      setProductsError(reason instanceof Error ? reason.message : 'Unable to load vendor products.');
    } finally {
      setProductsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getVendorProducts()
      .then((result) => { if (active) setProducts(result); })
      .catch((reason: unknown) => {
        if (active) setProductsError(reason instanceof Error ? reason.message : 'Unable to load vendor products.');
      })
      .finally(() => { if (active) setProductsLoading(false); });
    return () => { active = false; };
  }, []);

  const directBuyProducts = useMemo(
    () => products.filter(isEligibleLiveSellingProduct),
    [products],
  );
  const selectedIds = useMemo(
    () => new Set(selected.map((item) => item.variant.productVariantId)),
    [selected],
  );
  const existingIds = useMemo(() => new Set(existingVariantIds), [existingVariantIds]);
  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    return directBuyProducts.filter((product) => {
      const variants = variantsByProduct[product.id] ?? [];
      const matchesSearch = !search
        || productKey(product).includes(search)
        || variants.some((variant) => `${variant.sku ?? ''} ${variant.variantName ?? ''}`.toLowerCase().includes(search));
      const hasSelected = variants.some((variant) =>
        selectedIds.has(variant.productVariantId) || existingIds.has(variant.productVariantId));
      const matchesFilter = filter === 'ALL'
        || (filter === 'SELECTED' ? hasSelected : !hasSelected);
      return matchesSearch && matchesFilter;
    });
  }, [directBuyProducts, existingIds, filter, query, selectedIds, variantsByProduct]);

  const loadVariants = async (productId: number) => {
    setLoadingByProduct((current) => ({ ...current, [productId]: true }));
    setErrorByProduct((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
    try {
      const variants = await getVendorProductVariants(productId);
      setVariantsByProduct((current) => ({ ...current, [productId]: variants }));
    } catch (reason) {
      setErrorByProduct((current) => ({
        ...current,
        [productId]: reason instanceof Error ? reason.message : 'Unable to load eligible variants.',
      }));
    } finally {
      setLoadingByProduct((current) => ({ ...current, [productId]: false }));
    }
  };

  const expandProduct = (productId: number) => {
    if (expandedProductId === productId) {
      setExpandedProductId(null);
      return;
    }
    setExpandedProductId(productId);
    if (variantsByProduct[productId] === undefined || errorByProduct[productId]) {
      void loadVariants(productId);
    }
  };

  const toggleVariant = (variant: VendorLiveSellingProductVariant) => {
    if (disabled || existingIds.has(variant.productVariantId)) return;
    onChange(toggleSelectedLiveSellingVariant(selected, variant));
  };

  const updatePrice = (variantId: number, livePrice: string) => {
    onChange(selected.map((item) => item.variant.productVariantId === variantId
      ? { ...item, livePrice }
      : item));
  };

  const removeSelected = (variantId: number) => {
    if (!disabled) onChange(selected.filter((item) => item.variant.productVariantId !== variantId));
  };

  return (
    <div className="space-y-4">
      {selected.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold text-slate-900">Selected variants ({selected.length})</h4>
            <span className="text-xs text-slate-500">Each variant can be selected once.</span>
          </div>
          <div className={compact ? 'max-h-40 space-y-2 overflow-y-auto pr-1' : 'space-y-3'}>
          {selected.map(({ variant, livePrice }) => {
            const regularPrice = numberPrice(variant.regularPrice);
            const priceError = validateLiveSellingPrice(livePrice, variant.regularPrice);
            const discount = getLiveSellingDiscount(livePrice, variant.regularPrice);
            return (
              <article key={variant.productVariantId} className={`flex flex-col gap-3 rounded-xl border border-blue-100 bg-white ${compact ? 'p-2 sm:flex-row sm:items-center' : 'p-3 sm:flex-row sm:items-start'}`}>
                <img
                  src={variant.productImage || '/logo.png'}
                  alt=""
                  className={`${compact ? 'h-10 w-10' : 'h-14 w-14'} shrink-0 rounded-lg bg-slate-100 object-cover`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-950">{variant.productName}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {variant.variantName || `Variant #${variant.productVariantId}`} · SKU {variant.sku || '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Regular {regularPrice === null ? 'unavailable' : formatLiveSellingCurrency(regularPrice)}
                    {' · '}Stock {variant.availableStock}
                    {' · '}Status {variant.productStatus}
                  </p>
                </div>
                <div className={`w-full ${compact ? 'sm:w-40' : 'sm:w-48'}`}>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">Live price (₹)</span>
                    <input
                      type="number"
                      min="0.01"
                      max={regularPrice ?? undefined}
                      step="0.01"
                      inputMode="decimal"
                      value={livePrice}
                      disabled={disabled}
                      onChange={(event) => updatePrice(variant.productVariantId, event.target.value)}
                      aria-label={`Live price for ${variant.productName} ${variant.variantName ?? ''}`}
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                    />
                  </label>
                  {priceError ? (
                    <p className="mt-1 text-xs text-rose-700">{priceError}</p>
                  ) : (
                    <p className="mt-1 text-xs text-emerald-700">
                      Discount {formatLiveSellingCurrency(discount.amount)} ({discount.percentage.toFixed(1)}%)
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeSelected(variant.productVariantId)}
                    className="mt-2 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-rose-700 hover:text-rose-900 disabled:opacity-50"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />Remove
                  </button>
                </div>
              </article>
            );
          })}
          </div>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-3 text-sm text-slate-500">
          No variants selected yet. Expand a Direct Buy product to choose an in-stock variant.
        </p>
      )}

      <Card className={`space-y-4 border-slate-200 ${compact ? 'p-3' : 'p-4'}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h4 className="font-semibold text-slate-950">Choose product variants</h4>
            <p className="mt-1 text-xs text-slate-500">Only variants returned by the authenticated vendor API can be selected.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(12rem,1fr)_auto]">
            <label className="relative block">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products or variants"
                aria-label="Search Direct Buy products and variants"
                className="min-h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value as Filter)}
              aria-label="Filter products by selected variants"
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="ALL">All products</option>
              <option value="SELECTED">With selected or attached variants</option>
              <option value="NOT_SELECTED">Without selected variants</option>
            </select>
          </div>
        </div>

        {productsLoading ? (
          <SkeletonCard />
        ) : productsError ? (
          <div>
            <ErrorState title="Vendor products could not be loaded" description={productsError} />
            <button type="button" onClick={() => void loadProducts()} className="mt-2 min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700">Try again</button>
          </div>
        ) : directBuyProducts.length === 0 ? (
          <EmptyState title="No Direct Buy products found" description="Only Direct Buy products are considered. Auction products cannot be added to Live Selling." />
        ) : visibleProducts.length === 0 ? (
          <EmptyState title="No matching products" description="Try another search or selection filter." />
        ) : (
          <div className={compact ? 'max-h-[28rem] space-y-2 overflow-y-auto pr-1' : 'space-y-3'}>
            {visibleProducts.map((product) => {
              const isExpanded = expandedProductId === product.id;
              const variants = variantsByProduct[product.id] ?? [];
              const search = query.trim().toLowerCase();
              const visibleVariants = variants.filter((variant) => !search
                || `${variant.productName} ${variant.variantName ?? ''} ${variant.sku ?? ''}`.toLowerCase().includes(search));
              const productError = errorByProduct[product.id];
              return (
                <article key={product.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => expandProduct(product.id)}
                    aria-expanded={isExpanded}
                    className={`flex w-full items-center gap-3 text-left hover:bg-slate-50 ${compact ? 'min-h-14 p-2' : 'min-h-16 p-3'}`}
                  >
                    <img src={getProductImage(product)} alt="" className={`${compact ? 'h-10 w-10' : 'h-12 w-12'} shrink-0 rounded-lg bg-slate-100 object-cover`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{product.name}</span>
                      <span className="mt-1 block truncate text-xs text-slate-500">
                        Direct Buy · Product #{product.id} · {formatLiveSellingCurrency(product.price)}{product.sku ? ` · ${product.sku}` : ''}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                      {isExpanded ? 'Hide variants' : 'View variants'}
                      {isExpanded ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
                    </span>
                  </button>
                  {isExpanded ? (
                    <div className={`space-y-3 border-t border-slate-100 bg-slate-50/70 ${compact ? 'p-2' : 'p-3'}`}>
                      {loadingByProduct[product.id] ? (
                        <SkeletonCard />
                      ) : productError ? (
                        <div>
                          <ErrorState title="Eligible variants could not be loaded" description={productError} />
                          <button type="button" onClick={() => void loadVariants(product.id)} className="mt-2 min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">Retry</button>
                        </div>
                      ) : variants.length === 0 ? (
                        <EmptyState title="No eligible variants" description="This product is not currently published with an in-stock variant available for Live Selling." />
                      ) : visibleVariants.length === 0 ? (
                        <EmptyState title="No matching variants" description="No eligible variant matches this search." />
                      ) : visibleVariants.map((variant) => {
                        const selectedAlready = selectedIds.has(variant.productVariantId);
                        const attachedAlready = existingIds.has(variant.productVariantId);
                        return (
                          <div key={variant.productVariantId} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
                            <img src={variant.productImage || getProductImage(product)} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-slate-100 object-cover" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900">{variant.variantName || `Variant #${variant.productVariantId}`}</p>
                              <p className="mt-1 truncate text-xs text-slate-500">SKU {variant.sku || '—'} · Product status {variant.productStatus}</p>
                              <p className="mt-1 text-xs text-slate-600">Regular {variant.regularPrice === null ? 'unavailable' : formatLiveSellingCurrency(variant.regularPrice)} · Available stock {variant.availableStock}</p>
                            </div>
                            <button
                              type="button"
                              disabled={disabled || attachedAlready}
                              onClick={() => toggleVariant(variant)}
                              aria-pressed={selectedAlready || attachedAlready}
                              className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold ${selectedAlready || attachedAlready ? 'border border-blue-200 bg-blue-50 text-blue-800' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'} disabled:cursor-not-allowed disabled:opacity-70`}
                            >
                              {selectedAlready || attachedAlready ? <Check aria-hidden="true" className="h-4 w-4" /> : null}
                              {attachedAlready ? 'Already in session' : selectedAlready ? 'Selected' : 'Select variant'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
