import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, CheckCircle2, Clock3, Package, Pencil, Radio, Save, ShoppingBag, Video } from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import { Card } from '../components/common/Card';
import { PrimaryButton, SecondaryButton } from '../components/common/Buttons';
import VendorSidebar from '../components/layout/VendorSidebar';
import { EmptyState, ErrorState, SkeletonCard } from '../components/loading/LoadingComponents';
import {
  addLiveSellingSessionProduct,
  cancelLiveSellingSession,
  createLiveSellingSession,
  endLiveSellingSession,
  getLiveSellingSessionProducts,
  getVendorLiveSellingSessions,
  getVendorProductVariants,
  removeLiveSellingSessionProduct,
  scheduleLiveSellingSession,
  startLiveSellingSession,
  updateLiveSellingSessionProduct,
  updateLiveSellingSession,
} from '../api/liveSellingApi';
import { getProductImage, getVendorProducts, type VendorProductApiResponse } from '../api/vendorProductApi';
import type {
  LiveSellingSession,
  LiveSellingSessionProduct,
  SelectedLiveSellingVariant,
  VendorLiveSellingProductVariant,
} from '../types/liveSelling';
import { formatLiveSellingCurrency, getLiveSellingDiscount, validateLiveSellingPrice } from '../utils/liveSelling';
import { StatusBadge } from './VendorLiveSellingPage';
import { VendorLiveSellingProductSelector } from '../components/live/VendorLiveSellingProductSelector';

