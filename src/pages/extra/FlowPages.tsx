import { useState, useEffect, useRef } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BadgeCheck, CheckCircle2, Clock3, CreditCard, Gavel, Heart, Loader2, MapPin, PackageCheck, Search, Share2, ShieldCheck, ShoppingBag, Sparkles, Truck, Wallet, Zap, CircleDollarSign, BadgeAlert, Radio, ChevronRight, Filter, Bike, CalendarDays } from 'lucide-react';
import { SectionShell } from '../../components/SectionShell';
import { categoryLabel, getCategories, getCategoryFields, type CategoryFieldDefinition, type CategoryRecord } from '../../api/categoryApi';
import ProductForm from '../../components/ProductForm';
import Wizard from '../../components/Wizard';
import AuctionForm from '../../components/AuctionForm';
import ImageGalleryField, { type GalleryImage } from '../../components/forms/ImageGalleryField';
import VideoUploadField from '../../components/forms/VideoUploadField';
import { useAuth } from '../../context/AuthContext';
import { createAuctionOrder, getAuctionPaymentState, getOrderById, isPaidStatus } from '../../api/orderApi';
import { createReview, getReviewEligibility } from '../../api/reviewApi';
import DeliveryAddressSelector from '../../components/checkout/DeliveryAddressSelector';
import type { AddressResponse } from '../../api/addressApi';
import { createRazorpayPayment, getPaymentsForOrder, verifyRazorpayPayment } from '../../api/paymentApi';
import { createVendorProduct, getVendorProducts, getProductImage, formatCurrency, updateVendorProduct, deleteProductImage, setProductPrimaryImage, type SellingType, type VendorProductApiResponse } from '../../api/vendorProductApi';
import { createProductImage, createBuyNowOrder, getProducts, getProductById, getProductImages, resolveProductImageUrl, type ProductListItem } from '../../api/productApi';
import { StockBadge } from '../../components/common/StockBadge';
import { uploadToCloudinaryAsset } from '../../services/cloudinaryUpload';
import { WishlistPage } from '../WishlistPage';
import { createAuction, getAuctions } from '../../api/auctionApi';
import { getVendorProfile } from '../../api/vendorApi';
import { getVendorAuctions } from '../../api/vendorAuctionApi';
import { EmptyState, ErrorState, SkeletonCard } from '../../components/loading/LoadingComponents';
import type { OrderResponseDto, PaymentResponseDto, RazorpayOrderResponse } from '../../types';
import { addMockBid, advanceAuctionClock, beginFinalPayment, enterLiveAuctionRoom, goToMarketplace, initializeAuctionFlowState, initializeAuctionFlowStateForAuction, markInvoiceReady, markOrderConfirmed, placeBid, readAuctionFlowState, resolveAuctionOutcome, startAuctionFlow, type AuctionFlowState, writeAuctionFlowState, setSelectedAuctionId, isAuctionRegistered, markAuctionAsRegistered, getSelectedAuctionId, readBuyNowFlowState, writeBuyNowFlowState, initializeBuyNowFlow, startBuyNowPayment, markBuyNowOrderConfirmed, markBuyNowInvoiceReady, clearBuyNowFlowState } from '../../utils/auctionFlowState';
import { isVendorKycPublishRestrictionError } from '../../utils/vendorKycPublishRestriction';
import { KycApprovalRequiredModal, KycPublishWarning } from '../../components/common/Feedback';
import { showToast } from '../../components/ui/toast';
import { getInvoiceByOrderId, downloadInvoice, type InvoiceResponse } from '../../api/invoiceApi';
import { InvoiceDocument } from '../../components/invoices/InvoiceDocument';

function FlowBreadcrumbs({ steps }: { steps: Array<{ label: string; to?: string }> }) {
  return (
    <div className="mb-6 flex flex-wrap gap-2 rounded-full border border-white/10 bg-slate-900/70 p-2 text-sm text-slate-300">
      {steps.map((step, index) => (
        <div key={step.label} className="flex items-center gap-2">
          {index > 0 && <span className="text-slate-500">/</span>}
          <span className="rounded-full px-3 py-1.5 text-slate-200">{step.label}</span>
        </div>
      ))}
    </div>
  );
}

function LocalFilePreview({ file, alt, className }: { file: File; alt: string; className: string }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return src ? <img src={src} alt={alt} className={className} /> : null;
}

interface UploadedProductImage {
  fileKey: string;
  secureUrl: string;
  publicId: string;
}
type UploadedAuctionImage = UploadedProductImage;

const vendorAuctionWizardDraftPrefix = 'bidzo.vendor.create-auction-wizard.draft.v1';

interface VendorAuctionWizardDraft {
  step: number;
  data: Record<string, any>;
  selectedProductId: number | null;
  uploadedAuctionImages: UploadedAuctionImage[];
  uploadedAuctionVideo: { secureUrl: string; publicId: string } | null;
}

function readVendorAuctionWizardDraft(storageKey: string): VendorAuctionWizardDraft | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Partial<VendorAuctionWizardDraft>;
    if (!draft.data || typeof draft.data !== 'object' || Array.isArray(draft.data)) return null;
    return {
      step: Number.isInteger(draft.step) && Number(draft.step) >= 1 && Number(draft.step) <= 4 ? Number(draft.step) : 1,
      data: draft.data,
      selectedProductId: Number.isSafeInteger(draft.selectedProductId) ? Number(draft.selectedProductId) : null,
      uploadedAuctionImages: Array.isArray(draft.uploadedAuctionImages)
        ? draft.uploadedAuctionImages.filter((image): image is UploadedAuctionImage => Boolean(image && image.secureUrl && image.publicId))
        : [],
      uploadedAuctionVideo: draft.uploadedAuctionVideo && typeof draft.uploadedAuctionVideo.secureUrl === 'string'
        ? draft.uploadedAuctionVideo
        : null,
    };
  } catch {
    return null;
  }
}

function AuctionProductImage({ product, className }: { product: VendorProductApiResponse; className: string }) {
  const [failed, setFailed] = useState(false);
  const image = getProductImage(product);
  if (image === '/logo.png' || failed) {
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-2 bg-slate-100 text-slate-400`} role="img" aria-label={`${product.name}: product image unavailable`}>
        <ShoppingBag className="h-7 w-7" />
        <span className="text-xs font-medium">Product image unavailable</span>
      </div>
    );
  }
  return <img src={resolveProductImageUrl(image)} alt={product.name} className={className} onError={() => setFailed(true)} />;
}

function getProductFileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function normalizeSpecificationValue(value: unknown): string {
  return value === null || value === undefined ? '' : String(value).trim();
}

const vendorProductWizardDraftKey = 'bidzo.vendor.create-product-wizard.draft.v1';

function readVendorProductWizardDraft(): { step: number; formData: Record<string, any> } | null {
  try {
    const raw = window.localStorage.getItem(vendorProductWizardDraftKey);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { step?: unknown; formData?: unknown };
    if (!saved.formData || typeof saved.formData !== 'object' || Array.isArray(saved.formData)) return null;
    const savedStep = Number(saved.step);
    return {
      step: Number.isInteger(savedStep) && savedStep >= 1 && savedStep <= 8 ? savedStep : 1,
      formData: saved.formData as Record<string, any>,
    };
  } catch {
    return null;
  }
}

function getCategoryIcon(name: string) {
  const categoryName = name.toLowerCase();
  if (/auction|collectible|art|antique/.test(categoryName)) return Gavel;
  if (/electronic|mobile|computer|phone/.test(categoryName)) return Zap;
  if (/fashion|clothing|beauty|jewell/.test(categoryName)) return Sparkles;
  if (/vehicle|car|bike|motor/.test(categoryName)) return Truck;
  if (/home|furniture|garden/.test(categoryName)) return PackageCheck;
  return ShoppingBag;
}

function getCategoryDescendants(categories: CategoryRecord[], parentId: number | string, depth = 1, ancestors = new Set<string>()): Array<{ category: CategoryRecord; depth: number }> {
  const parentKey = String(parentId);
  if (ancestors.has(parentKey)) return [];
  const nextAncestors = new Set(ancestors);
  nextAncestors.add(parentKey);
  return categories
    .filter((category) => String(category.parentId ?? '') === parentKey)
    .flatMap((category) => [
      { category, depth },
      ...getCategoryDescendants(categories, category.id, depth + 1, nextAncestors),
    ]);
}

function normalizeSpecificationKey(value: unknown): string {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeProductSpecifications(
  specifications: unknown,
  fields: unknown,
): Array<{ name: string; value: string }> {
  if (Array.isArray(specifications)) {
    return specifications.flatMap((specification) => {
      if (!specification || typeof specification !== 'object') return [];
      const item = specification as Record<string, unknown>;
      const name = String(item.name ?? item.key ?? item.label ?? '').trim();
      const value = normalizeSpecificationValue(item.value);
      return name && value ? [{ name, value }] : [];
    });
  }

  const source = fields && typeof fields === 'object' ? fields : specifications;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return [];
  return Object.entries(source as Record<string, unknown>)
    .map(([name, value]) => ({ name: name.trim(), value: normalizeSpecificationValue(value) }))
    .filter((specification) => specification.name && specification.value);
}

function mapSpecificationsToFields(
  specifications: Array<{ name: string; value: string }>,
  categoryFields: CategoryFieldDefinition[],
): Record<string, string> {
  return Object.fromEntries(specifications
    .map((specification) => {
      const name = String(specification.name ?? '').trim();
      const normalizedName = normalizeSpecificationKey(name);
      const field = categoryFields.find((item) => normalizeSpecificationKey(item.fieldName) === normalizedName || normalizeSpecificationKey(item.fieldKey) === normalizedName);
      const key = field?.fieldKey || name;
      return [key, normalizeSpecificationValue(specification.value)] as const;
    })
    .filter(([key, value]) => key && value));
}

function buildEditedSpecificationFields(
  currentFields: Record<string, unknown>,
  existingFields: Record<string, string>,
  categoryFields: CategoryFieldDefinition[],
): { changed: boolean; fields: Record<string, string> } {
  const normalizedCurrent = Object.fromEntries(Object.entries(currentFields).map(([key, value]) => [key, normalizeSpecificationValue(value)]));
  const visibleKeys = new Set(categoryFields.map((field) => field.fieldKey));
  const fields = { ...existingFields };

  visibleKeys.forEach((key) => {
    const value = normalizedCurrent[key] || '';
    if (value) fields[key] = value;
    else delete fields[key];
  });

  Object.entries(normalizedCurrent).forEach(([key, value]) => {
    if (!visibleKeys.has(key) && value) fields[key] = value;
  });

  const changed = [...new Set([...Object.keys(existingFields), ...Object.keys(fields)])].some((key) => (fields[key] || '') !== (existingFields[key] || ''));
  return { changed, fields };
}

async function uploadProductFiles(
  files: File[],
  cachedImages: UploadedProductImage[],
  onProgress: (message: string) => void,
  onCachedImagesChange: (images: UploadedProductImage[]) => void,
): Promise<UploadedProductImage[]> {
  const uploaded = [...cachedImages];

  for (const [index, file] of files.entries()) {
    const fileKey = getProductFileKey(file);
    const cached = uploaded.find((image) => image.fileKey === fileKey);
    if (cached) {
      onProgress(`Uploading images ${index + 1}/${files.length}...`);
      continue;
    }

    onProgress(`Uploading images ${index + 1}/${files.length}...`);
    try {
      const result = await uploadToCloudinaryAsset(file);
      uploaded.push({ fileKey, secureUrl: result.secureUrl, publicId: result.publicId });
      onCachedImagesChange([...uploaded]);
    } catch {
      throw new Error(`Image ${index + 1} could not be uploaded. Please try again.`);
    }
  }

  return files.map((file) => uploaded.find((image) => image.fileKey === getProductFileKey(file))).filter((image): image is UploadedProductImage => Boolean(image));
}

async function uploadVideoFile(file: File): Promise<{ secureUrl: string; publicId: string }> {
  try {
    return await uploadToCloudinaryAsset(file, 'video');
  } catch {
    throw new Error('Video upload failed. Please try again.');
  }
}

type AuctionFlowStepKey = 'details' | 'bid' | 'registration' | 'live' | 'result' | 'payment';

function AuctionFlowProgress({ currentStep, statusMessage }: { currentStep: AuctionFlowStepKey; statusMessage: string }) {
  const steps: Array<{ key: AuctionFlowStepKey; label: string }> = [
    { key: 'details', label: 'Details' },
    { key: 'bid', label: 'Bid' },
    { key: 'registration', label: 'Registration' },
    { key: 'live', label: 'Live Auction' },
    { key: 'result', label: 'Result' },
    { key: 'payment', label: 'Payment' },
  ];

  const activeIndex = steps.findIndex((step) => step.key === currentStep);

  return (
    <div className="mb-6 rounded-[24px] border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-white">{statusMessage}</p>
        <p className="text-slate-400">Step {Math.max(activeIndex + 1, 1)} of 6</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {steps.map((step, index) => {
          const isActive = index === activeIndex;
          const isComplete = index < activeIndex;
          return (
            <div key={step.key} className={`rounded-full border px-3 py-1.5 ${isActive ? 'border-blue-400/40 bg-blue-500/10 text-blue-200' : isComplete ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200' : 'border-white/10 bg-white/5 text-slate-400'}`}>
              {step.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FlowTransitionScreen({ heading, message, detail }: { heading: string; message: string; detail?: string }) {
  return (
    <SectionShell title={heading} subtitle={message}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.35 }}
        className="mx-auto mt-10 flex max-w-3xl flex-col items-center justify-center gap-4 rounded-[24px] border border-white/10 bg-slate-900/70 p-10 text-center text-slate-300"
      >
        <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-slate-950/60">
          <Loader2 className="h-10 w-10 animate-spin text-blue-300" />
        </div>
        <p className="text-sm uppercase tracking-[0.24em] text-amber-300">Please wait</p>
        <h3 className="text-2xl font-semibold text-white">{heading}</h3>
        <p className="max-w-xl text-sm text-slate-400">{detail ?? 'This should only take a few seconds.'}</p>
      </motion.div>
    </SectionShell>
  );
}

function useAuctionFlowBackGuard(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    const handlePopState = (event: PopStateEvent) => {
      event.preventDefault();
      window.history.pushState(null, '', window.location.pathname);
    };

    window.history.pushState(null, '', window.location.pathname);
    window.addEventListener('popstate', handlePopState);

    return () => window.removeEventListener('popstate', handlePopState);
  }, [enabled]);
}


