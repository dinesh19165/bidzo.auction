import { Fragment, useEffect, useMemo, useState } from 'react';
import { Eye, Filter, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import VendorSidebar from '../components/layout/VendorSidebar';
import { Card } from '../components/common/Card';
import { PrimaryButton, SecondaryButton, Badge } from '../components/common/Buttons';
import { ErrorState, SkeletonTable } from '../components/loading/LoadingComponents';
import { showToast } from '../components/ui/toast';
import { getCategories, type CategoryRecord } from '../api/categoryApi';
import { getVendorProducts, type VendorProductApiResponse } from '../api/vendorProductApi';
import { getVendorProfile } from '../api/vendorApi';
import { createVendorOffer, deleteVendorOffer, getVendorOffer, getVendorOffers, updateVendorOffer, type DiscountType, type Offer, type OfferRequest } from '../api/offerApi';

const emptyDraft: OfferRequest = {
  name: '',
  description: '',
  offerType: 'PRODUCT',
  discountType: 'PERCENTAGE',
  discountValue: 0,
  maximumDiscountAmount: null,
  startAt: null,
  endAt: null,
  priority: 0,
  active: true,
  productIds: [],
  categoryIds: [],
};

function toLocalInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

function ownerId(category: CategoryRecord): string | null {
  const record = category as Record<string, unknown>;
  const nested = record.createdBy && typeof record.createdBy === 'object' ? record.createdBy as Record<string, unknown> : null;
  const value = record.vendorId ?? record.vendorProfileId ?? record.ownerVendorId ?? record.createdByVendorId ?? nested?.vendorId ?? nested?.vendorProfileId;
  return value === undefined || value === null || value === '' ? null : String(value);
}

function productImage(product: VendorProductApiResponse) {
  const primary = product.images?.find((image) => image.isPrimary) || product.images?.[0];
  return primary?.url || primary?.imageUrl || product.imageUrl || product.image || '/logo.png';
}

function offerTarget(offer: Offer, products: VendorProductApiResponse[], categories: CategoryRecord[]) {
  if (offer.offerType === 'PRODUCT') {
    const id = offer.productIds?.[0];
    return products.find((product) => Number(product.id) === Number(id))?.name || offer.products?.[0]?.name || `Product #${id ?? '—'}`;
  }
  const id = offer.categoryIds?.[0];
  return categories.find((category) => Number(category.id) === Number(id))?.name || offer.categories?.[0]?.name || `Category #${id ?? '—'}`;
}

export function VendorOffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [draft, setDraft] = useState<OfferRequest>(emptyDraft);
  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [search, setSearch] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [expandedOfferId, setExpandedOfferId] = useState<number | string | null>(null);
  const [actionOfferId, setActionOfferId] = useState<number | string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectorsLoading, setSelectorsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOffers = async () => {
    setLoading(true);
    setError(null);
    try {
      setOffers(await getVendorOffers());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load vendor offers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOffers();
    let active = true;
    Promise.all([getVendorProducts(), getCategories(), getVendorProfile()]).then(([vendorProducts, allCategories, profile]) => {
      if (!active) return;
      const vendorId = profile?.id == null ? null : String(profile.id);
      setProducts(vendorProducts);
      setCategories(allCategories.filter((category) => vendorId !== null && ownerId(category) === vendorId));
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load offer selectors.');
    }).finally(() => {
      if (active) setSelectorsLoading(false);
    });
    return () => { active = false; };
  }, []);

  const visibleProducts = useMemo(() => products.filter((product) => product.name.toLowerCase().includes(targetSearch.trim().toLowerCase())), [products, targetSearch]);
  const visibleCategories = useMemo(() => categories.filter((category) => category.name.toLowerCase().includes(targetSearch.trim().toLowerCase())), [categories, targetSearch]);
  const selectedTarget = draft.offerType === 'PRODUCT' ? draft.productIds?.[0] : draft.categoryIds?.[0];
  const getOfferStatus = (offer: Offer) => {
    const now = Date.now();
    const start = offer.startAt ? Date.parse(offer.startAt) : Number.NaN;
    const end = offer.endAt ? Date.parse(offer.endAt) : Number.NaN;
    if (Number.isFinite(end) && end < now) return 'Expired';
    if (!offer.active) return 'Inactive';
    if (Number.isFinite(start) && start > now) return 'Scheduled';
    return 'Active';
  };
  const offerCounts = {
    total: offers.length,
    active: offers.filter((offer) => getOfferStatus(offer) === 'Active').length,
    scheduled: offers.filter((offer) => getOfferStatus(offer) === 'Scheduled').length,
    expired: offers.filter((offer) => getOfferStatus(offer) === 'Expired').length,
  };
  const visibleOffers = offers.filter((offer) => {
    const query = search.trim().toLowerCase();
    return offers.filter((offer) => {
      const target = offerTarget(offer, products, categories).toLowerCase();
      const matchesSearch = !query || `${offer.name} ${target} ${offer.offerType}`.toLowerCase().includes(query);
      const status = getOfferStatus(offer);
      const matchesStatus = statusFilter === 'All' || status === statusFilter;
      const offerStart = offer.startAt?.slice(0, 10) || '';
      const offerEnd = offer.endAt?.slice(0, 10) || '';
      const matchesDate = (!startDateFilter || !offerEnd || offerEnd >= startDateFilter)
        && (!endDateFilter || !offerStart || offerStart <= endDateFilter);
      return matchesSearch && matchesStatus && matchesDate;
    });
  });

  const beginCreate = () => {
    setDraft({ ...emptyDraft, productIds: [], categoryIds: [] });
    setEditingId('new');
    setError(null);
    setTargetSearch('');
  };

  const beginEdit = async (offer: Offer) => {
    setEditingId(offer.id);
    setError(null);
    try {
      const detail = await getVendorOffer(offer.id);
      setDraft({
        ...emptyDraft,
        name: detail.name,
        description: detail.description || '',
        offerType: detail.offerType === 'CATEGORY' ? 'CATEGORY' : 'PRODUCT',
        discountType: detail.discountType,
        discountValue: detail.discountValue,
        maximumDiscountAmount: detail.maximumDiscountAmount ?? null,
        startAt: detail.startAt,
        endAt: detail.endAt,
        active: detail.active,
        priority: detail.priority,
        productIds: detail.productIds || detail.products?.map((product) => Number(product.id)) || [],
        categoryIds: detail.categoryIds || detail.categories?.map((category) => Number(category.id)) || [],
      });
    } catch (reason) {
      setEditingId(null);
      setError(reason instanceof Error ? reason.message : 'Unable to load offer.');
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim()) return setError('Offer name is required.');
    if (!draft.startAt || !draft.endAt) return setError('Start and end dates are required.');
    if (new Date(draft.startAt) >= new Date(draft.endAt)) return setError('End date must be after the start date.');
    if (!Number.isFinite(Number(draft.discountValue)) || Number(draft.discountValue) <= 0) return setError('Discount value must be greater than zero.');
    if (draft.discountType === 'PERCENTAGE' && Number(draft.discountValue) > 100) return setError('Percentage discount cannot exceed 100.');
    if (draft.discountType === 'PERCENTAGE' && draft.maximumDiscountAmount !== null && draft.maximumDiscountAmount !== undefined && (draft.maximumDiscountAmount === '' as never || !Number.isFinite(Number(draft.maximumDiscountAmount)) || Number(draft.maximumDiscountAmount) <= 0)) return setError('Maximum discount amount must be a positive amount when entered.');
    if (draft.offerType === 'PRODUCT' && !draft.productIds?.length) return setError('Select one of your products.');
    if (draft.offerType === 'CATEGORY' && !draft.categoryIds?.length) return setError('Select one of your categories.');

    const payload: OfferRequest = {
      name: draft.name.trim(),
      description: draft.description?.trim() || draft.name.trim(),
      offerType: draft.offerType,
      discountType: draft.discountType,
      discountValue: Number(draft.discountValue),
      ...(draft.discountType === 'PERCENTAGE' ? { maximumDiscountAmount: draft.maximumDiscountAmount === null || draft.maximumDiscountAmount === undefined || draft.maximumDiscountAmount === '' as never ? null : Number(draft.maximumDiscountAmount) } : {}),
      startAt: draft.startAt,
      endAt: draft.endAt,
      active: draft.active,
      priority: Number(draft.priority) || 0,
      productIds: draft.offerType === 'PRODUCT' ? [Number(draft.productIds?.[0])] : [],
      categoryIds: draft.offerType === 'CATEGORY' ? [Number(draft.categoryIds?.[0])] : [],
    };

    setSaving(true);
    setError(null);
    try {
      if (editingId === 'new') {
        await createVendorOffer(payload);
        showToast('Offer created', 'Your vendor offer was created successfully.', 'success');
      } else if (editingId !== null) {
        await updateVendorOffer(editingId, payload);
        showToast('Offer updated', 'Your vendor offer was updated successfully.', 'success');
      }
      setEditingId(null);
      await loadOffers();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Unable to save offer.';
      setError(message);
      showToast('Offer save failed', message, 'warning');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (offer: Offer) => {
    if (!window.confirm(`Delete offer "${offer.name}"?`)) return;
    try {
      await deleteVendorOffer(offer.id);
      setOffers((current) => current.filter((item) => item.id !== offer.id));
      showToast('Offer deleted', 'The vendor offer was deleted.', 'success');
    } catch (reason) {
      showToast('Delete failed', reason instanceof Error ? reason.message : 'Unable to delete offer.', 'warning');
    }
  };

  const toggleOffer = async (offer: Offer) => {
    setActionOfferId(offer.id);
    setError(null);
    try {
      const updatedOffer = await updateVendorOffer(offer.id, {
        name: offer.name,
        description: offer.description || '',
        offerType: offer.offerType,
        discountType: offer.discountType,
        discountValue: offer.discountValue,
        minimumOrderAmount: offer.minimumOrderAmount ?? null,
        maximumDiscountAmount: offer.maximumDiscountAmount ?? null,
        couponCode: offer.couponCode ?? null,
        usageLimit: offer.usageLimit ?? null,
        usageLimitPerCustomer: offer.usageLimitPerCustomer ?? null,
        startAt: offer.startAt ?? null,
        endAt: offer.endAt ?? null,
        priority: offer.priority,
        active: !offer.active,
        productIds: offer.productIds || offer.products?.map((product) => Number(product.id)) || [],
        categoryIds: offer.categoryIds || offer.categories?.map((category) => Number(category.id)) || [],
      });
      setOffers((current) => current.map((item) => item.id === offer.id ? updatedOffer : item));
      showToast(offer.active ? 'Offer deactivated' : 'Offer activated', `“${offer.name}” was updated.`, 'success');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Unable to update offer status.';
      setError(message);
      showToast('Offer update failed', message, 'warning');
    } finally {
      setActionOfferId(null);
    }
  };

  const updateDraft = <K extends keyof OfferRequest>(key: K, value: OfferRequest[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const controlClass = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500';
  const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700';

  return (
    <SectionShell title="Offers" subtitle="Create discounts for your products and categories" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Offers' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-4">
          <div className="flex justify-end">
            <PrimaryButton type="button" onClick={beginCreate} icon={<Plus className="h-4 w-4" />}>Create offer</PrimaryButton>
          </div>

          {editingId !== null ? (
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-slate-950">{editingId === 'new' ? 'New offer' : 'Edit offer'}</h2><SecondaryButton type="button" onClick={() => setEditingId(null)}>Cancel</SecondaryButton></div>
              <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
                <label><span className={labelClass}>Offer name</span><input value={draft.name} onChange={(event) => updateDraft('name', event.target.value)} className={controlClass} required /></label>
                <label><span className={labelClass}>Description</span><input value={draft.description || ''} onChange={(event) => updateDraft('description', event.target.value)} className={controlClass} /></label>
                <label><span className={labelClass}>Discount type</span><select value={draft.discountType} onChange={(event) => { const discountType = event.target.value as DiscountType; updateDraft('discountType', discountType); if (discountType === 'FIXED_AMOUNT') updateDraft('maximumDiscountAmount', null); }} className={controlClass}><option value="PERCENTAGE">Percentage</option><option value="FIXED_AMOUNT">Fixed amount</option></select></label>
                <label><span className={labelClass}>Discount value</span><input type="number" min="0" step="any" value={draft.discountValue} onChange={(event) => updateDraft('discountValue', Number(event.target.value))} className={controlClass} required /></label>
                {draft.discountType === 'PERCENTAGE' ? <label><span className={labelClass}>Maximum discount amount</span><input type="number" min="0" step="any" value={draft.maximumDiscountAmount ?? ''} onChange={(event) => updateDraft('maximumDiscountAmount', event.target.value === '' ? null : Number(event.target.value))} className={controlClass} /></label> : null}
                <label><span className={labelClass}>Start date</span><input type="datetime-local" value={toLocalInput(draft.startAt)} onChange={(event) => updateDraft('startAt', event.target.value)} className={controlClass} required /></label>
                <label><span className={labelClass}>End date</span><input type="datetime-local" value={toLocalInput(draft.endAt)} onChange={(event) => updateDraft('endAt', event.target.value)} className={controlClass} required /></label>
                <label><span className={labelClass}>Target type</span><select value={draft.offerType} onChange={(event) => updateDraft('offerType', event.target.value as 'PRODUCT' | 'CATEGORY')} className={controlClass}><option value="PRODUCT">Product</option><option value="CATEGORY">Category</option></select></label>
                <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium text-slate-700"><input type="checkbox" checked={draft.active} onChange={(event) => updateDraft('active', event.target.checked)} /> Active</label>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-slate-800">{draft.offerType === 'PRODUCT' ? 'Your product' : 'Your category'}</span><span className="text-xs text-slate-500">{selectedTarget ? '1 selected' : 'Required'}</span></div>
                  <div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3"><Search className="h-4 w-4 text-slate-500" /><input value={targetSearch} onChange={(event) => setTargetSearch(event.target.value)} placeholder={`Search ${draft.offerType === 'PRODUCT' ? 'products' : 'categories'}...`} className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none" /></div>
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                    {selectorsLoading ? <p className="p-3 text-sm text-slate-500">Loading your selectors...</p> : draft.offerType === 'PRODUCT' ? visibleProducts.map((product) => <button type="button" key={product.id} onClick={() => updateDraft('productIds', [Number(product.id)])} className={`flex min-h-12 w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 ${Number(selectedTarget) === Number(product.id) ? 'bg-blue-50' : 'hover:bg-slate-50'}`}><img src={productImage(product)} alt="" className="h-9 w-9 rounded-lg object-cover" /><span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{product.name}</span><span className="text-xs text-slate-600">₹{product.price}</span></button>) : visibleCategories.map((category) => <button type="button" key={category.id} onClick={() => updateDraft('categoryIds', [Number(category.id)])} className={`min-h-11 w-full border-b border-slate-100 px-3 py-2 text-left text-sm last:border-0 ${Number(selectedTarget) === Number(category.id) ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'}`}>{category.name}</button>)}
                    {!selectorsLoading && ((draft.offerType === 'PRODUCT' && visibleProducts.length === 0) || (draft.offerType === 'CATEGORY' && visibleCategories.length === 0)) ? <p className="p-3 text-sm text-slate-500">No owned {draft.offerType === 'PRODUCT' ? 'products' : 'categories'} found.</p> : null}
                  </div>
                </div>
                {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 md:col-span-2">{error}</p> : null}
                <div className="md:col-span-2 flex justify-end"><PrimaryButton type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save offer'}</PrimaryButton></div>
              </form>
            </Card>
          ) : null}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Total offers', value: offerCounts.total },
              { label: 'Active', value: offerCounts.active },
              { label: 'Scheduled', value: offerCounts.scheduled },
              { label: 'Expired', value: offerCounts.expired },
            ].map((metric) => <Card key={metric.label} className="p-4"><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className="mt-1 text-2xl font-bold text-[#101B45]">{loading ? '—' : metric.value}</p></Card>)}
          </div>

          <Card className="space-y-4 p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1fr)_180px_auto_auto]">
              <label className="relative min-w-0"><span className="sr-only">Search offers</span><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search offer or product..." className={`${controlClass} pl-9`} /></label>
              <select aria-label="Filter offers by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={controlClass}>{['All', 'Active', 'Scheduled', 'Inactive', 'Expired'].map((status) => <option key={status}>{status}</option>)}</select>
              <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Filter aria-hidden="true" className="h-4 w-4" />Date filter</button>
              <SecondaryButton type="button" onClick={() => void loadOffers()} icon={<RefreshCw className="h-4 w-4" />}>Refresh</SecondaryButton>
            </div>
            {filtersOpen ? <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2"><label className="text-xs font-medium text-slate-600">Starts/ends after<input type="date" value={startDateFilter} onChange={(event) => setStartDateFilter(event.target.value)} className={`${controlClass} mt-1`} /></label><label className="text-xs font-medium text-slate-600">Starts/ends before<input type="date" value={endDateFilter} onChange={(event) => setEndDateFilter(event.target.value)} className={`${controlClass} mt-1`} /></label></div> : null}
          </Card>

          {error && offers.length > 0 ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
          {loading ? <SkeletonTable /> : error && offers.length === 0 ? <ErrorState title="Unable to load offers" description={error} /> : offers.length === 0 ? <Card className="p-8 text-center text-sm text-slate-600">No vendor offers yet. Create an offer for one of your products or categories.</Card> : visibleOffers.length === 0 ? <Card className="p-8 text-center text-sm text-slate-600">No offers match the current search and filters.</Card> : (
            <Card className="overflow-hidden p-0">
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600"><tr>{['Offer', 'Product / Category', 'Discount', 'Start / End', 'Usage limit', 'Status', 'Actions'].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {visibleOffers.map((offer) => {
                      const status = getOfferStatus(offer);
                      const statusTone = status === 'Active' ? 'bg-emerald-50 text-emerald-700' : status === 'Scheduled' ? 'bg-blue-50 text-blue-700' : status === 'Expired' ? 'bg-slate-100 text-slate-600' : 'bg-orange-50 text-orange-700';
                      return <Fragment key={offer.id}><tr className="align-top hover:bg-blue-50/30">
                        <td className="px-4 py-3"><p className="font-semibold text-slate-950">{offer.name}</p><p className="mt-1 text-xs text-slate-500">{label(offer.offerType)}</p></td>
                        <td className="px-4 py-3">{offerTarget(offer, products, categories)}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-blue-700">{offer.discountType === 'PERCENTAGE' ? `${offer.discountValue}%` : `₹${offer.discountValue}`}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs"><div>{offer.startAt ? new Date(offer.startAt).toLocaleDateString('en-IN') : '—'}</div><div className="text-slate-500">{offer.endAt ? new Date(offer.endAt).toLocaleDateString('en-IN') : '—'}</div></td>
                        <td className="px-4 py-3">{offer.usageLimit ?? 'No limit'}</td>
                        <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone}`}>{status}</span></td>
                        <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => setExpandedOfferId(expandedOfferId === offer.id ? null : offer.id)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Eye className="h-3.5 w-3.5" />View</button>
                          <button type="button" onClick={() => void beginEdit(offer)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700"><Pencil className="h-3.5 w-3.5" />Edit</button>
                          <button type="button" onClick={() => void toggleOffer(offer)} disabled={actionOfferId === offer.id} className="min-h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50">{actionOfferId === offer.id ? 'Saving…' : offer.active ? 'Deactivate' : 'Activate'}</button>
                          <button type="button" onClick={() => void remove(offer)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-700"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                        </div></td>
                      </tr>{expandedOfferId === offer.id ? <tr><td colSpan={7} className="bg-blue-50/50 px-4 py-3 text-sm text-slate-700">{offer.description || 'No offer description.'}</td></tr> : null}</Fragment>;
                    })}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">
                {visibleOffers.map((offer) => {
                  const status = getOfferStatus(offer);
                  return <article key={offer.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate font-semibold text-slate-950">{offer.name}</h3><p className="mt-1 text-xs text-slate-600">{offerTarget(offer, products, categories)} · {label(offer.offerType)}</p></div><Badge className={status === 'Active' ? 'bg-emerald-50 text-emerald-700' : status === 'Scheduled' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700'}>{status}</Badge></div>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs"><div><p className="text-slate-500">Discount</p><p className="font-semibold text-slate-900">{offer.discountType === 'PERCENTAGE' ? `${offer.discountValue}%` : `₹${offer.discountValue}`}</p></div><div><p className="text-slate-500">Usage limit</p><p className="font-semibold text-slate-900">{offer.usageLimit ?? 'No limit'}</p></div><div><p className="text-slate-500">Starts</p><p className="font-semibold text-slate-900">{offer.startAt ? new Date(offer.startAt).toLocaleDateString('en-IN') : '—'}</p></div><div><p className="text-slate-500">Ends</p><p className="font-semibold text-slate-900">{offer.endAt ? new Date(offer.endAt).toLocaleDateString('en-IN') : '—'}</p></div></div>
                    {expandedOfferId === offer.id ? <p className="rounded-lg bg-blue-50 p-3 text-sm text-slate-700">{offer.description || 'No offer description.'}</p> : null}
                    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setExpandedOfferId(expandedOfferId === offer.id ? null : offer.id)} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700"><Eye className="h-3.5 w-3.5" />{expandedOfferId === offer.id ? 'Hide' : 'View'}</button><button type="button" onClick={() => void beginEdit(offer)} className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700">Edit</button><button type="button" onClick={() => void toggleOffer(offer)} disabled={actionOfferId === offer.id} className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50">{offer.active ? 'Deactivate' : 'Activate'}</button><button type="button" onClick={() => void remove(offer)} className="min-h-10 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700">Delete</button></div>
                  </article>;
                })}
              </div>
            </Card>
          )}
        </main>
      </div>
    </SectionShell>
  );
}

export default VendorOffersPage;