function localDateTimeInput(value?: string | null): string {
  if (!value) return '';
  if (!value.endsWith('Z') && !/[+-]\d\d:\d\d$/.test(value)) return value.slice(0, 16);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function backendLocalDateTime(value: string): string {
  return value.length === 16 ? `${value}:00` : value;
}

function PageFrame({ children, title = 'Live Selling' }: { children: ReactNode; title?: string }) {
  return (
    <SectionShell
      title="Vendor workspace"
      subtitle={title}
      breadcrumbs={[{ label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Live Selling', to: '/vendor/live-selling' }, { label: title }]}
    >
      <div className="grid min-w-0 gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <VendorSidebar />
        <div className="min-w-0 space-y-5">{children}</div>
      </div>
    </SectionShell>
  );
}

export function VendorLiveSellingFormPage() {
  const { sessionId: sessionIdParam } = useParams();
  const navigate = useNavigate();
  const editingId = sessionIdParam ? Number(sessionIdParam) : null;
  const isEditing = editingId !== null;
  const validEditId = !isEditing || (Number.isSafeInteger(editingId) && editingId > 0);
  const [session, setSession] = useState<LiveSellingSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(isEditing);
  const [selectedVariants, setSelectedVariants] = useState<SelectedLiveSellingVariant[]>([]);
  const [existingVariantIds, setExistingVariantIds] = useState<number[]>([]);
  const [existingProductsError, setExistingProductsError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledStartAt, setScheduledStartAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(1);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; scheduledStartAt?: string; products?: string }>({});
  const submissionLock = useRef(false);

  useEffect(() => {
    if (!isEditing || !validEditId || editingId === null) return;
    let active = true;
    setLoadingSession(true);
    getVendorLiveSellingSessions()
      .then(async (rows) => {
        if (!active) return;
        const found = rows.find((item) => item.id === editingId);
        if (!found) throw new Error('This session was not found in your vendor account.');
        setSession(found);
        setTitle(found.title);
        setDescription(found.description ?? '');
        try {
          const currentProducts = await getLiveSellingSessionProducts(editingId);
          if (active) setExistingVariantIds(currentProducts.map((item) => item.productVariantId));
        } catch (reason) {
          if (active) setExistingProductsError(reason instanceof Error ? reason.message : 'Unable to load existing session products.');
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this session.'); })
      .finally(() => { if (active) setLoadingSession(false); });
    return () => { active = false; };
  }, [editingId, isEditing, validEditId]);

  const canEdit = !session || !['LIVE', 'STARTING', 'ENDING', 'ENDED', 'CANCELLED'].includes(session.status);

  const createValidationErrors = () => {
    const nextErrors: { title?: string; scheduledStartAt?: string; products?: string } = {};
    if (!title.trim()) nextErrors.title = 'Session title is required.';
    else if (title.trim().length > 180) nextErrors.title = 'Session title must not exceed 180 characters.';
    if (scheduledStartAt) {
      const start = new Date(scheduledStartAt).getTime();
      if (!Number.isFinite(start) || start <= Date.now()) {
        nextErrors.scheduledStartAt = 'Choose a scheduled date and time in the future.';
      }
    }
    const invalidPrice = selectedVariants.find(({ variant, livePrice }) =>
      validateLiveSellingPrice(livePrice, variant.regularPrice) !== null);
    if (invalidPrice) {
      nextErrors.products = `${invalidPrice.variant.productName}: ${validateLiveSellingPrice(invalidPrice.livePrice, invalidPrice.variant.regularPrice)}`;
    }
    return nextErrors;
  };

  const continueCreateStep = () => {
    setError(null);
    const nextErrors = createValidationErrors();
    setFieldErrors(nextErrors);
    const invalidCurrentStep = activeStep === 1
      ? Boolean(nextErrors.title || nextErrors.scheduledStartAt)
      : activeStep === 2 && Boolean(nextErrors.products);
    if (!invalidCurrentStep) setActiveStep((current) => Math.min(4, current + 1));
  };

  if (!validEditId) return <Navigate to="/vendor/live-selling" replace />;
  if (isEditing && !loadingSession && !session) {
    return <PageFrame title="Edit session"><ErrorState title="Session unavailable" description={error ?? 'This session could not be loaded from your vendor account.'} /><Link to="/vendor/live-selling" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Back to sessions</Link></PageFrame>;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isEditing && activeStep !== 4) return;
    if (submissionLock.current) return;
    if (!isEditing) {
      const validationErrors = createValidationErrors();
      setFieldErrors(validationErrors);
      if (validationErrors.title || validationErrors.scheduledStartAt || validationErrors.products) {
        setActiveStep(validationErrors.title || validationErrors.scheduledStartAt ? 1 : 2);
        return;
      }
    }
    if (!title.trim()) {
      setError('Session title is required.');
      return;
    }
    if (title.trim().length > 180) {
      setError('Session title must not exceed 180 characters.');
      return;
    }
    if (!isEditing && scheduledStartAt) {
      const start = new Date(scheduledStartAt).getTime();
      if (!Number.isFinite(start) || start <= Date.now()) {
        setError('Choose a scheduled date and time in the future, or leave it blank to save a draft.');
        return;
      }
    }
    const invalidPrice = selectedVariants.find(({ variant, livePrice }) =>
      validateLiveSellingPrice(livePrice, variant.regularPrice) !== null);
    if (invalidPrice) {
      setError(`${invalidPrice.variant.productName}: ${validateLiveSellingPrice(invalidPrice.livePrice, invalidPrice.variant.regularPrice)}`);
      return;
    }
    if (isEditing && selectedVariants.length > 0 && existingProductsError) {
      setError(`Existing session products could not be verified: ${existingProductsError}`);
      return;
    }

    submissionLock.current = true;
    setSaving(true);
    setError(null);
    let savedSession: LiveSellingSession | null = null;
    try {
      if (isEditing && editingId !== null) {
        savedSession = await updateLiveSellingSession(editingId, { title: title.trim(), description: description.trim() || null });
      } else {
        savedSession = await createLiveSellingSession({
          title: title.trim(),
          description: description.trim() || null,
          scheduledStartAt: scheduledStartAt ? backendLocalDateTime(scheduledStartAt) : null,
        });
      }
      const failures: string[] = [];
      for (const [index, item] of selectedVariants.entries()) {
        try {
          await addLiveSellingSessionProduct(savedSession.id, {
            productId: item.variant.productId,
            productVariantId: item.variant.productVariantId,
            livePrice: Number(item.livePrice),
            displayOrder: existingVariantIds.length + index,
          });
        } catch (reason) {
          failures.push(`${item.variant.productName} (${item.variant.variantName || `variant #${item.variant.productVariantId}`}): ${reason instanceof Error ? reason.message : 'Unable to add this variant.'}`);
        }
      }
      navigate(`/vendor/live-selling/${savedSession.id}`, {
        replace: true,
        state: {
          ...(!isEditing ? { successNotice: 'Live Selling session created successfully.' } : {}),
          ...(failures.length > 0
            ? { productSetupNotice: `Session saved, but some selected variants were not added: ${failures.join('; ')}` }
            : {}),
        },
      });
    } catch (reason) {
      if (savedSession) {
        navigate(`/vendor/live-selling/${savedSession.id}`, {
          replace: true,
          state: {
            ...(!isEditing ? { successNotice: 'Live Selling session created successfully.' } : {}),
            productSetupNotice: `Session saved, but the selected variants could not be added: ${reason instanceof Error ? reason.message : 'Request failed.'}`,
          },
        });
      } else {
        setError(reason instanceof Error ? reason.message : 'Unable to save the Live Selling session.');
      }
    } finally {
      submissionLock.current = false;
      setSaving(false);
    }
  };

  if (loadingSession) {
    return <PageFrame title="Session details"><SkeletonCard /></PageFrame>;
  }

  if (!isEditing) {
    const steps = ['Session Details', 'Select Products', 'Live Selling Settings', 'Review & Create'];
    const selectedProductCount = new Set(selectedVariants.map(({ variant }) => variant.productId)).size;
    return (
      <PageFrame title="Create session">
        <div className="mx-auto w-full max-w-[1080px] space-y-4">
          <Link to="/vendor/live-selling" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to sessions
          </Link>
          <Card className="overflow-hidden p-0">
            <div className="border-b border-slate-100 px-4 py-5 sm:px-7">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">New broadcast</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-950">Create a Live Selling session</h1>
              <p className="mt-1 text-sm text-slate-500">Complete four short steps to prepare your live session.</p>
              <ol aria-label="Session creation progress" className="mt-5 flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible">
                {steps.map((label, index) => {
                  const stepNumber = index + 1;
                  const complete = stepNumber < activeStep;
                  const current = stepNumber === activeStep;
                  return (
                    <li key={label} aria-current={current ? 'step' : undefined} className="flex min-w-[9.5rem] flex-1 items-center gap-2">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${complete ? 'bg-blue-700 text-white' : current ? 'bg-blue-50 text-blue-800 ring-2 ring-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                        {complete ? <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> : stepNumber}
                      </span>
                      <span className={`text-xs font-semibold sm:text-sm ${current ? 'text-blue-800' : complete ? 'text-slate-800' : 'text-slate-500'}`}>{label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <form onSubmit={submit} className="px-4 py-5 sm:px-7">
              {error ? <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
              <div className="min-h-[18rem]">
                {activeStep === 1 ? (
                  <section aria-labelledby="step-details-heading">
                    <div className="mb-5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Step 1 of 4</p>
                      <h2 id="step-details-heading" className="mt-1 text-xl font-bold text-slate-950">Session details</h2>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block sm:col-span-2">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-800">Session title <span className="text-rose-600">*</span></span>
                        <input
                          required
                          maxLength={180}
                          value={title}
                          onChange={(event) => {
                            setTitle(event.target.value);
                            setFieldErrors((current) => ({ ...current, title: undefined }));
                          }}
                          aria-invalid={Boolean(fieldErrors.title)}
                          aria-describedby={fieldErrors.title ? 'session-title-error' : 'session-title-help'}
                          placeholder="e.g. Weekend home essentials live"
                          className={`min-h-11 w-full rounded-lg border bg-white px-3 text-sm text-slate-950 outline-none focus:ring-2 ${fieldErrors.title ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : 'border-slate-200 focus:border-blue-500 focus:ring-blue-100'}`}
                        />
                        {fieldErrors.title
                          ? <span id="session-title-error" className="mt-1 block text-xs text-rose-700">{fieldErrors.title}</span>
                          : <span id="session-title-help" className="mt-1 block text-xs text-slate-500">Maximum 180 characters.</span>}
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-800">Description <span className="font-normal text-slate-500">(optional)</span></span>
                        <textarea
                          value={description}
                          onChange={(event) => setDescription(event.target.value)}
                          rows={3}
                          placeholder="What can viewers expect from this live session?"
                          className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-semibold text-slate-800">Schedule date and time <span className="font-normal text-slate-500">(optional)</span></span>
                        <span className="relative block">
                          <CalendarClock aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="datetime-local"
                            value={scheduledStartAt}
                            onChange={(event) => {
                              setScheduledStartAt(event.target.value);
                              setFieldErrors((current) => ({ ...current, scheduledStartAt: undefined }));
                            }}
                            min={localDateTimeInput(new Date(Date.now() + 60_000).toISOString())}
                            aria-invalid={Boolean(fieldErrors.scheduledStartAt)}
                            aria-describedby={fieldErrors.scheduledStartAt ? 'schedule-error' : 'schedule-help'}
                            className={`min-h-11 w-full rounded-lg border bg-white pl-10 pr-3 text-sm text-slate-950 outline-none focus:ring-2 ${fieldErrors.scheduledStartAt ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : 'border-slate-200 focus:border-blue-500 focus:ring-blue-100'}`}
                          />
                        </span>
                        {fieldErrors.scheduledStartAt
                          ? <span id="schedule-error" className="mt-1 block text-xs text-rose-700">{fieldErrors.scheduledStartAt}</span>
                          : <span id="schedule-help" className="mt-1 block text-xs text-slate-500">Leave blank to create a draft; a chosen time must be in the future.</span>}
                      </label>
                      <div className="flex items-center rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-900 sm:mt-6">
                        Session status is assigned by the Live Selling API based on your schedule.
                      </div>
                    </div>
                  </section>
                ) : null}

                {activeStep === 2 ? (
                  <section aria-labelledby="step-products-heading">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Step 2 of 4</p>
                        <h2 id="step-products-heading" className="mt-1 text-xl font-bold text-slate-950">Select products</h2>
                        <p className="mt-1 text-sm text-slate-500">Choose published Direct Buy products and eligible variants.</p>
                      </div>
                      <span className="rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">
                        {selectedProductCount} product{selectedProductCount === 1 ? '' : 's'} · {selectedVariants.length} variant{selectedVariants.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {fieldErrors.products ? <p role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{fieldErrors.products}</p> : null}
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <VendorLiveSellingProductSelector
                        selected={selectedVariants}
                        onChange={(variants) => {
                          setSelectedVariants(variants);
                          setFieldErrors((current) => ({ ...current, products: undefined }));
                        }}
                        existingVariantIds={existingVariantIds}
                        disabled={!canEdit}
                        compact
                      />
                    </div>
                  </section>
                ) : null}

                {activeStep === 3 ? (
                  <section aria-labelledby="step-settings-heading">
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Step 3 of 4</p>
                    <h2 id="step-settings-heading" className="mt-1 text-xl font-bold text-slate-950">Live Selling settings</h2>
                    <p className="mt-1 text-sm text-slate-500">Current server policy is read-only; these values are applied automatically.</p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-sm font-semibold text-slate-900">Initial duration</p>
                        <p className="mt-1 text-lg font-bold text-blue-800">30 minutes</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-sm font-semibold text-slate-900">Extension duration</p>
                        <p className="mt-1 text-lg font-bold text-blue-800">15 minutes</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-sm font-semibold text-slate-900">Maximum extensions</p>
                        <p className="mt-1 text-lg font-bold text-blue-800">2 · maximum total 60 minutes</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-sm font-semibold text-slate-900">Automatic extension</p>
                        <p className="mt-1 text-sm text-slate-600">Off · extensions are started by the vendor.</p>
                      </div>
                    </div>
                    <p className="mt-4 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                      These settings are enforced by the backend. The create-session request accepts title, description, and scheduled start only; this form sends no timing overrides.
                    </p>
                  </section>
                ) : null}

                {activeStep === 4 ? (
                  <section aria-labelledby="step-review-heading">
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Step 4 of 4</p>
                    <h2 id="step-review-heading" className="mt-1 text-xl font-bold text-slate-950">Review &amp; create</h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Session details</p>
                        <p className="mt-2 font-semibold text-slate-950">{title}</p>
                        <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{description || 'No description provided.'}</p>
                        <p className="mt-3 text-sm text-slate-700">
                          {scheduledStartAt
                            ? new Date(scheduledStartAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                            : 'Draft · no scheduled start'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Session policy</p>
                        <p className="mt-2 text-sm text-slate-700">30-minute initial session · 15-minute manual extensions · up to 2 extensions · 60-minute maximum.</p>
                      </div>
                    </div>
                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold text-slate-950">Selected products and variants</h3>
                        <span className="text-xs text-slate-500">{selectedProductCount} product{selectedProductCount === 1 ? '' : 's'} · {selectedVariants.length} variant{selectedVariants.length === 1 ? '' : 's'}</span>
                      </div>
                      {selectedVariants.length === 0 ? (
                        <p className="mt-2 text-sm text-slate-600">No variants selected. You can add products from the session details page before starting the broadcast.</p>
                      ) : (
                        <ul className="mt-3 divide-y divide-slate-100">
                          {selectedVariants.map(({ variant, livePrice }) => (
                            <li key={variant.productVariantId} className="flex items-center gap-3 py-2">
                              <img src={variant.productImage || '/logo.png'} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-slate-100 object-cover" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-slate-900">{variant.productName}</span>
                                <span className="block truncate text-xs text-slate-500">{variant.variantName || `Variant #${variant.productVariantId}`} · SKU {variant.sku || '—'}</span>
                              </span>
                              <span className="shrink-0 text-sm font-semibold text-slate-900">{formatLiveSellingCurrency(Number(livePrice))}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>
                ) : null}
              </div>

              <div className="sticky bottom-0 -mx-4 mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:flex-row sm:justify-between sm:bg-transparent sm:px-0 sm:pb-0">
                {activeStep === 1 ? (
                  <Link to="/vendor/live-selling" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</Link>
                ) : (
                  <SecondaryButton type="button" onClick={() => { setError(null); setActiveStep((current) => Math.max(1, current - 1)); }}>
                    Back
                  </SecondaryButton>
                )}
                {activeStep < 4 ? (
                  <PrimaryButton type="button" onClick={continueCreateStep} icon={<CheckCircle2 aria-hidden="true" className="h-4 w-4" />}>
                    Continue
                  </PrimaryButton>
                ) : (
                  <PrimaryButton type="submit" disabled={saving || !canEdit} icon={<Save aria-hidden="true" className="h-4 w-4" />}>
                    {saving ? 'Creating session…' : 'Create session'}
                  </PrimaryButton>
                )}
              </div>
            </form>
          </Card>
        </div>
      </PageFrame>
    );
  }

  return (
    <PageFrame title={isEditing ? 'Edit session' : 'Create session'}>
      <Link to={isEditing && editingId ? `/vendor/live-selling/${editingId}` : '/vendor/live-selling'} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to {isEditing ? 'session' : 'sessions'}
      </Link>
      <Card>
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">{isEditing ? 'Session settings' : 'New broadcast'}</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">{isEditing ? 'Edit session details' : 'Create a Live Selling session'}</h2>
          <p className="mt-1 text-sm text-slate-500">Provide the session information below. Your existing vendor login and backend authorization are used.</p>
        </div>
        {error ? <div role="alert" className="mb-4"><ErrorState title="Could not save session" description={error} /></div> : null}
        <form onSubmit={submit} className="space-y-5">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-800">Session title <span className="text-rose-600">*</span></span>
            <input required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Weekend home essentials live" className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            <span className="mt-1 block text-xs text-slate-500">Maximum 180 characters.</span>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-800">Description</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} placeholder="What can viewers expect from this live session?" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          {!isEditing ? (
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-800">Schedule date and time <span className="font-normal text-slate-500">(optional)</span></span>
              <span className="relative block">
                <CalendarClock aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input type="datetime-local" value={scheduledStartAt} onChange={(event) => setScheduledStartAt(event.target.value)} min={localDateTimeInput(new Date(Date.now() + 60_000).toISOString())} className="min-h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              </span>
              <span className="mt-1 block text-xs text-slate-500">Leave blank to create a draft. Scheduling must be in the future.</span>
            </label>
          ) : null}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <ShoppingBag aria-hidden="true" className="h-5 w-5 text-blue-700" />
              <div>
                <h3 className="font-semibold text-slate-900">Session products</h3>
                <p className="text-xs text-slate-500">Choose specific in-stock Direct Buy variants and set a price for this session.</p>
              </div>
            </div>
            {existingProductsError ? <p role="alert" className="mb-3 text-sm text-rose-700">Existing session products could not be verified: {existingProductsError}</p> : null}
            <VendorLiveSellingProductSelector
              selected={selectedVariants}
              onChange={setSelectedVariants}
              existingVariantIds={existingVariantIds}
              disabled={!canEdit || Boolean(existingProductsError)}
            />
          </div>
          {!isEditing ? (
            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
              <Video aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <p>Cover images are not supported by the current Live Selling session request contract.</p>
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Link to={isEditing && editingId ? `/vendor/live-selling/${editingId}` : '/vendor/live-selling'} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</Link>
            <PrimaryButton type="submit" disabled={saving || !canEdit} icon={<Save aria-hidden="true" className="h-4 w-4" />}>{saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create session'}</PrimaryButton>
          </div>
        </form>
      </Card>
    </PageFrame>
  );
}

export function VendorLiveSellingSessionPage() {
  const { sessionId: sessionIdParam } = useParams();
  const sessionId = Number(sessionIdParam);
  const location = useLocation();
  const navigationState = location.state as { productSetupNotice?: unknown; successNotice?: unknown } | null;
  const productSetupNotice = navigationState?.productSetupNotice;
  const successNotice = navigationState?.successNotice;
  const [session, setSession] = useState<LiveSellingSession | null>(null);
  const [products, setProducts] = useState<LiveSellingSessionProduct[]>([]);
  const [vendorProducts, setVendorProducts] = useState<VendorProductApiResponse[]>([]);
  const [variantDetails, setVariantDetails] = useState<Record<number, VendorLiveSellingProductVariant>>({});
  const [variantDetailsErrors, setVariantDetailsErrors] = useState<string[]>([]);
  const [selectedVariants, setSelectedVariants] = useState<SelectedLiveSellingVariant[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionProductsError, setSessionProductsError] = useState<string | null>(null);
  const [vendorProductsError, setVendorProductsError] = useState<string | null>(null);
  const [scheduleAt, setScheduleAt] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [productActionError, setProductActionError] = useState<string | null>(null);
  const [productActionSuccess, setProductActionSuccess] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [productSetupMessage, setProductSetupMessage] = useState(
    typeof productSetupNotice === 'string' ? productSetupNotice : null,
  );

  const loadSession = async () => {
    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
      setError('Invalid Live Selling session ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setSessionProductsError(null);
    setVendorProductsError(null);
    setVariantDetailsErrors([]);
    try {
      const sessions = await getVendorLiveSellingSessions();
      const ownSession = sessions.find((item) => item.id === sessionId);
      if (!ownSession) throw new Error('This session was not found in your vendor account.');
      setSession(ownSession);
      setScheduleAt(localDateTimeInput(ownSession.scheduledStartAt));
      let loadedSessionProducts: LiveSellingSessionProduct[] = [];
      try {
        loadedSessionProducts = await getLiveSellingSessionProducts(sessionId);
        setProducts(loadedSessionProducts);
        setPriceDrafts(Object.fromEntries(loadedSessionProducts.map((item) => [item.id, String(item.livePrice)])));
      } catch (reason) {
        setProducts([]);
        setSessionProductsError(reason instanceof Error ? reason.message : 'Unable to load session products.');
      }
      try {
        setVendorProducts(await getVendorProducts());
      } catch (reason) {
        setVendorProducts([]);
        setVendorProductsError(reason instanceof Error ? reason.message : 'Unable to load vendor products.');
      }
      const productIds = [...new Set(loadedSessionProducts.map((item) => item.productId))];
      const lookupResults = await Promise.all(productIds.map(async (productId) => {
        try {
          return { productId, variants: await getVendorProductVariants(productId), error: null };
        } catch (reason) {
          return {
            productId,
            variants: [],
            error: reason instanceof Error ? reason.message : 'Unable to load variant information.',
          };
        }
      }));
      const details: Record<number, VendorLiveSellingProductVariant> = {};
      const lookupErrors: string[] = [];
      for (const result of lookupResults) {
        const linkedItems = loadedSessionProducts.filter((item) => item.productId === result.productId);
        for (const item of linkedItems) {
          const variant = result.variants.find((candidate) => candidate.productVariantId === item.productVariantId);
          if (variant) details[item.productVariantId] = variant;
        }
        if (result.error) lookupErrors.push(`Product #${result.productId}: ${result.error}`);
      }
      setVariantDetails(details);
      setVariantDetailsErrors(lookupErrors);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load this session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSession();
  }, [sessionId]);

  const productById = useMemo(() => new Map(vendorProducts.map((product) => [product.id, product])), [vendorProducts]);
  const existingVariantIds = useMemo(() => products.map((item) => item.productVariantId), [products]);
  const isTerminal = session?.status === 'ENDED' || session?.status === 'CANCELLED' || session?.status === 'FAILED';
  const canChange = Boolean(session && !isTerminal && session.status !== 'LIVE' && session.status !== 'STARTING' && session.status !== 'ENDING');

  const addSelectedProducts = async () => {
    if (!canChange || selectedVariants.length === 0) return;
    setBusyAction('add-products');
    setProductActionError(null);
    setProductActionSuccess(null);
    const addedIds = new Set<number>();
    let failure: string | null = null;
    for (const [index, item] of selectedVariants.entries()) {
      const priceError = validateLiveSellingPrice(item.livePrice, item.variant.regularPrice);
      if (priceError) {
        failure = `${item.variant.productName}: ${priceError}`;
        break;
      }
      try {
        await addLiveSellingSessionProduct(sessionId, {
          productId: item.variant.productId,
          productVariantId: item.variant.productVariantId,
          livePrice: Number(item.livePrice),
          displayOrder: products.length + index,
        });
        addedIds.add(item.variant.productVariantId);
      } catch (reason) {
        failure = `${item.variant.productName} (${item.variant.variantName || `variant #${item.variant.productVariantId}`}): ${reason instanceof Error ? reason.message : 'Unable to add this variant.'}`;
        break;
      }
    }
    setSelectedVariants((current) => current.filter((item) => !addedIds.has(item.variant.productVariantId)));
    await loadSession();
    if (failure) {
      setProductActionError(`${addedIds.size > 0 ? `${addedIds.size} variant(s) added. ` : ''}${failure}`);
    } else {
      setProductActionSuccess(`${addedIds.size} variant(s) added to this session.`);
    }
    setBusyAction(null);
  };

  const saveProductPrice = async (item: LiveSellingSessionProduct) => {
    const variant = variantDetails[item.productVariantId];
    if (!variant) {
      setProductActionError('The current regular price for this variant could not be verified. Reload the product details before changing its live price.');
      return;
    }
    const livePrice = priceDrafts[item.id] ?? String(item.livePrice);
    const priceError = validateLiveSellingPrice(livePrice, variant.regularPrice);
    if (priceError) {
      setProductActionError(`${variant.productName}: ${priceError}`);
      return;
    }
    setBusyProductId(item.id);
    setProductActionError(null);
    setProductActionSuccess(null);
    try {
      const updated = await updateLiveSellingSessionProduct(sessionId, item.id, {
        productId: item.productId,
        productVariantId: item.productVariantId,
        livePrice: Number(livePrice),
        displayOrder: item.displayOrder ?? 0,
      });
      setProducts((current) => current.map((product) => product.id === item.id ? updated : product));
      setProductActionSuccess('Live price updated.');
    } catch (reason) {
      setProductActionError(reason instanceof Error ? reason.message : 'Unable to update the live price.');
    } finally {
      setBusyProductId(null);
    }
  };

  const removeProduct = async (item: LiveSellingSessionProduct) => {
    if (!window.confirm('Remove this variant from the session?')) return;
    setBusyProductId(item.id);
    setProductActionError(null);
    setProductActionSuccess(null);
    try {
      await removeLiveSellingSessionProduct(sessionId, item.id);
      setProducts((current) => current.filter((product) => product.id !== item.id));
      setPriceDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      setProductActionSuccess('Variant removed from the session.');
    } catch (reason) {
      setProductActionError(reason instanceof Error ? reason.message : 'Unable to remove this variant.');
    } finally {
      setBusyProductId(null);
    }
  };

  const runAction = async (action: string, operation: () => Promise<LiveSellingSession>) => {
    setBusyAction(action);
    setActionError(null);
    try {
      setSession(await operation());
      await loadSession();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : `Unable to ${action} this session.`);
    } finally {
      setBusyAction(null);
    }
  };

  const schedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!scheduleAt || new Date(scheduleAt).getTime() <= Date.now()) {
      setActionError('Choose a scheduled date and time in the future.');
      return;
    }
    await runAction('schedule', () => scheduleLiveSellingSession(sessionId, backendLocalDateTime(scheduleAt)));
  };

  const start = () => {
    if (sessionProductsError || products.length === 0) {
      setActionError('Add at least one valid product variant before starting this session.');
      return;
    }
    if (session?.scheduledStartAt && new Date(session.scheduledStartAt).getTime() > Date.now()) {
      setActionError('The scheduled start time has not arrived yet.');
      return;
    }
    if (window.confirm('Start this session now? This changes the session status; host video controls are not part of this dashboard stage.')) {
      void runAction('start', () => startLiveSellingSession(sessionId));
    }
  };

  const cancel = () => {
    if (window.confirm('Cancel this session? This action cannot be undone.')) {
      void runAction('cancel', () => cancelLiveSellingSession(sessionId));
    }
  };

  const end = () => {
    if (window.confirm('End this live session?')) {
      void runAction('end', () => endLiveSellingSession(sessionId));
    }
  };

  if (loading) {
    return <PageFrame title="Session details"><SkeletonCard /><SkeletonCard /></PageFrame>;
  }
  if (error || !session) {
    return <PageFrame title="Session details"><ErrorState title="Session unavailable" description={error ?? 'This session could not be found.'} /><button type="button" onClick={() => void loadSession()} className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Try again</button></PageFrame>;
  }

  return (
    <PageFrame title="Session details">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/vendor/live-selling" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900"><ArrowLeft aria-hidden="true" className="h-4 w-4" />All sessions</Link>
        <div className="flex flex-wrap gap-2">
          {canChange ? <Link to={`/vendor/live-selling/${session.id}/edit`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Pencil aria-hidden="true" className="h-4 w-4" />Edit</Link> : null}
          {!isTerminal && products.length > 0 ? (
            <Link
              to={`/vendor/live-selling/${session.id}/broadcast`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Video aria-hidden="true" className="h-4 w-4" />
              {session.status === 'LIVE' || session.status === 'STARTING' ? 'Enter Studio' : 'Go Live'}
            </Link>
          ) : null}
          {session.status === 'LIVE' || session.status === 'STARTING' ? (
            <SecondaryButton type="button" disabled={busyAction !== null} onClick={end}>{busyAction === 'end' ? 'Ending…' : 'End session'}</SecondaryButton>
          ) : session.status === 'DRAFT' || session.status === 'SCHEDULED' ? (
            <PrimaryButton type="button" disabled={busyAction !== null || products.length === 0 || sessionProductsError !== null} onClick={start} icon={<Radio aria-hidden="true" className="h-4 w-4" />}>{busyAction === 'start' ? 'Starting…' : 'Start session'}</PrimaryButton>
          ) : null}
          {!isTerminal && session.status !== 'LIVE' && session.status !== 'STARTING' && session.status !== 'ENDING' ? <button type="button" disabled={busyAction !== null} onClick={cancel} className="min-h-10 rounded-xl border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">{busyAction === 'cancel' ? 'Cancelling…' : 'Cancel session'}</button> : null}
        </div>
      </div>
      {(products.length === 0 || sessionProductsError) && !isTerminal ? <p className="text-sm text-amber-800">Session start is disabled until at least one valid product variant can be attached and confirmed.</p> : null}
      {typeof successNotice === 'string' ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{successNotice}</div> : null}
      {productSetupMessage ? <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{productSetupMessage}</div> : null}

      {actionError ? <div role="alert"><ErrorState title="Action could not be completed" description={actionError} /></div> : null}
      <Card className="overflow-hidden p-0">
        <div className="bg-gradient-to-r from-blue-700 to-indigo-700 p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-100">Session #{session.id}</p><h2 className="mt-2 break-words text-2xl font-bold sm:text-3xl">{session.title}</h2>{session.description ? <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-blue-100">{session.description}</p> : null}</div>
            <StatusBadge status={session.status} />
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <InfoTile icon={CalendarClock} label="Scheduled start" value={session.scheduledStartAt ? new Date(session.scheduledStartAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not scheduled'} />
          <InfoTile icon={Clock3} label="Session end" value={session.effectiveEndAt ? new Date(session.effectiveEndAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not started'} />
          <InfoTile icon={Radio} label="Viewers" value={String(session.viewerCount ?? 0)} />
          <InfoTile icon={Video} label="Extensions" value={String(session.extensionCount ?? 0)} />
        </div>
      </Card>

      {canChange ? (
        <Card>
          <h3 className="font-semibold text-slate-950">Schedule this session</h3>
          <p className="mt-1 text-sm text-slate-500">The backend accepts a local date-time through the `scheduledStartAt` query parameter.</p>
          <form onSubmit={schedule} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1">
              <span className="mb-2 block text-sm font-medium text-slate-800">Start date and time</span>
              <input type="datetime-local" required value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} min={localDateTimeInput(new Date(Date.now() + 60_000).toISOString())} className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <PrimaryButton type="submit" disabled={busyAction !== null} icon={<CheckCircle2 aria-hidden="true" className="h-4 w-4" />}>{busyAction === 'schedule' ? 'Scheduling…' : 'Save schedule'}</PrimaryButton>
          </form>
        </Card>
      ) : null}

      <Card>
        <div className="mb-4 flex items-center gap-2">
          <Package aria-hidden="true" className="h-5 w-5 text-blue-700" />
          <div><h3 className="font-semibold text-slate-950">Session products</h3><p className="text-xs text-slate-500">Inventory and live prices are supplied by the backend.</p></div>
        </div>
        {sessionProductsError ? <ErrorState title="Session products could not be loaded" description={sessionProductsError} /> : products.length === 0 ? (
          <EmptyState title="No products attached" description="Choose one or more eligible Direct Buy variants below to add them to this session." />
        ) : (
          <div className="space-y-3">
            {products.map((item) => {
              const vendorProduct = productById.get(item.productId);
              const variant = variantDetails[item.productVariantId];
              const productName = variant?.productName ?? vendorProduct?.name ?? `Product #${item.productId}`;
              const regularPrice = variant?.regularPrice ?? null;
              const livePrice = priceDrafts[item.id] ?? String(item.livePrice);
              const priceError = validateLiveSellingPrice(livePrice, regularPrice);
              const discount = getLiveSellingDiscount(livePrice, regularPrice);
              return (
                <article key={item.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <img src={variant?.productImage || (vendorProduct ? getProductImage(vendorProduct) : '/logo.png')} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-slate-100 object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{productName}</p>
                      <p className="mt-1 text-xs text-slate-600">{variant?.variantName || `Variant #${item.productVariantId}`} · SKU {variant?.sku || vendorProduct?.sku || '—'}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {variant ? `Product status ${variant.productStatus} · Regular ${regularPrice === null ? 'unavailable' : formatLiveSellingCurrency(regularPrice)} · Available stock ${variant.availableStock}` : 'Variant details are currently unavailable; the session product and live price below are loaded from the backend.'}
                      </p>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs sm:max-w-64">
                        <QuantityMetric label="Available" value={item.remainingQuantity} />
                        <QuantityMetric label="Reserved" value={item.reservedQuantity} />
                        <QuantityMetric label="Sold" value={item.soldQuantity} />
                      </div>
                    </div>
                    <div className="w-full sm:w-52">
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-700">Session live price (₹)</span>
                        <input
                          type="number"
                          min="0.01"
                          max={regularPrice === null ? undefined : Number(regularPrice)}
                          step="0.01"
                          inputMode="decimal"
                          value={livePrice}
                          disabled={!canChange || !variant || busyProductId === item.id}
                          onChange={(event) => setPriceDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                          aria-label={`Live price for ${productName}`}
                          className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                        />
                      </label>
                      {variant && !priceError ? (
                        <p className="mt-1 text-xs text-emerald-700">Discount {formatLiveSellingCurrency(discount.amount)} ({discount.percentage.toFixed(1)}%)</p>
                      ) : (
                        <p className="mt-1 text-xs text-amber-700">{variant ? priceError : 'Regular price unavailable for validation.'}</p>
                      )}
                      {canChange ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!variant || Boolean(priceError) || busyProductId === item.id}
                            onClick={() => void saveProductPrice(item)}
                            className="min-h-9 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >{busyProductId === item.id ? 'Saving…' : 'Save price'}</button>
                          <button
                            type="button"
                            disabled={busyProductId === item.id}
                            onClick={() => void removeProduct(item)}
                            className="min-h-9 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >Remove</button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {variantDetailsErrors.length > 0 ? <p className="mt-3 text-xs text-amber-800">{variantDetailsErrors.join(' ')}</p> : null}
        {productActionError ? <div role="alert" className="mt-3"><ErrorState title="Product update failed" description={productActionError} /></div> : null}
        {productActionSuccess ? <p role="status" className="mt-3 text-sm text-emerald-700">{productActionSuccess}</p> : null}
        {canChange ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <VendorLiveSellingProductSelector
              selected={selectedVariants}
              onChange={setSelectedVariants}
              existingVariantIds={existingVariantIds}
              disabled={busyProductId !== null || busyAction !== null}
            />
            <div className="mt-3 flex justify-end">
              <PrimaryButton type="button" disabled={selectedVariants.length === 0 || busyProductId !== null || busyAction !== null} onClick={() => void addSelectedProducts()}>
                {busyAction === 'add-products' ? 'Adding variants…' : `Add ${selectedVariants.length || ''} selected variant${selectedVariants.length === 1 ? '' : 's'}`}
              </PrimaryButton>
            </div>
          </div>
        ) : null}
        {sessionProductsError || vendorProductsError || variantDetailsErrors.length > 0 ? <button type="button" onClick={() => void loadSession()} className="mt-3 min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700">Reload products</button> : null}
      </Card>
    </PageFrame>
  );
}

function InfoTile({ icon: Icon, label, value }: { icon: typeof Video; label: string; value: string }) {
  return <div className="rounded-xl border border-slate-100 bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"><Icon aria-hidden="true" className="h-4 w-4 text-blue-700" />{label}</div><p className="mt-2 text-sm font-semibold text-slate-900">{value}</p></div>;
}

function QuantityMetric({ label, value }: { label: string; value?: number | null }) {
  return <div className="rounded-lg bg-slate-50 p-2"><p className="font-bold text-slate-900">{value ?? '—'}</p><p className="mt-1 text-slate-500">{label}</p></div>;
}