export function CustomerSearchPage() {
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getProducts().then(setProducts).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load products.')).finally(() => setLoading(false)); }, []);

  return (
    <SectionShell title="Search products" subtitle="Discover the right listing and continue to the next step">
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
            <Search className="h-4 w-4 text-blue-300" />
            <input className="w-full bg-transparent text-sm outline-none" defaultValue="Premium MacBook Pro" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {['Electronics', 'Vehicles', 'Furniture', 'Real Estate'].map((tag) => <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-slate-300">{tag}</span>)}
          </div>
          <Link to="/customer/filter-products" className="mt-6 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Apply filters <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-blue-300">Top matches</p>
          <div className="mt-4 space-y-3">
            {loading ? <SkeletonCard /> : error ? <p className="text-sm text-rose-300">{error}</p> : products.length === 0 ? <p className="text-sm text-slate-400">No products found.</p> : products.slice(0, 3).map((product) => (
              <div key={product.id} className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
                <div>
                  <p className="font-semibold text-white">{product.title}</p>
                  <p>{product.category}</p>
                </div>
                <Link to={`/customer/category`} className="text-blue-300">Open</Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerFilterPage() {
  return (
    <SectionShell title="Filter products" subtitle="Refine by location, price range, condition and seller type">
      <FlowBreadcrumbs steps={[{ label: 'Search', to: '/customer/search-products' }, { label: 'Filters', to: '/customer/filter-products' }, { label: 'Category', to: '/customer/category' }]} />
      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <div className="space-y-3 text-sm text-slate-300">
            {['Verified sellers only', 'Price range', 'Condition', 'Location'].map((filter) => (
              <div key={filter} className="rounded-2xl border border-white/10 bg-white/5 p-3">{filter}</div>
            ))}
          </div>
        </div>
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Results summary</p>
          <div className="mt-4 rounded-2xl border border-white/10 bg-gradient-to-br from-blue-600/10 to-amber-500/10 p-5 text-sm text-slate-300">
            <p className="text-lg font-semibold text-white">Choose your filters</p>
            <p className="mt-2">Continue to the category view to browse current marketplace results.</p>
          </div>
          <Link to="/customer/category" className="mt-6 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Continue to category <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerCategoryPage() {
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getProducts().then(setProducts).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load products.')).finally(() => setLoading(false)); }, []);

  return (
    <SectionShell title="Category page" subtitle="Browse the chosen category with premium filters and clear next actions">
      <FlowBreadcrumbs steps={[{ label: 'Search', to: '/customer/search-products' }, { label: 'Filters', to: '/customer/filter-products' }, { label: 'Category', to: '/customer/category' }, { label: 'Product', to: '/customer/product/1' }]} />
      {loading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <SkeletonCard key={item} />)}</div> : error ? <ErrorState title="Unable to load products" description={error} /> : products.length === 0 ? <EmptyState title="No products found" description="There are no products available in this category." /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {products.map((product) => (
          <div key={product.id} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-5">
            <p className="text-sm text-slate-400">{product.category}</p>
            <h3 className="mt-2 text-lg font-semibold text-white">{product.title}</h3>
            <p className="mt-2 text-sm text-slate-400">{product.description}</p>
            <StockBadge availableQuantity={product.availableQuantity} className="mt-2" />
            <div className="mt-4 flex items-center justify-between">
              <p className="text-white">{product.price}</p>
              <Link to={`/customer/product/${product.id}`} className="rounded-full bg-blue-600 px-3 py-2 text-sm font-medium text-white">Open</Link>
            </div>
          </div>
        ))}
      </div>}
    </SectionShell>
  );
}

export function CustomerProductPage() {
  const { id } = useParams();
  const [product, setProduct] = useState<ProductListItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { const productId = Number(id); if (!Number.isFinite(productId)) { setError('Invalid product ID.'); setLoading(false); return; } getProductById(productId).then(setProduct).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load product.')).finally(() => setLoading(false)); }, [id]);

  if (loading) return <SectionShell title="Product details" subtitle="Loading product"><SkeletonCard /></SectionShell>;
  if (error) return <SectionShell title="Product details" subtitle="Unable to load product"><ErrorState title="Product unavailable" description={error} /></SectionShell>;
  if (!product) return <SectionShell title="Product details" subtitle="Product unavailable"><EmptyState title="Product not found" description="The requested product is not available." /></SectionShell>;

  return (
    <SectionShell title="Product details" subtitle={product.title}>
      <FlowBreadcrumbs steps={[{ label: 'Search', to: '/customer/search-products' }, { label: 'Category', to: '/customer/category' }, { label: 'Product', to: `/customer/product/${product.id}` }, { label: 'Seller', to: '/customer/seller/1' }]} />
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-5">
          <img src={product.image} alt={product.title} className="aspect-[4/3] max-h-64 w-full rounded-[20px] object-contain" />
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/customer/seller/1" className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">View seller</Link>
            <Link to="/customer/watch-auction" className="rounded-full bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950">Watch auction</Link>
            <Link to="/customer/place-bid" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Place bid</Link>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {['Verified seller', 'Secure delivery', 'Express support'].map((feature) => <div key={feature} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm text-slate-300">{feature}</div>)}
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-blue-300">{product.category}</p>
            <h3 className="mt-2 text-3xl font-semibold text-white">{product.price}</h3>
            <p className="mt-3 text-sm text-slate-300">{product.description}</p>
            <StockBadge availableQuantity={product.availableQuantity} className="mt-3" />
            <div className="mt-6 space-y-2 text-sm text-slate-300">
              <p><span className="text-slate-500">Seller:</span> {product.seller}</p>
              <p><span className="text-slate-500">Condition:</span> {product.condition}</p>
              <p><span className="text-slate-500">Location:</span> {product.location}</p>
            </div>
          </div>
          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
            <h4 className="text-lg font-semibold text-white">Why buyers love it</h4>
            <ul className="mt-4 space-y-2 text-sm text-slate-300">
              <li>• Trusted checkout and delivery estimates</li>
              <li>• Verified coverage for high-value items</li>
              <li>• Flexible wallet and card payments</li>
            </ul>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerSellerPage() {
  return (
    <SectionShell title="Seller profile" subtitle="Seller information">
      <FlowBreadcrumbs steps={[{ label: 'Product', to: '/customer/product/1' }, { label: 'Seller', to: '/customer/seller/1' }, { label: 'Wishlist', to: '/customer/wishlist' }]} />
      <EmptyState title="Seller details unavailable" description="Seller profiles are not available from the current public API." />
    </SectionShell>
  );
}

export function CustomerWishlistPage() {
  return <WishlistPage />;
}

export function CustomerWatchAuctionPage() {
  const navigate = useNavigate();
  const [runtimeAuction, setRuntimeAuction] = useState<{ id: number; title: string; status: string; currentBid: number; participants: number; endsIn: string } | null>(null);
  const [selectedAuctionId, setSelectedAuctionIdState] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    const loadRuntimeAuction = async () => {
      try {
        const auctions = await getAuctions();
        if (!active) return;

        const candidate = auctions.find((item: { status: string }) => item.status === 'Live') ?? auctions.find((item: { status: string }) => item.status === 'Upcoming') ?? null;
        if (!candidate) {
          setRuntimeAuction(null);
          setSelectedAuctionIdState(null);
          return;
        }

        const nextBid = Number(String(candidate.currentBid).replace(/[^0-9.-]/g, '')) || 0;
        const nextState = {
          id: candidate.id,
          title: candidate.title,
          status: candidate.status,
          currentBid: nextBid,
          participants: candidate.participants || 0,
          endsIn: candidate.endsIn,
        };

        setSelectedAuctionIdState(candidate.id);
        setSelectedAuctionId(candidate.id);
        setRuntimeAuction(nextState);
      } catch {
        setRuntimeAuction(null);
        setSelectedAuctionIdState(null);
      }
    };

    loadRuntimeAuction();
    return () => {
      active = false;
    };
  }, []);

  const effectiveSelectedAuctionId = selectedAuctionId ?? getSelectedAuctionId() ?? 0;
  const [flowState, setFlowState] = useState<AuctionFlowState>(() => {
    const initialFlowState = readAuctionFlowState();
    if (effectiveSelectedAuctionId > 0 && initialFlowState.auctionId !== effectiveSelectedAuctionId) {
      return initializeAuctionFlowStateForAuction(effectiveSelectedAuctionId);
    }

    if (['WINNER', 'OUTBID', 'AUCTION_ENDED', 'FINAL_PAYMENT', 'ORDER_SUCCESS', 'INVOICE'].includes(initialFlowState.auctionStage)) {
      return initializeAuctionFlowStateForAuction(effectiveSelectedAuctionId || initialFlowState.auctionId);
    }

    return initialFlowState;
  });

  useEffect(() => {
    if (effectiveSelectedAuctionId > 0) {
      setSelectedAuctionId(effectiveSelectedAuctionId);
    }
  }, [effectiveSelectedAuctionId]);

  useAuctionFlowBackGuard(false);

  const auctionStatus = runtimeAuction?.status || 'Ended';
  const registered = effectiveSelectedAuctionId > 0 ? isAuctionRegistered(effectiveSelectedAuctionId) : false;

  if (!runtimeAuction) {
    return (
      <SectionShell title="Watch auction" subtitle="No live auctions available right now">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-8 text-slate-300">
          <p className="text-lg font-semibold text-white">No active auctions found</p>
          <p className="mt-4">The backend response currently has no live or upcoming auctions to show.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/auctions" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Browse auctions</Link>
          </div>
        </div>
      </SectionShell>
    );
  }

  if (auctionStatus === 'Ended') {
    return (
      <SectionShell title="Auction closed" subtitle="This auction has ended">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-8 text-slate-300">
          <p className="text-lg font-semibold text-white">Auction ended</p>
          <p className="mt-4">This auction is no longer accepting bids.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/auctions" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Browse auctions</Link>
          </div>
        </div>
      </SectionShell>
    );
  }

  if (auctionStatus === 'Sold') {
    return (
      <SectionShell title="Auction sold" subtitle="Bidding is disabled for this item">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-8 text-slate-300">
          <p className="text-lg font-semibold text-white">Sold</p>
          <p className="mt-4">This auction winner has already been declared and bidding is disabled.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/auctions" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Browse auctions</Link>
          </div>
        </div>
      </SectionShell>
    );
  }

  if (registered && auctionStatus === 'Live') {
    return <Navigate to="/customer/auction-live" replace />;
  }

  if (flowState.auctionStage === 'BID_CONFIRMATION') {
    return <Navigate to="/customer/bid-confirmation" replace />;
  }

  if (flowState.auctionStage === 'REGISTRATION_FEE' || flowState.auctionStage === 'REGISTRATION_PAYMENT') {
    return <Navigate to="/registration-fee" replace />;
  }

  if (flowState.auctionStage === 'LIVE_AUCTION' || flowState.auctionStage === 'AUCTION_ENDED') {
    return <Navigate to="/customer/auction-live" replace />;
  }

  const beginBidFlow = () => {
    const nextState = startAuctionFlow();
    setFlowState(nextState);
    navigate('/customer/place-bid', { replace: true });
  };

  const auctionTitle = runtimeAuction?.title || flowState.auctionTitle;
  const currentHighestBid = runtimeAuction ? runtimeAuction.currentBid : flowState.highestBid;
  const participantCount = runtimeAuction ? runtimeAuction.participants : flowState.participants;

  return (
    <SectionShell title="Watch auction" subtitle="Follow live bidding events and be ready to act">
      <FlowBreadcrumbs steps={[{ label: 'Wishlist', to: '/customer/wishlist' }, { label: 'Watch', to: '/customer/watch-auction' }, { label: 'Bid', to: '/customer/place-bid' }]} />
      <AuctionFlowProgress currentStep="details" statusMessage="Step 1 of 6 – Review Details" />
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Live countdown</p>
            <h3 className="mt-2 text-2xl font-semibold text-white">{auctionTitle}</h3>
          </div>
          <div className="rounded-full bg-amber-500/10 px-3 py-1 text-sm text-amber-300">{auctionStatus}</div>
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_0.9fr]">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-slate-300">
            <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-amber-300" /> {runtimeAuction ? runtimeAuction.endsIn : `Ends in ${flowState.secondsLeft}s`}</p>
            <p className="mt-3">Current highest bid: ₹{currentHighestBid.toLocaleString()}</p>
            <p className="mt-2">Participants: {participantCount}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={beginBidFlow} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Place bid</button>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-blue-600/10 to-amber-500/10 p-5 text-sm text-slate-300">
            <p className="flex items-center gap-2"><Share2 className="h-4 w-4 text-blue-300" /> Share auction</p>
            <p className="mt-2">Send a private link to your colleagues or co-bidders before the final countdown.</p>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerPlaceBidPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [flowState, setFlowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const [bidAmount, setBidAmount] = useState(String(readAuctionFlowState().highestBid + 5000));

  if (flowState.auctionStage === 'BID_CONFIRMATION') {
    return <Navigate to="/customer/bid-confirmation" replace />;
  }

  if (flowState.auctionStage === 'REGISTRATION_FEE' || flowState.auctionStage === 'REGISTRATION_PAYMENT') {
    return <Navigate to="/registration-fee" replace />;
  }

  if (flowState.auctionStage === 'LIVE_AUCTION' || flowState.auctionStage === 'AUCTION_ENDED') {
    return <Navigate to="/customer/auction-live" replace />;
  }

  if (flowState.auctionStage === 'WINNER' || flowState.auctionStage === 'FINAL_PAYMENT' || flowState.auctionStage === 'ORDER_SUCCESS' || flowState.auctionStage === 'INVOICE' || flowState.auctionStage === 'OUTBID') {
    return <Navigate to="/customer/winner" replace />;
  }

  if (flowState.auctionStage !== 'PLACE_BID') {
    return <Navigate to="/customer/watch-auction" replace />;
  }
  const [autoBid, setAutoBid] = useState(true);
  const [isValid, setIsValid] = useState(true);

  useEffect(() => {
    const amount = Number(bidAmount.replace(/[^\d]/g, ''));
    setIsValid(!Number.isNaN(amount) && amount >= flowState.highestBid + 5000);
  }, [bidAmount, flowState.highestBid]);

  const handleSubmitBid = () => {
    if (!isValid) return;

    const bidderName = user?.name || 'You';
    const nextState = placeBid(bidAmount, bidderName, bidderName);
    setFlowState(nextState);

    const registered = isAuctionRegistered(nextState.auctionId);
    if (registered) {
      navigate('/customer/auction-live', { replace: true });
    } else {
      navigate('/registration-fee', { replace: true });
    }
  };

  return (
    <SectionShell title="Place bid" subtitle="Enter your bid and review the confirmation before checkout">
      <FlowBreadcrumbs steps={[{ label: 'Watch', to: '/customer/watch-auction' }, { label: 'Bid', to: '/customer/place-bid' }, { label: 'Confirmation', to: '/customer/bid-confirmation' }]} />
      <AuctionFlowProgress currentStep="bid" statusMessage="Step 2 of 6 – Place Your Bid" />
      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Bid details</p>
          <div className="mt-4 grid gap-3 text-sm text-slate-300 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-slate-400">Current bid</p><p className="mt-1 font-semibold text-white">₹{flowState.highestBid.toLocaleString()}</p></div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-slate-400">Minimum next bid</p><p className="mt-1 font-semibold text-white">₹{(flowState.highestBid + 5000).toLocaleString()}</p></div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-slate-400">Suggested bid</p><p className="mt-1 font-semibold text-white">₹{(flowState.highestBid + 10000).toLocaleString()}</p></div>
            
          </div>
          <label className="mt-5 block text-sm text-slate-400" htmlFor="bid-amount">Enter amount</label>
          <input id="bid-amount" value={bidAmount} onChange={(e) => setBidAmount(e.target.value)} className="mt-2 w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60" />
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
            <span>Auto-bid</span>
            <button type="button" onClick={() => setAutoBid((prev) => !prev)} className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${autoBid ? 'bg-blue-600' : 'bg-slate-700'}`} aria-pressed={autoBid}>
              <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${autoBid ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
          <div className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${isValid ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/25 bg-amber-500/10 text-amber-200'}`}>
            {isValid ? 'Your bid is valid and ready to place.' : 'Please increase your bid to meet the minimum next bid.'}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={handleSubmitBid} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500">Submit bid</button>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-blue-300">Bid history</p>
          <div className="mt-4 space-y-3 text-sm text-slate-300">
            {flowState.bids.map((bid) => <div key={`${bid.bidder}-${bid.amount}-${bid.time}`} className="rounded-2xl border border-white/10 bg-white/5 p-3">{bid.bidder} • ₹{bid.amount.toLocaleString()}</div>)}
          </div>
        </motion.div>
      </div>
    </SectionShell>
  );
}

export function CustomerBidConfirmationPage() {
  const navigate = useNavigate();
  const [flowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const auctionStage = flowState.auctionStage;

  useAuctionFlowBackGuard(true);

  useEffect(() => {
    if (auctionStage !== 'BID_CONFIRMATION') return;

    const registered = isAuctionRegistered(flowState.auctionId);
    const target = registered ? '/customer/auction-live' : '/registration-fee';
    const timer = window.setTimeout(() => {
      navigate(target, { replace: true });
    }, 2400);

    return () => window.clearTimeout(timer);
  }, [flowState.auctionStage, flowState.auctionId, navigate]);

  if (auctionStage === 'BID_CONFIRMATION') {
    const registered = isAuctionRegistered(flowState.auctionId);
    return (
      <FlowTransitionScreen
        heading={registered ? 'Joining Live Auction...' : 'Auction Starting...'}
        message={registered ? 'Preparing your live bidding room' : 'Preparing your auction registration'}
        detail="You will be redirected in a few seconds."
      />
    );
  }

  if (auctionStage === 'REGISTRATION_FEE' || auctionStage === 'REGISTRATION_PAYMENT') {
    return <Navigate to="/registration-fee" replace />;
  }

  if (auctionStage === 'LIVE_AUCTION' || auctionStage === 'AUCTION_ENDED') {
    return <Navigate to="/customer/auction-live" replace />;
  }

  if (auctionStage === 'WINNER' || auctionStage === 'FINAL_PAYMENT' || auctionStage === 'ORDER_SUCCESS' || auctionStage === 'INVOICE' || auctionStage === 'OUTBID') {
    return <Navigate to="/customer/winner" replace />;
  }

  return <Navigate to="/customer/watch-auction" replace />;

  return (
    <SectionShell title="Bid confirmation" subtitle="Your bid is ready. Finish verification and payment to secure the item.">
      <FlowBreadcrumbs steps={[{ label: 'Bid', to: '/customer/place-bid' }, { label: 'Confirmation', to: '/customer/bid-confirmation' }, { label: 'Fee', to: '/registration-fee' }]} />
      <AuctionFlowProgress currentStep="bid" statusMessage="Step 2 of 6 – Bid Confirmed" />
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Order summary</p>
          <div className="mt-4 space-y-3 text-sm text-slate-300">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Item: {flowState.auctionTitle}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Bid: ₹{flowState.highestBid.toLocaleString()}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Registration fee: Confirmed by the backend</div>
          </div>
          <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">
            Estimated payment: Not available
          </div>
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            Continuing to registration payment.
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="rounded-[24px] border border-white/10 bg-gradient-to-br from-blue-600/10 to-amber-500/10 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Next steps</p>
          <p className="mt-3 text-sm text-slate-300">Complete the registration payment before the live auction closes. Your wallet balance will be updated immediately after confirmation.</p>
        </motion.div>
      </div>
    </SectionShell>
  );
}

export function CustomerWalletPaymentPage() {
  const navigate = useNavigate();
  const [flowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletError, setWalletError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadBalance = async () => {
      try {
        const { getWallet } = await import('../../api/walletApi');
        const wallet = await getWallet();
        if (isMounted) {
          setWalletBalance(Number(wallet?.balance ?? 0));
        }
      } catch (err) {
        if (isMounted) {
          setWalletError(err instanceof Error ? err.message : 'Failed to load wallet balance');
          setWalletBalance(0);
        }
      }
    };

    loadBalance();
    return () => { isMounted = false; };
  }, []);

  useAuctionFlowBackGuard(true);

  if (flowState.auctionStage === 'BID_CONFIRMATION' || flowState.auctionStage === 'REGISTRATION_FEE' || flowState.auctionStage === 'REGISTRATION_PAYMENT') {
    return <Navigate to="/registration-fee" replace />;
  }

  if (flowState.auctionStage === 'FINAL_PAYMENT' || flowState.auctionStage === 'ORDER_SUCCESS' || flowState.auctionStage === 'INVOICE') {
    return <Navigate to="/customer/payment" replace />;
  }

  if (flowState.auctionStage === 'WINNER') {
    return <Navigate to="/customer/payment" replace />;
  }

  return (
    <SectionShell title="Wallet payment" subtitle="Use your wallet balance for the winning bid and related fees">
      <FlowBreadcrumbs steps={[{ label: 'Fee', to: '/registration-fee' }, { label: 'Wallet', to: '/customer/wallet-payment' }, { label: 'Checkout', to: '/customer/checkout' }]} />
      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-blue-300">Available balance</p>
          <p className="mt-3 text-3xl font-semibold text-white">₹{walletBalance.toLocaleString()}</p>
          {walletError ? (
            <p className="mt-3 text-sm text-rose-300">{walletError}</p>
          ) : null}
          <div className="mt-5 space-y-3 text-sm text-slate-300">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Fee due: Backend-configured fee</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Auction balance reserve: Not available</div>
          </div>
          <Link to="/customer/payment" className="mt-6 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Continue to payment <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="rounded-[24px] border border-white/10 bg-gradient-to-br from-emerald-600/10 to-blue-500/10 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Payment protection</p>
          <p className="mt-3 text-sm text-slate-300">Your wallet payment is secured with instant confirmation and order protection for every completed purchase.</p>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerAuctionLivePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const initialFlowState = readAuctionFlowState();
  const [flowState, setFlowState] = useState<AuctionFlowState>(initialFlowState);
  const [bidAmount, setBidAmount] = useState(String(initialFlowState.highestBid + 5000));
  const [highlightedBidId, setHighlightedBidId] = useState<string | null>(null);
  const [highestBidHighlight, setHighestBidHighlight] = useState(false);
  const [runtimeAuction, setRuntimeAuction] = useState<{ id: number; title: string; status: string; currentBid: number; participants: number; endsIn: string } | null>(null);
  const previousBidsRef = useRef(flowState.bids);

  useEffect(() => {
    let active = true;

    const syncRuntimeAuction = async () => {
      try {
        const auctions = await getAuctions();
        if (!active) return;

        const candidate = auctions.find((item: { status: string }) => item.status === 'Live') ?? auctions.find((item: { status: string }) => item.status === 'Upcoming') ?? null;
        if (!candidate) {
          setRuntimeAuction(null);
          return;
        }

        const amountValue = Number(String(candidate.currentBid).replace(/[^0-9.-]/g, '')) || 0;

        setRuntimeAuction({
          id: candidate.id,
          title: candidate.title,
          status: candidate.status,
          currentBid: amountValue,
          participants: candidate.participants || 0,
          endsIn: candidate.endsIn,
        });

        setSelectedAuctionId(candidate.id);
        setFlowState((prev) => ({
          ...prev,
          auctionId: candidate.id,
          auctionTitle: candidate.title,
          highestBid: amountValue,
          participants: candidate.participants || prev.participants,
          auctionEndTime: candidate.endsIn,
        }));
      } catch {
        setRuntimeAuction(null);
      }
    };

    syncRuntimeAuction();
    return () => {
      active = false;
    };
  }, []);

  useAuctionFlowBackGuard(true);

  const auctionStage = flowState.auctionStage;
  const shouldSendToWatchAuction = auctionStage !== 'REGISTRATION_PAYMENT' && auctionStage !== 'LIVE_AUCTION' && auctionStage !== 'AUCTION_ENDED' && auctionStage !== 'WINNER' && auctionStage !== 'OUTBID' && auctionStage !== 'FINAL_PAYMENT' && auctionStage !== 'ORDER_SUCCESS' && auctionStage !== 'INVOICE';
  const isBidConfirmation = auctionStage === 'BID_CONFIRMATION';
  const isRegistrationPayment = auctionStage === 'REGISTRATION_PAYMENT';
  const isWinnerStage = auctionStage === 'WINNER';
  const isOutbidStage = auctionStage === 'OUTBID';

  useEffect(() => {
    const currentStage = flowState.auctionStage;

    if (currentStage === 'REGISTRATION_PAYMENT' || currentStage === 'REGISTRATION_FEE') {
      const timer = window.setTimeout(() => {
        setFlowState(enterLiveAuctionRoom());
      }, 1800);
      return () => window.clearTimeout(timer);
    }

    if (currentStage === 'LIVE_AUCTION' || currentStage === 'AUCTION_ENDED' || currentStage === 'WINNER' || currentStage === 'OUTBID' || currentStage === 'BID_CONFIRMATION' || currentStage === 'FINAL_PAYMENT' || currentStage === 'ORDER_SUCCESS' || currentStage === 'INVOICE') {
      return;
    }

    const nextState = enterLiveAuctionRoom();
    setFlowState(nextState);
  }, [flowState.auctionStage]);

  useEffect(() => {
    if (flowState.auctionStage !== 'LIVE_AUCTION') return;

    const timer = window.setInterval(() => {
      const nextState = advanceAuctionClock(user?.name || 'You');
      setFlowState(nextState);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [flowState.auctionStage, user?.name]);

  useEffect(() => {
    if (flowState.auctionStage !== 'LIVE_AUCTION') return;

    const mockTimer = window.setInterval(() => {
      setFlowState(addMockBid());
    }, 5000);

    return () => window.clearInterval(mockTimer);
  }, [flowState.auctionStage]);

  useEffect(() => {
    if (flowState.auctionStage === 'AUCTION_ENDED' || (flowState.auctionStage === 'LIVE_AUCTION' && flowState.secondsLeft <= 0)) {
      const resolved = resolveAuctionOutcome(user?.name || 'You');
      setFlowState(resolved);
    }
  }, [flowState.auctionStage, flowState.secondsLeft, user?.name]);

  useEffect(() => {
    if (flowState.auctionStage === 'WINNER' || flowState.auctionStage === 'OUTBID') {
      navigate('/customer/winner', { replace: true });
    }
  }, [flowState.auctionStage, navigate]);

  useEffect(() => {
    if (flowState.bids.length === 0) return;

    const latestBid = flowState.bids[0];
    const previousBid = previousBidsRef.current[0];
    const hasNewBid = !previousBid || previousBid.bidder !== latestBid.bidder || previousBid.amount !== latestBid.amount;

    if (hasNewBid) {
      setHighlightedBidId(`${latestBid.bidder}-${latestBid.amount}-${latestBid.time}`);
      setHighestBidHighlight(true);
      const timer = window.setTimeout(() => {
        setHighlightedBidId(null);
        setHighestBidHighlight(false);
      }, 700);
      return () => window.clearTimeout(timer);
    }
  }, [flowState.bids]);

  useEffect(() => {
    previousBidsRef.current = flowState.bids;
  }, [flowState.bids]);

  if (isBidConfirmation) {
    return <Navigate to="/customer/bid-confirmation" replace />;
  }

  if (isRegistrationPayment) {
    return (
      <FlowTransitionScreen
        heading="Joining Live Auction..."
        message="Auction Starting..."
        detail="Preparing the live room for your bid."
      />
    );
  }

  const isAuctionClosed = auctionStage !== 'LIVE_AUCTION' || flowState.secondsLeft <= 0;

  if (shouldSendToWatchAuction) {
    return <Navigate to="/customer/watch-auction" replace />;
  }
  const auctionStatus =
    auctionStage === 'WINNER'
      ? 'WINNER DECLARED'
      : auctionStage === 'OUTBID'
      ? 'SOLD'
      : auctionStage === 'AUCTION_ENDED' || flowState.secondsLeft <= 0
      ? 'ENDED'
      : 'Live';

  const placeNewBid = () => {
    const nextState = placeBid(bidAmount, user?.name || 'You', user?.name || 'You');
    setFlowState(nextState);
  };

  if (isWinnerStage) {
    return (
      <SectionShell title="Auction winner" subtitle="Your bid was selected. Complete payment to finalize the win.">
        <FlowBreadcrumbs steps={[{ label: 'Live', to: '/customer/auction-live' }, { label: 'Winner', to: '/customer/winner' }, { label: 'Checkout', to: '/customer/checkout' }]} />
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Winning bid selected</p>
            <h3 className="mt-2 text-2xl font-semibold text-white">Complete payment to finalize {flowState.auctionTitle}</h3>
            <p className="mt-3 text-sm text-slate-300">Winning amount: ₹{flowState.winningAmount.toLocaleString()}</p>
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
              Moving you to final payment automatically.
            </div>
          </div>
          <div className="rounded-[24px] border border-white/10 bg-gradient-to-br from-emerald-600/10 to-blue-500/10 p-6">
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-blue-300">Auction summary</p>
            <p className="mt-3 text-sm text-slate-300">Highest bidder: {flowState.winnerName}</p>
            <p className="mt-2 text-sm text-slate-300">Winning amount: ₹{flowState.winningAmount.toLocaleString()}</p>
          </div>
        </div>
      </SectionShell>
    );
  }

  if (isOutbidStage) {
    const recommendedLiveAuctions = [
      { title: 'Luxury Sports Watch', currentBid: '₹3,10,000', endsIn: '05m 12s' },
      { title: 'Vintage Chronograph Timepiece', currentBid: '₹2,72,000', endsIn: '02m 18s' },
      { title: 'Limited Edition Dive Watch', currentBid: '₹2,95,500', endsIn: '08m 04s' },
    ];

    const recentlyEndedAuctions = [
      { title: 'Heritage Racing Timepiece', soldFor: '₹4,20,000' },
      { title: 'Classic Pilot Watch', soldFor: '₹3,75,500' },
      { title: 'Modern Dress Watch', soldFor: '₹2,90,000' },
    ];

    return (
      <SectionShell title="Auction ended" subtitle="The countdown is over and your bid was not the highest.">
        <FlowBreadcrumbs steps={[{ label: 'Live', to: '/customer/auction-live' }, { label: 'Ended', to: '/customer/auction-live' }]} />
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-slate-300">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Auction summary</p>
              <h3 className="mt-3 text-2xl font-semibold text-white">You were outbid</h3>
            </div>
            <div className="rounded-full border border-amber-300/20 bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-200">SOLD</div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Winner</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.winnerName || flowState.highestBidder}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Winning bid</p>
              <p className="mt-2 text-lg font-semibold text-white">₹{flowState.winningAmount.toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Total bids</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.bids.length}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Participants</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.participants}</p>
            </div>
            <div className="sm:col-span-2 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Auction end time</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.auctionEndTime}</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/auctions" className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Browse More Auctions <ArrowRight className="h-4 w-4" /></Link>
            <a href="#recommended-live-auctions" className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">View Similar Auctions</a>
            <Link to="/marketplace" className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">Return to Marketplace</Link>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6" id="recommended-live-auctions">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Recommended Live Auctions</p>
                <p className="mt-2 text-sm text-slate-400">Active auctions that are still accepting bids.</p>
              </div>
              {recommendedLiveAuctions.length === 0 && (
                <button type="button" onClick={() => window.location.reload()} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">Refresh</button>
              )}
            </div>

            {recommendedLiveAuctions.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/70 p-6 text-slate-300">
                <p className="text-lg font-semibold text-white">No Live Auctions Available</p>
                <p className="mt-2 text-sm text-slate-400">Try refreshing to fetch the latest live listings.</p>
                <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Refresh</button>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {recommendedLiveAuctions.map((auction) => (
                  <div key={auction.title} className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-slate-400">Live now</p>
                        <h4 className="mt-2 text-lg font-semibold text-white">{auction.title}</h4>
                      </div>
                      <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-emerald-300">Live</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-sm text-slate-300">
                      <span>Current bid: {auction.currentBid}</span>
                      <span>Ends in {auction.endsIn}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Recently Ended Auctions</p>
            <p className="mt-2 text-sm text-slate-400">Recently sold items you may want to watch next time.</p>
            <div className="mt-6 space-y-4">
              {recentlyEndedAuctions.map((auction) => (
                <div key={auction.title} className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h4 className="text-lg font-semibold text-white">{auction.title}</h4>
                      <p className="mt-2 text-sm text-slate-400">Sold for {auction.soldFor}</p>
                    </div>
                    <div className="rounded-full bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-200">SOLD</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionShell>
    );
  }

  return (
    <SectionShell title="Auction live screen" subtitle="See the bid stream, timer, and bid controls in one place">
      <FlowBreadcrumbs steps={[{ label: 'Watch', to: '/customer/watch-auction' }, { label: 'Live', to: '/customer/auction-live' }, { label: 'Winner', to: '/customer/winner' }]} />
      <AuctionFlowProgress currentStep="live" statusMessage="Step 4 of 6 – Waiting for Auction to End" />
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Current highest bid</p>
              <motion.div initial={false} animate={highestBidHighlight ? { scale: [1, 1.03, 1], y: [0, -2, 0] } : { scale: 1, y: 0 }} transition={{ duration: 0.25 }} className="mt-2 text-3xl font-semibold text-white">₹{flowState.highestBid.toLocaleString()}</motion.div>
            </div>
            <div className={`rounded-full px-3 py-1 text-sm ${auctionStatus === 'Live' ? 'bg-emerald-500/10 text-emerald-300' : auctionStatus === 'WINNER DECLARED' ? 'bg-emerald-500/10 text-emerald-300' : auctionStatus === 'SOLD' ? 'bg-amber-500/10 text-amber-300' : auctionStatus === 'ENDED' ? 'bg-slate-600/10 text-slate-300' : 'bg-emerald-500/10 text-emerald-300'}`}>{auctionStatus}</div>
          </div>
          <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-slate-200">
            <div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-amber-300" /> {flowState.secondsLeft}s remaining</div>
          </div>
          { !isAuctionClosed && (
            <>
              <div className="mt-5 flex flex-wrap gap-3">
                <input value={bidAmount} onChange={(e) => setBidAmount(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white sm:max-w-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60" />
                <button type="button" onClick={placeNewBid} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500">Place bid</button>
              </div>
              <div className="mt-5 flex flex-wrap gap-3 text-sm text-slate-300">
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Participants {flowState.participants}</span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Connection status: Connected</span>
              </div>
            </>
          )}
          {isAuctionClosed && (
            <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/70 p-4 text-sm text-slate-300">
              This auction has ended and bidding is closed.
            </div>
          )}
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <h4 className="text-lg font-semibold text-white">Bid history</h4>
          <div className="mt-4 space-y-3 text-sm text-slate-300">
            {flowState.bids.map((bid) => {
              const bidId = `${bid.bidder}-${bid.amount}-${bid.time}`;
              const isHighlighted = highlightedBidId === bidId;
              return (
                <motion.div key={bidId} initial={{ opacity: 0.75, y: 6 }} animate={isHighlighted ? { opacity: 1, scale: 1.01, y: 0 } : { opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.2 }} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  {bid.bidder} • ₹{bid.amount.toLocaleString()}
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </SectionShell>
  );
}

export function CustomerWinnerPage() {
  const navigate = useNavigate();
  const [flowState, setFlowState] = useState<AuctionFlowState>(() => readAuctionFlowState());

  useAuctionFlowBackGuard(true);

  const restartLiveAuction = () => {
    const nextState = initializeAuctionFlowState();
    setFlowState(nextState);
    navigate('/customer/watch-auction', { replace: true });
  };

  const [isCalculatingWinner, setIsCalculatingWinner] = useState(false);

  useEffect(() => {
    if (flowState.auctionStage === 'WINNER') {
      setIsCalculatingWinner(true);
      const timer = window.setTimeout(() => {
        const nextState = beginFinalPayment();
        setFlowState(nextState);
        navigate('/customer/payment', { replace: true });
      }, 2400);
      return () => {
        window.clearTimeout(timer);
        setIsCalculatingWinner(false);
      };
    }
    return undefined;
  }, [flowState.auctionStage, navigate]);

  if (flowState.auctionStage === 'WINNER' && isCalculatingWinner) {
    return (
      <FlowTransitionScreen
        heading="Calculating Winner..."
        message="Finalizing the auction result"
        detail="You will be redirected to payment shortly."
      />
    );
  }

  if (flowState.auctionStage === 'OUTBID') {
    const recommendedLiveAuctions = [
      { title: 'Luxury Sports Watch', currentBid: '₹3,10,000', endsIn: '05m 12s' },
      { title: 'Vintage Chronograph Timepiece', currentBid: '₹2,72,000', endsIn: '02m 18s' },
      { title: 'Limited Edition Dive Watch', currentBid: '₹2,95,500', endsIn: '08m 04s' },
    ];

    const recentlyEndedAuctions = [
      { title: 'Heritage Racing Timepiece', soldFor: '₹4,20,000' },
      { title: 'Classic Pilot Watch', soldFor: '₹3,75,500' },
      { title: 'Modern Dress Watch', soldFor: '₹2,90,000' },
    ];

    return (
      <SectionShell title="Auction ended" subtitle="The timer has finished and you were outbid.">
        <FlowBreadcrumbs steps={[{ label: 'Live', to: '/customer/auction-live' }, { label: 'Ended', to: '/customer/winner' }]} />
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-slate-300">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-300">Auction summary</p>
              <h3 className="mt-3 text-2xl font-semibold text-white">Better luck next time</h3>
            </div>
            <div className="rounded-full border border-amber-300/20 bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-200">SOLD</div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Winner</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.winnerName || flowState.highestBidder}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Winning bid</p>
              <p className="mt-2 text-lg font-semibold text-white">₹{flowState.winningAmount.toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Total bids</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.bids.length}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Participants</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.participants}</p>
            </div>
            <div className="sm:col-span-2 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <p className="text-sm text-slate-400">Auction end time</p>
              <p className="mt-2 text-lg font-semibold text-white">{flowState.auctionEndTime}</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={restartLiveAuction} className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950">Restart Live Auction <ArrowRight className="h-4 w-4" /></button>
            <Link to="/auctions" className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Browse More Auctions <ArrowRight className="h-4 w-4" /></Link>
            <a href="#recommended-live-auctions" className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">View Similar Auctions</a>
            <Link to="/marketplace" className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">Return to Marketplace</Link>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6" id="recommended-live-auctions">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Recommended Live Auctions</p>
                <p className="mt-2 text-sm text-slate-400">Active auctions that are still accepting bids.</p>
              </div>
            </div>
            <div className="mt-6 space-y-4">
              {recommendedLiveAuctions.map((auction) => (
                <div key={auction.title} className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-400">Live now</p>
                      <h4 className="mt-2 text-lg font-semibold text-white">{auction.title}</h4>
                    </div>
                    <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-emerald-300">Live</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-sm text-slate-300">
                    <span>Current bid: {auction.currentBid}</span>
                    <span>Ends in {auction.endsIn}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Recently Ended Auctions</p>
            <p className="mt-2 text-sm text-slate-400">Recently sold items you may want to watch next time.</p>
            <div className="mt-6 space-y-4">
              {recentlyEndedAuctions.map((auction) => (
                <div key={auction.title} className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h4 className="text-lg font-semibold text-white">{auction.title}</h4>
                      <p className="mt-2 text-sm text-slate-400">Sold for {auction.soldFor}</p>
                    </div>
                    <div className="rounded-full bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-200">SOLD</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionShell>
    );
  }

  if (flowState.auctionStage === 'FINAL_PAYMENT') {
    return <Navigate to="/customer/payment" replace />;
  }

  if (flowState.auctionStage === 'ORDER_SUCCESS') {
    return <Navigate to="/customer/order-success" replace />;
  }

  if (flowState.auctionStage === 'INVOICE') {
    return <Navigate to="/customer/invoice" replace />;
  }

  if (flowState.auctionStage !== 'WINNER') {
    return <Navigate to="/customer/watch-auction" replace />;
  }

  return (
    <SectionShell title="Auction winner" subtitle="Your bid was selected. Complete payment to finalize the win.">
      <FlowBreadcrumbs steps={[{ label: 'Live', to: '/customer/auction-live' }, { label: 'Winner', to: '/customer/winner' }, { label: 'Checkout', to: '/customer/checkout' }]} />
      <AuctionFlowProgress currentStep="result" statusMessage="Step 5 of 6 – Payment required" />
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-300">Winning bid selected</p>
          <h3 className="mt-2 text-2xl font-semibold text-white">Complete payment to finalize {flowState.auctionTitle}</h3>
          <p className="mt-3 text-sm text-slate-300">Winner name: {flowState.winnerName || 'You'}</p>
          <p className="mt-2 text-sm text-slate-300">Winning bid: ₹{flowState.winningAmount.toLocaleString()}</p>
          <p className="mt-2 text-sm text-slate-300">Total participants: {flowState.participants}</p>
          <p className="mt-2 text-sm text-slate-300">Auction end time: {flowState.auctionEndTime}</p>
          <p className="mt-2 text-sm text-slate-300">Remaining payment amount: ₹{(flowState.winningAmount + 20 - flowState.highestBid).toLocaleString()}</p>
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            Moving you to final payment automatically.
          </div>
        </div>
        <div className="rounded-[24px] border border-white/10 bg-gradient-to-br from-emerald-600/10 to-blue-500/10 p-6">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-blue-300">Payment reminder</p>
          <p className="mt-3 text-sm text-slate-300">Complete the remaining payment and delivery confirmation before the item ships.</p>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerCheckoutPage() {
  const [flowState] = useState<AuctionFlowState>(() => readAuctionFlowState());

  useAuctionFlowBackGuard(true);

  if (flowState.auctionStage === 'WINNER' || flowState.auctionStage === 'FINAL_PAYMENT') {
    return <Navigate to="/customer/payment" replace />;
  }

  if (flowState.auctionStage === 'ORDER_SUCCESS') {
    return <Navigate to="/customer/order-success" replace />;
  }

  if (flowState.auctionStage === 'INVOICE') {
    return <Navigate to="/customer/invoice" replace />;
  }

  return (
    <SectionShell title="Checkout" subtitle="Complete your purchase with address, shipping and payment steps">
      <FlowBreadcrumbs steps={[{ label: 'Winner', to: '/customer/winner' }, { label: 'Checkout', to: '/customer/checkout' }, { label: 'Address', to: '/customer/address' }]} />
      <AuctionFlowProgress currentStep="payment" statusMessage="Step 6 of 6 – Payment Required" />
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
        <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
          <div>
            <p className="font-semibold text-white">{flowState.auctionTitle || 'Auction item unavailable'}</p>
            <p>Winning bid {flowState.highestBid > 0 ? `₹${flowState.highestBid.toLocaleString()}` : 'Not available'}</p>
          </div>
          <span className="text-white">{flowState.highestBid > 0 ? `₹${flowState.highestBid.toLocaleString()}` : 'Not available'}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/customer/address" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Continue</Link>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerAddressPage() {
  const [flowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const [selectedAddress, setSelectedAddress] = useState<AddressResponse | null>(() => {
    const saved = readAuctionFlowState();
    return saved.addressId ? ({ id: saved.addressId } as AddressResponse) : null;
  });
  const navigate = useNavigate();

  useAuctionFlowBackGuard(true);

  if (flowState.auctionStage === 'WINNER' || flowState.auctionStage === 'FINAL_PAYMENT') {
    return <Navigate to="/customer/payment" replace />;
  }

  if (flowState.auctionStage === 'ORDER_SUCCESS') {
    return <Navigate to="/customer/order-success" replace />;
  }

  if (flowState.auctionStage === 'INVOICE') {
    return <Navigate to="/customer/invoice" replace />;
  }

  return (
    <SectionShell title="Address" subtitle="Choose where your order should be delivered">
      <FlowBreadcrumbs steps={[{ label: 'Checkout', to: '/customer/checkout' }, { label: 'Address', to: '/customer/address' }, { label: 'Shipping', to: '/customer/shipping' }]} />
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4"><DeliveryAddressSelector selectedAddressId={selectedAddress?.id ?? flowState.addressId} onSelect={setSelectedAddress} /></div>
      {!selectedAddress ? <p className="mt-4 text-sm text-amber-300">Please select a delivery address before continuing to payment.</p> : null}
      <button type="button" disabled={!selectedAddress} onClick={() => { const next = writeAuctionFlowState({ ...readAuctionFlowState(), addressId: selectedAddress!.id }); navigate('/customer/shipping'); }} className="mt-6 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">Continue to shipping <ArrowRight className="h-4 w-4" /></button>
    </SectionShell>
  );
}

export function CustomerShippingPage() {
  const navigate = useNavigate();
  const [flowState, setFlowState] = useState<AuctionFlowState>(() => readAuctionFlowState());

  useAuctionFlowBackGuard(true);

  if (flowState.auctionStage !== 'WINNER' && flowState.auctionStage !== 'FINAL_PAYMENT') {
    return <Navigate to="/customer/watch-auction" replace />;
  }

  const continueToPayment = () => {
    const nextState = beginFinalPayment();
    setFlowState(nextState);
    navigate('/customer/payment', { replace: true });
  };

  return (
    <SectionShell title="Shipping method" subtitle="Choose an express or standard delivery mode">
      <FlowBreadcrumbs steps={[{ label: 'Address', to: '/customer/address' }, { label: 'Shipping', to: '/customer/shipping' }, { label: 'Payment', to: '/customer/payment' }]} />
      <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-4 text-center text-slate-400">Shipping calculated at checkout.</div>
      <button type="button" onClick={continueToPayment} className="mt-6 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Continue to payment <ArrowRight className="h-4 w-4" /></button>
    </SectionShell>
  );
}

const AUCTION_ORDER_ID_STORAGE_PREFIX = 'bidzo_auction_order_id_';

function readStoredAuctionOrderId(auctionId: number): number | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(`${AUCTION_ORDER_ID_STORAGE_PREFIX}${auctionId}`);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function saveStoredAuctionOrderId(auctionId: number, orderId: number) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`${AUCTION_ORDER_ID_STORAGE_PREFIX}${auctionId}`, String(orderId));
}

export function CustomerPaymentPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [flowState, setFlowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const [order, setOrder] = useState<OrderResponseDto | null>(null);
  const [paymentData, setPaymentData] = useState<RazorpayOrderResponse | null>(null);
  const [isPaymentSuccessful, setIsPaymentSuccessful] = useState(false);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useAuctionFlowBackGuard(true);

  useEffect(() => {
    if (flowState.auctionStage !== 'FINAL_PAYMENT') return undefined;

    let cancelled = false;

    const preparePayment = async () => {
      setLoading(true);
      setError(null);
      try {
        let currentOrder: OrderResponseDto | null = null;
        const storedOrderId = readStoredAuctionOrderId(flowState.auctionId);

        const existingPaymentState = await getAuctionPaymentState(flowState.auctionId, storedOrderId);
        if (existingPaymentState.order) {
          currentOrder = existingPaymentState.order;
        }
        if (existingPaymentState.paid) {
          if (!cancelled) {
            setOrder(existingPaymentState.order);
            setIsPaymentSuccessful(true);
            navigate(`/customer/orders/${existingPaymentState.order?.id}`, { replace: true });
          }
          return;
        }

        if (!currentOrder && storedOrderId) {
          try {
            currentOrder = await getOrderById(storedOrderId);
          } catch {
            currentOrder = null;
          }
        }

        if (!currentOrder) {
          try {
            if (!flowState.addressId) throw new Error('Please select a delivery address before continuing to payment.');
            currentOrder = await createAuctionOrder(flowState.auctionId, flowState.addressId);
            saveStoredAuctionOrderId(flowState.auctionId, currentOrder.id);
          } catch (createError: any) {
            const message = String(createError?.message || 'Unable to create auction order');
            if (/already exists/i.test(message) && storedOrderId) {
              currentOrder = await getOrderById(storedOrderId);
            } else {
              throw createError;
            }
          }
        }

        if (!currentOrder) {
          throw new Error('Unable to prepare your order');
        }

        const persistedPaymentState = await getAuctionPaymentState(flowState.auctionId, currentOrder.id);
        if (persistedPaymentState.paid) {
          if (!cancelled) {
            setOrder(persistedPaymentState.order ?? currentOrder);
            setIsPaymentSuccessful(true);
            navigate(`/customer/orders/${persistedPaymentState.order?.id ?? currentOrder.id}`, { replace: true });
          }
          return;
        }

        if (!cancelled) {
          setOrder(currentOrder);
        }

        const paymentOrder = await createRazorpayPayment(currentOrder.id);
        if (!cancelled) {
          setPaymentData(paymentOrder);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to prepare payment');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    preparePayment();

    return () => {
      cancelled = true;
    };
  }, [flowState.auctionStage, flowState.auctionId]);

  const handlePaymentVerification = async (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
    if (!order) {
      setError('Missing order information.');
      return;
    }

    setProcessing(true);
    setError(null);

    try {
      const verifiedPayment = await verifyRazorpayPayment(order.id, {
        razorpayPaymentId: response.razorpay_payment_id,
        razorpayOrderId: response.razorpay_order_id,
        razorpaySignature: response.razorpay_signature,
      });

      const [confirmedOrder, payments] = await Promise.all([
        getOrderById(order.id),
        getPaymentsForOrder(order.id),
      ]);

      if (isPaidStatus(verifiedPayment?.status) || payments.some((payment) => isPaidStatus(payment.status))) {
        const nextState = markOrderConfirmed();
        setFlowState(nextState);
        setIsPaymentSuccessful(true);
        navigate('/customer/order-success', { replace: true });
        return;
      }

      setOrder(confirmedOrder);
      setError('Payment verification is still pending. The order will be confirmed after a successful payment record is available.');
    } catch (err: any) {
      setError(err?.message || 'Unable to verify payment.');
    } finally {
      setProcessing(false);
    }
  };

  const openRazorpayCheckout = () => {
    if (!paymentData || !order) {
      setError('Payment session is not ready yet.');
      return;
    }

    const Razorpay = (window as any).Razorpay;
    if (typeof Razorpay !== 'function') {
      setError('Razorpay checkout is unavailable. Please refresh and try again.');
      return;
    }

    const options = {
      key: paymentData.razorpayKeyId,
      amount: paymentData.amount,
      currency: paymentData.currency,
      order_id: paymentData.razorpayOrderId,
      name: 'Bidzo',
      description: 'Auction payment',
      prefill: {
        name: user?.name || undefined,
        email: user?.email || undefined,
        contact: undefined,
      },
      handler: (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        handlePaymentVerification(response);
      },
      modal: {
        ondismiss: () => {
          setError('Payment was cancelled.');
        },
      },
      theme: {
        color: '#2563eb',
      },
    };

    const checkout = new Razorpay(options);
    checkout.open();
  };

  if (loading) {
    return (
      <FlowTransitionScreen
        heading="Preparing payment"
        message="Creating your order and payment session"
        detail="Please wait while we connect to Razorpay."
      />
    );
  }

  if (isPaymentSuccessful) {
    return (
      <FlowTransitionScreen
        heading="Payment Successful"
        message="Your order is confirmed"
        detail="Preparing your success receipt..."
      />
    );
  }

  if (flowState.auctionStage === 'WINNER') {
    return <Navigate to="/customer/winner" replace />;
  }

  if (flowState.auctionStage === 'ORDER_SUCCESS') {
    return <Navigate to="/customer/order-success" replace />;
  }

  if (flowState.auctionStage === 'INVOICE') {
    return <Navigate to="/customer/invoice" replace />;
  }

  if (flowState.auctionStage !== 'FINAL_PAYMENT') {
    return <Navigate to="/customer/watch-auction" replace />;
  }

  return (
    <SectionShell title="Payment" subtitle="Choose a secure payment method for your order">
      <FlowBreadcrumbs steps={[{ label: 'Shipping', to: '/customer/shipping' }, { label: 'Payment', to: '/customer/payment' }, { label: 'Success', to: '/customer/order-success' }]} />
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-4">
          <div>
            <p className="text-sm text-slate-400">Order</p>
            <p className="mt-1 text-lg font-semibold text-white">{order?.orderNumber || `#${order?.id}`}</p>
            <p className="mt-1 text-sm text-slate-400">Status: {order?.orderStatus || 'Pending'}</p>
            <p className="mt-1 text-sm text-slate-400">Delivery: {typeof order?.deliveryAddress === 'string' ? order.deliveryAddress : order?.deliveryAddress ? JSON.stringify(order.deliveryAddress) : 'Selected delivery address'}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-slate-400">Total amount</p>
            <p className="mt-1 text-2xl font-semibold text-white">₹{Number(order?.totalAmount ?? 0).toLocaleString()}</p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">
          <p className="font-semibold text-white">UPI • Razorpay</p>
          <p className="mt-3 text-slate-400">Pay securely through Razorpay with your preferred UPI app.</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">
          <p className="font-semibold text-white">Order ID</p>
          <p className="mt-3 text-slate-400">{paymentData?.razorpayOrderId || 'Preparing...'}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">
          <p className="font-semibold text-white">Payment processor</p>
          <p className="mt-3 text-slate-400">Razorpay Checkout</p>
        </div>
      </div>

      {error && (
        <div className="mt-6">
          <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
            <p className="font-semibold">Payment error</p>
            <p className="mt-1 text-red-300">{error}</p>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={openRazorpayCheckout}
        disabled={!paymentData || processing}
        className="mt-4 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-600"
      >
        {processing ? 'Processing payment...' : 'Pay with Razorpay'}
        <ArrowRight className="h-4 w-4" />
      </button>
    </SectionShell>
  );
}

export function CustomerOrderSuccessPage() {
  const navigate = useNavigate();
  const [flowState, setFlowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const [order, setOrder] = useState<OrderResponseDto | null>(null);
  const [payment, setPayment] = useState<PaymentResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useAuctionFlowBackGuard(true);

  useEffect(() => {
    if (flowState.auctionStage !== 'ORDER_SUCCESS') {
      setLoading(false);
      return undefined;
    }

    let active = true;
    const restore = async () => {
      try {
        const storedOrderId = readStoredAuctionOrderId(flowState.auctionId);
        if (!storedOrderId) {
          if (active) setError('Order not found.');
          return;
        }

        const [orderData, payments] = await Promise.all([
          getOrderById(storedOrderId),
          getPaymentsForOrder(storedOrderId),
        ]);

        const successfulPayment = payments.find((item: PaymentResponseDto) => isPaidStatus(item.status)) ?? null;
        if (!successfulPayment) {
          if (active) {
            const nextState = { ...flowState, auctionStage: 'FINAL_PAYMENT' as const };
            writeAuctionFlowState(nextState);
            setFlowState(nextState);
            navigate('/customer/payment', { replace: true });
          }
          return;
        }
        if (!active) return;
        setOrder(orderData);
        setPayment(successfulPayment);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load order details.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void restore();
    return () => {
      active = false;
    };
  }, [flowState.auctionId, flowState.auctionStage, navigate]);

  if (flowState.auctionStage === 'WINNER' || flowState.auctionStage === 'FINAL_PAYMENT') {
    return <Navigate to="/customer/payment" replace />;
  }

  if (flowState.auctionStage === 'INVOICE') {
    return <Navigate to="/customer/invoice" replace />;
  }

  if (flowState.auctionStage !== 'ORDER_SUCCESS') {
    return <Navigate to="/customer/watch-auction" replace />;
  }

  const handleViewInvoice = () => {
    const nextState = markInvoiceReady();
    setFlowState(nextState);
    navigate('/customer/invoice', { replace: true });
  };

  const orderNumber = order?.orderNumber || (order ? `#${order.id}` : '—');
  const itemName = order?.items?.[0]?.productName || order?.items?.[0]?.name || flowState.auctionTitle || 'Auction item';
  const amountPaid = payment?.amount ?? order?.totalAmount ?? flowState.winningAmount ?? 0;

  return (
    <SectionShell title="Order success" subtitle="Your order is confirmed and ready for the next milestone">
      <FlowBreadcrumbs steps={[{ label: 'Payment', to: '/customer/payment' }, { label: 'Success', to: '/customer/order-success' }, { label: 'Invoice', to: '/customer/invoice' }]} />
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-slate-300">
        {loading ? (
          <FlowTransitionScreen heading="Loading order" message="Confirming your payment and order details" detail="Please wait a moment." />
        ) : error ? (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-200">
            <p className="font-semibold">Order not available</p>
            <p className="mt-1">{error}</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <p className="text-lg font-semibold text-white">{orderNumber} confirmed</p>
                <p className="mt-1">Payment successful. You can review the invoice or track the order.</p>
              </div>
            </div>
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
              <p className="font-semibold text-white">Order summary</p>
              <p className="mt-2">{itemName} • ₹{Number(amountPaid).toLocaleString()} • Payment status: {isPaidStatus(payment?.status) ? 'Paid' : payment?.status}</p>
              {payment?.paymentRef ? <p className="mt-2">Payment reference: {payment.paymentRef}</p> : null}
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={handleViewInvoice} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500">View invoice</button>
              {order ? <Link to="/customer/track-order" className="rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-slate-200">Track Order</Link> : null}
            </div>
          </>
        )}
      </motion.div>
    </SectionShell>
  );
}

export function CustomerInvoicePage() {
  const [flowState] = useState<AuctionFlowState>(() => readAuctionFlowState());
  const [order, setOrder] = useState<OrderResponseDto | null>(null);
  const [payment, setPayment] = useState<PaymentResponseDto | null>(null);
  const [invoice, setInvoice] = useState<InvoiceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useAuctionFlowBackGuard(true);

  useEffect(() => {
    let active = true;
    const loadInvoice = async () => {
      try {
        const auctionId = getSelectedAuctionId() ?? flowState.auctionId;
        const storedOrderId = readStoredAuctionOrderId(auctionId);
        if (!storedOrderId) {
          if (active) setError('Order not found.');
          return;
        }

        const [orderData, payments, invoiceData] = await Promise.all([
          getOrderById(storedOrderId),
          getPaymentsForOrder(storedOrderId),
          getInvoiceByOrderId(storedOrderId),
        ]);

        const successfulPayment = payments.find((item: PaymentResponseDto) => isPaidStatus(item.status)) ?? null;
        if (!active) return;
        setOrder(orderData);
        setPayment(successfulPayment);
        setInvoice(invoiceData);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load invoice data.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadInvoice();
    return () => {
      active = false;
    };
  }, [flowState.auctionId]);

  const paymentStatus = String(payment?.status ?? 'PENDING').toUpperCase() === 'SUCCESS' ? 'Paid' : String(payment?.status ?? 'Pending');

  if (loading) {
    return (
      <FlowTransitionScreen
        heading="Loading invoice"
        message="Preparing your payment receipt"
        detail="Fetching your real order and payment history."
      />
    );
  }

  if (error || !order || !invoice) {
    return (
      <SectionShell title="Invoice" subtitle="Official payment and order receipt">
        <div className="rounded-[24px] border border-red-500/20 bg-red-500/10 p-6 text-sm text-red-200">
          <p className="font-semibold">Invoice unavailable</p>
          <p className="mt-1">{error || 'The invoice could not be found for this order.'}</p>
          <Link to="/customer/order-success" className="mt-4 inline-flex rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Back to order</Link>
        </div>
      </SectionShell>
    );
  }

  return (
    <SectionShell title="Invoice" subtitle="Official payment and order receipt">
      <FlowBreadcrumbs steps={[{ label: 'Success', to: '/customer/order-success' }, { label: 'Invoice', to: '/customer/invoice' }, { label: 'Track', to: '/customer/track-order' }]} />
      <InvoiceDocument
        order={order}
        invoice={invoice}
        paymentStatus={paymentStatus}
        paymentDetails={payment ? {
          amount: payment.amount,
          method: payment.paymentMethod || payment.paymentMethodName || payment.method,
          reference: payment.paymentRef || payment.paymentId || payment.razorpayPaymentId,
          paidAt: payment.paidAt || payment.createdAt,
        } : undefined}
        onDownload={() => downloadInvoice(invoice.id)}
      />
      <Link to="/customer/track-order" className="mt-4 inline-flex min-h-11 items-center rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">Track order</Link>
    </SectionShell>
  );
}

export function CustomerTrackOrderPage() {
  return (
    <SectionShell title="Track order" subtitle="Monitor progress from dispatch to delivery">
      <FlowBreadcrumbs steps={[{ label: 'Invoice', to: '/customer/invoice' }, { label: 'Track', to: '/customer/track-order' }, { label: 'Delivered', to: '/customer/delivered' }]} />
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p className="font-semibold text-white">Shipment status: In transit</p>
        <p className="mt-2">Estimated delivery: 18 Aug 2026</p>
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p>Dispatch confirmed • Packaging complete • Courier assigned</p>
        </div>
        <Link to="/customer/delivered" className="mt-5 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Mark delivered <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </SectionShell>
  );
}

export function CustomerDeliveredPage() {
  return (
    <SectionShell title="Delivered" subtitle="Your purchase was delivered successfully">
      <FlowBreadcrumbs steps={[{ label: 'Track', to: '/customer/track-order' }, { label: 'Delivered', to: '/customer/delivered' }, { label: 'Review', to: '/customer/review' }]} />
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-slate-300">
        <p className="text-lg font-semibold text-white">Delivered to your preferred address</p>
        <p className="mt-3">The item arrived safely and is ready for your rating and review.</p>
        <Link to="/customer/review" className="mt-5 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Write a review <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </SectionShell>
  );
}

export function CustomerReviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderIdParam = searchParams.get('orderId');
  const productIdParam = searchParams.get('productId');
  const [orderId, setOrderId] = useState<number | null>(null);
  const [productId, setProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [rating, setRating] = useState(5);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  useEffect(() => {
    const loadContext = async () => {
      const parsedOrderId = Number(orderIdParam ?? 0);
      const parsedProductId = Number(productIdParam ?? 0);
      if (!orderIdParam || !productIdParam || !Number.isFinite(parsedOrderId) || !Number.isFinite(parsedProductId)) {
        setError('Review context is missing. Please open this page from an order item.');
        setLoading(false);
        return;
      }

      setOrderId(parsedOrderId);
      setProductId(parsedProductId);
      setLoading(true);
      setError(null);
      setSuccess(null);

      try {
        const eligibility = await getReviewEligibility(parsedOrderId, parsedProductId);
        const canReview = eligibility.eligible ?? eligibility.canReview ?? true;
        setAlreadyReviewed(Boolean(eligibility.reviewed));
        if (!canReview) {
          setError(eligibility.message || 'This order item is not eligible for review yet.');
        }

        const orderData = await getOrderById(parsedOrderId);
        const item = orderData.items?.find((entry) => Number(entry.productId) === parsedProductId);
        setProductName(item?.productName || item?.name || `Product #${parsedProductId}`);
      } catch (err: any) {
        setError(err?.message || 'Unable to load the review context.');
      } finally {
        setLoading(false);
      }
    };

    loadContext();
  }, [orderIdParam, productIdParam]);

  const handleSubmit = async () => {
    if (!orderId || !productId) {
      setError('Missing order or product context.');
      return;
    }
    if (!title.trim() || !content.trim()) {
      setError('Please add a review title and comment before submitting.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        orderId,
        productId,
        rating,
        title: title.trim(),
        content: content.trim(),
      };
      await createReview(payload);
      setAlreadyReviewed(true);
      setSuccess('Review submitted successfully.');
      setTitle('');
      setContent('');
      setTimeout(() => navigate(`/customer/orders/${orderId}`), 800);
    } catch (err: any) {
      setError(err?.message || 'Unable to submit the review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SectionShell title="Review product" subtitle="Share your purchase experience and return to the dashboard">
      <FlowBreadcrumbs steps={[{ label: 'Delivered', to: '/customer/delivered' }, { label: 'Review', to: '/customer/review' }, { label: 'Dashboard', to: '/dashboards/customer' }]} />
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
        {loading ? (
          <div className="text-sm text-slate-300">Loading review form...</div>
        ) : (
          <>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
              <p className="font-semibold text-white">How would you rate the experience?</p>
              <p className="mt-2">{productName ? `${productName} • ${rating}/5 stars` : `${rating}/5 stars`}</p>
            </div>

            {error ? <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</div> : null}
            {success ? <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{success}</div> : null}

            {alreadyReviewed ? (
              <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">You have already reviewed this order item.</div>
            ) : null}

            <div className="mt-4">
              <label className="block text-sm font-medium text-slate-300">Rating</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    className={`rounded-full px-3 py-2 text-sm font-medium ${rating === value ? 'bg-amber-500 text-slate-950' : 'border border-white/10 bg-white/5 text-slate-300'}`}
                  >
                    {value} ★
                  </button>
                ))}
              </div>
            </div>

            <label className="mt-4 block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Review title</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summarize your experience"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white outline-none focus:border-blue-400/40"
              />
            </label>

            <label className="mt-4 block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Comment</span>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Tell other buyers about your experience"
                className="mt-4 min-h-28 w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white outline-none focus:border-blue-400/40"
              />
            </label>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || alreadyReviewed || Boolean(error && !success)}
                className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : alreadyReviewed ? 'Reviewed' : 'Submit review'}
              </button>
              <button type="button" onClick={() => navigate(`/customer/orders/${orderId ?? ''}`)} className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">
                Skip for now
              </button>
            </div>
          </>
        )}
      </div>
    </SectionShell>
  );
}

export function VendorCreateProductWizardPage() {
  const navigate = useNavigate();
  const steps = ['Category', 'Basic info', 'Category fields', 'Images', 'Pricing', 'Shipping', 'Auction', 'Preview', 'Publish'];
  const [savedDraft] = useState(readVendorProductWizardDraft);
  const [step, setStep] = useState(() => savedDraft?.step ?? 1);
  const [formData, setFormData] = useState<any>(() => savedDraft?.formData ?? { title: '', category: '', price: '', quantity: '', fields: {}, description: '', sellingType: 'DIRECT_BUY', categoryId: null, status: 'PUBLISHED' });
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryFields, setCategoryFields] = useState<CategoryFieldDefinition[]>([]);
  const [categoryFieldsLoading, setCategoryFieldsLoading] = useState(false);
  const [categoryFieldsError, setCategoryFieldsError] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');
  const [productFormValid, setProductFormValid] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<File[]>([]);
  const [uploadedCloudinaryImages, setUploadedCloudinaryImages] = useState<UploadedProductImage[]>([]);
  const [productVideo, setProductVideo] = useState<File | null>(null);
  const [uploadedProductVideo, setUploadedProductVideo] = useState<{ secureUrl: string; publicId: string } | null>(null);
  const [imageUploadStatus, setImageUploadStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [kycRestrictionOpen, setKycRestrictionOpen] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const saveDraft = (showConfirmation = false) => {
    try {
      const savedFields = Object.fromEntries(Object.entries(formData).filter(([key]) => key !== 'images'));
      window.localStorage.setItem(vendorProductWizardDraftKey, JSON.stringify({ step, formData: savedFields }));
      setAutosaveStatus('Saved on this device');
      setDraftError(null);
      if (showConfirmation) {
        showToast('Draft saved', 'Your product details are saved on this device. Selected images and video must be added again when you return.', 'success');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save this draft on your device.';
      setAutosaveStatus('Draft save unavailable');
      setDraftError(message);
      if (showConfirmation) showToast('Draft could not be saved', message, 'warning');
    }
  };

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(vendorProductWizardDraftKey);
    } catch {
      showToast('Draft cleanup unavailable', 'The product was created, but the saved local draft could not be removed.', 'warning');
    }
  };

  const rootCategories = categories.filter((category) => {
    if (category.parentId === null || category.parentId === undefined || category.parentId === '') return true;
    return !categories.some((candidate) => String(candidate.id) === String(category.parentId));
  });
  const visibleCategoryGroups = rootCategories.map((parent) => ({
    parent,
    children: getCategoryDescendants(categories, parent.id),
  })).filter(({ parent, children }) => {
    const query = categorySearch.trim().toLowerCase();
    return !query || parent.name.toLowerCase().includes(query) || children.some(({ category }) => category.name.toLowerCase().includes(query));
  });
  const popularCategories = (rootCategories.filter((category) => category.featured).length
    ? rootCategories.filter((category) => category.featured)
    : rootCategories).slice(0, 4);

  const chooseCategory = (category: CategoryRecord) => {
    setFormData((previous: any) => ({ ...previous, category: category.name, categoryId: category.id }));
  };

  useEffect(() => {
    getCategories().then((items) => {
      setCategories(items);
      setFormData((current: any) => current.categoryId ? current : { ...current, category: items[0]?.name ?? '', categoryId: items[0]?.id ?? null });
    }).catch((error: unknown) => setCategoriesError(error instanceof Error ? error.message : 'Unable to load categories.')).finally(() => setCategoriesLoading(false));
  }, []);

  useEffect(() => {
    const categoryId = formData.categoryId;
    if (categoryId === null || categoryId === undefined || categoryId === '') {
      setCategoryFields([]);
      return;
    }
    let active = true;
    setCategoryFieldsLoading(true);
    setCategoryFieldsError(null);
    getCategoryFields(categoryId).then((fields) => {
      if (active) setCategoryFields(fields);
    }).catch((error: unknown) => {
      if (active) {
        setCategoryFields([]);
        setCategoryFieldsError(error instanceof Error ? error.message : 'Unable to load category fields.');
      }
    }).finally(() => { if (active) setCategoryFieldsLoading(false); });
    return () => { active = false; };
  }, [formData.categoryId]);

  const buildProductPayload = (draft: any) => {
    const safeName = String(draft.title || '').trim();
    const safeDescription = String(draft.description || '').trim();
    const parsedPrice = Number(String(draft.price || '').replace(/[^\d.]/g, ''));
    const parsedQuantity = Number(String(draft.quantity ?? '').trim());
    const normalizedQuantity = Number.isFinite(parsedQuantity) && parsedQuantity >= 0 ? Math.trunc(parsedQuantity) : 0;
    const normalizedSellingType = String(draft.sellingType || 'DIRECT_BUY').trim().toUpperCase();
    const sku = String(draft.sku || '').trim() || `${safeName.replace(/\s+/g, '-').replace(/[^a-zA-Z0-9-]/g, '').toUpperCase() || 'PRODUCT'}-${Date.now()}`;
    const rawFields = draft.fields && typeof draft.fields === 'object' ? draft.fields : {};
    const normalizedFields: Record<string, string> = Object.fromEntries(
      Object.entries(rawFields)
        .filter(([key, value]) => typeof key === 'string' && key.trim() !== '' && typeof value === 'string' && value.trim() !== '')
        .map(([key, value]) => [key.trim(), String(value).trim()])
    );

    return {
      name: safeName,
      description: safeDescription,
      price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
      quantity: normalizedQuantity,
      sku,
      status: String(draft.status || 'PUBLISHED').toUpperCase(),
      categoryId: draft.categoryId === null || draft.categoryId === undefined || draft.categoryId === '' ? null : Number(draft.categoryId),
      sellingType: (normalizedSellingType === 'AUCTION' || normalizedSellingType === 'DIRECT_BUY' ? normalizedSellingType : 'DIRECT_BUY') as SellingType,
      fields: normalizedFields,
    };
  };

  const handleNext = async () => {
    if (step === 8) {
      try {
        setSubmitting(true);
        setSubmitError(null);

        if (uploadedImages.length === 0) {
          setSubmitError('Add at least one product image before publishing.');
          return;
        }

        const uploadedImagesResult = await uploadProductFiles(
          uploadedImages,
          uploadedCloudinaryImages,
          setImageUploadStatus,
          setUploadedCloudinaryImages,
        );
        setImageUploadStatus('Images uploaded successfully');

        let videoResult = uploadedProductVideo;
        if (productVideo && !videoResult) {
          setImageUploadStatus('Uploading video...');
          videoResult = await uploadVideoFile(productVideo);
          setUploadedProductVideo(videoResult);
        }

        const productPayload = {
          ...buildProductPayload(formData),
          videoUrl: videoResult?.secureUrl || null,
          videoPublicId: videoResult?.publicId || null,
        };
        const createdProduct = await createVendorProduct(productPayload);
        const productId = Number(createdProduct?.id ?? 0);

        if (!productId) {
          throw new Error('Product creation did not return a valid product ID.');
        }

        for (const [index, image] of uploadedImagesResult.entries()) {
          await createProductImage(productId, {
            url: image.secureUrl,
            altText: `${String(formData.title || 'Product').trim() || 'Product'} Image ${index + 1}`,
          });
        }

        if (productPayload.sellingType === 'AUCTION') {
          clearDraft();
          navigate(`/vendor/create-auction-wizard?productId=${productId}`);
          return;
        }
        clearDraft();
        setStep(9);
      } catch (error) {
        if (isVendorKycPublishRestrictionError(error)) {
          showToast('KYC Approval Required', 'Your KYC is not approved yet. Please complete your KYC and wait for approval before publishing.', 'warning');
          setKycRestrictionOpen(true);
          setSubmitError('KYC approval required to publish.');
          return;
        }
        setSubmitError(error instanceof Error ? error.message : 'Unable to create product');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setStep(Math.min(steps.length, step + 1));
  };

  useEffect(() => {
    if (step === steps.length) return undefined;
    setAutosaveStatus('Saving draft...');
    const t = setTimeout(() => saveDraft(), 700);
    return () => clearTimeout(t);
  }, [formData, step]);

  // compute whether the current step can continue
  let canContinue = true;
  if (step === 1) {
    canContinue = !!formData.category;
  } else if (step === 2) {
    canContinue = !!(formData.title && formData.title.toString().trim().length > 0 && formData.description && formData.description.toString().trim().length > 0);
  } else if (step === 3) {
    canContinue = productFormValid;
  } else if (step === 4) {
    const imgs = uploadedImages.length > 0 ? uploadedImages : formData.images || [];
    canContinue = imgs.length > 0;
  } else if (step === 5) {
    const quantityValue = Number(formData.quantity);
    canContinue = !!(formData.price && formData.price.toString().trim().length > 0 && formData.quantity !== undefined && formData.quantity !== null && formData.quantity !== '' && Number.isFinite(quantityValue) && quantityValue >= 0 && Number.isInteger(quantityValue));
  } else if (step === 8) {
    const quantityValue = Number(formData.quantity);
    canContinue = !!(formData.title && formData.title.toString().trim().length > 0 && formData.price && formData.price.toString().trim().length > 0 && formData.quantity !== undefined && formData.quantity !== null && formData.quantity !== '' && Number.isFinite(quantityValue) && quantityValue >= 0 && Number.isInteger(quantityValue));
  }

  return (
    <>
      <KycApprovalRequiredModal
        open={kycRestrictionOpen}
        itemLabel="product"
        onComplete={() => {
          setKycRestrictionOpen(false);
          navigate('/kyc');
        }}
        onClose={() => setKycRestrictionOpen(false)}
      />
      <SectionShell title="Vendor workspace" subtitle="Create a New Product" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Create Product' }]}>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-sm leading-6 text-slate-600">List your product on BIDZO and reach thousands of potential buyers.</p><p className="mt-1 text-xs text-slate-500">Complete the steps below to prepare your listing.</p></div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800"><PackageCheck aria-hidden="true" className="h-4 w-4" />Secure product listing</div>
        </div>
        {savedDraft && step < steps.length ? <div role="status" className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">Your saved product draft has been restored. Any selected images or video need to be added again.</div> : null}
        {draftError ? <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">Draft saving is unavailable: {draftError}</p> : null}
        {step === steps.length && <KycPublishWarning onComplete={() => navigate('/kyc')} />}
        <Wizard
          steps={steps}
          step={step}
          variant="marketplace"
          nextLabel={step === 8 ? 'Publish product' : 'Continue'}
          canContinue={canContinue && !submitting}
          onPrev={() => setStep(Math.max(1, step - 1))}
          onNext={handleNext}
          onSaveDraft={() => saveDraft(true)}
          onPreview={() => setStep(8)}
          autosaveStatus={submitting ? 'Submitting...' : autosaveStatus}
        >
          {step === 1 && (
            <div className="space-y-5">
              <div><h2 className="text-lg font-bold text-slate-950">Choose a product category</h2><p className="mt-1 text-sm text-slate-600">Select the closest match so buyers can find your listing.</p></div>
              {popularCategories.length > 0 ? <section aria-label="Popular categories"><div className="mb-2 flex items-center gap-2"><Sparkles aria-hidden="true" className="h-4 w-4 text-orange-500" /><h3 className="text-sm font-semibold text-slate-800">Popular categories</h3></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{popularCategories.map((category) => {
                const Icon = getCategoryIcon(category.name);
                const selected = String(formData.categoryId) === String(category.id);
                return <button key={String(category.id)} type="button" onClick={() => chooseCategory(category)} aria-pressed={selected} className={`flex min-h-16 items-center gap-2 rounded-xl border p-3 text-left text-sm font-semibold transition hover:-translate-y-0.5 hover:shadow-sm ${selected ? 'border-[#155EEF] bg-blue-50 text-blue-800 ring-1 ring-blue-100' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-200'}`}><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-[#155EEF] text-white' : 'bg-slate-100 text-slate-600'}`}><Icon aria-hidden="true" className="h-4 w-4" /></span><span className="line-clamp-2">{category.name}</span></button>;
              })}</div></section> : null}
              <label className="relative block"><span className="sr-only">Search product categories</span><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={categorySearch} onChange={(event) => setCategorySearch(event.target.value)} placeholder="Search categories..." className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>
              {categoriesLoading ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">Loading available categories...</div> : categoriesError ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">Unable to load categories: {categoriesError}</div> : visibleCategoryGroups.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No categories match your search.</div> : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleCategoryGroups.map(({ parent, children }) => {
                    const Icon = getCategoryIcon(parent.name);
                    const selectedParent = String(formData.categoryId) === String(parent.id);
                    const visibleChildren = children.filter(({ category: child }) => !categorySearch.trim() || parent.name.toLowerCase().includes(categorySearch.trim().toLowerCase()) || child.name.toLowerCase().includes(categorySearch.trim().toLowerCase()));
                    return <article key={String(parent.id)} className={`overflow-hidden rounded-xl border transition ${selectedParent ? 'border-[#155EEF] bg-blue-50/60 ring-1 ring-blue-100' : 'border-slate-200 bg-white hover:border-blue-200 hover:shadow-sm'}`}>
                      <button type="button" onClick={() => chooseCategory(parent)} aria-pressed={selectedParent} className="flex min-h-[76px] w-full items-center gap-3 p-3 text-left">
                        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${selectedParent ? 'bg-[#155EEF] text-white' : 'bg-blue-50 text-blue-700'}`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1"><span className="block font-semibold text-slate-950">{parent.name}</span><span className="mt-0.5 block text-xs text-slate-500">{children.length ? `${children.length} subcategories` : 'Main category'}</span></span>
                        {selectedParent ? <BadgeCheck aria-label="Selected category" className="h-5 w-5 shrink-0 text-[#155EEF]" /> : <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />}
                      </button>
                      {visibleChildren.length > 0 ? <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-3 pb-3 pt-2">{visibleChildren.map(({ category: child, depth }) => {
                        const selected = String(formData.categoryId) === String(child.id);
                        return <button key={String(child.id)} type="button" onClick={() => chooseCategory(child)} aria-pressed={selected} style={{ marginInlineStart: `${Math.min(depth - 1, 3) * 4}px` }} className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${selected ? 'border-[#155EEF] bg-blue-100 text-blue-800' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700'}`}>{child.name}</button>;
                      })}</div> : null}
                    </article>;
                  })}
                </div>
              )}
              {formData.category ? <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-sm text-blue-800"><CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" /><span>Selected category: <strong>{formData.category}</strong></span></div> : <p className="text-xs text-slate-500">Choose a category to continue.</p>}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div><h2 className="text-lg font-bold text-slate-950">Basic product information</h2><p className="mt-1 text-sm text-slate-600">Give buyers a clear, accurate introduction to your product.</p></div>
              <label className="block"><span className="text-sm font-medium text-slate-800">Listing title <span className="text-orange-600">*</span></span><input aria-label="Listing title" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={formData.title} onChange={(e) => setFormData((prev: any) => ({ ...prev, title: e.target.value }))} placeholder="Enter a clear product title" /><span className="mt-1 block text-xs text-slate-500">Include the brand, model or key product details where relevant.</span></label>
              <label className="block"><span className="text-sm font-medium text-slate-800">Short description <span className="text-orange-600">*</span></span><textarea aria-label="Short description" className="mt-2 min-h-32 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={formData.description} onChange={(e) => setFormData((prev: any) => ({ ...prev, description: e.target.value }))} placeholder="Describe the product and its key benefits" /></label>
            </div>
          )}

          {step === 3 && (
            <div>
                {categoryFieldsLoading ? <p className="rounded-xl bg-blue-50 p-4 text-sm text-blue-800">Loading category fields...</p> : categoryFieldsError ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">Unable to load category fields: {categoryFieldsError}</p> : <ProductForm variant="marketplace" initial={formData} categories={categories} categoryFields={categoryFields} onValidate={(v) => setProductFormValid(v)} onChange={(data) => setFormData((prev: any) => ({ ...prev, ...data }))} />}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div><h2 className="text-lg font-bold text-slate-950">Product photos and video</h2><p className="mt-1 text-sm text-slate-600">Add clear images to help buyers understand your product. The first image is used as the primary photo.</p></div>
              <div className="mt-3">
                <ImageGalleryField variant="marketplace" files={uploadedImages} onFilesChange={(files) => {
                  setUploadedImages(files);
                  setUploadedCloudinaryImages((current) => current.filter((image) => files.some((file) => getProductFileKey(file) === image.fileKey)));
                  setFormData((prev: any) => ({ ...prev, images: files }));
                }} />
              </div>
              <div className="mt-3">
                <VideoUploadField variant="marketplace" file={productVideo} onChange={(file) => { setProductVideo(file); if (!file) setUploadedProductVideo(null); }} />
              </div>
              {imageUploadStatus && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{imageUploadStatus}</p>}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <div><h2 className="text-lg font-bold text-slate-950">Pricing and availability</h2><p className="mt-1 text-sm text-slate-600">Set your product price, available quantity and selling format.</p></div>
              <div className="grid gap-4 md:grid-cols-3">
                <label className="block"><span className="text-sm font-medium text-slate-800">Price <span className="text-orange-600">*</span></span><input aria-label="Price" inputMode="decimal" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={formData.price} onChange={(e) => setFormData((prev: any) => ({ ...prev, price: e.target.value }))} placeholder="₹0.00" /></label>
                <label className="block"><span className="text-sm font-medium text-slate-800">Quantity <span className="text-orange-600">*</span></span><input aria-label="Quantity" type="number" min="0" step="1" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={formData.quantity ?? ''} onChange={(e) => setFormData((prev: any) => ({ ...prev, quantity: e.target.value }))} placeholder="Available quantity" /></label>
                <label className="block"><span className="text-sm font-medium text-slate-800">Selling type</span><select aria-label="Selling type" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={formData.sellingType || 'DIRECT_BUY'} onChange={(e) => setFormData((prev: any) => ({ ...prev, sellingType: e.target.value }))}>
                  <option value="DIRECT_BUY">Direct Buy</option>
                  <option value="AUCTION">Auction</option>
                </select></label>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900"><CircleDollarSign aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" /><p>Use a clear price and keep your available quantity up to date. Auction details are managed in the existing auction setup flow.</p></div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div><h2 className="text-lg font-bold text-slate-950">Shipping preference</h2><p className="mt-1 text-sm text-slate-600">Choose the shipping option you currently support.</p></div>
              <label className="block max-w-xl"><span className="text-sm font-medium text-slate-800">Shipping option</span><select aria-label="Shipping option" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" value={formData.shipping || 'Express'} onChange={(e) => setFormData((prev: any) => ({ ...prev, shipping: e.target.value }))}>
                <option>Express</option>
                <option>Standard</option>
                <option>Pickup</option>
              </select></label>
              <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700"><Truck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" /><p>Additional dispatch, packaging and returns settings are not part of this product wizard step.</p></div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <div><h2 className="text-lg font-bold text-slate-950">Auction setup</h2><p className="mt-1 text-sm text-slate-600">This step is part of the existing nine-step listing flow.</p></div>
              <div className="flex items-start gap-3 rounded-xl border border-orange-100 bg-orange-50 p-4 text-sm text-orange-900"><Gavel aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" /><p>For auction products, BIDZO opens the existing auction wizard after this product is created. Auction rules and bidding options remain managed in that flow.</p></div>
            </div>
          )}

          {step === 8 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-4"><h2 className="text-lg font-bold text-slate-950">Review your listing</h2><p className="mt-1 text-sm text-slate-600">Check the details before publishing your product.</p></div>
              {uploadedImages.length > 0 && (
                <div className="mt-3">
                  <div className="h-48 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 sm:h-64">
                    <LocalFilePreview file={uploadedImages[0]} alt="Primary product preview" className="h-full w-full object-contain" />
                  </div>
                  <div className="mt-2 flex max-w-full gap-2 overflow-x-auto pb-1">
                    {uploadedImages.map((image, index) => {
                      return <LocalFilePreview key={`${image.name}-${image.lastModified}`} file={image} alt={`Product preview ${index + 1}`} className={`h-14 w-14 shrink-0 rounded-lg border object-cover ${index === 0 ? 'border-orange-400' : 'border-slate-200'}`} />;
                    })}
                  </div>
                </div>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Product name</p><p className="mt-1 font-semibold text-slate-950">{formData.title || 'Not provided'}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Category</p><p className="mt-1 font-semibold text-slate-950">{formData.category || 'Not selected'}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Selling type</p><p className="mt-1 font-semibold text-slate-950">{formData.sellingType === 'AUCTION' ? 'Auction' : 'Direct Buy'}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Price</p><p className="mt-1 font-semibold text-slate-950">{formData.price ? `₹${formData.price}` : 'Not provided'}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Quantity</p><p className="mt-1 font-semibold text-slate-950">{formData.quantity || 'Not provided'}</p></div>
                <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2"><p className="text-xs text-slate-500">Description</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{formData.description || 'Not provided'}</p></div>
              </div>
              {submitError && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{submitError}</p>}
              {imageUploadStatus && <p role="status" className="mt-3 text-sm text-blue-700">{imageUploadStatus}</p>}
            </div>
          )}

          {step === 9 && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-slate-700">
              <CheckCircle2 aria-hidden="true" className="h-10 w-10 text-emerald-600" />
              <p className="mt-3 text-lg font-semibold text-slate-950">Product published</p>
              <p className="mt-2">Your listing is ready for buyers. You can manage the product or continue to auction setup.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link to="/vendor/products" className="inline-flex min-h-11 items-center rounded-xl bg-[#155EEF] px-4 text-sm font-semibold text-white">Manage products</Link>
                <Link to="/vendor/create-auction-wizard" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700">Create auction</Link>
              </div>
            </div>
          )}
        </Wizard>
      </div>
      </SectionShell>
    </>
  );
}

export function VendorEditProductWizardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<{ id: number; title: string; category?: string; price?: number | string; description?: string } | null>(null);
  const [productError, setProductError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [categoryFields, setCategoryFields] = useState<CategoryFieldDefinition[]>([]);
  const [categoryFieldsLoading, setCategoryFieldsLoading] = useState(false);
  const [categoryFieldsError, setCategoryFieldsError] = useState<string | null>(null);
  const [productFormValidEdit, setProductFormValidEdit] = useState(false);
  const [existingSpecifications, setExistingSpecifications] = useState<Array<{ name: string; value: string }>>([]);
  const [existingImages, setExistingImages] = useState<GalleryImage[]>([]);
  const [uploadedImages, setUploadedImages] = useState<File[]>([]);
  const [productVideo, setProductVideo] = useState<File | null>(null);
  const [existingVideoUrl, setExistingVideoUrl] = useState<string | null>(null);
  const [existingVideoPublicId, setExistingVideoPublicId] = useState<string | null>(null);
  const [uploadedProductVideo, setUploadedProductVideo] = useState<{ secureUrl: string; publicId: string } | null>(null);
  const [uploadedCloudinaryImages, setUploadedCloudinaryImages] = useState<UploadedProductImage[]>([]);
  const [imageUploadStatus, setImageUploadStatus] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [kycRestrictionOpen, setKycRestrictionOpen] = useState(false);

  const steps = ['Edit Info', 'Category fields', 'Images', 'Pricing', 'Shipping', 'Preview', 'Publish'];
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<any>({ title: '', category: '', categoryId: null, price: '', quantity: '', sku: '', fields: {}, description: '', sellingType: 'DIRECT_BUY', status: 'ACTIVE' });
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');
  const existingSpecificationFieldsRef = useRef<Record<string, string>>({});
  const specificationFieldsInitializedRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([getCategories(), getVendorProducts(), getProductById(Number(id)), getProductImages(Number(id)).catch(() => [])]).then(([items, vendorProducts, productDetails, images]) => {
      if (!active) return;
      setCategories(items);
      const current = vendorProducts.find((item) => item.id === Number(id));
      if (!current) throw new Error('Product not found.');
      const categoryId = productDetails.categoryId ?? current.categoryId ?? null;
      const categoryName = productDetails.categoryName || items.find((item) => String(item.id) === String(categoryId))?.name || '';
      const normalizedProduct = { id: current.id, title: current.name || productDetails.title, category: categoryName, price: current.price ?? productDetails.price, description: current.description ?? productDetails.description ?? '' };
      setProduct(normalizedProduct);
      setExistingSpecifications(normalizeProductSpecifications(productDetails.specifications, current.fields || current.specifications));
      setExistingVideoUrl(productDetails.videoUrl || current.videoUrl || null);
      setExistingVideoPublicId(productDetails.videoPublicId || current.videoPublicId || null);
      setExistingImages(images.map((image) => ({ id: image.id, url: image.url, altText: image.altText })));
      setFormData((previous: any) => ({
        ...previous,
        title: current?.name || productDetails.title || previous.title,
        description: current?.description ?? productDetails.description ?? previous.description,
        price: current?.price == null && productDetails.price == null ? previous.price : String(current?.price ?? productDetails.price),
        quantity: current?.quantity == null && current?.stock == null && productDetails.availableQuantity == null ? previous.quantity : String(current.quantity ?? current.stock ?? productDetails.availableQuantity),
        sku: current?.sku == null ? previous.sku : String(current.sku),
        sellingType: productDetails.sellingType ?? current?.sellingType ?? previous.sellingType,
        status: current?.status == null ? previous.status : String(current.status),
        category: categoryName || previous.category,
        categoryId,
      }));
    }).catch((reason) => { if (active) { setCategories([]); setProductError(reason instanceof Error ? reason.message : 'Unable to load product.'); } });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    setAutosaveStatus('Autosaving...');
    const t = setTimeout(() => setAutosaveStatus('Saved'), 700);
    return () => clearTimeout(t);
  }, [formData]);

  useEffect(() => {
    const categoryId = formData.categoryId;
    if (categoryId === null || categoryId === undefined || categoryId === '') {
      setCategoryFields([]);
      return;
    }
    let active = true;
    setCategoryFieldsLoading(true);
    setCategoryFieldsError(null);
    getCategoryFields(categoryId).then((fields) => { if (active) setCategoryFields(fields); }).catch((error: unknown) => {
      if (active) {
        setCategoryFields([]);
        setCategoryFieldsError(error instanceof Error ? error.message : 'Unable to load category fields.');
      }
    }).finally(() => { if (active) setCategoryFieldsLoading(false); });
    return () => { active = false; };
  }, [formData.categoryId]);

  useEffect(() => {
    if (!categoryFields.length || specificationFieldsInitializedRef.current) return;
    const values = mapSpecificationsToFields(existingSpecifications, categoryFields);
    existingSpecificationFieldsRef.current = values;
    specificationFieldsInitializedRef.current = true;
    setFormData((previous: any) => ({
      ...previous,
      fields: {
        ...values,
        ...Object.fromEntries(Object.entries(previous.fields || {}).filter(([, value]) => normalizeSpecificationValue(value) !== '')),
      },
    }));
  }, [categoryFields, existingSpecifications]);

  if (!product) return <SectionShell title="Edit product" subtitle="Product unavailable">{productError ? <ErrorState title="Unable to load product" description={productError} /> : <SkeletonCard />}</SectionShell>;

  const handleEditNext = async () => {
    if (step !== 6) {
      setStep(Math.min(steps.length, step + 1));
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      let videoUrl = existingVideoUrl;
      let videoPublicId = existingVideoPublicId;
      if (productVideo) {
        setAutosaveStatus('Uploading video...');
        const uploadedVideo = uploadedProductVideo || await uploadVideoFile(productVideo);
        setUploadedProductVideo(uploadedVideo);
        videoUrl = uploadedVideo.secureUrl;
        videoPublicId = uploadedVideo.publicId;
      } else if (!existingVideoUrl) {
        videoUrl = null;
        videoPublicId = null;
      }
      const uploadedImagesResult = await uploadProductFiles(
        uploadedImages,
        uploadedCloudinaryImages,
        setImageUploadStatus,
        setUploadedCloudinaryImages,
      );
      const specificationUpdate = buildEditedSpecificationFields(
        formData.fields && typeof formData.fields === 'object' ? formData.fields : {},
        existingSpecificationFieldsRef.current,
        categoryFields,
      );
      const updatePayload: Parameters<typeof updateVendorProduct>[1] = {
        name: String(formData.title || '').trim(),
        description: String(formData.description || '').trim(),
        price: formData.price,
        quantity: Number(formData.quantity),
        sku: String(formData.sku || '').trim(),
        status: String(formData.status || 'ACTIVE').toUpperCase(),
        sellingType: String(formData.sellingType || 'DIRECT_BUY').toUpperCase(),
        categoryId: formData.categoryId === null || formData.categoryId === undefined || formData.categoryId === '' ? null : Number(formData.categoryId),
        videoUrl,
        videoPublicId,
      };
      if (specificationUpdate.changed) updatePayload.fields = specificationUpdate.fields;
      await updateVendorProduct(Number(id) || product.id, updatePayload);
      for (const [index, image] of uploadedImagesResult.entries()) {
        await createProductImage(Number(id) || product.id, {
          url: image.secureUrl,
          altText: `${String(formData.title || 'Product').trim() || 'Product'} Image ${index + 1}`,
        });
      }
      if (uploadedImagesResult.length > 0) setImageUploadStatus('Images uploaded successfully');
      showToast('Product updated', 'Your product changes were saved successfully.', 'success');
      navigate('/vendor/inventory', { replace: true, state: { inventoryUpdated: true } });
    } catch (error) {
      if (isVendorKycPublishRestrictionError(error)) {
        showToast('KYC Approval Required', 'Your KYC is not approved yet. Please complete your KYC and wait for approval before publishing.', 'warning');
        setKycRestrictionOpen(true);
        setSubmitError('KYC approval required to publish.');
        return;
      }
      setSubmitError(error instanceof Error ? error.message : 'Unable to update product');
    } finally {
      setSubmitting(false);
    }
  };

  // compute canContinue for edit wizard
  let canContinueEdit = true;
  if (step === 1) {
    canContinueEdit = !!(formData.title && formData.title.toString().trim().length > 0);
  } else if (step === 2) {
    canContinueEdit = productFormValidEdit;
  } else if (step === 3) {
    canContinueEdit = existingImages.length > 0 || uploadedImages.length > 0;
  } else if (step === 4) {
    canContinueEdit = !!(formData.price && formData.price.toString().trim().length > 0);
  }

  return (
    <>
      <KycApprovalRequiredModal
        open={kycRestrictionOpen}
        itemLabel="product"
        onComplete={() => {
          setKycRestrictionOpen(false);
          navigate('/kyc');
        }}
        onClose={() => setKycRestrictionOpen(false)}
      />
      <SectionShell title="Edit product" subtitle={`Edit: ${product.title}`}>
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
        {step === steps.length && <KycPublishWarning onComplete={() => navigate('/kyc')} />}
        <Wizard
          steps={steps}
          step={step}
          canContinue={canContinueEdit}
          onPrev={() => setStep(Math.max(1, step - 1))}
          onNext={handleEditNext}
          onSaveDraft={() => alert('Draft saved (UI only)')}
          onPreview={() => alert('Preview (UI only)')}
          autosaveStatus={submitting ? 'Saving...' : autosaveStatus}
        >
          {step === 1 && (
            <div className="space-y-4">
              <input className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white" value={formData.title} onChange={(e) => setFormData((prev: any) => ({ ...prev, title: e.target.value }))} />
              <textarea className="min-h-24 w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white" value={formData.description} onChange={(e) => setFormData((prev: any) => ({ ...prev, description: e.target.value }))} />
            </div>
          )}

          {step === 2 && (categoryFieldsLoading ? <p className="text-sm text-slate-400">Loading category fields...</p> : categoryFieldsError ? <p className="text-sm text-rose-300">Unable to load category fields.</p> : <ProductForm initial={formData} categories={categories} categoryFields={categoryFields} onValidate={(v) => setProductFormValidEdit(v)} onChange={(data) => setFormData((prev: any) => ({ ...prev, ...data }))} />)}

          {step === 3 && (
            <div>
              <p className="text-sm text-slate-400">Manage product images and media. Existing images remain unless you remove them.</p>
              <div className="mt-3">
                <ImageGalleryField
                  existingImages={existingImages}
                  files={uploadedImages}
                  onFilesChange={(files) => {
                    setUploadedImages(files);
                    setUploadedCloudinaryImages((current) => current.filter((image) => files.some((file) => getProductFileKey(file) === image.fileKey)));
                  }}
                  onRemoveExisting={async (image) => {
                    if (image.id == null || !window.confirm('Remove this image?')) return;
                    try {
                      await deleteProductImage(product.id, image.id);
                      setExistingImages((current) => current.filter((item) => item.id !== image.id));
                    } catch (error) {
                      setSubmitError(error instanceof Error ? error.message : 'Unable to remove image');
                    }
                  }}
                  onPrimaryChange={async (image) => {
                    if (image.id == null) return;
                    try {
                      await setProductPrimaryImage(product.id, image.id);
                    } catch (error) {
                      setSubmitError(error instanceof Error ? error.message : 'Unable to set primary image');
                    }
                  }}
                />
              </div>
              <div className="mt-3">
                <VideoUploadField file={productVideo} existingUrl={existingVideoUrl} onChange={(file) => {
                  setProductVideo(file);
                  if (!file) {
                    setExistingVideoUrl(null);
                    setExistingVideoPublicId(null);
                    setUploadedProductVideo(null);
                  }
                }} />
              </div>
              {imageUploadStatus && <p className="mt-3 text-sm text-blue-200">{imageUploadStatus}</p>}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <input className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white" value={formData.price} onChange={(e) => setFormData((prev: any) => ({ ...prev, price: e.target.value }))} placeholder="Price" />
              <input type="number" min="0" step="1" className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white" value={formData.quantity ?? ''} onChange={(e) => setFormData((prev: any) => ({ ...prev, quantity: e.target.value }))} placeholder="Quantity / Stock" />
              <select className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-sm text-white" value={formData.sellingType || 'DIRECT_BUY'} onChange={(e) => setFormData((prev: any) => ({ ...prev, sellingType: e.target.value }))}>
                <option value="DIRECT_BUY">Direct Buy</option>
                <option value="AUCTION">Auction</option>
              </select>
            </div>
          )}

          {step === 5 && <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">Shipping and returns configuration (UI only)</div>}

          {step === 6 && (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-slate-300">
              <p className="font-semibold text-white">Preview</p>
              <p className="mt-2">{formData.title}</p>
              <p className="mt-2">Category: {formData.category}</p>
              <p className="mt-2">Price: {formData.price}</p>
              {submitError && <p className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{submitError}</p>}
            </div>
          )}

          {step === 7 && (
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-6 text-sm text-slate-300">
              <p className="text-lg font-semibold text-white">Product updated</p>
              <p className="mt-2">Your changes were saved successfully.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link to="/vendor/products" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Manage products</Link>
              </div>
            </div>
          )}
        </Wizard>
      </div>
      </SectionShell>
    </>
  );
}

export function VendorCreateAuctionWizardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const typeParam = searchParams.get('type');
  const requestedProductId = Number(searchParams.get('productId') || 0);
  const isBikeAuction = typeParam === 'bike';

  const steps = ['Select Product', 'Auction Details', 'Media', 'Preview', 'Publish'];
  const draftStorageKey = `${vendorAuctionWizardDraftPrefix}.${isBikeAuction ? 'bike' : 'standard'}`;
  const [restoredDraft] = useState(() => readVendorAuctionWizardDraft(draftStorageKey));
  const [step, setStep] = useState(() => restoredDraft?.step ?? 1);
  const [data, setData] = useState<any>(() => restoredDraft?.data ?? {
    title: '',
    description: '',
    reserve: '',
    productPrice: '',
    categoryId: null,
    durationDays: isBikeAuction ? 5 : 3,
    bidIncrement: '',
    startAt: '',
    endAt: '',
    productId: null as number | null,
    vendorId: null as number | null,
  });
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');
  const [auctionFormValid, setAuctionFormValid] = useState(false);
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [productLoading, setProductLoading] = useState(true);
  const [productLoadError, setProductLoadError] = useState<string | null>(null);
  const [categoryLoadWarning, setCategoryLoadWarning] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(() => restoredDraft?.selectedProductId ?? null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [kycRestrictionOpen, setKycRestrictionOpen] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<File[]>([]);
  const [uploadedAuctionImages, setUploadedAuctionImages] = useState<UploadedAuctionImage[]>(() => restoredDraft?.uploadedAuctionImages ?? []);
  const [savedAuctionImages, setSavedAuctionImages] = useState<UploadedAuctionImage[]>(() => restoredDraft?.uploadedAuctionImages ?? []);
  const [auctionImageUploadStatus, setAuctionImageUploadStatus] = useState('');
  const [auctionImageUploadError, setAuctionImageUploadError] = useState<string | null>(null);
  const auctionImageUploadCache = useRef<Record<string, UploadedAuctionImage>>({});
  const auctionImageUploadPromises = useRef<Record<string, Promise<UploadedAuctionImage>>>({});
  const [auctionVideo, setAuctionVideo] = useState<File | null>(null);
  const [uploadedAuctionVideo, setUploadedAuctionVideo] = useState<{ secureUrl: string; publicId: string } | null>(() => restoredDraft?.uploadedAuctionVideo ?? null);
  const [draftError, setDraftError] = useState<string | null>(null);

  const applyProductToAuction = (product: { id: number; name: string; description?: string | null; price: number | string; categoryId?: number | null }) => {
    const productPrice = String(product.price ?? '').trim();
    setSelectedProductId(product.id);
    setData((prev: any) => ({
      ...prev,
      productId: product.id,
      title: product.name,
      description: product.description || prev.description || '',
      reserve: productPrice,
      productPrice,
      categoryId: product.categoryId ?? null,
    }));
  };

  const saveDraft = (showConfirmation = false) => {
    try {
      const draft: VendorAuctionWizardDraft = { step: Math.min(step, 4), data, selectedProductId, uploadedAuctionImages, uploadedAuctionVideo };
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draft));
      setAutosaveStatus('Saved on this device');
      setDraftError(null);
      if (showConfirmation) showToast('Auction draft saved', 'Your auction details can be resumed on this device.', 'success');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Unable to save this auction draft on your device.';
      setAutosaveStatus('Draft save unavailable');
      setDraftError(message);
      if (showConfirmation) showToast('Draft could not be saved', message, 'warning');
    }
  };

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {
      showToast('Draft cleanup unavailable', 'The auction was created, but the saved local draft could not be removed.', 'warning');
    }
  };

  const categoryNameById = new Map(categories.map((category) => [String(category.id), category.name]));
  const getProductCategoryName = (product: VendorProductApiResponse) => product.categoryId == null
    ? 'Uncategorized'
    : categoryNameById.get(String(product.categoryId)) || `Category ${product.categoryId}`;
  const bikeEligibleProducts = products.filter((product) => /bike|motorcycle|motorbike|scooter|two.?wheeler/i.test(`${product.name} ${getProductCategoryName(product)}`));
  const getAuctionProductImage = (product: VendorProductApiResponse) => {
    const image = getProductImage(product);
    return image === '/logo.png' ? image : resolveProductImageUrl(image);
  };
  const visibleProducts = (isBikeAuction ? bikeEligibleProducts : products).filter((product) => {
    const query = productSearch.trim().toLowerCase();
    const matchesSearch = !query || `${product.name} ${product.sku || ''} ${getProductCategoryName(product)}`.toLowerCase().includes(query);
    return matchesSearch && (categoryFilter === 'All' || String(product.categoryId ?? '') === categoryFilter);
  });
  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;

  useEffect(() => {
    let active = true;

    const loadVendorAuctionOptions = async () => {
      const [productsResult, profileResult, categoriesResult] = await Promise.allSettled([
        getVendorProducts(),
        getVendorProfile(),
        getCategories(),
      ]);
      if (!active) return;
      let availableProducts: VendorProductApiResponse[] = [];
      if (productsResult.status === 'rejected') {
        setProductLoadError(productsResult.reason instanceof Error ? productsResult.reason.message : 'Unable to load vendor products.');
        setProducts([]);
      } else {
        setProductLoadError(null);
        const productsWithImages = await Promise.all(productsResult.value.map(async (product) => {
          if (getProductImage(product) !== '/logo.png') return product;
          try {
            const images = await getProductImages(product.id);
            if (images.length === 0) return product;
            const primary = images.find((image) => image.isPrimary) || images[0];
            return {
              ...product,
              imageUrl: resolveProductImageUrl(primary.url),
              images: images.map((image) => ({
                id: image.id,
                url: resolveProductImageUrl(image.url),
                isPrimary: image.id === primary.id,
              })),
            };
          } catch {
            return product;
          }
        }));
        const auctionProducts = productsWithImages.filter((product) => String(product.sellingType || '').toUpperCase() === 'AUCTION');
        availableProducts = auctionProducts.length > 0 ? auctionProducts : productsWithImages;
        if (!active) return;
        setProducts(availableProducts);
      }
      if (categoriesResult.status === 'fulfilled') {
        setCategories(categoriesResult.value);
        setCategoryLoadWarning(null);
      } else {
        setCategoryLoadWarning(categoriesResult.reason instanceof Error ? categoriesResult.reason.message : 'Category names are unavailable.');
      }
      if (profileResult.status === 'rejected') {
        setProductLoadError((current) => current || (profileResult.reason instanceof Error ? profileResult.reason.message : 'Unable to load vendor profile.'));
        setProductLoading(false);
        return;
      }
      const categoriesById = new Map((categoriesResult.status === 'fulfilled' ? categoriesResult.value : []).map((category) => [String(category.id), category.name]));
      const allowedProducts = isBikeAuction
        ? availableProducts.filter((product) => /bike|motorcycle|motorbike|scooter|two.?wheeler/i.test(`${product.name} ${product.categoryId == null ? '' : categoriesById.get(String(product.categoryId)) || ''}`))
        : availableProducts;
      const restoredProduct = allowedProducts.find((product) => product.id === restoredDraft?.selectedProductId);
      const requestedProduct = allowedProducts.find((product) => product.id === requestedProductId);
      const firstProduct = restoredProduct || requestedProduct || allowedProducts[0];
      setData((previous: any) => ({ ...previous, vendorId: profileResult.value?.id ?? previous.vendorId }));
      if (restoredProduct) {
        setSelectedProductId(restoredProduct.id);
      } else if (firstProduct) {
        applyProductToAuction(firstProduct);
      } else {
        setSelectedProductId(null);
      }
      setProductLoading(false);
    };

    void loadVendorAuctionOptions();
    return () => {
      active = false;
    };
  }, [requestedProductId, isBikeAuction]);

  useEffect(() => {
    if (step >= steps.length) return undefined;
    setAutosaveStatus('Saving draft...');
    const t = setTimeout(() => saveDraft(), 700);
    return () => clearTimeout(t);
  }, [data, step, selectedProductId, uploadedAuctionImages, uploadedAuctionVideo]);

  const formatLocalDateTime = (value: string) => {
    if (!value) return '';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '';
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}`;
  };

  const uploadAuctionImages = async (files: File[]) => {
    const fileKeys = new Set(files.map(getProductFileKey));
    Object.keys(auctionImageUploadCache.current).forEach((key) => {
      if (!fileKeys.has(key)) delete auctionImageUploadCache.current[key];
    });
    Object.keys(auctionImageUploadPromises.current).forEach((key) => {
      if (!fileKeys.has(key)) delete auctionImageUploadPromises.current[key];
    });

    if (files.length === 0) {
      setUploadedAuctionImages(savedAuctionImages);
      setAuctionImageUploadStatus('');
      return;
    }

    setAuctionImageUploadError(null);
    setAuctionImageUploadStatus(`Uploading images 0/${files.length}...`);
    try {
      const uploaded = await Promise.all(files.map(async (file, index) => {
        const fileKey = getProductFileKey(file);
        const cached = auctionImageUploadCache.current[fileKey];
        if (cached) return cached;

        const pending = auctionImageUploadPromises.current[fileKey] || uploadToCloudinaryAsset(file).then((result) => {
          const image = { fileKey, secureUrl: result.secureUrl, publicId: result.publicId };
          auctionImageUploadCache.current[fileKey] = image;
          delete auctionImageUploadPromises.current[fileKey];
          return image;
        });
        auctionImageUploadPromises.current[fileKey] = pending;
        const image = await pending;
        setAuctionImageUploadStatus(`Uploading images ${index + 1}/${files.length}...`);
        return image;
      }));
      setUploadedAuctionImages([...savedAuctionImages, ...uploaded]);
      setAuctionImageUploadStatus('Images uploaded successfully');
    } catch (error) {
      setAuctionImageUploadError(error instanceof Error ? error.message : 'Unable to upload auction images.');
      setAuctionImageUploadStatus('');
    }
  };

  const handlePublish = async () => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      setSubmitSuccess(null);

      const productId = Number(selectedProductId ?? data.productId ?? 0);
      const vendorId = Number(data.vendorId ?? 0);
      const parsedPrice = Number(String(data.reserve || '').replace(/[^\d.]/g, ''));
      const startAt = formatLocalDateTime(data.startAt || new Date().toISOString());
      const endAt = formatLocalDateTime(data.endAt || new Date(Date.now() + 10 * 60 * 1000).toISOString());

      if (!productId) {
        throw new Error('Please select a vendor product for this auction.');
      }
      if (!vendorId) {
        throw new Error('Unable to resolve the authenticated vendor profile.');
      }
      if (!startAt || !endAt) {
        throw new Error('Both start and end times are required.');
      }

      const existingAuctions = await getVendorAuctions();
      if (existingAuctions.some((auction) => Number(auction.productId) === productId)) {
        throw new Error('This product already has an auction.');
      }

      const payload = {
        title: String(data.title || '').trim(),
        description: String(data.description || '').trim(),
        startAt,
        endAt,
        startingPrice: Number.isFinite(parsedPrice) ? parsedPrice : 0,
        productId,
        vendorId,
      };

      if (uploadedAuctionImages.length === 0 || uploadedAuctionImages.length !== savedAuctionImages.length + uploadedImages.length) {
        throw new Error('Add at least one auction image before publishing.');
      }

      let videoResult = uploadedAuctionVideo;
      if (auctionVideo && !videoResult) {
        setAutosaveStatus('Uploading video...');
        videoResult = await uploadVideoFile(auctionVideo);
        setUploadedAuctionVideo(videoResult);
      }

      const createdAuction = await createAuction({
        ...payload,
        images: uploadedAuctionImages.map((image) => ({ url: image.secureUrl, publicId: image.publicId })),
        videoUrl: videoResult?.secureUrl || null,
        videoPublicId: videoResult?.publicId || null,
      });
      setSubmitSuccess(`Auction created successfully: ${createdAuction.title} (${createdAuction.status || 'LIVE'})`);
      clearDraft();
      navigate(`/auctions/${createdAuction.id}`, { replace: true });
    } catch (error) {
      if (isVendorKycPublishRestrictionError(error)) {
        showToast('KYC Approval Required', 'Your KYC is not approved yet. Please complete your KYC and wait for approval before publishing.', 'warning');
        setKycRestrictionOpen(true);
        setSubmitError('KYC approval required to publish.');
        return;
      }
      setSubmitError(error instanceof Error ? error.message : 'Unable to create auction');
    } finally {
      setIsSubmitting(false);
    }
  };

  let canContinueAuction = true;
  if (step === 1) {
    canContinueAuction = !!(selectedProductId || data.productId);
  } else if (step === 2) {
    canContinueAuction = auctionFormValid;
  } else if (step === 3) {
    canContinueAuction = uploadedAuctionImages.length > 0 && uploadedAuctionImages.length === savedAuctionImages.length + uploadedImages.length && !auctionImageUploadError;
  } else if (step === 4) {
    canContinueAuction = auctionFormValid && uploadedAuctionImages.length > 0;
  }

  return (
    <>
      <KycApprovalRequiredModal
        open={kycRestrictionOpen}
        itemLabel="auction"
        onComplete={() => {
          setKycRestrictionOpen(false);
          navigate('/kyc');
        }}
        onClose={() => setKycRestrictionOpen(false)}
      />
      <SectionShell
        title="Vendor workspace"
        subtitle="Create Your Auction"
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/vendor' }, { label: 'Create Auction' }]}
      >
        <div className="rounded-[24px] border border-slate-200 bg-[#F4F7FC] p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-slate-600">Set up your auction, configure bidding and reach potential buyers.</p>
              {isBikeAuction && <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-800"><Bike className="h-3.5 w-3.5" /> Bike auction</span>}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-right shadow-sm">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Draft status</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-800">{autosaveStatus}</p>
            </div>
          </div>
          {draftError && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">Draft saving failed: {draftError}</p>}
          {restoredDraft && <p className="mb-4 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-800">Your saved auction draft was restored from this device.</p>}
          {categoryLoadWarning && <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Category names could not be loaded: {categoryLoadWarning}</p>}
          {step === steps.length && <KycPublishWarning onComplete={() => navigate('/kyc')} />}
          <Wizard
            steps={steps}
            step={step}
            canContinue={canContinueAuction && !isSubmitting}
            variant="marketplace"
            showFinalAction
            nextLabel={step === steps.length ? (isSubmitting ? 'Publishing...' : 'Publish auction') : 'Continue'}
            onPrev={() => setStep(Math.max(1, step - 1))}
            onNext={() => {
              if (step === steps.length) {
                void handlePublish();
                return;
              }
              setStep(Math.min(steps.length, step + 1));
            }}
            onSaveDraft={() => saveDraft(true)}
            onPreview={() => {
              saveDraft();
              setStep(4);
            }}
            autosaveStatus={isSubmitting ? 'Submitting...' : autosaveStatus}
          >
            {step === 1 && (
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#155EEF]"><ShoppingBag className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-lg font-bold text-[#101B45]">Select a product</h2>
                    <p className="mt-1 text-sm text-slate-600">Choose an eligible product from your inventory to list in this auction.</p>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
                  <label className="relative block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Search products by name or SKU" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-[#155EEF] focus:ring-2 focus:ring-blue-100" />
                  </label>
                  <label className="relative block">
                    <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="min-h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-[#155EEF] focus:ring-2 focus:ring-blue-100">
                      <option value="All">All categories</option>
                      {Array.from(new Set((isBikeAuction ? bikeEligibleProducts : products).map((product) => product.categoryId).filter((id): id is number => id != null))).map((categoryId) => (
                        <option key={categoryId} value={String(categoryId)}>{categoryNameById.get(String(categoryId)) || `Category ${categoryId}`}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {categories.some((category) => category.featured) && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Popular categories</p>
                    <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
                      <button type="button" onClick={() => setCategoryFilter('All')} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${categoryFilter === 'All' ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600'}`}>All</button>
                      {categories.filter((category) => category.featured && (isBikeAuction ? bikeEligibleProducts : products).some((product) => String(product.categoryId) === String(category.id))).slice(0, 5).map((category) => (
                        <button key={category.id} type="button" onClick={() => setCategoryFilter(String(category.id))} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${categoryFilter === String(category.id) ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600'}`}>{category.name}</button>
                      ))}
                    </div>
                  </div>
                )}
                {productLoading ? (
                  <div role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Loading your products...</div>
                ) : productLoadError ? (
                  <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Unable to load auction products: {productLoadError}</p>
                ) : products.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
                    <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-3 font-semibold text-slate-900">No products available</p>
                    <p className="mt-1 text-sm text-slate-600">Add a product to your vendor inventory before creating an auction.</p>
                    <Link to="/vendor/products" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#155EEF] px-4 text-sm font-semibold text-white">Manage products</Link>
                  </div>
                ) : isBikeAuction && bikeEligibleProducts.length === 0 ? (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5 text-sm text-orange-900">No bike or motorcycle products were found in your auction-eligible inventory.</div>
                ) : visibleProducts.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">No products match these filters. Try another search or category.</div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleProducts.map((product) => {
                      const selected = selectedProductId === product.id;
                      const stock = product.availableQuantity ?? product.stockQuantity ?? product.stock ?? product.quantity;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => applyProductToAuction(product)}
                          aria-pressed={selected}
                          className={`group relative min-w-0 overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${selected ? 'border-[#155EEF] ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-200'}`}
                        >
                          <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
                            <AuctionProductImage product={product} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                            <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold ${product.sellingType === 'AUCTION' ? 'bg-blue-50 text-blue-800' : 'bg-white/95 text-slate-700'}`}>{product.sellingType === 'AUCTION' ? 'Auction eligible' : 'Direct Buy'}</span>
                            {selected && <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#155EEF] px-2.5 py-1 text-[11px] font-semibold text-white"><CheckCircle2 className="h-3.5 w-3.5" /> Selected</span>}
                          </div>
                          <div className="p-4">
                            <div className="flex items-start gap-3">
                              <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${/bike|motorcycle|motorbike|scooter/i.test(`${product.name} ${getProductCategoryName(product)}`) ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-[#155EEF]'}`}>
                                {/bike|motorcycle|motorbike|scooter/i.test(`${product.name} ${getProductCategoryName(product)}`) ? <Bike className="h-4 w-4" /> : <Gavel className="h-4 w-4" />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <h3 className="truncate text-sm font-bold text-[#101B45]">{product.name}</h3>
                                <p className="mt-1 truncate text-xs text-slate-500">{getProductCategoryName(product)}{product.sku ? ` · SKU ${product.sku}` : ''}</p>
                              </div>
                            </div>
                            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                              <span className="font-bold text-slate-900">{formatCurrency(product.price)}</span>
                              <span className="text-xs text-slate-500">{stock == null ? 'Stock not listed' : `${stock} in stock`}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-4 xl:grid-cols-[minmax(220px,0.7fr)_minmax(0,1.6fr)]">
                {selectedProduct && (
                  <aside className="h-fit overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <AuctionProductImage product={selectedProduct} className="aspect-[16/10] w-full bg-slate-100 object-cover" />
                    <div className="p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Selected product</p>
                      <h2 className="mt-1 font-bold text-[#101B45]">{selectedProduct.name}</h2>
                      <p className="mt-1 text-sm text-slate-600">{getProductCategoryName(selectedProduct)}</p>
                      <p className="mt-3 text-lg font-bold text-slate-900">{formatCurrency(selectedProduct.price)}</p>
                      {selectedProduct.sku && <p className="mt-1 text-xs text-slate-500">SKU {selectedProduct.sku}</p>}
                    </div>
                  </aside>
                )}
                <AuctionForm variant="marketplace" initial={{ ...data, categoryId: selectedProduct ? getProductCategoryName(selectedProduct) : data.categoryId }} onValidate={(valid) => setAuctionFormValid(valid)} onChange={(formData) => setData((previous: any) => ({ ...previous, ...formData }))} />
              </div>
            )}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#155EEF]"><PackageCheck className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-lg font-bold text-[#101B45]">Add auction media</h2>
                    <p className="mt-1 text-sm text-slate-600">Upload at least one clear product image. A video is optional.</p>
                  </div>
                </div>
                <ImageGalleryField
                  variant="marketplace"
                  existingImages={savedAuctionImages.map((image) => ({ id: image.publicId, url: image.secureUrl, altText: 'Auction product image' }))}
                  onRemoveExisting={(image) => {
                    const remaining = savedAuctionImages.filter((saved) => saved.publicId !== image.id);
                    setSavedAuctionImages(remaining);
                    setUploadedAuctionImages((current) => current.filter((uploaded) => uploaded.publicId !== image.id));
                  }}
                  files={uploadedImages}
                  onFilesChange={(files) => {
                    setUploadedImages(files);
                    void uploadAuctionImages(files);
                  }}
                  label="Auction images"
                  disabled={isSubmitting}
                />
                {auctionImageUploadStatus && <p role="status" className="text-sm text-blue-800">{auctionImageUploadStatus}</p>}
                {auctionImageUploadError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{auctionImageUploadError}</p>}
                <VideoUploadField
                  variant="marketplace"
                  file={auctionVideo}
                  existingUrl={uploadedAuctionVideo?.secureUrl}
                  onChange={(file) => {
                    setAuctionVideo(file);
                    setUploadedAuctionVideo(null);
                  }}
                  label="Auction video (optional)"
                  disabled={isSubmitting}
                />
              </div>
            )}
            {step === 4 && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><CalendarDays className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-lg font-bold text-[#101B45]">Review your auction</h2>
                    <p className="mt-1 text-sm text-slate-600">Check the product, bidding settings and schedule before publishing.</p>
                  </div>
                </div>
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.55fr)]">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {selectedProduct && <AuctionProductImage product={selectedProduct} className="aspect-[4/3] w-full rounded-xl bg-slate-100 object-cover sm:w-40" />}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Auction listing</p>
                        <h3 className="mt-1 text-lg font-bold text-[#101B45]">{data.title || 'Untitled auction'}</h3>
                        {selectedProduct && <p className="mt-1 text-sm text-slate-600">{selectedProduct.name} · {getProductCategoryName(selectedProduct)}</p>}
                        <p className="mt-3 text-sm leading-6 text-slate-600">{data.description || 'No description provided.'}</p>
                      </div>
                    </div>
                    {uploadedAuctionImages.length > 0 && <div className="mt-4 flex max-w-full gap-2 overflow-x-auto border-t border-slate-100 pt-4">{uploadedAuctionImages.map((image, index) => <img key={image.publicId} src={image.secureUrl} alt={`Auction image ${index + 1}`} className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover" />)}</div>}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <h3 className="font-bold text-[#101B45]">Auction settings</h3>
                    <dl className="mt-3 space-y-3 text-sm">
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Starting price</dt><dd className="font-semibold text-slate-900">{formatCurrency(String(data.reserve || '').replace(/[^\d.]/g, '') || '0')}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Duration</dt><dd className="font-semibold text-slate-900">{data.durationDays} days</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Bid increment</dt><dd className="font-semibold text-slate-900">{data.bidIncrement || 'Not set'}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">Start</dt><dd className="text-right font-medium text-slate-800">{data.startAt || 'Not set'}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-slate-500">End</dt><dd className="text-right font-medium text-slate-800">{data.endAt || 'Not set'}</dd></div>
                    </dl>
                  </div>
                </div>
              </div>
            )}
            {step === 5 && submitSuccess && (
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-6 text-sm text-slate-300">
                <p className="text-lg font-semibold text-white">Auction published</p>
                <p className="mt-2">{submitSuccess}</p>
                <Link to="/vendor/auction-analytics" className="mt-4 inline-flex rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Manage auctions</Link>
              </div>
            )}
            {step === 5 && submitError && !submitSuccess && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{submitError}</p>}
          </Wizard>
        </div>
      </SectionShell>
    </>
  );
}
