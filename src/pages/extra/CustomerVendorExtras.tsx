import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, BadgeCheck, BarChart3, BellRing, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Check, CheckCircle2, Clock, CreditCard, Eye, Filter, Gavel, Grid2X2, Heart, List, LoaderCircle, MapPin, MessageCircleMore, PackageCheck, Plus, Radio, ReceiptText, Search, Settings, ShieldCheck, ShoppingBag, Sparkles, Store, Trash2, Trophy, Wallet2, X } from 'lucide-react';
import { SectionShell } from '../../components/SectionShell';
import { Card } from '../../components/common/Card';
import { Table } from '../../components/common/Table';
import { Badge, PrimaryButton, SecondaryButton } from '../../components/common/Buttons';
import SalesChart from '../../components/common/SalesChart';
import { EmptyState, ErrorState, SkeletonCard, SkeletonTable } from '../../components/loading/LoadingComponents';
import VendorSidebar from '../../components/layout/VendorSidebar';
import { getCustomerProfile, saveCustomerProfile } from '../../api/customerApi';
import { getAuctionPaymentState, getAuctionPaymentStates, getOrderById, getOrderPaymentStatus, getOrders, isConfirmedOrderStatus, isPaidStatus, type AuctionPaymentState, type OrderPaymentStatus } from '../../api/orderApi';
import { getAuctionById, getAuctionImages, getAuctionRegistrationStatus, getAuctionWinner, getEffectiveAuctionStatus, getProductImages, updateAuction } from '../../api/auctionApi';
import { getAuctionBids, getVendorAuctionBidActivity, placeBid, type VendorAuctionBidActivity } from '../../api/bidApi';
import { buildAddressPayload, getAddresses, createAddress, updateAddress, deleteAddress, type AddressResponse, type AddressRequest } from '../../api/addressApi';
import { useAuth } from '../../context/AuthContext';
import type { OrderResponseDto } from '../../types';
import { getMyBids, type BidResponse } from '../../api/bidApi';
import { deleteVendorProduct, getVendorProducts, getProductImage, formatCurrency as formatProductCurrency, mapSellingTypeLabel, updateVendorProduct, type VendorProductApiResponse } from '../../api/vendorProductApi';
import { showToast } from '../../components/ui/toast';
import { getVendorAuctions, type VendorAuctionApiResponse } from '../../api/vendorAuctionApi';
import { getVendorOrder, getVendorOrders, updateScheduledDeliveryDate, updateVendorOrderStatus, type OrderStatus, type VendorOrderApiResponse, type VendorOrdersPageResult } from '../../api/vendorOrderApi';
import { ApiError } from '../../api/apiClient';
import { createDeliveryShare, revokeDeliveryShare, type DeliveryShareRequest, type DeliveryShareResponse } from '../../api/deliveryShareApi';
import { DirectionsLink, hasVerifiedCoordinates } from '../../components/checkout/DeliveryLocationPicker';
import { formatOrderNumber, getOrderCustomer, getOrderProductName, getOrderStatus, getOrderTotal, getOrderType, getOrderVendor } from '../../utils/orderDisplay';
import DeliveryAddressViewer from '../../components/orders/DeliveryAddressViewer';
import DeliveryLocationPicker from '../../components/checkout/DeliveryLocationPicker';
import { VendorPackingSlipActions } from '../../components/vendor/VendorPackingSlipActions';
import { getVendorRevenue } from '../../api/vendorRevenueApi';
import { getVendorDashboard, type VendorDashboardResponse } from '../../api/vendorDashboardApi';
import { getVendorVerificationStatus } from '../../api/vendorVerificationApi';
import { updateVendorProfile, getVendorProfile, getVendorBankRecord, saveVendorBankRecord, type VendorProfileResponse, type VendorBankRecord } from '../../api/vendorApi';
import { createVendorWithdrawal, getVendorWithdrawalBalance, getVendorWithdrawals, type WithdrawalBalance, type WithdrawalRecord } from '../../api/withdrawalApi';
import { getProductReviews, getReviews, getReviewEligibility, createReview } from '../../api/reviewApi';
import { getProductById } from '../../api/productApi';
import { getWinningBidDisplayName } from '../../utils/customerDisplayName';
import { filterUnpaidWinningAuctions, firstAvailableImage, paginateItems, parseWinningAmount, summarizeWinningAuctions } from '../../utils/winningAuctions';
import { formatCurrency as formatCurrencyValue } from '../../utils/formatters';
import VideoUploadField from '../../components/forms/VideoUploadField';
import { uploadToCloudinaryAsset } from '../../services/cloudinaryUpload';
import { getTransactions, type TransactionResponse } from '../../api/walletApi';
import { getInvoices, type InvoiceResponse } from '../../api/invoiceApi';
import { InvoicePdfDownloadButton } from '../../components/invoices/InvoiceDocument';
import { createSupportTicket, getSupportTickets, type SupportTicketResponse } from '../../api/supportApi';
import { WishlistPage } from '../WishlistPage';
import { KycApprovalRequiredModal, KycPublishWarning } from '../../components/common/Feedback';
import { isVendorKycPublishRestrictionError, VENDOR_KYC_PUBLISH_REQUIRED_MESSAGE } from '../../utils/vendorKycPublishRestriction';
import { getConversations, getMessages, sendMessage, type ConversationResponse, type MessageResponse } from '../../api/messageApi';
import { NotificationList } from '../../components/notifications/NotificationList';
import { useNotificationContext } from '../../context/NotificationContext';
import { getLiveBroadcastStatus, type LiveBroadcastStatus } from '../../api/liveBroadcastApi';
import { CustomerLiveAuctionPlayer } from '../../components/live/CustomerLiveAuctionPlayer';



function SubtlePanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function toMoney(value: number | string | null | undefined): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return '₹0';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

function statusTone(status: string | null | undefined) {
  return status === 'COMPLETE' ? 'text-emerald-300' : 'text-amber-300';
}

function VendorAuctionBroadcastControl({ auctionId }: { auctionId: number }) {
  const [status, setStatus] = useState<LiveBroadcastStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const result = await getLiveBroadcastStatus(auctionId);
        if (active) {
          setStatus(result.status);
          setError(null);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Broadcast status unavailable.');
      }
    };

    void refresh();
    const interval = window.setInterval(() => void refresh(), 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [auctionId]);

  const statusLabel = status
    ? ({
      NOT_STARTED: 'Not Started',
      STARTING: 'Starting',
      LIVE: 'Live',
      RECONNECTING: 'Reconnecting',
      STOPPING: 'Stopping',
      STOPPED: 'Stopped',
      STOP_FAILED: 'Stop Failed',
      FAILED: 'Failed',
    } as const)[status]
    : 'Checking';
  const canStart = status === 'NOT_STARTED' || status === 'FAILED' || status === 'STOPPED';
  const canManage = status !== null && status !== 'STOPPING';

  return (
    <div className="flex flex-col items-start gap-2 lg:items-end">
      {error ? (
        <p role="status" className="text-xs text-rose-700">{error}</p>
      ) : (
        <Badge className={status === 'LIVE' ? 'bg-rose-50 text-rose-700' : status === 'STARTING' || status === 'RECONNECTING' || status === 'STOPPING' ? 'bg-orange-50 text-orange-700' : status === 'FAILED' || status === 'STOP_FAILED' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}>
          Broadcast: {statusLabel}
        </Badge>
      )}
      {canManage && !error ? (
        <Link to={`/vendor/auctions/${auctionId}/live-broadcast`} className={`inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-semibold ${
          canStart ? 'bg-orange-500 text-white hover:bg-orange-600' : 'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
        }`}>
          {canStart ? 'Go Live' : 'Manage Broadcast'}
        </Link>
      ) : null}
    </div>
  );
}

type ScheduleUpdateFeedback = { type: 'success' | 'error'; message: string };

export function DeliveryInlineFeedback({ feedback }: { feedback?: ScheduleUpdateFeedback }) {
  if (!feedback) return null;
  return <div role={feedback.type === 'success' ? 'status' : 'alert'} className={`mt-3 flex items-start gap-2 rounded-xl border p-3 text-sm ${feedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
    {feedback.type === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
    <span>{feedback.message}</span>
  </div>;
}

export function DeliveryShareControl({
  loading,
  feedback,
  disabled,
  onShare,
}: {
  loading: boolean;
  feedback?: ScheduleUpdateFeedback;
  disabled: boolean;
  onShare: () => void;
}) {
  return <div>
    <button type="button" onClick={onShare} disabled={disabled || loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50">
      {loading ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Sharing…</> : 'Share Delivery'}
    </button>
    <DeliveryInlineFeedback feedback={feedback} />
  </div>;
}

function isSafeScheduleErrorMessage(message: string): boolean {
  const normalized = message.trim();
  return normalized.length > 0
    && normalized.length <= 200
    && !/[\r\n<>]/.test(normalized)
    && !/(?:\bat\s+\S+|stack\s*trace|exception|traceback|sql|select\s+.+\s+from|password|token|secret|authorization|https?:\/\/|internal server error)/i.test(normalized);
}

function getScheduleErrorMessage(reason: unknown): string {
  if (reason instanceof ApiError) {
    if (reason.status === 401) return 'Your session has expired. Sign in again and retry.';
    if (reason.status === 403) return 'You do not have permission to update this delivery date.';
  }
  if (reason instanceof Error && (reason.name === 'TimeoutError' || /timed?\s*out/i.test(reason.message))) {
    return 'The request timed out. Check your connection and try again.';
  }
  if (reason instanceof TypeError) {
    return 'Unable to reach the server. Check your connection and try again.';
  }
  if (reason instanceof Error && isSafeScheduleErrorMessage(reason.message)) {
    return reason.message;
  }
  return 'Unable to update the delivery date. Please try again.';
}

function getShareErrorMessage(reason: unknown): string {
  if (reason instanceof ApiError) {
    if (reason.status === 401) return 'Your session has expired. Sign in again and retry.';
    if (reason.status === 403) return 'You do not have permission to share this delivery.';
  }
  if (reason instanceof Error && (reason.name === 'TimeoutError' || /timed?\s*out/i.test(reason.message))) {
    return 'The request timed out. Check your connection and try again.';
  }
  if (reason instanceof TypeError) {
    return 'Unable to reach the server. Check your connection and try again.';
  }
  if (reason instanceof Error && isSafeScheduleErrorMessage(reason.message)) {
    return reason.message;
  }
  return 'Unable to share delivery details. Please try again.';
}

export async function copyDeliveryShareLink(url: string): Promise<void> {
  if (!navigator.clipboard?.writeText) {
    throw new Error('Clipboard access is unavailable.');
  }
  await navigator.clipboard.writeText(url);
}

export async function runWithOrderRequestLock(
  locks: Set<number>,
  orderId: number,
  operation: () => Promise<void>,
): Promise<void> {
  if (locks.has(orderId)) return;
  locks.add(orderId);
  try {
    await operation();
  } finally {
    locks.delete(orderId);
  }
}

export function DeliveryScheduleControl({
  inputId,
  selectedDate,
  scheduledDate,
  eligible,
  loading,
  feedback,
  onDateChange,
  onSubmit,
}: {
  inputId: string;
  selectedDate: string;
  scheduledDate?: string | null;
  eligible: boolean;
  loading: boolean;
  feedback?: ScheduleUpdateFeedback;
  onDateChange: (date: string) => void;
  onSubmit: () => void;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label className="block text-sm font-medium text-slate-800" htmlFor={inputId}>{scheduledDate ? 'Update delivery date' : 'Schedule delivery date'}</label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input id={inputId} type="date" value={selectedDate} onChange={(event) => onDateChange(event.target.value)} disabled={!eligible} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 disabled:opacity-50" />
        <button type="button" onClick={onSubmit} disabled={!eligible || loading || !selectedDate} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">
          {loading ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Updating…</> : scheduledDate ? 'Update schedule' : 'Schedule delivery'}
        </button>
      </div>
      {!eligible ? <p className="mt-2 text-xs text-slate-500">The current order status is not eligible for scheduling.</p> : null}
      <DeliveryInlineFeedback feedback={feedback} />
    </section>
  );
}

export function CustomerProfilePage() {
  const [profile, setProfile] = useState<null | { id: number; firstName: string; lastName: string; phone: string; addressId: number | null; userId: number }>(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', addressId: null as number | null });
  const [addressList, setAddressList] = useState<AddressResponse[]>([]);
  const [addressForm, setAddressForm] = useState<AddressRequest>({ label: '', fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', country: 'India', latitude: null, longitude: null, isDefault: true });
  const [loading, setLoading] = useState(true);
  const [addressLoading, setAddressLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingAddress, setCreatingAddress] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getCustomerProfile();
        setProfile(data);
        setForm({
          firstName: data.firstName || '',
          lastName: data.lastName || '',
          phone: data.phone || '',
          addressId: data.addressId ?? null,
        });
      } catch (err: any) {
        if (!String(err?.message).toLowerCase().includes('not found')) {
          setError(err?.message || 'Unable to load your profile.');
        }
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, []);

  useEffect(() => {
    const loadAddresses = async () => {
      setAddressLoading(true);
      try {
        setAddressList(await getAddresses());
      } catch (err: any) {
        setError(err?.message || 'Unable to load your addresses.');
      } finally {
        setAddressLoading(false);
      }
    };
    loadAddresses();
  }, []);

  const canEdit = true;

  const saveProfile = async () => {
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) {
      setError('Phone must be a valid 10-digit Indian mobile number.');
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await saveCustomerProfile(form);
      setProfile(saved);
      setForm({
        firstName: saved.firstName || '',
        lastName: saved.lastName || '',
        phone: saved.phone || '',
        addressId: saved.addressId ?? null,
      });
      setMessage('Profile updated successfully.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const createProfileAddress = async () => {
    const payloadResult = buildAddressPayload(addressForm);
    if (typeof payloadResult === 'string') {
      setError(payloadResult);
      return;
    }
    setCreatingAddress(true);
    setError(null);
    try {
      const created = await createAddress(payloadResult);
      setAddressList(await getAddresses());
      setForm((prev) => ({ ...prev, addressId: created.id }));
      setAddressForm({ label: '', fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', country: 'India', latitude: null, longitude: null, isDefault: true });
      setMessage('Address added successfully.');
    } catch (err: any) {
      setError(err?.message || 'Unable to create your address.');
    } finally {
      setCreatingAddress(false);
    }
  };

  return (
    <SectionShell title="My profile" subtitle="Your verified buyer identity and delivery preferences">
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <div className="mb-6 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] text-blue-300">
            <BadgeCheck className="h-4 w-4" /> Customer profile
          </div>
          {loading ? (
            <SkeletonCard />
          ) : (
            <div className="space-y-5">
              {error ? <ErrorState title="Profile error" description={error} /> : null}
              {message ? <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">{message}</div> : null}
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-300">First name</span>
                  <input
                    value={form.firstName}
                    onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                    disabled={!canEdit}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400/40"
                    placeholder="Enter first name"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-300">Last name</span>
                  <input
                    value={form.lastName}
                    onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
                    disabled={!canEdit}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400/40"
                    placeholder="Enter last name"
                  />
                </label>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-300">Phone</span>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    disabled={!canEdit}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400/40"
                    placeholder="Enter phone number"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-300">Address</span>
                  <select
                    value={form.addressId ?? ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, addressId: e.target.value ? Number(e.target.value) : null }))}
                    disabled={!canEdit}
                    className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400/40"
                  >
                    <option value="">Select an address</option>
                    {addressList.map((address) => <option key={address.id} value={address.id}>{address.addressLine1}, {address.city}</option>)}
                  </select>
                </label>
              </div>
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-sm font-semibold text-white">Add a new address</p>
                <div className="grid gap-3 md:grid-cols-2">
                  {([
                    ['fullName', 'Full name *'],
                    ['phone', 'Phone *'],
                    ['addressLine1', 'Address line 1 *'],
                    ['addressLine2', 'Address line 2'],
                    ['city', 'City *'],
                    ['state', 'State *'],
                    ['postalCode', 'Postal code *'],
                    ['country', 'Country'],
                  ] as const).map(([field, label]) => (
                    <label key={field} className="block">
                      <span className="mb-2 block text-sm font-medium text-slate-300">{label}</span>
                      <input
                        value={addressForm[field] || ''}
                        onChange={(e) => setAddressForm((prev) => ({ ...prev, [field]: e.target.value }))}
                        className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400/40"
                      />
                    </label>
                  ))}
                </div>
                <DeliveryLocationPicker latitude={addressForm.latitude} longitude={addressForm.longitude} selectedAddress={[addressForm.addressLine1, addressForm.addressLine2, addressForm.city, addressForm.state, addressForm.postalCode, addressForm.country].filter(Boolean).join(', ')} onChange={(selection) => setAddressForm((current) => ({ ...current, latitude: selection.latitude, longitude: selection.longitude, ...(selection.address ?? {}) }))} />
                <button type="button" onClick={createProfileAddress} disabled={creatingAddress || addressLoading} className="rounded-full border border-blue-400/30 px-4 py-2 text-sm font-medium text-blue-200 transition hover:bg-blue-500/10 disabled:cursor-not-allowed disabled:opacity-60">
                  {creatingAddress ? 'Adding address...' : 'Add address'}
                </button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={saveProfile}
                  disabled={saving || !canEdit}
                  className="inline-flex items-center justify-center rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Update profile'}
                </button>
                <p className="text-sm text-slate-400">Update these details to keep checkout and delivery preferences current.</p>
              </div>
            </div>
          )}
        </div>
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] text-blue-300">{profile ? 'Profile summary' : 'Why your profile matters'}</div>
          <div className="mt-6 space-y-4 text-sm text-slate-300">
            {profile ? (
              <>
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <p className="text-slate-400">Full name</p>
                  <p className="mt-2 text-white">{profile.firstName} {profile.lastName}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <p className="text-slate-400">Phone</p>
                  <p className="mt-2 text-white">{profile.phone || 'Not provided'}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <p className="text-slate-400">Address</p>
                  <p className="mt-2 text-white">{addressList.find((address) => address.id === profile.addressId)?.addressLine1 || (profile.addressId ? `Address ${profile.addressId}` : 'Not set')}</p>
                  {addressList.find((address) => address.id === profile.addressId) ? <p className="mt-1 text-xs text-slate-400">{addressList.find((address) => address.id === profile.addressId)?.city}, {addressList.find((address) => address.id === profile.addressId)?.state}</p> : null}
                </div>
              </>
            ) : (
              <>
                <p className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">A complete customer profile unlocks faster checkout, personalized recommendations, and better order tracking.</p>
                <p className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">Your address reference keeps delivery and shipping options aligned with your current location.</p>
              </>
            )}
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

function orderPaymentStatusLabel(status: OrderPaymentStatus | 'loading' | undefined): string {
  if (status === 'completed') return 'Completed';
  if (status === 'pending') return 'Pending';
  if (status === 'failed') return 'Failed';
  if (status === 'refunded') return 'Refunded';
  if (status === 'loading') return 'Checking';
  return 'Unavailable';
}

export function CustomerOrdersPage() {
  const [orders, setOrders] = useState<OrderResponseDto[]>([]);
  const [paymentStatuses, setPaymentStatuses] = useState<Record<number, OrderPaymentStatus | 'loading'>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'processing' | 'shipped' | 'delivered'>('all');

  useEffect(() => {
    let cancelled = false;

    const loadOrders = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getOrders();
        if (!cancelled) {
          setOrders(data);
          setPaymentStatuses(Object.fromEntries(data.map((order) => [order.id, 'loading'])));
          void Promise.all(data.map(async (order) => {
            try {
              const paymentStatus = await getOrderPaymentStatus(order.id);
              if (!cancelled) {
                setPaymentStatuses((current) => ({ ...current, [order.id]: paymentStatus }));
              }
            } catch (paymentError) {
              console.warn(`Could not load payment status for order ${order.id}`, paymentError);
              if (!cancelled) {
                setPaymentStatuses((current) => ({ ...current, [order.id]: 'unavailable' }));
              }
            }
          }));
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load your orders.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadOrders();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredOrders = useMemo(() => {
    const query = searchTerm.toLowerCase();
    let filtered = orders.filter(
      (order) =>
        (order.orderNumber?.toLowerCase().includes(query) || `Order #${order.id}`.toLowerCase().includes(query)) &&
        (filterStatus === 'all' || order.orderStatus?.toLowerCase() === filterStatus)
    );
    return filtered;
  }, [orders, filterStatus, searchTerm]);

  const formatOrderDate = (order: OrderResponseDto) => {
    const rawDate = order.orderDate || order.createdAt;
    if (!rawDate) return null;
    const date = new Date(rawDate);
    return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const statusClasses = (status: string | undefined) => {
    const normalized = status?.toLowerCase();
    if (normalized === 'delivered' || normalized === 'completed' || normalized === 'paid') return 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200';
    if (normalized === 'cancelled' || normalized === 'failed') return 'border-rose-400/20 bg-rose-500/10 text-rose-200';
    if (normalized === 'shipped' || normalized === 'out_for_delivery') return 'border-sky-400/20 bg-sky-500/10 text-sky-200';
    if (normalized === 'refunded' || normalized === 'unavailable') return 'border-slate-400/20 bg-slate-500/10 text-slate-300';
    return 'border-amber-400/20 bg-amber-500/10 text-amber-200';
  };

  if (loading) {
    return (
      <SectionShell title="My orders" subtitle="Your shipment and delivery history">
        <SkeletonTable />
      </SectionShell>
    );
  }

  if (error) {
    return (
      <SectionShell title="My orders" subtitle="Your shipment and delivery history">
        <ErrorState title="Unable to load orders" description={error} />
      </SectionShell>
    );
  }

  return (
    <SectionShell title="My orders" subtitle="Your shipment and delivery history">
      <div className="mx-auto w-full max-w-[1200px] space-y-4 px-0 sm:px-2 lg:px-0">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            placeholder="Search orders..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 text-sm text-white outline-none transition focus:border-blue-400/40 sm:max-w-md"
          />
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="h-11 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 text-sm text-white outline-none transition focus:border-blue-400/40 sm:w-auto sm:min-w-36"
          >
            <option value="all">All orders</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
          </select>
        </div>

        {filteredOrders.length === 0 ? (
          <EmptyState title="No orders found" description="Your orders will appear here once you make a purchase." />
        ) : (
          <div className="space-y-2">
            {filteredOrders.map((order) => (
              <Link
                key={order.id}
                to={`/customer/orders/${order.id}`}
                className="customer-order-card grid gap-x-5 gap-y-2 rounded-xl border border-white/10 bg-slate-900/70 p-3.5 text-sm text-slate-300 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-400/40 hover:bg-slate-900/90 hover:shadow-md sm:grid-cols-[1.4fr_1fr_0.85fr_0.9fr] sm:items-center sm:p-4 lg:min-h-[96px] lg:px-[18px] lg:py-4"
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold text-white">{formatOrderNumber(order)}</p>
                  <p className="mt-1 text-xs text-slate-400">{order.items?.length ? `${order.items.length} item${order.items.length > 1 ? 's' : ''}` : 'No items'}</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-200">{order.items?.[0] ? getOrderProductName(order) : 'Product unavailable'}</p>
                  {order.items && order.items.length > 1 ? <p className="mt-1 text-xs text-slate-400">+ {order.items.length - 1} more</p> : null}
                </div>
                <div className="min-w-0">
                  {formatOrderDate(order) ? <p className="truncate text-xs text-slate-400">{formatOrderDate(order)}</p> : <p className="text-xs text-slate-500">Date unavailable</p>}
                  <span className={`mt-1 inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusClasses(order.orderStatus)}`}>Order: {order.orderStatus || 'N/A'}</span>
                  <p className="mt-1 text-xs text-slate-400">
                    Payment:{' '}
                    <span className={`inline-flex rounded-full border px-1.5 py-0.5 font-semibold ${statusClasses(paymentStatuses[order.id])}`}>
                      {orderPaymentStatusLabel(paymentStatuses[order.id])}
                    </span>
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2 sm:block sm:border-0 sm:pt-0 sm:text-right">
                  <p className="font-semibold text-white">{getOrderTotal(order)}</p>
                  <span className="mt-1 inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold text-sky-300">View Order <ArrowRight className="h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </SectionShell>
  );
}

export function CustomerAuctionsPage() {
  const [bids, setBids] = useState<BidResponse[]>([]);
  const [auctionDetails, setAuctionDetails] = useState<Record<number, { title: string; image: string | null; error?: string; imageError?: string }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadAuctions = async () => {
      try {
        setLoading(true);
        setError(null);
        const customerBids = await getMyBids();
        const auctionIds = [...new Set(customerBids.map((bid) => bid.auctionId))];
        const details = await Promise.all(auctionIds.map(async (auctionId) => {
          try {
            const auction = await getAuctionById(auctionId);
            const [auctionImagesResult, productImagesResult] = await Promise.allSettled([
              getAuctionImages(auctionId),
              auction.productId ? getProductImages(auction.productId) : Promise.resolve([]),
            ]);
            const auctionImages = auctionImagesResult.status === 'fulfilled' ? auctionImagesResult.value : [];
            const productImages = productImagesResult.status === 'fulfilled' ? productImagesResult.value : [];
            const imageError = [auctionImagesResult, productImagesResult]
              .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
              .map((result) => result.reason instanceof Error ? result.reason.message : 'Unable to load auction images.')
              .join(' ');
            const embeddedImages = Array.isArray(auction.images) ? auction.images : [];
            const primaryEmbeddedImage = embeddedImages.find((image) => image.isPrimary && (image.url || image.imageUrl));
            const firstEmbeddedImage = embeddedImages.find((image) => image.url || image.imageUrl);
            const image = auctionImages.find((entry) => entry.url)?.url
              || primaryEmbeddedImage?.url
              || primaryEmbeddedImage?.imageUrl
              || firstEmbeddedImage?.url
              || firstEmbeddedImage?.imageUrl
              || auction.imageUrl
              || auction.image
              || productImages[0]?.url
              || null;

            return [auctionId, { title: auction.title || `Auction #${auctionId}`, image, imageError: image ? undefined : imageError || undefined }] as const;
          } catch (reason) {
            return [auctionId, {
              title: `Auction #${auctionId}`,
              image: null,
              error: reason instanceof Error ? reason.message : 'Unable to load auction details.',
            }] as const;
          }
        }));

        if (!cancelled) {
          setBids(customerBids);
          setAuctionDetails(Object.fromEntries(details));
        }
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Unable to load auctions.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadAuctions();
    return () => { cancelled = true; };
  }, []);

  return (
    <SectionShell title="My auctions" subtitle="Items you listed or are watching as a buyer">
      {loading ? <p className="text-slate-400">Loading auctions...</p> : error ? <ErrorState title="Unable to load auctions" description={error} /> : bids.length === 0 ? <EmptyState title="No auctions found" description="Your auction activity will appear here." /> : (
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {bids.map((bid) => {
            const auction = auctionDetails[bid.auctionId];
            const title = auction?.title || `Auction #${bid.auctionId}`;

            return (
              <Link key={bid.id} to={`/customer/auctions/${bid.auctionId}`} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70 text-sm text-slate-300 shadow-sm transition hover:border-blue-400/40 hover:bg-slate-900/90">
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-800">
                  {auction?.image ? <img src={auction.image} alt={title} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full flex-col items-center justify-center gap-1 px-4 text-center text-xs text-slate-500"><span>No image available</span>{auction?.imageError ? <span className="break-words text-amber-300 [overflow-wrap:anywhere]">{auction.imageError}</span> : null}</div>}
                  <span className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-slate-950/80 px-3 py-1 text-xs font-semibold text-white">{bid.status}</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col p-4">
                  <p className="text-xs font-medium text-slate-400">Auction #{bid.auctionId} · Bid #{bid.id}</p>
                  <h2 className="mt-1 break-words text-base font-semibold text-white [overflow-wrap:anywhere]">{title}</h2>
                  {auction?.error ? <p className="mt-1 break-words text-xs text-amber-300 [overflow-wrap:anywhere]">Auction details unavailable: {auction.error}</p> : null}
                  <div className="mt-4 flex min-w-0 items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-3">
                    <span className="shrink-0 text-sm text-slate-400">Your bid</span>
                    <span className="min-w-0 break-words text-right text-base font-semibold text-white [overflow-wrap:anywhere]">{bid.amount}</span>
                  </div>
                  <span className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition group-hover:bg-blue-500">
                    View auction <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </SectionShell>
  );
}

export function CustomerBidsPage() {
  const [bids, setBids] = useState<BidResponse[]>([]);
  const [activeTab, setActiveTab] = useState<
    'all' | 'winning' | 'outbid' | 'closed'
  >('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadBids = async () => {
      try {
        setLoading(true);
        setError(null);

        const data = await getMyBids();

        if (!cancelled) {
          setBids(Array.isArray(data) ? data : []);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(
            err?.message ||
              'Unable to load your bids. Please try again.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadBids();

    return () => {
      cancelled = true;
    };
  }, []);

  const getBidStatus = (bid: BidResponse) => {
    const status = String(bid.status || '').toUpperCase();

    if (status === 'OUTBID') {
      return 'outbid';
    }

    if (
      status === 'ACCEPTED' ||
      status === 'WINNING' ||
      status === 'PENDING'
    ) {
      return 'winning';
    }

    return 'closed';
  };

  const filteredBids = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return bids.filter((bid) => {
      const statusType = getBidStatus(bid);

      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'winning' && statusType === 'winning') ||
        (activeTab === 'outbid' && statusType === 'outbid') ||
        (activeTab === 'closed' && statusType === 'closed');

      const matchesSearch =
        !query ||
        String(bid.id).includes(query) ||
        String(bid.auctionId).includes(query) ||
        String(bid.amount).includes(query) ||
        String(bid.status).toLowerCase().includes(query);

      return matchesTab && matchesSearch;
    });
  }, [bids, activeTab, searchTerm]);

  const allCount = bids.length;

  const winningCount = bids.filter(
    (bid) => getBidStatus(bid) === 'winning'
  ).length;

  const outbidCount = bids.filter(
    (bid) => getBidStatus(bid) === 'outbid'
  ).length;

  const closedCount = bids.filter(
    (bid) => getBidStatus(bid) === 'closed'
  ).length;

  const formatAmount = (amount: string | number) => {
    const value = Number(amount);

    if (Number.isNaN(value)) {
      return '₹0';
    }

    return `₹${value.toLocaleString('en-IN')}`;
  };

  const formatDate = (date?: string) => {
    if (!date) {
      return 'Date unavailable';
    }

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return date;
    }

    return parsed.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusLabel = (status?: string) => {
    const normalized = String(status || '').toUpperCase();

    if (normalized === 'OUTBID') {
      return 'Outbid';
    }

    if (normalized === 'ACCEPTED') {
      return 'Winning';
    }

    if (normalized === 'WINNING') {
      return 'Winning';
    }

    if (normalized === 'PENDING') {
      return 'Pending';
    }

    if (normalized === 'CANCELLED') {
      return 'Cancelled';
    }

    return status || 'Unknown';
  };

  const getStatusClass = (status?: string) => {
    const normalized = String(status || '').toUpperCase();

    if (
      normalized === 'ACCEPTED' ||
      normalized === 'WINNING'
    ) {
      return 'bg-emerald-500/20 text-emerald-300';
    }

    if (normalized === 'OUTBID') {
      return 'bg-amber-500/20 text-amber-300';
    }

    if (normalized === 'PENDING') {
      return 'bg-blue-500/20 text-blue-300';
    }

    return 'bg-slate-500/20 text-slate-300';
  };

  const tabs = [
    {
      id: 'all',
      label: 'All',
      count: allCount,
    },
    {
      id: 'winning',
      label: 'Winning',
      count: winningCount,
    },
    {
      id: 'outbid',
      label: 'Outbid',
      count: outbidCount,
    },
    {
      id: 'closed',
      label: 'Closed',
      count: closedCount,
    },
  ];

  if (loading) {
    return (
      <SectionShell
        title="My active bids"
        subtitle="Track your bids across auctions"
      >
        <SkeletonTable />
      </SectionShell>
    );
  }

  if (error) {
    return (
      <SectionShell
        title="My active bids"
        subtitle="Track your bids across auctions"
      >
        <ErrorState
          title="Unable to load bids"
          description={error}
        />
      </SectionShell>
    );
  }

  return (
    <SectionShell
      title="My active bids"
      subtitle="Track your bids across auctions"
    >
      <div className="space-y-5">

        {/* Search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            placeholder="Search by bid ID, auction ID, amount or status..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full max-w-xl rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400/40"
          />
        </div>

        {/* Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setActiveTab(
                  tab.id as
                    | 'all'
                    | 'winning'
                    | 'outbid'
                    | 'closed'
                )
              }
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {tab.label}
              <span className="ml-1 text-xs opacity-75">
                ({tab.count})
              </span>
            </button>
          ))}
        </div>

        {/* Empty */}
        {filteredBids.length === 0 ? (
          <EmptyState
            title={
              bids.length === 0
                ? 'No bids yet'
                : 'No bids found'
            }
            description={
              bids.length === 0
                ? 'Your bids will appear here when you participate in an auction.'
                : 'Try another search or select a different bid status.'
            }
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">

            {filteredBids.map((bid) => {
              const statusType = getBidStatus(bid);

              return (
                <div
                  key={bid.id}
                  className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 transition hover:border-blue-400/30 hover:bg-slate-900/90"
                >
                  {/* Header */}
                  <div className="mb-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                        Auction
                      </p>

                      <p className="mt-1 text-lg font-semibold text-white">
                        Auction #{bid.auctionId}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Bid #{bid.id}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusClass(
                        bid.status
                      )}`}
                    >
                      {getStatusLabel(bid.status)}
                    </span>
                  </div>

                  {/* Details */}
                  <div className="space-y-3">

                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-400">
                        Your bid
                      </span>

                      <span className="text-lg font-semibold text-white">
                        {formatAmount(bid.amount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-400">
                        Status
                      </span>

                      <span className="text-sm font-medium text-white">
                        {getStatusLabel(bid.status)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
                      <span className="text-sm text-slate-400">
                        Placed at
                      </span>

                      <span className="text-right text-sm text-slate-300">
                        {formatDate(bid.placedAt)}
                      </span>
                    </div>

                  </div>

                  {/* Footer */}
                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                    <div className="text-xs text-slate-500">
                      User ID: {bid.userId}
                    </div>

                    <Link
                      to={`/customer/auctions/${bid.auctionId}`}
                      className="rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                    >
                      View Auction
                    </Link>
                  </div>
                </div>
              );
            })}

          </div>
        )}
      </div>
    </SectionShell>
  );
}
export function CustomerWonAuctionsPage() {
  const [wonAuctions, setWonAuctions] = useState<Array<{
    auctionId: number;
    title: string;
    seller: string;
    image: string;
    auctionStatus: string;
    winnerName: string;
    finalPrice: string;
    awardedAt: string;
    bidId: number;
    totalBids: number | null;
    paymentStatus: 'pending' | 'failed';
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 6;

  useEffect(() => {
    let cancelled = false;

    const loadWonAuctions = async () => {
      try {
        setLoading(true);
        setError(null);

        const bids = await getMyBids();
        const winningBids = bids.filter((bid) => {
          const status = String(bid.status || '').toUpperCase();
          return status === 'ACCEPTED' || status === 'WINNING';
        });
        const auctionIds = Array.from(new Set(winningBids.map((bid) => bid.auctionId)));
        const results = await Promise.all(
          auctionIds.map(async (auctionId) => {
            try {
              const winner = await getAuctionWinner(auctionId);
              const winningBid = winningBids.find((bid) => (
                bid.auctionId === auctionId
                && String(bid.bidId ?? bid.id) === String(winner.bidId)
                && Number(bid.userId) === Number(winner.winnerId)
              ));
              if (!winningBid) return null;

              const [auction, auctionBids] = await Promise.all([
                getAuctionById(auctionId),
                getAuctionBids(auctionId).catch((bidError) => {
                  console.warn(`Could not load bid count for winning auction ${auctionId}`, bidError);
                  return null;
                }),
              ]);
              const embeddedImages = Array.isArray(auction.images) ? auction.images : [];
              const primaryEmbeddedImage = embeddedImages.find((image) => image.isPrimary && (image.url || image.imageUrl));
              const firstEmbeddedImage = embeddedImages.find((image) => image.url || image.imageUrl);
              let image = firstAvailableImage(
                primaryEmbeddedImage?.url,
                primaryEmbeddedImage?.imageUrl,
                firstEmbeddedImage?.url,
                firstEmbeddedImage?.imageUrl,
                auction.imageUrl,
                auction.image,
              );
              if (image === '/logo.png') {
                const auctionImages = await getAuctionImages(auction.id).catch(() => []);
                image = firstAvailableImage(auctionImages.find((item) => item.url)?.url);
              }
              if (image === '/logo.png' && auction.productId) {
                const productImages = await getProductImages(auction.productId).catch(() => []);
                image = firstAvailableImage(productImages.find((item) => item.url)?.url);
              }

              return {
                auctionId: auction.id,
                title: auction.title,
                auctionStatus: String(auction.status || 'Unavailable'),
                seller: auction.vendorId ? `Vendor ${auction.vendorId}` : 'Verified seller',
                image,
                winnerName: getWinningBidDisplayName(
                  winner.bidId,
                  [winningBid],
                  { displayName: winner.winnerDisplayName },
                ),
                finalPrice: winner.finalPrice,
                awardedAt: winner.awardedAt,
                bidId: winner.bidId,
                totalBids: auctionBids?.length ?? null,
                paymentAuction: { id: auction.id, productId: auction.productId },
              };
            } catch (auctionError) {
              console.warn(`Could not load winning auction ${auctionId}`, auctionError);
              return null;
            }
          })
        );

        const validResults = results.filter(
          (item): item is NonNullable<typeof item> => item !== null
        );
        let paymentStates = new Map<number, AuctionPaymentState | null>();
        if (validResults.length > 0) {
          try {
            paymentStates = await getAuctionPaymentStates(
              validResults.map(({ paymentAuction }) => paymentAuction),
            );
          } catch (paymentError) {
            console.warn('Could not load winning auction payment states', paymentError);
          }
        }

        const resultsWithPayment = validResults.map(({ paymentAuction, ...auction }) => ({
          ...auction,
          paymentStatus: paymentStates.get(paymentAuction.id)?.paymentStatus ?? 'unavailable' as const,
        }));
        if (resultsWithPayment.some((auction) => auction.paymentStatus === 'unavailable')) {
          throw new Error('Could not verify payment status for one or more auction wins. Please try again.');
        }
        if (!cancelled) {
          setWonAuctions(
            filterUnpaidWinningAuctions(resultsWithPayment)
              .sort((first, second) => Date.parse(second.awardedAt) - Date.parse(first.awardedAt))
          );
          setPage(1);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(
            err?.message || 'Unable to load your won auctions.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadWonAuctions();

    return () => {
      cancelled = true;
    };
  }, []);

  const formatDate = (date?: string) => {
    if (!date) {
      return 'Date unavailable';
    }

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return date;
    }

    return parsed.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const summary = summarizeWinningAuctions(wonAuctions);
  const pageCount = Math.max(1, Math.ceil(wonAuctions.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleAuctions = paginateItems(wonAuctions, currentPage, pageSize);

  if (loading) {
    return (
      <SectionShell
        title="My Winning Auctions"
        subtitle="Auctions you have won and their payment details"
      >
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <SkeletonCard key={index} />)}
        </div>
      </SectionShell>
    );
  }

  if (error) {
    return (
      <SectionShell
        title="My Winning Auctions"
        subtitle="Auctions you have won and their payment details"
      >
        <ErrorState
          title="Unable to load won auctions"
          description={error}
        />
      </SectionShell>
    );
  }

  return (
    <SectionShell
      title="My Winning Auctions"
      subtitle="Auctions you have won and their payment details"
    >
      {wonAuctions.length === 0 ? (
        <div className="text-center">
          <EmptyState
            title="No unpaid winning auctions"
            description="Pending or failed auction payments will appear here. Successfully paid auctions are available in your orders."
          />
          <Link to="/customer/orders" className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800">
            View Orders <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <>
          <section aria-label="Winning auction summary" className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Winning Auctions', value: String(wonAuctions.length), tone: 'text-blue-700' },
              { label: 'Total Winning Value', value: summary.totalWinningValue === null ? 'Unavailable' : formatCurrencyValue(summary.totalWinningValue), tone: 'text-orange-600' },
              { label: 'Payment Pending', value: String(summary.paymentPendingCount), tone: 'text-orange-600' },
              { label: 'Payment Failed', value: String(summary.paymentFailedCount), tone: 'text-rose-700' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <p className="text-xs font-medium text-slate-500 sm:text-sm">{stat.label}</p>
                <p className={`mt-2 break-words text-lg font-bold sm:text-2xl ${stat.tone}`}>{stat.value}</p>
              </div>
            ))}
          </section>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleAuctions.map((auction) => {
              const amount = parseWinningAmount(auction.finalPrice);
              const paymentLabel = auction.paymentStatus === 'pending' ? 'Payment Pending' : 'Payment Failed';
              const winningBadgeLabel = auction.paymentStatus === 'pending' ? 'PAYMENT PENDING' : 'PAYMENT FAILED';

              return (
                <article key={auction.auctionId} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl">
                  <div className="relative flex h-48 items-center justify-center bg-slate-50 sm:h-56">
                    <img src={auction.image} alt={auction.title} loading="lazy" decoding="async" className="h-full w-full object-contain p-4" />
                    <span className={`absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${auction.paymentStatus === 'pending' ? 'bg-orange-100 text-orange-800' : 'bg-rose-100 text-rose-800'}`}>
                      {winningBadgeLabel}
                    </span>
                  </div>

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-wide text-blue-700">{auction.seller}</p>
                        <h2 className="mt-1 break-words text-lg font-bold text-slate-900">{auction.title}</h2>
                        <p className="mt-1 text-xs text-slate-500">Auction #{auction.auctionId}</p>
                      </div>
                    </div>

                    <p className="mt-4 text-sm text-slate-600">
                      Winning bidder: <span className="font-semibold text-slate-900">{auction.winnerName}</span>
                    </p>
                    <div className="mt-4 rounded-2xl bg-gradient-to-r from-blue-700 to-blue-600 p-4 text-white">
                      <p className="text-xs font-medium uppercase tracking-wide text-blue-100">Winning Amount</p>
                      <p className="mt-1 text-2xl font-extrabold text-orange-300">
                        {amount === null ? 'Amount unavailable' : formatCurrencyValue(amount)}
                      </p>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Winning Bid ID</p>
                        <p className="mt-1 font-semibold text-slate-900">#{auction.bidId}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Total bids</p>
                        <p className="mt-1 font-semibold text-slate-900">{auction.totalBids ?? 'Unavailable'}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Auction status</p>
                        <p className="mt-1 break-words font-semibold text-slate-900">{auction.auctionStatus}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="inline-flex items-center gap-1 text-xs text-slate-500"><CalendarDays aria-hidden="true" className="h-3.5 w-3.5" /> Awarded</p>
                        <p className="mt-1 text-xs font-semibold text-slate-900">{formatDate(auction.awardedAt)}</p>
                      </div>
                    </div>

                    <div className={`mt-4 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${auction.paymentStatus === 'pending' ? 'bg-orange-50 text-orange-800' : 'bg-rose-50 text-rose-800'}`}>
                      <span>Payment</span>
                      <span>{paymentLabel}</span>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                      <Link to={`/customer/auctions/${auction.auctionId}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800">
                        View Details <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                      {auction.paymentStatus === 'pending' || auction.paymentStatus === 'failed' ? (
                        <Link to={`/customer/auctions/${auction.auctionId}`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-600">Pay Now</Link>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {pageCount > 1 ? (
            <nav aria-label="Winning auctions pagination" className="mt-6 flex items-center justify-center gap-3">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage === 1} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
                <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Previous
              </button>
              <span className="text-sm text-slate-600">Page {currentPage} of {pageCount}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage === pageCount} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
                Next <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </nav>
          ) : null}
        </>
      )}
    </SectionShell>
  );
}

export function CustomerRecentlyViewedPage() {
  return (
    <SectionShell title="Recently viewed" subtitle="Items you explored recently">
      <EmptyState title="Recently viewed is unavailable" description="The backend does not currently provide recently viewed items." />
    </SectionShell>
  );
}

export function CustomerWatchlistPage() {
  return <WishlistPage />;
}

export function CustomerSavedSearchesPage() {
  return (
    <SectionShell title="Saved searches" subtitle="Search filters you revisit often">
      <EmptyState title="Saved searches unavailable" description="The backend does not currently provide saved search data." />
    </SectionShell>
  );
}

export function CustomerTransactionsPage() {
  const [filterType, setFilterType] = useState<'all' | 'credit' | 'debit'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getTransactions().then(setTransactions).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load transactions.')).finally(() => setLoading(false)); }, []);

  const filteredTransactions = useMemo(() => {
    const query = searchTerm.toLowerCase();
    let filtered = transactions.filter((tx) => `${tx.id ?? ''} ${tx.type ?? ''} ${tx.description ?? ''}`.toLowerCase().includes(query));

    if (filterType === 'credit') filtered = filtered.filter((tx) => tx.type === 'credit');
    if (filterType === 'debit') filtered = filtered.filter((tx) => tx.type !== 'credit');

    return filtered;
  }, [filterType, searchTerm]);

  return (
    <SectionShell title="Wallet transactions" subtitle="Your transaction history and activity">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <input
            type="text"
            placeholder="Search transactions..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
          />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as any)}
            className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
          >
            <option value="all">All</option>
            <option value="credit">Credit</option>
            <option value="debit">Debit</option>
          </select>
        </div>

        {loading ? <p className="text-slate-400">Loading transactions...</p> : error ? <ErrorState title="Unable to load transactions" description={error} /> : filteredTransactions.length === 0 ? (
          <EmptyState title="No transactions found" description="Your wallet transactions will appear here." />
        ) : (
          <div className="space-y-2">
            {filteredTransactions.map((tx) => (
              <Link key={tx.id} to={`#`} className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-4 text-sm text-slate-300 transition hover:bg-slate-900/90">
                <div>
                  <p className="font-semibold text-white">{tx.description || tx.referenceType || tx.type || 'Transaction'}</p>
                  <p className="text-xs text-slate-400">{tx.id ?? tx.referenceId ?? ''}</p>
                </div>
                <div className="text-right">
                  <p className={`font-semibold ${tx.type === 'credit' ? 'text-emerald-400' : 'text-slate-300'}`}>{tx.type === 'credit' ? '+' : '-'}₹{Math.abs(Number(tx.amount ?? 0)).toLocaleString()}</p>
                  <p className="text-xs text-slate-400">{tx.status || 'Processed'}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </SectionShell>
  );
}

export function CustomerAddressesPage() {
  const [addressList, setAddressList] = useState<AddressResponse[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<AddressRequest>({ label: 'Home', fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', country: '', latitude: null, longitude: null, isDefault: true });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const loadAddresses = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await getAddresses();
        setAddressList(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load addresses');
      } finally {
        setLoading(false);
      }
    };
    loadAddresses();
  }, []);

  const handleSave = async () => {
    const payloadResult = buildAddressPayload(form);
    if (typeof payloadResult === 'string') {
      setError(payloadResult);
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      if (editingId) {
        const updated = await updateAddress(editingId, payloadResult);
        setAddressList((prev) => prev.map((a) => (a.id === editingId ? updated : a)));
        setMessage('Address updated successfully');
      } else {
        const created = await createAddress(payloadResult);
        setAddressList((prev) => [...prev, created]);
        setMessage('Address added successfully');
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save address');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (addr: AddressResponse) => {
    setForm({
      fullName: addr.fullName,
      label: 'Home',
      phone: addr.phone,
      addressLine1: addr.addressLine1,
      addressLine2: addr.addressLine2,
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: addr.country,
      latitude: addr.latitude ?? null,
      longitude: addr.longitude ?? null,
      isDefault: addr.isDefault,
    });
    setEditingId(addr.id);
    setShowForm(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this address?')) return;

    try {
      await deleteAddress(id);
      setAddressList((prev) => prev.filter((a) => a.id !== id));
      setMessage('Address deleted successfully');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete address');
    }
  };

  const resetForm = () => {
    setForm({ label: 'Home', fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', country: '', latitude: null, longitude: null, isDefault: true });
    setEditingId(null);
    setShowForm(false);
  };

  const displayAddresses = addressList;

  return (
    <SectionShell title="Addresses" subtitle="Saved delivery destinations">
      <div className="space-y-4">
        {error && <ErrorState title="Address error" description={error} />}
        {message && <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">{message}</div>}

        <button
          onClick={() => {
            if (showForm) resetForm();
            else {
              setShowForm(true);
              setEditingId(null);
            }
          }}
          className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
        >
          + Add address
        </button>

        {showForm && (
          <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-6">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-300">Full name *</span>
                <input
                  value={form.fullName}
                  onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  placeholder="John Doe"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-300">Phone *</span>
                <input
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="9876543210"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Address line 1 *</span>
              <input
                value={form.addressLine1}
                onChange={(e) => setForm((prev) => ({ ...prev, addressLine1: e.target.value }))}
                placeholder="Street address"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Address line 2</span>
              <input
                value={form.addressLine2}
                onChange={(e) => setForm((prev) => ({ ...prev, addressLine2: e.target.value }))}
                placeholder="Apartment, suite, etc."
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
              />
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-300">City *</span>
                <input
                  value={form.city}
                  onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                  placeholder="Bangalore"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-300">State *</span>
                <input
                  value={form.state}
                  onChange={(e) => setForm((prev) => ({ ...prev, state: e.target.value }))}
                  placeholder="Karnataka"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-300">Zip code *</span>
                <input
                  value={form.postalCode}
                  onChange={(e) => setForm((prev) => ({ ...prev, postalCode: e.target.value }))}
                  placeholder="500001"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-300">Country</span>
                <input
                  value={form.country}
                  onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
                  placeholder="India"
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
              </label>
            </div>
            <DeliveryLocationPicker latitude={form.latitude} longitude={form.longitude} selectedAddress={[form.addressLine1, form.addressLine2, form.city, form.state, form.postalCode, form.country].filter(Boolean).join(', ')} onChange={(selection) => setForm((current) => ({ ...current, latitude: selection.latitude, longitude: selection.longitude, ...(selection.address ?? {}) }))} />
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId ? 'Update' : 'Add'} address
              </button>
              <button onClick={resetForm} className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5">
                Cancel
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonCard />
        ) : displayAddresses && displayAddresses.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {displayAddresses.map((addr: any) => (
              <div key={addr.id} className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
                <div>
                  <p className="font-semibold text-white">{addr.fullName || addr.label}</p>
                  <p className="mt-1 text-xs text-slate-400">{addr.phoneNumber}</p>
                  <p className="mt-2">{addr.addressLine1}</p>
                  {addr.addressLine2 && <p>{addr.addressLine2}</p>}
                  <p className="mt-1 text-xs">
                    {addr.city}, {addr.state} {addr.zipCode}
                  </p>
                  {addr.isDefault && <p className="mt-2 text-xs font-medium text-emerald-300">Default address</p>}
                </div>
                <div className="mt-4 flex gap-2">
                  <button onClick={() => handleEdit(addr)} className="text-xs text-blue-400 hover:text-blue-300">
                    Edit
                  </button>
                  <button onClick={() => handleDelete(addr.id)} className="text-xs text-rose-400 hover:text-rose-300">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No addresses" description="Add your first delivery address to get started" />
        )}
      </div>
    </SectionShell>
  );
}

export function CustomerMessagesPage() {
  const [selectedConversation, setSelectedConversation] = useState<ConversationResponse | null>(null);
  const [messageText, setMessageText] = useState('');
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getConversations().then((data) => setConversations(Array.isArray(data) ? data : [])).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load conversations.')).finally(() => setLoading(false));
  }, []);

  const selectConversation = async (conversation: ConversationResponse) => {
    setSelectedConversation(conversation);
    setMessagesLoading(true);
    setError(null);
    try {
      const data = await getMessages(conversation.id);
      setMessages(Array.isArray(data) ? data : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load messages.');
      setMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!selectedConversation || !messageText.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const sent = await sendMessage(selectedConversation.id, messageText.trim());
      setMessages((prev) => [...prev, sent]);
      setMessageText('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <SectionShell title="Messages" subtitle="Direct conversations with sellers and support">
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="rounded-2xl border border-white/10 bg-slate-900/70">
          <div className="border-b border-white/10 p-4">
            <h3 className="text-sm font-semibold text-white">Conversations</h3>
          </div>
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {loading ? <p className="p-4 text-sm text-slate-400">Loading conversations...</p> : error && !selectedConversation ? <p className="p-4 text-sm text-rose-300">{error}</p> : conversations.length === 0 ? <p className="p-4 text-sm text-slate-400">No conversations yet.</p> : conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => void selectConversation(conv)}
                className={`w-full border-l-2 px-4 py-3 text-left text-sm transition ${
                  selectedConversation?.id === conv.id
                    ? 'border-blue-500 bg-blue-600/10 text-white'
                    : 'border-transparent text-slate-300 hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{conv.participantName}</span>
                  {conv.unreadCount > 0 && <span className="rounded-full bg-blue-500/15 px-2 py-1 text-xs text-blue-200">{conv.unreadCount}</span>}
                </div>
                <p className="mt-1 truncate text-xs text-slate-400">{conv.lastMessage || 'No messages yet.'}</p>
                <p className="mt-1 text-xs text-slate-500">{conv.lastMessageAt ? new Date(conv.lastMessageAt).toLocaleString() : ''}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-white/10 bg-slate-900/70">
          {selectedConversation ? (
            <>
              <div className="border-b border-white/10 p-4">
                <h3 className="text-sm font-semibold text-white">{selectedConversation.participantName}</h3>
              </div>
              <div className="flex-1 overflow-y-auto space-y-3 p-4">
                {error ? <p className="text-sm text-rose-300">{error}</p> : messagesLoading ? <p className="text-sm text-slate-400">Loading messages...</p> : messages.length === 0 ? <p className="text-sm text-slate-400">No messages in this conversation yet.</p> : messages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.senderName === 'You' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-xs rounded-2xl px-4 py-2 text-sm ${
                        msg.senderName === 'You'
                          ? 'bg-blue-600 text-white'
                          : 'border border-white/10 bg-white/5 text-slate-300'
                      }`}
                    >
                      <p>{msg.content}</p>
                      <p className="mt-1 text-xs opacity-70">{new Date(msg.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-white/10 p-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') void handleSendMessage(); }}
                    placeholder="Type a message..."
                    className="flex-1 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                  />
                  <button
                    onClick={() => void handleSendMessage()}
                    disabled={sending}
                    className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
                  >
                    {sending ? 'Sending...' : 'Send'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center p-12 text-slate-400">Select a conversation to start messaging</div>
          )}
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerReviewsPage() {
  const [reviews, setReviews] = useState<Array<{ id: number; title?: string; content?: string; rating?: number; customerName?: string; createdAt?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadReviews = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getReviews();
        if (active) {
          setReviews(data.map((item) => ({
            id: item.id ?? 0,
            title: item.title,
            content: item.content,
            rating: item.rating,
            customerName: item.customerName || item.customer?.name || item.customer?.firstName || 'Customer',
            createdAt: item.createdAt,
          })));
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Unable to load reviews.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadReviews();
    return () => { active = false; };
  }, []);

  return (
    <SectionShell title="Reviews" subtitle="Your feedback and seller ratings">
      <div className="space-y-3">
        {loading ? (
          <SkeletonCard />
        ) : error ? (
          <ErrorState title="Unable to load reviews" description={error} />
        ) : reviews.length === 0 ? (
          <EmptyState title="No reviews yet" description="Your public reviews will appear here once you submit them." />
        ) : (
          reviews.map((review) => (
            <div key={review.id} className="rounded-[20px] border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-white">{review.customerName || 'Customer'}</p>
                <p className="text-amber-300">{'★'.repeat(Math.max(1, Math.min(5, Number(review.rating ?? 0))))}</p>
              </div>
              {review.title ? <p className="mt-2 font-medium text-white">{review.title}</p> : null}
              {review.content ? <p className="mt-2">“{review.content}”</p> : null}
              {review.createdAt ? <p className="mt-3 text-xs text-slate-400">{new Date(review.createdAt).toLocaleDateString()}</p> : null}
            </div>
          ))
        )}
      </div>
    </SectionShell>
  );
}

export function CustomerSupportPage() {
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [form, setForm] = useState({ subject: '', description: '', priority: 'Medium' });
  const [localTickets, setLocalTickets] = useState<SupportTicketResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getSupportTickets().then(setLocalTickets).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load support tickets.')).finally(() => setLoading(false)); }, []);

  const handleCreateTicket = async () => {
    if (form.subject && form.description) {
      try {
        const ticket = await createSupportTicket({ subject: form.subject, description: form.description, category: 'GENERAL', priority: form.priority.toLowerCase() as 'low' | 'medium' | 'high' });
        setLocalTickets((prev) => [ticket, ...prev]);
        setForm({ subject: '', description: '', priority: 'Medium' });
        setShowNewTicket(false);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Unable to create support ticket.');
      }
    }
  };

  return (
    <SectionShell title="Support tickets" subtitle="Service requests and dispute updates">
      <div className="space-y-4">
        <button
          onClick={() => setShowNewTicket(!showNewTicket)}
          className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
        >
          + Create ticket
        </button>

        {showNewTicket && (
          <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-6">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Subject</span>
              <input
                value={form.subject}
                onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
                placeholder="What is this about?"
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Priority</span>
              <select
                value={form.priority}
                onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Description</span>
              <textarea
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Describe the issue..."
                className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                rows={4}
              />
            </label>
            <div className="flex gap-2">
              <button onClick={handleCreateTicket} className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500">
                Create ticket
              </button>
              <button onClick={() => setShowNewTicket(false)} className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-300 hover:bg-white/5">
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {loading ? <p className="text-slate-400">Loading support tickets...</p> : error ? <ErrorState title="Unable to load support tickets" description={error} /> : localTickets.length === 0 ? (
            <EmptyState title="No support tickets" description="Create a ticket to get help from our support team." />
          ) : (
            localTickets.map((ticket) => (
              <Link key={ticket.id} to={`#${ticket.id}`} className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-4 text-sm text-slate-300 transition hover:bg-slate-900/90">
                <div>
                  <p className="font-semibold text-white">{ticket.subject}</p>
                  <p className="text-xs text-slate-400">{ticket.id}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${ticket.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-500/20 text-blue-300'}`}>
                  {ticket.status}
                </span>
              </Link>
            ))
          )}
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerInvoicesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'paid' | 'pending'>('all');
  const [invoices, setInvoices] = useState<InvoiceResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getInvoices().then(setInvoices).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load invoices.')).finally(() => setLoading(false)); }, []);

  const filteredInvoices = useMemo(() => {
    const query = searchTerm.toLowerCase();
    let filtered = invoices.filter((inv) => `${inv.id ?? ''} ${inv.invoiceNumber ?? ''} ${inv.totalAmount ?? ''}`.toLowerCase().includes(query));

    if (filterStatus === 'paid') filtered = filtered.filter((inv) => String(inv.status).toLowerCase() === 'paid');
    if (filterStatus === 'pending') filtered = filtered.filter((inv) => String(inv.status).toLowerCase() !== 'paid');

    return filtered;
  }, [filterStatus, searchTerm]);

  return (
    <SectionShell title="Invoices" subtitle="Receipts for your completed purchases">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <input
            type="text"
            placeholder="Search invoices..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
          />
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
          >
            <option value="all">All</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        {loading ? <p className="text-slate-400">Loading invoices...</p> : error ? <ErrorState title="Unable to load invoices" description={error} /> : filteredInvoices.length === 0 ? (
          <EmptyState title="No invoices found" description="Your invoices will appear here." />
        ) : (
          <div className="space-y-2">
            {filteredInvoices.map((invoice) => (
              <div key={invoice.id} className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-4 text-sm text-slate-300 hover:bg-slate-900/90 transition">
                <div>
                  <p className="font-semibold text-white">{invoice.invoiceNumber || invoice.id}</p>
                  <p className="text-xs text-slate-400">{invoice.status || 'Status unavailable'}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-right">
                    <p className="font-semibold text-white">₹{Number(invoice.totalAmount ?? 0).toLocaleString()}</p>
                    <p className="text-xs text-slate-400">
                      {invoice.status || 'Status unavailable'}
                    </p>
                  </span>
                  <button className="text-xs text-blue-400 hover:text-blue-300 px-3 py-1 rounded-full border border-blue-400/30 hover:bg-blue-400/10">
                    View
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SectionShell>
  );
}

export function CustomerSettingsPage() {
  const [settings, setSettings] = useState({
    emailNotifications: true,
    pushNotifications: true,
    auctionReminders: true,
    orderUpdates: true,
    bidUpdates: true,
    twoFactorAuth: true,
    profilePrivate: false,
    marketingEmails: false,
  });
  const [passwordForm, setPasswordForm] = useState({ current: '', new: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);

  const handleToggle = (key: keyof typeof settings) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePasswordChange = () => {
    if (passwordForm.new === passwordForm.confirm && passwordForm.new.length >= 8) {
      // Frontend only - show success
      setPasswordForm({ current: '', new: '', confirm: '' });
      alert('Password changed successfully!');
    }
  };

  return (
    <SectionShell title="Settings" subtitle="Customize your account experience">
      <div className="order-detail-page space-y-5">
        {/* Notification Preferences */}
        <SubtlePanel title="Notification Preferences">
          <div className="space-y-3 text-sm text-slate-300">
            {[
              { key: 'emailNotifications' as const, label: 'Email notifications' },
              { key: 'pushNotifications' as const, label: 'Push notifications' },
              { key: 'auctionReminders' as const, label: 'Auction reminders' },
              { key: 'orderUpdates' as const, label: 'Order updates' },
              { key: 'bidUpdates' as const, label: 'Bid activity' },
              { key: 'marketingEmails' as const, label: 'Marketing emails' },
            ].map((pref) => (
              <div key={pref.key} className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span>{pref.label}</span>
                <button
                  onClick={() => handleToggle(pref.key)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${settings[pref.key] ? 'bg-emerald-600' : 'bg-slate-600'}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${settings[pref.key] ? 'translate-x-6' : 'translate-x-1'}`}
                  />
                </button>
              </div>
            ))}
          </div>
        </SubtlePanel>

        {/* Security */}
        <SubtlePanel title="Security">
          <div className="space-y-4 text-sm text-slate-300">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between">
                <span>Two-factor authentication</span>
                <button
                  onClick={() => handleToggle('twoFactorAuth')}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${settings.twoFactorAuth ? 'bg-emerald-600' : 'bg-slate-600'}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${settings.twoFactorAuth ? 'translate-x-6' : 'translate-x-1'}`}
                  />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="mb-3 font-semibold text-white">Change Password</p>
              <div className="space-y-3">
                <input
                  type="password"
                  placeholder="Current password"
                  value={passwordForm.current}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, current: e.target.value }))}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
                <input
                  type="password"
                  placeholder="New password"
                  value={passwordForm.new}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, new: e.target.value }))}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
                <input
                  type="password"
                  placeholder="Confirm password"
                  value={passwordForm.confirm}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirm: e.target.value }))}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950/50 px-3 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                />
                <button
                  onClick={handlePasswordChange}
                  disabled={!passwordForm.current || !passwordForm.new || passwordForm.new.length < 8}
                  className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Update Password
                </button>
              </div>
            </div>
          </div>
        </SubtlePanel>

        {/* Privacy */}
        <SubtlePanel title="Privacy">
          <div className="space-y-3 text-sm text-slate-300">
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <span>Private profile</span>
              <button
                onClick={() => handleToggle('profilePrivate')}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${settings.profilePrivate ? 'bg-emerald-600' : 'bg-slate-600'}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${settings.profilePrivate ? 'translate-x-6' : 'translate-x-1'}`}
                />
              </button>
            </div>
            <p className="text-xs text-slate-400">When enabled, other users won't see your activity and profile details.</p>
          </div>
        </SubtlePanel>
      </div>
    </SectionShell>
  );
}

// Detail Pages
export function CustomerOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderResponseDto | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<OrderPaymentStatus | 'loading'>('loading');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewStates, setReviewStates] = useState<Record<string, { eligible?: boolean; reviewed?: boolean; loading?: boolean }>>({});

  useEffect(() => {
    let cancelled = false;
    const loadOrder = async () => {
      if (!id || !/^\d+$/.test(id)) {
        setError('Invalid order identifier.');
        setLoading(false);
        return;
      }
      try {
        const orderData = await getOrderById(Number(id));
        if (!cancelled) {
          setOrder(orderData);
          void getOrderPaymentStatus(orderData.id)
            .then((status) => {
              if (!cancelled) setPaymentStatus(status);
            })
            .catch((paymentError) => {
              console.warn(`Could not load payment status for order ${orderData.id}`, paymentError);
              if (!cancelled) setPaymentStatus('unavailable');
            });
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Unable to load order details.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadOrder();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!order || order.orderStatus?.toUpperCase() !== 'DELIVERED' || !order.items?.length) {
      return;
    }

    let isMounted = true;

    const loadReviewStates = async () => {
      const nextState: Record<string, { eligible?: boolean; reviewed?: boolean; loading?: boolean }> = {};
      for (const item of order.items ?? []) {
        const productId = item.productId;
        const orderId = item.orderId ?? order.id;
        if (!productId || !orderId) {
          continue;
        }

        const key = `${orderId}:${productId}`;
        nextState[key] = { loading: true };

        try {
          const reviews = await getProductReviews(productId);
          const reviewed = reviews.some((review) => Number(review.orderId ?? review.productId) === Number(orderId));
          const eligibility = await getReviewEligibility(orderId, productId);
          if (isMounted) {
            nextState[key] = {
              eligible: eligibility.eligible ?? eligibility.canReview ?? true,
              reviewed: reviewed || eligibility.reviewed || false,
              loading: false,
            };
          }
        } catch {
          if (isMounted) {
            nextState[key] = { eligible: false, reviewed: false, loading: false };
          }
        }
      }

      if (isMounted) {
        setReviewStates((current) => ({ ...current, ...nextState }));
      }
    };

    loadReviewStates();

    return () => {
      isMounted = false;
    };
  }, [order]);

  if (loading) return <SectionShell title="Order details" subtitle="Loading order"><SkeletonCard /></SectionShell>;
  if (error || !order) return <SectionShell title="Order details" subtitle="Order unavailable"><ErrorState title="Unable to load order details" description={error || 'Order not found.'} /></SectionShell>;

  const address = order.deliveryAddress;
  const addressValue = (keys: string[]) => {
    if (!address || typeof address !== 'object') return '';
    const addressRecord = address as Record<string, unknown>;
    return String(keys.map((key) => addressRecord[key]).find((value) => value !== undefined && value !== null && value !== '') ?? '');
  };
  const addressLines = typeof address === 'object' && address ? [
    addressValue(['fullName', 'name']),
    addressValue(['phone']),
    addressValue(['addressLine1']),
    addressValue(['addressLine2']),
    [addressValue(['city']), addressValue(['state'])].filter(Boolean).join(', '),
    [addressValue(['postalCode', 'zipCode'])].filter(Boolean).concat(addressValue(['country']) ? [addressValue(['country'])] : []).join(', '),
  ].filter(Boolean) : [];
  const productDisplay = order.items?.map((item) => item.productName || item.name || (item.productId ? `Product #${item.productId}` : 'Product details unavailable')).filter(Boolean).join(', ') || 'Product unavailable';
  const sellerDisplay = order.items?.map((item) => item.vendorName || item.sellerName).filter(Boolean).join(', ') || 'Not provided';
  const isDelivered = order.orderStatus?.toUpperCase() === 'DELIVERED';
  const reviewableItems = (order.items ?? []).filter((item) => item.productId && Number.isFinite(Number(item.productId)));

  return (
    <SectionShell title={`Order ${order.orderNumber || `#${order.id}`}`} subtitle="Order details and tracking information">
      <div className="space-y-6">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300"
        >
          <ChevronLeft className="h-4 w-4" /> Back
        </button>

        <div className="order-detail-layout grid gap-5 lg:grid-cols-3">
          <div className="order-detail-main space-y-5 lg:col-span-2">
            <div className="order-detail-summary rounded-xl border border-white/10 bg-slate-900/70 p-4 shadow-sm sm:p-5">
              <h3 className="mb-3 text-lg font-semibold text-white">Order Summary</h3>
              <div className="space-y-2.5 text-sm text-slate-300">
                <div className="flex items-start justify-between gap-4">
                  <span>Product</span>
                  <span className="max-w-[70%] break-words text-right font-medium text-white">{productDisplay}</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span>Seller</span>
                  <span className="max-w-[70%] break-words text-right font-medium text-white">{sellerDisplay}</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span>Price</span>
                  <span className="shrink-0 font-medium text-white">₹{Number(order.totalAmount).toLocaleString()}</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span>Order Date</span>
                  <span className="max-w-[70%] break-words text-right font-medium text-white">{order.orderDate || 'Not provided'}</span>
                </div>
              </div>

              {reviewableItems.length > 0 ? (
                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="mb-3 text-sm font-semibold text-white">Order items</p>
                  <div className="space-y-2">
                    {reviewableItems.map((item) => {
                      const reviewKey = `${item.orderId ?? order.id}:${item.productId}`;
                      const reviewState = reviewStates[reviewKey] ?? {};
                      const itemName = item.productName || item.name || `Product #${item.productId}`;

                      return (
                        <div key={reviewKey} className="rounded-xl border border-white/10 bg-white/5 p-3">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-medium text-white">{itemName}</p>
                              <p className="text-xs text-slate-400">Qty: {item.quantity || 1}</p>
                            </div>
                            {isDelivered ? (
                              reviewState.loading ? (
                                <span className="text-xs text-slate-400">Checking review status...</span>
                              ) : reviewState.reviewed ? (
                                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">Reviewed</span>
                              ) : reviewState.eligible === false ? (
                                <span className="rounded-full bg-slate-600/20 px-3 py-1 text-xs font-medium text-slate-300">Not eligible</span>
                              ) : (
                                <Link
                                  to={`/customer/review?orderId=${item.orderId ?? order.id}&productId=${item.productId}`}
                                  className="rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300 hover:bg-blue-500/15"
                                >
                                  Write Review
                                </Link>
                              )
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="order-detail-delivery rounded-xl border border-white/10 bg-slate-900/70 p-4 shadow-sm sm:p-5">
              <h3 className="mb-3 text-lg font-semibold text-white">Delivery Information</h3>
              <div className="space-y-2.5 text-sm text-slate-300">
                <div>
                  <p className="text-slate-400">Delivery Address</p>
                  {address ? typeof address === 'string' ? <p className="mt-1 break-words whitespace-pre-wrap leading-6 text-white">{address}</p> : addressLines.length > 0 ? <div className="mt-1 space-y-1 leading-6 text-white">{addressLines.map((line, index) => <p key={`${line}-${index}`} className="break-words">{line}</p>)}</div> : <p className="mt-1 text-white">Address not available</p> : <p className="mt-1 text-white">Address not available</p>}
                </div>
                {address && typeof address === 'object' ? <>
                  <p className="break-words text-slate-300">Latitude: {addressValue(['latitude']) || 'Not available'} · Longitude: {addressValue(['longitude']) || 'Not available'}</p>
                  {Number.isFinite(Number(addressValue(['latitude']))) && Number.isFinite(Number(addressValue(['longitude']))) && addressValue(['latitude']) && addressValue(['longitude'])
                    ? <DirectionsLink latitude={Number(addressValue(['latitude']))} longitude={Number(addressValue(['longitude']))} className="inline-flex min-h-11 items-center font-medium text-blue-300 underline" />
                    : <p className="text-xs text-amber-200">Verified map directions are unavailable because this order snapshot has no coordinates.</p>}
                </> : null}
                {order.trackingNumber ? <div>
                  <p className="text-slate-400">Tracking Number</p>
                  <p className="mt-1 text-white font-mono">{order.trackingNumber}</p>
                </div> : null}
                {order.expectedDeliveryDate ? <div>
                  <p className="text-slate-400">Expected Delivery</p>
                  <p className="mt-1 text-white">{order.expectedDeliveryDate}</p>
                </div> : null}
              </div>
            </div>
          </div>

          <div className="order-detail-sidebar space-y-4">
            <div className="order-detail-status rounded-xl border border-white/10 bg-slate-900/70 p-4 shadow-sm sm:p-5">
              <p className="mb-2 text-sm text-slate-400">Order status</p>
              <span className="inline-flex rounded-full bg-emerald-500/20 px-3 py-1 text-sm font-medium text-emerald-300">
                {order.orderStatus}
              </span>
              <div className="mt-4 border-t border-white/10 pt-4">
                <p className="mb-2 text-sm text-slate-400">Payment status</p>
                <span className={`inline-flex rounded-full border px-3 py-1 text-sm font-medium ${paymentStatus === 'completed'
                  ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200'
                  : paymentStatus === 'failed'
                    ? 'border-rose-400/20 bg-rose-500/10 text-rose-200'
                    : paymentStatus === 'refunded' || paymentStatus === 'unavailable'
                      ? 'border-slate-400/20 bg-slate-500/10 text-slate-300'
                      : 'border-amber-400/20 bg-amber-500/10 text-amber-200'
                }`}>
                  {orderPaymentStatusLabel(paymentStatus)}
                </span>
              </div>
            </div>

            <div className="order-detail-actions rounded-xl border border-white/10 bg-slate-900/70 p-4 shadow-sm sm:p-5">
              <p className="mb-3 text-sm font-semibold text-slate-400">Actions</p>
              <div className="space-y-2">
                <button className="min-h-10 w-full rounded-lg border border-blue-400/30 px-4 py-2 text-sm font-medium text-blue-400 transition hover:bg-blue-400/10 focus:outline-none focus:ring-2 focus:ring-blue-400/40">
                  Track Package
                </button>
                <button className="min-h-10 w-full rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/5 focus:outline-none focus:ring-2 focus:ring-white/20">
                  Contact Support
                </button>
                {order.id ? <InvoicePdfDownloadButton orderId={order.id} label="Download Invoice" /> : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export function CustomerAuctionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  // Core backend states
  const [auctionDetails, setAuctionDetails] = useState<any>(null);
  const [bids, setBids] = useState<any[]>([]);
  const [registrationStatus, setRegistrationStatus] = useState<any>(null);
  const [winner, setWinner] = useState<any>(null);
  const [paymentStatus, setPaymentStatus] = useState<any>(null);
  const [paymentStatusAvailable, setPaymentStatusAvailable] = useState(false);
  const [paymentOrderId, setPaymentOrderId] = useState<number | null>(null);
  const [paymentStatusLoading, setPaymentStatusLoading] = useState(false);

  // UI states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [showBidForm, setShowBidForm] = useState(false);
  const [bidSubmitting, setBidSubmitting] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState('');
  const effectiveAuctionStatus = auctionDetails
    ? getEffectiveAuctionStatus(auctionDetails.status, auctionDetails.startAt, auctionDetails.endAt)
    : null;

  // Helper: Format currency
  const formatCurrency = (value: string | number): string => {
    const numeric = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
    if (Number.isNaN(numeric)) return '₹0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(numeric);
  };

  // Helper: Calculate time remaining
  const calculateTimeRemaining = (endAt?: string, status?: string): string => {
    if (!endAt || !status) return 'Loading...';
    if (status !== 'RUNNING') return status === 'ENDED' ? 'Ended' : status;

    const now = Date.now();
    const end = new Date(endAt).getTime();
    const diff = end - now;

    if (diff <= 0) return 'Ended';
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${hours}h ${minutes}m ${seconds}s left`;
  };

  // Fetch auction details
  const fetchAuctionDetails = async () => {
    if (!id) return;
    try {
      const auctionId = Number(id);
      const auctionData = await getAuctionById(auctionId);
      setAuctionDetails(auctionData);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load auction details');
    }
  };

  // Fetch bids for the auction
  const fetchBids = async () => {
    if (!id) return;
    try {
      const auctionId = Number(id);
      const bidsData = await getAuctionBids(auctionId);
      setBids(bidsData);
    } catch (err: any) {
      console.warn('Failed to load bids:', err?.message);
    }
  };

  // Fetch registration status
  const fetchRegistrationStatus = async () => {
    if (!id) return;
    try {
      const auctionId = Number(id);
      const regStatus = await getAuctionRegistrationStatus(auctionId);
      setRegistrationStatus(regStatus);
    } catch (err: any) {
      console.warn('Failed to load registration status:', err?.message);
    }
  };

  // Fetch winner info (may return 404 if not finalized yet)
  const fetchWinner = async () => {
    if (!id) return;
    try {
      const auctionId = Number(id);
      const winnerData = await getAuctionWinner(auctionId);
      setWinner(winnerData);
    } catch (err: any) {
      // 404 or not-finalized-yet is expected, not an error
      if (err?.message?.includes('404') || err?.message?.includes('not found')) {
        setWinner(null);
      } else {
        console.warn('Failed to load winner:', err?.message);
      }
    }
  };

  // Fetch payment status for auction winner
  const fetchPaymentStatus = async () => {
    if (!id || !winner) return;
    if (!user || Number(user.id) !== Number(winner.winnerId)) return;
    setPaymentStatusLoading(true);
    try {
      const state = await getAuctionPaymentState(Number(id));
      setPaymentStatus({
        status: state.paymentStatus.toUpperCase(),
        orderConfirmed: state.orderConfirmed || state.paid,
      });
      setPaymentOrderId(state.orderId);
      setPaymentStatusAvailable(true);
      if (location.pathname.endsWith('/pay') && state.paid && state.orderId) {
        navigate(`/customer/orders/${state.orderId}`, { replace: true });
      }
    } catch (err: any) {
      console.warn('Failed to load payment status:', err?.message);
      setPaymentStatusAvailable(false);
    } finally {
      setPaymentStatusLoading(false);
    }
  };

  useEffect(() => {
    setWinner(null);
    setPaymentStatus(null);
    setPaymentStatusAvailable(false);
  }, [id]);

  // Initial load: fetch all data
  useEffect(() => {
    const loadAllData = async () => {
      setLoading(true);
      await Promise.all([fetchAuctionDetails(), fetchBids(), fetchRegistrationStatus()]);
      setLoading(false);
    };

    loadAllData();
  }, [id]);

  // After auction loads, check if it's ended to fetch winner
  useEffect(() => {
    if (effectiveAuctionStatus === 'ENDED') {
      fetchWinner();
    }
  }, [effectiveAuctionStatus, id]);

  // After winner loads, fetch payment status if user is winner
  useEffect(() => {
    if (winner && user && Number(user.id) === winner.winnerId) {
      fetchPaymentStatus();
    }
  }, [winner, user, location.pathname, navigate]);

  // Timer: Update time remaining every second
  useEffect(() => {
    if (!auctionDetails) return;

    const interval = setInterval(() => {
      setTimeRemaining(calculateTimeRemaining(auctionDetails.endAt, auctionDetails.status));
    }, 1000);

    return () => clearInterval(interval);
  }, [auctionDetails]);

  // Polling: Refresh auction status while RUNNING
  useEffect(() => {
    if (!auctionDetails || effectiveAuctionStatus !== 'RUNNING') return;

    const pollInterval = setInterval(async () => {
      await fetchAuctionDetails();
      await fetchBids();
    }, 5000); // Poll every 5 seconds

    return () => clearInterval(pollInterval);
  }, [effectiveAuctionStatus, id]);

  // When countdown reaches zero, re-fetch and check if status changed to ENDED
  useEffect(() => {
    if (!auctionDetails || timeRemaining !== '0h 0m 0s left') return;

    (async () => {
      await fetchAuctionDetails();
      await fetchBids();
    })();
  }, [timeRemaining]);

  // Handle place bid
  const handlePlaceBid = async () => {
    if (
      !bidAmount
      || !id
      || !user
      || !auctionDetails
      || effectiveAuctionStatus !== 'RUNNING'
    ) return;

    setBidSubmitting(true);
    try {
      const auctionId = Number(id);
      const bidValue = Number(String(bidAmount).replace(/[^0-9.-]/g, ''));
      const result = await placeBid(auctionId, bidValue);

      // Success: refresh bids and auction details
      await fetchAuctionDetails();
      await fetchBids();

      setBidAmount('');
      setShowBidForm(false);
      // Show success feedback (could use toast here)
      alert('Bid placed successfully!');
    } catch (err: any) {
      alert(`Failed to place bid: ${err?.message || 'Unknown error'}`);
    } finally {
      setBidSubmitting(false);
    }
  };

  if (loading) {
    return (
      <SectionShell title="Loading..." subtitle="Auction details">
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </SectionShell>
    );
  }

  if (error) {
    return (
      <SectionShell title="Error" subtitle="Auction details">
        <ErrorState title="Failed to load auction" description={error} />
      </SectionShell>
    );
  }

  if (!auctionDetails) {
    return (
      <SectionShell title="Not found" subtitle="Auction details">
        <EmptyState title="Auction not found" description="This auction does not exist or has been removed." />
      </SectionShell>
    );
  }

  const currentBidAmount = bids.length > 0
    ? Math.max(...bids.map(b => Number(String(b.amount).replace(/[^0-9.-]/g, '')) || 0))
    : Number(String(auctionDetails.startingPrice).replace(/[^0-9.-]/g, '') || 0);

  const statusLabel = effectiveAuctionStatus === 'RUNNING'
    ? 'Live'
    : effectiveAuctionStatus === 'SCHEDULED'
      ? 'Scheduled'
      : effectiveAuctionStatus === 'ENDED'
        ? 'Ended'
        : 'Cancelled';
  const isAuctionEnded = effectiveAuctionStatus === 'ENDED' || effectiveAuctionStatus === 'CANCELLED';
  const isUserWinner = winner && user && Number(user.id) === winner.winnerId;
  const isVerifiedPaidWinner = isUserWinner && isPaidStatus(paymentStatus?.status);
  const isRegistered = registrationStatus?.registered === true || registrationStatus?.paid === true;
  const canBid = effectiveAuctionStatus === 'RUNNING' && isRegistered && user;

  return (
    <SectionShell title={auctionDetails.title} subtitle="Auction details and bidding">
      <div className="space-y-6">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300">
          <ChevronLeft className="h-4 w-4" /> Back
        </button>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="mb-4">
              <CustomerLiveAuctionPlayer key={Number(id)} auctionId={Number(id)} />
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 overflow-hidden">
              <div className="w-full h-96 bg-slate-950 rounded-lg mb-6 flex items-center justify-center">
                <span className="text-slate-400">Auction Image</span>
              </div>
              <h2 className="text-2xl font-semibold text-white mb-2">{auctionDetails.title}</h2>
              <p className="text-slate-300">{auctionDetails.description}</p>
              <div className="mt-6 space-y-3 text-sm text-slate-300">
                <p><span className="text-slate-400">Start Price:</span> {formatCurrency(auctionDetails.startingPrice)}</p>
                <p><span className="text-slate-400">Status:</span> <span className={isVerifiedPaidWinner ? 'text-orange-400' : isAuctionEnded ? 'text-amber-400' : 'text-emerald-400'}>{isVerifiedPaidWinner ? 'WON' : statusLabel}</span></p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6">
              <p className="text-sm text-slate-400 mb-1">Current Bid</p>
              <p className="text-3xl font-semibold text-white">{formatCurrency(currentBidAmount)}</p>
              <p className="text-sm text-slate-400 mt-2">{bids.length} bids</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6">
              <p className="text-sm text-slate-400 mb-2">Time Remaining</p>
              <p className={`text-lg font-semibold ${isAuctionEnded ? 'text-amber-300' : 'text-amber-300'}`}>
                {timeRemaining || calculateTimeRemaining(auctionDetails.endAt, auctionDetails.status)}
              </p>
            </div>

            {/* Registration Status */}
            {!isAuctionEnded && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6">
                <p className="text-sm text-slate-400 mb-2">Registration</p>
                {isRegistered ? (
                  <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-3 py-1 text-sm font-medium">
                    Registered
                  </span>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-slate-300">Register to bid</p>
                    <Link
                      to={`/customer/auctions/${id}/register`}
                      className="block text-center rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
                    >
                      Register Now
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Bid Form */}
            {!isAuctionEnded && isRegistered && (
              <>
                <button
                  onClick={() => setShowBidForm(!showBidForm)}
                  disabled={!canBid}
                  className={`w-full rounded-full px-4 py-3 text-sm font-medium text-white transition ${
                    canBid
                      ? 'bg-blue-600 hover:bg-blue-500'
                      : 'bg-slate-600 cursor-not-allowed opacity-60'
                  }`}
                >
                  {canBid ? 'Place Bid' : 'Register to Bid'}
                </button>

                {showBidForm && (
                  <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
                    <input
                      type="number"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      placeholder={`Min bid: ${formatCurrency(currentBidAmount + 1000)}`}
                      className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white outline-none focus:border-blue-400/40"
                    />
                    <button
                      onClick={handlePlaceBid}
                      disabled={bidSubmitting || !bidAmount}
                      className="w-full rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {bidSubmitting ? 'Placing bid...' : 'Confirm Bid'}
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Auction Ended Info */}
            {isAuctionEnded && (
              <div className="rounded-2xl border border-white/10 bg-amber-500/10 p-6">
                <p className="text-sm text-amber-300 font-semibold">Auction Ended</p>
                <p className="text-sm text-amber-200 mt-2">This auction has ended. Bidding is no longer available.</p>
              </div>
            )}

            {/* Winner Info */}
            {isAuctionEnded && winner && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6">
                <p className="text-sm font-semibold text-emerald-300">Winner</p>
                <div className="mt-3 space-y-2 text-sm text-emerald-100">
                  <p><span className="text-emerald-200">Winning Bidder:</span> {getWinningBidDisplayName(
                    winner.bidId,
                    bids,
                    { displayName: winner.winnerDisplayName },
                  )}</p>
                  <p><span className="text-emerald-200">Final Price:</span> {formatCurrency(winner.finalPrice)}</p>
                  <p><span className="text-emerald-200">Bid ID:</span> {winner.bidId}</p>
                  <p><span className="text-emerald-200">Awarded:</span> {new Date(winner.awardedAt).toLocaleString()}</p>
                </div>
              </div>
            )}

            {/* Payment Section for Winner */}
            {isUserWinner && isAuctionEnded && (
              <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-6">
                <p className="text-sm font-semibold text-blue-300">Winner Payment</p>
                {paymentStatusLoading ? (
                  <div className="mt-3 rounded-full bg-white/10 text-slate-300 px-3 py-2 text-sm font-medium text-center">Checking payment status...</div>
                ) : isPaidStatus(paymentStatus?.status) ? (
                  <div className="mt-3 space-y-2 rounded-2xl bg-emerald-500/20 px-3 py-3 text-center text-sm font-medium text-emerald-300">
                    <p className="font-bold text-orange-300">WON</p>
                    <p>Payment Completed</p>
                    {paymentStatus?.orderConfirmed ? <p>Order Confirmed</p> : null}
                    {paymentOrderId ? <button type="button" onClick={() => navigate(`/customer/orders/${paymentOrderId}`)} className="underline">View Order</button> : null}
                  </div>
                ) : (
                  <>
                    <p className="mt-2 text-sm font-semibold text-orange-200">
                      {!paymentStatusAvailable
                        ? 'Payment status unavailable'
                        : paymentStatus?.status === 'FAILED'
                          ? 'Payment Failed'
                          : paymentStatus?.status === 'REFUNDED'
                            ? 'Payment Refunded'
                            : 'Payment Pending'}
                    </p>
                    <p className="text-sm text-blue-100 mt-2">Amount: {formatCurrency(winner.finalPrice)}</p>
                    <button
                      type="button"
                      onClick={() => navigate(`/auction/${id}`)}
                      className="mt-3 block w-full rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
                    >
                      Pay Now
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bid History */}
        {bids.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Bid History</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {[...bids].reverse().map((bid, idx) => (
                <div key={idx} className="flex justify-between items-center text-sm text-slate-300 border-b border-white/5 pb-2">
                  <span>Bid #{bid.id}</span>
                  <span className="font-semibold text-white">{formatCurrency(bid.amount)}</span>
                  <span className="text-xs text-slate-500">{new Date(bid.placedAt).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </SectionShell>
  );
}

export function VendorBusinessInfoPage() {
  const [verification, setVerification] = useState<{ businessDetails?: { status?: string; lastUpdated?: string; remarks?: string | null } } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await getVendorVerificationStatus();
        if (active) {
          setVerification(response);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load business verification status.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <SectionShell title="Business information" subtitle="Set your storefront identity and legal profile">
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <SubtlePanel title="Store identity">
          <div className="space-y-3 text-sm text-slate-300">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Business details: {verification?.businessDetails?.status ?? 'PENDING'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Last updated: {verification?.businessDetails?.lastUpdated ?? 'Not available'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Remarks: {verification?.businessDetails?.remarks ?? 'No remarks'}</div>
          </div>
        </SubtlePanel>
        <SubtlePanel title="Trust signals">
          <div className="rounded-[20px] border border-white/10 bg-gradient-to-br from-emerald-600/10 to-blue-500/10 p-5 text-sm text-slate-300">
            <p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-emerald-300" /> {loading ? 'Loading vendor status…' : error ? 'Verification unavailable' : verification?.businessDetails?.status === 'COMPLETE' ? 'Verified business profile recognised by buyers' : 'Business verification is still pending'}</p>
            <p className="mt-3">{error ? error : 'Your brand highlights are live on product pages and auction listings once backend verification is complete.'}</p>
          </div>
        </SubtlePanel>
      </div>
    </SectionShell>
  );
}

export function VendorGstPage() {
  const [verification, setVerification] = useState<{ gstAndBank?: { status?: string; lastUpdated?: string; remarks?: string | null } } | null>(null);
  const [profile, setProfile] = useState<VendorProfileResponse | null>(null);
  const [gstNumber, setGstNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [vendorProfile, status] = await Promise.all([getVendorProfile(), getVendorVerificationStatus()]);
      setProfile(vendorProfile);
      setGstNumber(vendorProfile.gstNumber ?? vendorProfile.gst ?? '');
      setVerification(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load GST and bank status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveGst = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const nextProfile = await updateVendorProfile({ gstNumber: gstNumber.trim(), gst: gstNumber.trim() });
      setProfile((current) => ({ ...(current ?? { id: 0 }), ...nextProfile, gstNumber: nextProfile.gstNumber ?? nextProfile.gst ?? gstNumber.trim(), gst: nextProfile.gst ?? nextProfile.gstNumber ?? gstNumber.trim() }));
      setMessage('GST details saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save GST details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionShell title="GST details" subtitle="Tax compliance information for your seller account">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <div className="grid gap-3 md:grid-cols-2">
          {[
            `GST and bank status: ${verification?.gstAndBank?.status ?? 'PENDING'}`,
            `Last updated: ${verification?.gstAndBank?.lastUpdated ?? 'Not available'}`,
            `Remarks: ${verification?.gstAndBank?.remarks ?? 'No remarks'}`,
          ].map((item) => <div key={item} className="rounded-2xl border border-white/10 bg-white/5 p-4">{item}</div>)}
        </div>

        <div className="mt-6 rounded-[24px] border border-white/10 bg-slate-950/50 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-white">GST number</h3>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] uppercase tracking-[0.2em] text-slate-300">{profile?.gstNumber || profile?.gst ? 'Saved' : 'Optional'}</span>
          </div>

          <label className="mt-4 block">
            <span className="mb-2 block text-sm font-medium text-slate-300">GST / tax ID</span>
            <input type="text" value={gstNumber} onChange={(event) => setGstNumber(event.target.value)} placeholder="Enter GST number or leave blank" className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/40" />
          </label>

          <div className="mt-4 flex flex-wrap gap-3">
            <PrimaryButton disabled={saving || loading} onClick={saveGst}>{saving ? 'Saving…' : 'Save GST details'}</PrimaryButton>
          </div>

          <p className="mt-3 text-xs text-slate-400">GST is optional for onboarding, but it helps with compliance and tax reporting.</p>
        </div>

        {message ? <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">{message}</div> : null}
        {error && <div className="mt-4"><ErrorState title="Verification error" description={error} /></div>}
        {loading && <div className="mt-4"><SkeletonCard /></div>}
      </div>
    </SectionShell>
  );
}

export function VendorBankPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<VendorProfileResponse | null>(null);
  const [bankRecord, setBankRecord] = useState<VendorBankRecord | null>(null);
  const [bankProofFile, setBankProofFile] = useState<File | null>(null);
  const [form, setForm] = useState({ accountHolderName: '', bankName: '', accountNumber: '', ifscCode: '', branchName: '' });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [vendorProfile, vendorBank] = await Promise.all([
          getVendorProfile(),
          getVendorBankRecord(),
        ]);
        if (!active) return;
        setProfile(vendorProfile);
        setBankRecord(vendorBank);

        setForm({
          accountHolderName: vendorBank?.accountHolderName ?? vendorBank?.account_holder_name ?? vendorProfile.accountHolderName ?? vendorProfile.account_holder_name ?? '',
          bankName: vendorBank?.bankName ?? vendorBank?.bank_name ?? vendorProfile.bankName ?? vendorProfile.bank_name ?? '',
          accountNumber: vendorBank?.accountNumber ?? vendorBank?.bankAccountNumber ?? vendorBank?.bank_account_number ?? vendorProfile.accountNumber ?? vendorProfile.bankAccountNumber ?? vendorProfile.bank_account_number ?? '',
          ifscCode: vendorBank?.ifsc ?? vendorBank?.ifsc_code ?? vendorBank?.ifscCode ?? vendorProfile.ifsc ?? vendorProfile.ifsc_code ?? vendorProfile.ifscCode ?? '',
          branchName: vendorBank?.branch ?? vendorBank?.branch_name ?? vendorBank?.branchName ?? vendorProfile.branchName ?? vendorProfile.branch_name ?? vendorProfile.bankBranch ?? vendorProfile.bank_branch ?? '',
        });
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load bank details.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  const saveBankDetails = async () => {
    const cleaned = {
      accountHolderName: form.accountHolderName.trim(),
      accountNumber: form.accountNumber.trim(),
      bankName: form.bankName.trim(),
      ifsc: form.ifscCode.trim(),
      branch: form.branchName.trim(),
    };

    if (!cleaned.bankName || !cleaned.accountNumber || !cleaned.ifsc || !cleaned.branch) {
      setError('Bank name, account number, IFSC and branch are required for payouts.');
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const payload = {
        accountHolderName: cleaned.accountHolderName,
        bankName: cleaned.bankName,
        accountNumber: cleaned.accountNumber,
        ifsc: cleaned.ifsc,
        branch: cleaned.branch,
      };

      await saveVendorBankRecord(payload);

      const refreshed = await getVendorBankRecord();
      setBankRecord(refreshed);
      setProfile((current) => ({
        ...(current ?? { id: 0 }),
        accountHolderName: refreshed?.accountHolderName ?? refreshed?.account_holder_name ?? cleaned.accountHolderName,
        bankName: refreshed?.bankName ?? refreshed?.bank_name ?? cleaned.bankName,
        accountNumber: refreshed?.accountNumber ?? refreshed?.bankAccountNumber ?? cleaned.accountNumber,
        ifsc: refreshed?.ifsc ?? refreshed?.ifscCode ?? cleaned.ifsc,
        branch: refreshed?.branch ?? refreshed?.branchName ?? cleaned.branch,
        account_holder_name: refreshed?.accountHolderName ?? refreshed?.account_holder_name ?? cleaned.accountHolderName,
        bank_name: refreshed?.bankName ?? refreshed?.bank_name ?? cleaned.bankName,
        bank_account_number: refreshed?.accountNumber ?? refreshed?.bankAccountNumber ?? cleaned.accountNumber,
        ifsc_code: refreshed?.ifsc ?? refreshed?.ifscCode ?? cleaned.ifsc,
        branch_name: refreshed?.branch ?? refreshed?.branchName ?? cleaned.branch,
      }));
      setForm({
        accountHolderName: refreshed?.accountHolderName ?? refreshed?.account_holder_name ?? cleaned.accountHolderName,
        bankName: refreshed?.bankName ?? refreshed?.bank_name ?? cleaned.bankName,
        accountNumber: refreshed?.accountNumber ?? refreshed?.bankAccountNumber ?? cleaned.accountNumber,
        ifscCode: refreshed?.ifsc ?? refreshed?.ifscCode ?? cleaned.ifsc,
        branchName: refreshed?.branch ?? refreshed?.branchName ?? cleaned.branch,
      });
      setMessage('Bank details saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save bank details.');
    } finally {
      setSaving(false);
    }
  };

  const hasBankDetails = Boolean(profile?.bankAccountNumber || profile?.accountNumber || bankRecord?.accountNumber || form.accountNumber.trim());
  const hasRequiredBankFields = Boolean(form.bankName.trim() && form.accountNumber.trim() && form.ifscCode.trim() && form.branchName.trim());

  return (
    <SectionShell title="Bank details" subtitle="Secure payout and settlement setup">
      <button type="button" onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/10">
        <ChevronLeft className="h-4 w-4" /> Back
      </button>
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <div className="mt-6 rounded-[24px] border border-white/10 bg-slate-950/50 p-5">
          <h3 className="text-lg font-semibold text-white">Saved bank account</h3>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Account holder: {bankRecord?.accountHolderName ?? bankRecord?.account_holder_name ?? 'Not provided yet'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Bank name: {bankRecord?.bankName || profile?.bankName || 'Not provided yet'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Account number: {bankRecord?.accountNumber || bankRecord?.bankAccountNumber || profile?.accountNumber || profile?.bankAccountNumber || 'Not provided yet'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">IFSC: {bankRecord?.ifsc || bankRecord?.ifscCode || profile?.ifsc || profile?.ifscCode || 'Not provided yet'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:col-span-2">Branch: {bankRecord?.branch || bankRecord?.branchName || bankRecord?.bankBranch || profile?.branchName || profile?.bankBranch || 'Not provided yet'}</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:col-span-2">Bank proof: {bankRecord?.bankProofName || bankRecord?.bankDocumentName || profile?.bankProofName || profile?.bankDocumentName || 'Not provided yet'}{(bankRecord?.bankProofUrl || bankRecord?.bankDocumentUrl || profile?.bankProofUrl || profile?.bankDocumentUrl) ? <a href={bankRecord?.bankProofUrl || bankRecord?.bankDocumentUrl || profile?.bankProofUrl || profile?.bankDocumentUrl} target="_blank" rel="noreferrer" className="ml-2 text-emerald-300 underline">View</a> : null}</div>
          </div>
        </div>

        <div className="mt-6 rounded-[24px] border border-white/10 bg-slate-950/50 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-white">Update bank details</h3>
            {!hasBankDetails && <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] uppercase tracking-[0.2em] text-amber-200">Required for payouts</span>}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Account holder name</span>
              <input value={form.accountHolderName} onChange={(event) => setForm((current) => ({ ...current, accountHolderName: event.target.value }))} className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/40" placeholder="Name as per bank account" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Bank name</span>
              <input value={form.bankName} onChange={(event) => setForm((current) => ({ ...current, bankName: event.target.value }))} className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/40" placeholder="e.g. SBI" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Account number</span>
              <input value={form.accountNumber} onChange={(event) => setForm((current) => ({ ...current, accountNumber: event.target.value }))} className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/40" placeholder="Enter account number" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">IFSC code</span>
              <input value={form.ifscCode} onChange={(event) => setForm((current) => ({ ...current, ifscCode: event.target.value }))} className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/40" placeholder="e.g. SBIN0001234" />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-slate-300">Branch name</span>
              <input value={form.branchName} onChange={(event) => setForm((current) => ({ ...current, branchName: event.target.value }))} className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/40" placeholder="Branch / location" />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-slate-300">Bank proof</span>
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,pdf"
                onChange={(event) => setBankProofFile(event.target.files?.[0] ?? null)}
                className="w-full rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-3 text-sm text-white outline-none file:mr-3 file:rounded-full file:border-0 file:bg-emerald-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
              />
              <span className="mt-2 block text-xs text-slate-400">Bank proof upload is currently separate from /api/vendors/me/bank and is not sent in the bank save payload until backend support is added.</span>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <PrimaryButton disabled={saving || loading || !hasRequiredBankFields} onClick={saveBankDetails}>{saving ? 'Saving…' : 'Save bank details'}</PrimaryButton>
            {!hasRequiredBankFields && <span className="self-center text-xs text-amber-200">Complete the required bank fields before payout is enabled.</span>}
          </div>
        </div>

        {message ? <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">{message}</div> : null}
        {error && <div className="mt-4"><ErrorState title="Bank update error" description={error} /></div>}
        {loading && <div className="mt-4"><SkeletonCard /></div>}
      </div>
    </SectionShell>
  );
}

export function VendorIdentityPage() {
  const [verification, setVerification] = useState<{ identityVerification?: { status?: string; lastUpdated?: string; remarks?: string | null } } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await getVendorVerificationStatus();
        if (active) {
          setVerification(response);
        }
      } catch {
        // keep section visible and show pending when backend is unavailable
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <SectionShell title="Identity verification" subtitle="Complete KYC for higher trust and limits">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p className={statusTone(verification?.identityVerification?.status)}>Identity verification status: {verification?.identityVerification?.status ?? 'PENDING'}</p>
        <p className="mt-3">Last updated: {verification?.identityVerification?.lastUpdated ?? 'Not available'}</p>
        <p className="mt-3">Remarks: {verification?.identityVerification?.remarks ?? 'No remarks'}</p>
      </div>
    </SectionShell>
  );
}

export function VendorStoreVerificationPage() {
  const [verification, setVerification] = useState<{ businessDetails?: { status?: string; lastUpdated?: string; remarks?: string | null }; gstAndBank?: { status?: string }; identityVerification?: { status?: string } } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await getVendorVerificationStatus();
        if (active) {
          setVerification(response);
        }
      } catch {
        // do not invent status
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <SectionShell title="Store verification" subtitle="Your storefront quality standards and review status">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <div className="grid gap-3 md:grid-cols-3">
          {[
            { label: 'Business details', value: verification?.businessDetails?.status ?? 'PENDING' },
            { label: 'GST and bank', value: verification?.gstAndBank?.status ?? 'PENDING' },
            { label: 'Identity verification', value: verification?.identityVerification?.status ?? 'PENDING' },
          ].map((step) => (
            <div key={step.label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-slate-400">{step.label}</p>
              <p className={`mt-2 font-semibold ${statusTone(step.value)}`}>{step.value}</p>
            </div>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}

export function VendorStoreProfilePage() {
  return (
    <SectionShell title="Store profile" subtitle="Present your brand experience to buyers">
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <SubtlePanel title="Storefront overview">
          <div className="space-y-3 text-sm text-slate-300">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Store rating: 4.9</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Response time: under 1 hour</div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">Fulfillment: 98% on time</div>
          </div>
        </SubtlePanel>
        <SubtlePanel title="Promotion highlights">
          <div className="rounded-[20px] border border-white/10 bg-gradient-to-br from-blue-600/10 to-amber-500/10 p-5 text-sm text-slate-300">
            <p className="flex items-center gap-2"><Store className="h-4 w-4 text-blue-300" /> Featured premium listings and premium shipping packages</p>
          </div>
        </SubtlePanel>
      </div>
    </SectionShell>
  );
}

export function VendorStoreSettingsPage() {
  return (
    <SectionShell title="Store settings" subtitle="Tune storefront visibility and buyer experience">
      <div className="grid gap-4 md:grid-cols-2">
        {['Shipping policy', 'Return policy', 'Inventory alerts', 'Auction visibility'].map((setting) => (
          <div key={setting} className="rounded-[20px] border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">{setting}</div>
        ))}
      </div>
    </SectionShell>
  );
}

export function VendorSubscriptionPage() {
  return (
    <SectionShell title="Subscription" subtitle="Your marketplace plan and feature access">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-slate-300">
        <p className="text-lg font-semibold text-white">Premium Seller Plan</p>
        <p className="mt-2">Includes advanced analytics, live auction promotions, and priority support.</p>
      </div>
    </SectionShell>
  );
}

export function VendorWalletPage() {
  const [balance, setBalance] = useState<WithdrawalBalance | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [revenue, setRevenue] = useState<Awaited<ReturnType<typeof getVendorRevenue>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revenueError, setRevenueError] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      const [balanceResult, withdrawalResult, revenueResult] = await Promise.allSettled([
        getVendorWithdrawalBalance(),
        getVendorWithdrawals(),
        getVendorRevenue(),
      ]);
      if (active) {
        if (balanceResult.status === 'fulfilled') setBalance(balanceResult.value);
        else setError(balanceResult.reason instanceof Error ? balanceResult.reason.message : 'Unable to load vendor balance.');
        if (withdrawalResult.status === 'fulfilled') setWithdrawals(withdrawalResult.value);
        else setError((current) => current || (withdrawalResult.reason instanceof Error ? withdrawalResult.reason.message : 'Unable to load withdrawal history.'));
        if (revenueResult.status === 'fulfilled') setRevenue(revenueResult.value);
        else setRevenueError(revenueResult.reason instanceof Error ? revenueResult.reason.message : 'Revenue data is unavailable.');
      }
      if (active) {
        setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  const availableBalance = balance?.availableBalance ?? balance?.balance;
  const withdrawnStatuses = new Set(['PAID', 'COMPLETED', 'SUCCESS', 'SETTLED']);
  const withdrawnAmount = withdrawals
    .filter((withdrawal) => withdrawnStatuses.has(String(withdrawal.status || '').toUpperCase()))
    .reduce((sum, withdrawal) => sum + (Number(withdrawal.amount) || 0), 0);
  const visibleWithdrawals = withdrawals.filter((withdrawal) => {
    const date = String(withdrawal.requestedAt || withdrawal.createdAt || '').slice(0, 10);
    return (!fromDate || !date || date >= fromDate) && (!toDate || !date || date <= toDate);
  });

  return (
    <SectionShell title="Wallet" subtitle="Balance, earnings and payout requests" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Wallet' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-4">
          <div className="flex justify-end"><Link to="/vendor/withdraw" className="inline-flex min-h-11 items-center rounded-xl bg-[#155EEF] px-4 text-sm font-semibold text-white hover:bg-blue-700">Request withdrawal</Link></div>
          {error ? <div role="alert"><ErrorState title="Wallet data unavailable" description={error} /></div> : null}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Available balance', value: availableBalance == null ? '—' : toMoney(availableBalance), tone: 'blue' },
              { label: 'Pending balance', value: balance?.pendingBalance == null ? '—' : toMoney(balance.pendingBalance), tone: 'orange' },
              { label: 'Total earnings', value: revenue ? toMoney(revenue.totalRevenue) : '—', tone: 'green' },
              { label: 'Withdrawn', value: loading ? '—' : toMoney(withdrawnAmount), tone: 'slate' },
            ].map((metric) => <Card key={metric.label} className="p-4"><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className={`mt-1 text-xl font-bold ${metric.tone === 'blue' ? 'text-blue-700' : metric.tone === 'orange' ? 'text-orange-700' : metric.tone === 'green' ? 'text-emerald-700' : 'text-[#101B45]'}`}>{loading ? '—' : metric.value}</p></Card>)}
          </div>

          {revenueError ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">Earnings summary unavailable: {revenueError}</p> : null}

          <Card className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-slate-950">Withdrawal history</h2><p className="text-xs text-slate-600">Payout statuses and amounts are supplied by the vendor withdrawals service.</p></div><div className="flex flex-wrap gap-2"><label className="text-xs text-slate-600">From<input aria-label="Filter withdrawals from date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 min-h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800" /></label><label className="text-xs text-slate-600">To<input aria-label="Filter withdrawals to date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-1 min-h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800" /></label></div></div>
            {loading ? <SkeletonTable /> : visibleWithdrawals.length === 0 ? <EmptyState title={withdrawals.length === 0 ? 'No withdrawal requests yet' : 'No withdrawals match these dates'} description={withdrawals.length === 0 ? 'Withdrawal requests and their statuses will appear here.' : 'Adjust the date range to view other requests.'} /> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600"><tr>{['Request', 'Date', 'Amount', 'Status'].map((heading) => <th key={heading} className="px-3 py-3">{heading}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">{visibleWithdrawals.map((withdrawal) => <tr key={withdrawal.id}><td className="px-3 py-3 font-semibold text-slate-900">#{withdrawal.id}</td><td className="px-3 py-3">{withdrawal.requestedAt || withdrawal.createdAt ? new Date(String(withdrawal.requestedAt || withdrawal.createdAt)).toLocaleDateString('en-IN') : '—'}</td><td className="px-3 py-3 font-semibold text-slate-900">{withdrawal.amount == null ? '—' : toMoney(withdrawal.amount)}</td><td className="px-3 py-3"><Badge className={String(withdrawal.status || '').toLowerCase() === 'pending' ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-blue-700'}>{withdrawal.status || 'Unknown'}</Badge></td></tr>)}</tbody>
                </table>
              </div>
            )}
          </Card>
          <Card className="border-orange-100 bg-orange-50/60 p-4"><h2 className="font-semibold text-slate-900">Transaction statements</h2><p className="mt-1 text-sm text-slate-700">A vendor-specific transaction and statement endpoint is not available in the current frontend APIs. Customer wallet records are intentionally not shown here.</p></Card>
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorWithdrawPage() {
  const [balance, setBalance] = useState<WithdrawalBalance | null>(null);
  const [bankRecord, setBankRecord] = useState<VendorBankRecord | null>(null);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [withdrawalBalanceResult, vendorBankResult] = await Promise.allSettled([
          getVendorWithdrawalBalance(),
          getVendorBankRecord(),
        ]);

        if (!active) return;

        if (withdrawalBalanceResult.status === 'fulfilled') {
          setBalance(withdrawalBalanceResult.value);
        } else if (withdrawalBalanceResult.reason instanceof Error) {
          setBalance({ availableBalance: 0, balance: 0 });
        }

        if (vendorBankResult.status === 'fulfilled') {
          setBankRecord(vendorBankResult.value);
        } else {
          setBankRecord(null);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load your balance and bank details.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  const accountHolderName = String(bankRecord?.accountHolderName ?? bankRecord?.account_holder_name ?? '').trim();
  const bankName = String(bankRecord?.bankName ?? bankRecord?.bank_name ?? '').trim();
  const accountNumber = String(bankRecord?.accountNumber ?? bankRecord?.bankAccountNumber ?? bankRecord?.bank_account_number ?? '').trim();
  const ifsc = String(bankRecord?.ifsc ?? bankRecord?.ifscCode ?? bankRecord?.ifsc_code ?? '').trim();
  const branch = String(bankRecord?.branch ?? bankRecord?.branchName ?? bankRecord?.branch_name ?? bankRecord?.bankBranch ?? bankRecord?.bank_branch ?? '').trim();
  const hasCompleteBankDetails = Boolean(accountHolderName && bankName && accountNumber && ifsc && branch);
  const maskedAccountNumber = accountNumber ? `******${accountNumber.slice(-4)}` : 'Not provided yet';

  const submitWithdrawal = async () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid withdrawal amount.');
      return;
    }

    if (!hasCompleteBankDetails) {
      setError('Add your bank details before requesting a payout.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await createVendorWithdrawal(numericAmount);
      setAmount('');
      setMessage('Withdrawal request submitted successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit withdrawal.');
    } finally {
      setSubmitting(false);
    }
  };

  const availableBalance = balance?.availableBalance ?? balance?.balance ?? 0;

  return (
    <SectionShell title="Withdraw" subtitle="Transfer your earnings securely" breadcrumbs={[{ label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Withdraw' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="flex-1">
          <Card>
            {loading ? <SkeletonCard /> : (
              <>
                <p className="text-lg font-semibold text-white">Available balance: {toMoney(availableBalance)}</p>
                <p className="mt-2 text-sm text-slate-300">Pending: {toMoney(balance?.pendingBalance)} • Settled: {toMoney(balance?.settledBalance)}</p>
                {bankRecord ? (
                  <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/40 p-4">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-300">Saved bank account</h3>
                    <div className="mt-3 space-y-2 text-sm text-slate-200">
                      <p><span className="text-slate-400">Account holder:</span> {accountHolderName || 'Not provided yet'}</p>
                      <p><span className="text-slate-400">Bank name:</span> {bankName || 'Not provided yet'}</p>
                      <p><span className="text-slate-400">Account number:</span> {maskedAccountNumber}</p>
                      <p><span className="text-slate-400">IFSC:</span> {ifsc || 'Not provided yet'}</p>
                      <p><span className="text-slate-400">Branch:</span> {branch || 'Not provided yet'}</p>
                    </div>
                  </div>
                ) : null}
              </>
            )}
            {!bankRecord && !loading ? (
              <div className="mt-4 rounded-2xl border border-amber-400/20 bg-amber-500/10 p-4 text-sm text-amber-100">
                Add your bank account details in the bank settings page before requesting a payout.
              </div>
            ) : null}
            {error ? <div className="mt-4"><ErrorState title="Withdrawal error" description={error} /></div> : null}
            {message ? <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-200">{message}</div> : null}
            <label className="mt-4 block max-w-md">
              <span className="mb-2 block text-sm font-medium text-slate-300">Withdrawal amount</span>
              <input type="number" min="1" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none focus:border-blue-400/40" placeholder="Enter amount" />
            </label>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={submitWithdrawal} disabled={submitting || loading || !hasCompleteBankDetails} className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60">{submitting ? 'Submitting…' : 'Request payout'}</button>
            </div>
          </Card>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card>
              <h3 className="text-lg font-semibold text-white">Fee summary</h3>
              <div className="mt-4 space-y-3 text-sm text-slate-300">
                <EmptyState title="No fee history available" description="Fee history is not currently provided by the vendor API." />
              </div>
            </Card>

            <Card>
              <h3 className="text-lg font-semibold text-white">Quick tips</h3>
              <p className="mt-4 text-sm text-slate-300">Keep settlements smooth by confirming shipment details within 24 hours and updating tracking numbers immediately.</p>
            </Card>
          </div>
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorSalesAnalyticsPage() {
  const [revenue, setRevenue] = useState<Awaited<ReturnType<typeof getVendorRevenue>> | null>(null);
  const [dashboard, setDashboard] = useState<VendorDashboardResponse | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dashboardWarning, setDashboardWarning] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      const [revenueResult, dashboardResult] = await Promise.allSettled([getVendorRevenue(), getVendorDashboard()]);
      if (!active) return;
      if (revenueResult.status === 'fulfilled') setRevenue(revenueResult.value);
      else setError(revenueResult.reason instanceof Error ? revenueResult.reason.message : 'Unable to load vendor revenue.');
      if (dashboardResult.status === 'fulfilled') setDashboard(dashboardResult.value);
      else setDashboardWarning(dashboardResult.reason instanceof Error ? dashboardResult.reason.message : 'Repeat-customer data is unavailable.');
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  const chartData = [
    { name: 'Daily', value: Number(revenue?.dailyRevenue) || 0 },
    { name: 'Weekly', value: Number(revenue?.weeklyRevenue) || 0 },
    { name: 'Monthly', value: Number(revenue?.monthlyRevenue) || 0 },
  ];
  const averageOrderValue = revenue && revenue.completedOrders > 0
    ? revenue.completedRevenue / revenue.completedOrders
    : null;
  const metrics = [
    { label: 'Total revenue', value: revenue ? toMoney(revenue.totalRevenue) : '—' },
    { label: 'Daily revenue', value: revenue ? toMoney(revenue.dailyRevenue) : '—' },
    { label: 'Weekly revenue', value: revenue ? toMoney(revenue.weeklyRevenue) : '—' },
    { label: 'Monthly revenue', value: revenue ? toMoney(revenue.monthlyRevenue) : '—' },
    { label: 'Total orders', value: revenue ? String(revenue.totalOrders) : '—' },
    { label: 'Average order value', value: averageOrderValue === null ? '—' : toMoney(averageOrderValue) },
    { label: 'Repeat customers', value: dashboard ? String(dashboard.repeatCustomers) : '—' },
    { label: 'Conversion rate', value: 'Not provided by analytics API' },
  ];

  return (
    <SectionShell title="Sales analytics" subtitle="Revenue trends and business performance" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Sales analytics' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-4">
          {error ? <div role="alert"><ErrorState title="Revenue error" description={error} /></div> : null}
          {loading ? <SkeletonTable /> : (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {metrics.map((metric, index) => <Card key={metric.label} className="p-4"><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className={`mt-1 break-words text-xl font-bold ${index < 4 ? 'text-blue-700' : 'text-[#101B45]'}`}>{metric.value}</p></Card>)}
              </div>
              <Card className="p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-slate-950">Revenue overview</h2><p className="text-sm text-slate-600">Daily, weekly and monthly totals from the vendor revenue service.</p></div><p className="text-xs text-slate-500">Updated {revenue?.lastUpdated ? new Date(revenue.lastUpdated).toLocaleString('en-IN') : '—'}</p></div>
                <SalesChart data={chartData} activeIndex={selectedPeriod} onSelect={setSelectedPeriod} />
                <div className="mt-4 grid grid-cols-3 gap-2">{chartData.map((item, index) => <button key={item.name} type="button" onClick={() => setSelectedPeriod(index)} className={`rounded-xl border p-3 text-left ${selectedPeriod === index ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}><span className="text-xs text-slate-600">{item.name}</span><span className="mt-1 block font-bold text-slate-950">{toMoney(item.value)}</span></button>)}</div>
              </Card>
              {dashboardWarning ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">Repeat-customer metric unavailable: {dashboardWarning}</p> : null}
              <Card className="border-orange-100 bg-orange-50/60 p-4"><h2 className="font-semibold text-slate-900">Analytics coverage</h2><p className="mt-1 text-sm text-slate-700">The current APIs provide revenue totals and order counts, but not date-range comparisons, product/category breakdowns, conversion rate, order time series or export data. Those values are not estimated or fabricated.</p></Card>
            </>
          )}
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorOrdersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [orders, setOrders] = useState<VendorOrderApiResponse[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(0);
  const [pageInfo, setPageInfo] = useState<VendorOrdersPageResult>({ orders: [], page: 0, size: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<VendorOrderApiResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deliveryDates, setDeliveryDates] = useState<Record<number, string>>({});
  const [scheduleLoadingOrderIds, setScheduleLoadingOrderIds] = useState<Set<number>>(() => new Set());
  const [scheduleFeedbackByOrder, setScheduleFeedbackByOrder] = useState<Record<number, ScheduleUpdateFeedback | undefined>>({});
  const scheduleRequests = useRef(new Set<number>());
  const scheduleFeedbackTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const [shareLoadingOrderIds, setShareLoadingOrderIds] = useState<Set<number>>(() => new Set());
  const [shareFeedbackByOrder, setShareFeedbackByOrder] = useState<Record<number, ScheduleUpdateFeedback | undefined>>({});
  const [singleShareOrderId, setSingleShareOrderId] = useState<number | null>(null);
  const shareRequests = useRef(new Set<number>());
  const shareFeedbackTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const [feedback, setFeedback] = useState('');
  const [shareMode, setShareMode] = useState<'SINGLE' | 'DAY' | 'WEEK'>('SINGLE');
  const [shareDate, setShareDate] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState('');
  const [share, setShare] = useState<DeliveryShareResponse | null>(null);
  const [copyFeedback, setCopyFeedback] = useState('');
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [statusUpdatingOrderId, setStatusUpdatingOrderId] = useState<number | null>(null);
  const [statusError, setStatusError] = useState('');
  const openingOrderId = useRef<number | null>(null);

  useEffect(() => () => {
    scheduleFeedbackTimers.current.forEach((timer) => clearTimeout(timer));
    shareFeedbackTimers.current.forEach((timer) => clearTimeout(timer));
  }, []);

  const isDeliveryEligible = (order: VendorOrderApiResponse) => ['CONFIRMED', 'PACKING', 'SHIPPED', 'OUT_FOR_DELIVERY'].includes(String(order.orderStatus ?? order.status ?? '').toUpperCase());
  const nextVendorOrderStatus = (order: VendorOrderApiResponse): Extract<OrderStatus, 'PACKING' | 'SHIPPED'> | null => {
    const status = String(order.orderStatus ?? order.status ?? '').toUpperCase();
    if (status === 'CONFIRMED') return 'PACKING';
    if (status === 'PACKING') return 'SHIPPED';
    return null;
  };
  const addressRecord = (value: VendorOrderApiResponse['deliveryAddress']) => value && typeof value === 'object' ? value : null;
  const orderDate = (value?: string | null) => value?.slice(0, 10) ?? '';

  useEffect(() => {
    let active = true;

    const loadOrders = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getVendorOrders(page, 20);
        if (active) {
          setPageInfo(data);
          setOrders(data.orders);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load vendor orders.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadOrders();
    return () => {
      active = false;
    };
  }, [page]);

  const filteredOrders = useMemo(() => {
    const query = search.toLowerCase().trim();
    return orders.filter((order) => {
      const orderId = String(order.orderNumber || order.id).toLowerCase();
      const status = String(order.orderStatus || order.status || '').toUpperCase();
      const payment = order.payment && typeof order.payment === 'object' ? order.payment as Record<string, unknown> : {};
      const paymentStatus = String(order.paymentStatus ?? order.paymentStatusName ?? payment.status ?? 'UNKNOWN').toUpperCase();
      const productName = getOrderProductName(order).toLowerCase();
      const customerName = getOrderCustomer(order).toLowerCase();
      const timestamp = String(order.orderDate || order.createdAt || '').slice(0, 10);
      const matchesSearch = !query || `${orderId} ${productName} ${customerName}`.includes(query);
      const matchesStatus = statusFilter === 'All' || status === statusFilter;
      const matchesPayment = paymentFilter === 'All' || paymentStatus === paymentFilter;
      const matchesDate = (!dateFrom || Boolean(timestamp && timestamp >= dateFrom)) && (!dateTo || Boolean(timestamp && timestamp <= dateTo));
      return matchesSearch && matchesStatus && matchesPayment && matchesDate;
    });
  }, [dateFrom, dateTo, orders, paymentFilter, search, statusFilter]);

  const loadedOrderStats = {
    processing: orders.filter((order) => ['PACKING', 'PROCESSING'].includes(String(order.orderStatus || order.status || '').toUpperCase())).length,
    shipped: orders.filter((order) => ['SHIPPED', 'OUT_FOR_DELIVERY'].includes(String(order.orderStatus || order.status || '').toUpperCase())).length,
    delivered: orders.filter((order) => String(order.orderStatus || order.status || '').toUpperCase() === 'DELIVERED').length,
    cancelled: orders.filter((order) => String(order.orderStatus || order.status || '').toUpperCase() === 'CANCELLED').length,
  };

  const loadOrderDetail = async (order: VendorOrderApiResponse) => {
    if (selectedOrder?.id === order.id) {
      setSelectedOrder(null);
      return;
    }
    setDetailLoading(true);
    setFeedback('');
    setError(null);
    try {
      const detail = await getVendorOrder(order.id);
      setSelectedOrder(detail);
      setDeliveryDates((current) => ({
        ...current,
        [order.id]: current[order.id] ?? orderDate(detail.scheduledDeliveryDate ?? order.scheduledDeliveryDate ?? detail.expectedDeliveryDate ?? order.expectedDeliveryDate),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load delivery details.');
      setSelectedOrder(null);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    const state = location.state as { orderId?: number } | null;
    const requestedOrderId = state?.orderId;
    if (!requestedOrderId || !orders.length || openingOrderId.current === requestedOrderId) return;
    const order = orders.find((item) => item.id === requestedOrderId);
    if (!order) return;
    openingOrderId.current = requestedOrderId;
    navigate(location.pathname, { replace: true, state: null });
    void loadOrderDetail(order);
  }, [location.pathname, location.state, navigate, orders]);

  const scheduleSelectedOrder = async () => {
    const order = selectedOrder;
    if (!order) return;
    const selectedDate = deliveryDates[order.id] ?? '';
    if (!isDeliveryEligible(order)) {
      setScheduleFeedbackByOrder((current) => ({ ...current, [order.id]: { type: 'error', message: 'This order is not eligible for delivery scheduling.' } }));
      return;
    }
    if (!selectedDate) {
      setScheduleFeedbackByOrder((current) => ({ ...current, [order.id]: { type: 'error', message: 'Choose a delivery date before saving.' } }));
      return;
    }
    if (scheduleRequests.current.has(order.id)) return;
    scheduleRequests.current.add(order.id);
    const priorTimer = scheduleFeedbackTimers.current.get(order.id);
    if (priorTimer) clearTimeout(priorTimer);
    scheduleFeedbackTimers.current.delete(order.id);
    setScheduleFeedbackByOrder((current) => ({ ...current, [order.id]: undefined }));
    setScheduleLoadingOrderIds((current) => new Set(current).add(order.id));
    try {
      await updateScheduledDeliveryDate(order.id, selectedDate);
      setSelectedOrder((current) => current?.id === order.id
        ? { ...current, scheduledDeliveryDate: selectedDate }
        : current);
      setOrders((current) => current.map((item) => item.id === order.id
        ? { ...item, scheduledDeliveryDate: selectedDate }
        : item));
      setDeliveryDates((current) => ({ ...current, [order.id]: selectedDate }));
      setScheduleFeedbackByOrder((current) => ({
        ...current,
        [order.id]: { type: 'success', message: `Delivery date updated successfully for order ${formatOrderNumber(order)}.` },
      }));
      const timer = setTimeout(() => {
        setScheduleFeedbackByOrder((current) => ({ ...current, [order.id]: undefined }));
        scheduleFeedbackTimers.current.delete(order.id);
      }, 5000);
      scheduleFeedbackTimers.current.set(order.id, timer);
    } catch (reason) {
      setScheduleFeedbackByOrder((current) => ({
        ...current,
        [order.id]: { type: 'error', message: getScheduleErrorMessage(reason) },
      }));
    } finally {
      scheduleRequests.current.delete(order.id);
      setScheduleLoadingOrderIds((current) => {
        const next = new Set(current);
        next.delete(order.id);
        return next;
      });
    }
  };

  const updateOrderStatus = async (order: VendorOrderApiResponse) => {
    const nextStatus = nextVendorOrderStatus(order);
    if (!nextStatus) return;
    setStatusUpdatingOrderId(order.id);
    setStatusError('');
    setFeedback('');
    try {
      await updateVendorOrderStatus(order.id, nextStatus);
      setOrders((current) => current.map((item) => item.id === order.id
        ? { ...item, orderStatus: nextStatus, status: nextStatus }
        : item));
      setSelectedOrder((current) => current?.id === order.id
        ? { ...current, orderStatus: nextStatus, status: nextStatus }
        : current);
      setFeedback(`Order status updated to ${nextStatus.replaceAll('_', ' ')}.`);
      try {
        const data = await getVendorOrders(page, 20);
        setPageInfo(data);
        setOrders(data.orders);
        if (selectedOrder?.id === order.id) {
          setSelectedOrder(await getVendorOrder(order.id));
        }
      } catch (refreshError) {
        const message = refreshError instanceof Error ? refreshError.message : 'Unable to reload the updated order.';
        setStatusError(`The status was updated, but the latest order data could not be refreshed. ${message}`);
      }
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 400 || reason.status === 409)) {
        setStatusError('This order status transition is no longer valid. Refresh the order and try again.');
      } else if (reason instanceof ApiError && reason.status === 401) {
        setStatusError('Your session has expired. Sign in again to update this order.');
      } else if (reason instanceof TypeError) {
        setStatusError('Network error while updating the order status. Check your connection and try again.');
      } else {
        setStatusError(reason instanceof Error ? reason.message : 'Unable to update the order status.');
      }
    } finally {
      setStatusUpdatingOrderId(null);
    }
  };

  const createShare = async (request: DeliveryShareRequest) => {
    setShareLoading(true);
    setShareError('');
    setShare(null);
    setCopyFeedback('');
    setSingleShareOrderId(null);
    try {
      setShare(await createDeliveryShare(request));
    } catch (reason) {
      setShareError(reason instanceof Error ? reason.message : 'Unable to create a delivery link.');
    } finally {
      setShareLoading(false);
    }
  };

  const updateShareFeedback = (orderId: number, nextFeedback?: ScheduleUpdateFeedback) => {
    const priorTimer = shareFeedbackTimers.current.get(orderId);
    if (priorTimer) clearTimeout(priorTimer);
    shareFeedbackTimers.current.delete(orderId);
    setShareFeedbackByOrder((current) => ({ ...current, [orderId]: nextFeedback }));
    if (nextFeedback?.type === 'success') {
      const timer = setTimeout(() => {
        setShareFeedbackByOrder((current) => ({ ...current, [orderId]: undefined }));
        shareFeedbackTimers.current.delete(orderId);
      }, 5000);
      shareFeedbackTimers.current.set(orderId, timer);
    }
  };

  const createSingleOrderShare = async (order: VendorOrderApiResponse) => {
    await runWithOrderRequestLock(shareRequests.current, order.id, async () => {
      updateShareFeedback(order.id);
      setShareLoadingOrderIds((current) => new Set(current).add(order.id));
      setShareError('');
      setCopyFeedback('');
      setShare(null);
      setSingleShareOrderId(null);
      try {
        const createdShare = await createDeliveryShare({ scope: 'SINGLE', orderId: order.id, expiresInHours: 48 });
        setShare(createdShare);
        setSingleShareOrderId(order.id);
        updateShareFeedback(order.id, {
          type: 'success',
          message: `Delivery link created successfully for order ${formatOrderNumber(order)}. Copy the link below to share it.`,
        });
      } catch (reason) {
        updateShareFeedback(order.id, { type: 'error', message: getShareErrorMessage(reason) });
      } finally {
        setShareLoadingOrderIds((current) => {
          const next = new Set(current);
          next.delete(order.id);
          return next;
        });
      }
    });
  };

  const copyShareLink = async () => {
    if (!share) return;
    try {
      await copyDeliveryShareLink(share.shareUrl);
      setCopyFeedback('Delivery link copied.');
      if (singleShareOrderId !== null) {
        const order = orders.find((item) => item.id === singleShareOrderId);
        updateShareFeedback(singleShareOrderId, {
          type: 'success',
          message: `Delivery details shared successfully for order ${order ? formatOrderNumber(order) : `BIDZO-${singleShareOrderId}`}.`,
        });
      }
    } catch {
      setCopyFeedback('Could not copy automatically. Select and copy the link above.');
      if (singleShareOrderId !== null) {
        updateShareFeedback(singleShareOrderId, {
          type: 'error',
          message: 'Unable to copy the delivery link. Please try again or select and copy it manually.',
        });
      }
    }
  };

  const revokeShare = async () => {
    const shareId = share?.id ?? share?.shareId;
    if (shareId == null || !window.confirm('Revoke this delivery link? Anyone using it will no longer be able to view the destinations.')) return;
    setRevokeLoading(true);
    setShareError('');
    try {
      await revokeDeliveryShare(shareId);
      setShare(null);
      setFeedback('Delivery link revoked.');
    } catch (reason) {
      setShareError(reason instanceof Error ? reason.message : 'Unable to revoke this delivery link.');
    } finally {
      setRevokeLoading(false);
    }
  };

  return (
    <SectionShell title="Orders" subtitle="Order lifecycle, payments and delivery management" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Orders' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            {[
              { label: 'Orders loaded', value: orders.length },
              { label: 'Processing', value: loadedOrderStats.processing },
              { label: 'Shipped / in transit', value: loadedOrderStats.shipped },
              { label: 'Delivered', value: loadedOrderStats.delivered },
              { label: 'Cancelled', value: loadedOrderStats.cancelled },
            ].map((metric) => <Card key={metric.label} className="p-3 sm:p-4"><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className="mt-1 text-xl font-bold text-[#101B45]">{loading ? '—' : metric.value}</p></Card>)}
          </div>
          <p className="text-xs text-slate-500">Order totals are paginated by the existing API; status totals above cover the currently loaded page.</p>
          <Card className="space-y-3 p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1fr)_170px_170px_auto]">
              <label className="relative min-w-0"><span className="sr-only">Search orders, products or customers</span><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order, product or buyer..." className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500" /></label>
              <select aria-label="Filter by order status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800">{[['All', 'All statuses'], ['CONFIRMED', 'Confirmed'], ['PACKING', 'Processing'], ['SHIPPED', 'Shipped'], ['OUT_FOR_DELIVERY', 'Out for delivery'], ['DELIVERED', 'Delivered'], ['CANCELLED', 'Cancelled']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              <select aria-label="Filter by payment status" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800">{['All', 'PAID', 'PENDING', 'FAILED', 'REFUNDED', 'UNKNOWN'].map((status) => <option key={status} value={status}>{status === 'All' ? 'All payments' : status === 'UNKNOWN' ? 'Unknown payment' : status}</option>)}</select>
              <button type="button" onClick={() => { setSearch(''); setStatusFilter('All'); setPaymentFilter('All'); setDateFrom(''); setDateTo(''); }} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">Reset</button>
            </div>
            <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2"><label className="text-xs font-medium text-slate-600">Order date from<input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900" /></label><label className="text-xs font-medium text-slate-600">Order date to<input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900" /></label></div>
          </Card>

          {feedback ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{feedback}</div> : null}
          {statusError ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{statusError}</div> : null}
          {error ? <div role="alert"><ErrorState title="Delivery action failed" description={error} /></div> : null}
          <div className="space-y-4">
            {loading ? <SkeletonTable /> : filteredOrders.length === 0
              ? <EmptyState title={orders.length === 0 ? 'No vendor orders' : 'No matching orders'} description={orders.length === 0 ? 'Orders assigned to your vendor account will appear here.' : 'Try another order number or status filter.'} />
              : filteredOrders.map((order) => {
                const expanded = selectedOrder?.id === order.id;
                const detail = expanded ? selectedOrder : order;
                const address = addressRecord(detail.deliveryAddress);
                const scheduledDate = detail.scheduledDeliveryDate ?? detail.expectedDeliveryDate;
                const eligible = isDeliveryEligible(detail);
                const hasCoordinates = hasVerifiedCoordinates(address?.latitude, address?.longitude);
                return                 <Card key={order.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-950">{formatOrderNumber(order)}</p>
                      <p className="mt-1 text-sm text-slate-600">{getOrderProductName(order)}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2"><Badge className={eligible ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}>{getOrderStatus(order)}</Badge><span className="text-xs text-slate-500">{eligible ? 'Delivery eligible' : 'Delivered'}</span></div>
                    </div>
                    <button type="button" disabled={detailLoading || statusUpdatingOrderId !== null} onClick={() => { void loadOrderDetail(order); }} className="min-h-11 shrink-0 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{detailLoading && expanded ? 'Loading...' : expanded ? 'Hide delivery details' : 'Delivery details'}</button>
                    {nextVendorOrderStatus(detail) ? <button type="button" disabled={statusUpdatingOrderId !== null} onClick={() => { void updateOrderStatus(detail); }} className="min-h-11 shrink-0 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">{statusUpdatingOrderId === order.id ? 'Updating...' : `Mark ${nextVendorOrderStatus(detail)?.replaceAll('_', ' ')}`}</button> : null}
                  </div>
                  <div className="mt-3">
                    <VendorPackingSlipActions orderId={order.id} orderNumber={formatOrderNumber(order)} />
                  </div>
                  {scheduledDate ? <p className="mt-3 text-sm text-slate-600">Scheduled delivery: <span className="font-medium text-slate-900">{scheduledDate}</span></p> : <p className="mt-3 text-sm text-orange-700">Delivery not scheduled</p>}
                  {expanded ? <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                    <section className="space-y-2">
                      <h3 className="text-sm font-semibold text-slate-950">Delivery address</h3>
                      {typeof detail.deliveryAddress === 'string' ? <div className="space-y-1"><p className="whitespace-pre-wrap text-sm text-slate-700">{detail.deliveryAddress}</p><p className="text-xs text-orange-700">Map directions are unavailable for this address.</p></div>
                        : address ? <div className="space-y-1 text-sm text-slate-700">
                          <p>{[address.addressLine1, address.addressLine2].filter(Boolean).join(', ') || 'Street address unavailable'}</p>
                          <p>{[address.city, address.state, address.postalCode].filter(Boolean).join(', ') || 'City, state, and postal code unavailable'}</p>
                          {address.country ? <p>{address.country}</p> : null}
                          {hasCoordinates ? <p className="break-all text-xs text-slate-500">Latitude {address.latitude}, longitude {address.longitude}</p> : <p className="text-xs text-orange-700">Map directions are unavailable for this address.</p>}
                          {hasCoordinates ? <DirectionsLink latitude={address.latitude} longitude={address.longitude} className="inline-flex min-h-11 items-center font-medium text-blue-700 underline" /> : null}
                        </div> : <p className="text-sm text-orange-700">Delivery address unavailable.</p>}
                    </section>
                    <DeliveryScheduleControl
                      inputId={`delivery-date-${order.id}`}
                      selectedDate={deliveryDates[order.id] ?? orderDate(scheduledDate)}
                      scheduledDate={scheduledDate}
                      eligible={eligible}
                      loading={scheduleLoadingOrderIds.has(order.id)}
                      feedback={scheduleFeedbackByOrder[order.id]}
                      onDateChange={(date) => setDeliveryDates((current) => ({ ...current, [order.id]: date }))}
                      onSubmit={() => { void scheduleSelectedOrder(); }}
                    />
                    <DeliveryShareControl
                      loading={shareLoadingOrderIds.has(detail.id)}
                      feedback={shareFeedbackByOrder[detail.id]}
                      disabled={!eligible}
                      onShare={() => { void createSingleOrderShare(detail); }}
                    />
                  </div> : null}
                </Card>;
              })}
          </div>
          {!loading && !error && orders.length > 0 ? <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600"><span>Page {pageInfo.page + 1} of {Math.max(1, pageInfo.totalPages)} · {pageInfo.size} per page</span><div className="flex gap-2"><button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page <= 0} className="min-h-10 rounded-lg border border-slate-200 px-3 font-medium text-slate-700 disabled:opacity-40">Previous</button><button type="button" onClick={() => setPage((current) => current + 1)} disabled={page + 1 >= pageInfo.totalPages} className="min-h-10 rounded-lg border border-slate-200 px-3 font-medium text-slate-700 disabled:opacity-40">Next</button></div></div> : null}

          <Card className="space-y-4 p-4 sm:p-5">
            <div><h2 className="text-lg font-semibold text-slate-950">Share scheduled deliveries</h2><p className="mt-1 text-sm text-slate-600">The backend limits destinations to eligible orders scheduled for the selected date or week.</p></div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Delivery share scope">
              {(['SINGLE', 'DAY', 'WEEK'] as const).map((mode) => <button key={mode} type="button" aria-pressed={shareMode === mode} onClick={() => { setShareMode(mode); setShare(null); setShareError(''); setSingleShareOrderId(null); }} className={`min-h-11 rounded-xl border px-4 text-sm font-medium ${shareMode === mode ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>{mode === 'SINGLE' ? 'Single order' : mode === 'DAY' ? 'Selected day' : 'Selected week'}</button>)}
            </div>
            {shareMode === 'SINGLE' ? <p className="text-sm text-slate-600">Open an eligible order above and choose <span className="font-medium text-slate-900">Share Delivery</span>.</p> : <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="block text-sm text-slate-700">{shareMode === 'DAY' ? 'Delivery date' : 'Choose a date in the delivery week'}<input aria-label={shareMode === 'DAY' ? 'Delivery date' : 'Date in delivery week'} type="date" value={shareDate} onChange={(event) => setShareDate(event.target.value)} className="mt-1 block min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900" /></label>
              <button type="button" disabled={!shareDate || shareLoading} onClick={() => { void createShare(shareMode === 'DAY' ? { scope: 'DAY', date: shareDate } : { scope: 'WEEK', weekOf: shareDate }); }} className="min-h-11 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">{shareLoading ? 'Creating link...' : 'Create delivery link'}</button>
            </div>}
            {shareError ? <p role="alert" className="text-sm text-rose-700">{shareError}</p> : null}
            {share ? <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <h3 className="font-semibold text-slate-950">Delivery link created</h3>
              <label className="block text-xs font-medium text-slate-600">Generated link<input readOnly aria-label="Generated delivery link" value={share.shareUrl} className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900" /></label>
              <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2"><p>Expires: {share.expiresAt ? new Date(share.expiresAt).toLocaleString() : 'Not provided'}</p><p>Destinations: {share.destinationCount ?? 'Not provided'}</p></div>
              <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { void copyShareLink(); }} className="min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500">Copy link</button>{(share.id ?? share.shareId) != null ? <button type="button" disabled={revokeLoading} onClick={() => { void revokeShare(); }} className="min-h-11 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">{revokeLoading ? 'Revoking...' : 'Revoke link'}</button> : <p className="self-center text-xs text-orange-800">This response did not include a share ID, so revocation is unavailable.</p>}</div>
              {copyFeedback ? <p role="status" className="text-sm text-emerald-700">{copyFeedback}</p> : null}
            </div> : null}
            <p className="text-xs leading-5 text-slate-500">Previously created delivery links cannot be listed here because no vendor share-list endpoint is exposed by the available API contract. Newly created links can be revoked while shown above.</p>
          </Card>
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorCustomersPage() {
  return (
    <SectionShell title="Customers" subtitle="Your repeat buyers and top outreach segments">
      <div className="grid gap-4 md:grid-cols-2">
        {['Asha Patel', 'Rohan Desai', 'Meera Nair'].map((customer) => (
          <div key={customer} className="rounded-[20px] border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">{customer}</div>
        ))}
      </div>
    </SectionShell>
  );
}

export function VendorInventoryPage() {
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortKey, setSortKey] = useState<'name' | 'stock' | 'health'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showKycRestriction, setShowKycRestriction] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.state?.inventoryUpdated) {
      showToast('Inventory updated', 'The product details were saved successfully.', 'success');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      setProducts(await getVendorProducts());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vendor inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void getVendorProducts()
      .then((data) => {
        if (active) {
          setProducts(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load vendor inventory.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredInventory = useMemo(() => {
    const normalized = search.toLowerCase().trim();
    let items = products.map((product) => {
      const stock = Number(product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? 0);
      const status = String(product.status || 'ACTIVE');
      const health = stock === 0 ? 'Out of stock' : stock < 5 ? 'Low stock' : 'Healthy';
      const healthLabel = stock === 0 ? 'OUT OF STOCK' : stock < 5 ? 'LOW STOCK' : 'HEALTHY';

      return {
        id: product.id,
        sku: String(product.sku || product.id),
        name: product.name,
        image: getProductImage(product),
        categoryId: product.categoryId == null ? '' : String(product.categoryId),
        createdAt: product.createdAt || '',
        sellingType: String(product.sellingType || '').trim().toUpperCase(),
        stock,
        health,
        healthLabel,
        status,
      };
    }).filter((item) => (item.name.toLowerCase().includes(normalized) || item.sku.toLowerCase().includes(normalized))
      && (categoryFilter === 'All' || item.categoryId === categoryFilter));
    if (healthFilter !== 'All') {
      items = items.filter((item) => item.health === healthFilter);
    }
    return items.sort((a, b) => {
      const comparison = sortKey === 'stock'
        ? a.stock - b.stock
        : String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortDir === 'asc' ? comparison : -comparison;
    });
  }, [categoryFilter, healthFilter, products, search, sortDir, sortKey]);

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredInventory.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const currentInventory = filteredInventory.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const allCurrentSelected = currentInventory.length > 0 && currentInventory.every((item) => selected.includes(item.sku));
  const totalStock = products.reduce((sum, product) => sum + Number(product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? 0), 0);
  const inStockCount = products.filter((product) => Number(product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? 0) >= 5).length;
  const lowStockCount = products.filter((product) => {
    const stock = Number(product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? 0);
    return stock > 0 && stock < 5;
  }).length;
  const outOfStockCount = products.filter((product) => Number(product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? 0) <= 0).length;

  const toggleSelection = (sku: string) => {
    setSelected((prev) => (prev.includes(sku) ? prev.filter((id) => id !== sku) : [...prev, sku]));
  };

  const toggleSelectAll = () => {
    if (allCurrentSelected) {
      setSelected((prev) => prev.filter((id) => !currentInventory.some((item) => item.sku === id)));
      return;
    }
    setSelected((prev) => [...new Set([...prev, ...currentInventory.map((item) => item.sku)])]);
  };

  const buildPublishPayload = (product: VendorProductApiResponse) => ({
    name: product.name,
    description: product.description ?? '',
    price: product.price,
    sku: product.sku,
    status: 'PUBLISHED' as const,
    brandId: product.brandId ?? null,
    categoryId: product.categoryId ?? null,
    sellingType: product.sellingType ?? 'DIRECT_BUY',
    quantity: product.quantity ?? product.stock ?? 0,
  });

  const handlePublish = async (productId: number) => {
    setError(null);
    const product = products.find((item) => item.id === productId);
    if (!product) {
      setError('Unable to find the selected vendor product.');
      return;
    }

    if (String(product.sellingType || '').trim().toUpperCase() === 'AUCTION') {
      window.location.assign(`/vendor/create-auction-wizard?productId=${productId}`);
      return;
    }

    setActionLoading(true);
    try {
      await updateVendorProduct(productId, buildPublishPayload(product));
      await loadProducts();
    } catch (err) {
      if (isVendorKycPublishRestrictionError(err)) {
        showToast('KYC Approval Required', 'Your KYC is not approved yet. Please complete your KYC and wait for approval before publishing.', 'warning');
        setShowKycRestriction(true);
        setError('KYC approval required to publish.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to publish vendor product.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (productId: number) => {
    const product = products.find((item) => item.id === productId);
    if (!window.confirm(`Delete "${product?.name || 'this product'}"? This action cannot be undone.`)) return;
    setActionLoading(true);
    setError(null);
    try {
      await deleteVendorProduct(productId);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete vendor product.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkAction = async (action: 'publish' | 'delete') => {
    const productIds = products
      .filter((product) => selected.includes(String(product.sku || product.id)))
      .map((product) => product.id);
    if (action === 'delete' && !window.confirm(`Delete ${productIds.length} selected products? This action cannot be undone.`)) return;
    if (action === 'publish' && products.some((product) => selected.includes(String(product.sku || product.id)) && String(product.sellingType || '').trim().toUpperCase() === 'AUCTION')) {
      setError('Auction listings must be managed individually so they continue through the existing auction creation flow.');
      return;
    }

    setActionLoading(true);
    setError(null);
    try {
      if (action === 'publish') {
        await Promise.all(productIds.map((productId) => {
          const product = products.find((item) => item.id === productId);
          if (!product) {
            throw new Error('Unable to find one of the selected vendor products.');
          }
          return updateVendorProduct(productId, buildPublishPayload(product));
        }));
      } else {
        await Promise.all(productIds.map((productId) => deleteVendorProduct(productId)));
      }
      setSelected([]);
      await loadProducts();
    } catch (err) {
      if (isVendorKycPublishRestrictionError(err)) {
        showToast('KYC Approval Required', 'Your KYC is not approved yet. Please complete your KYC and wait for approval before publishing.', 'warning');
        setShowKycRestriction(true);
        setError('KYC approval required to publish.');
        return;
      }
      setError(err instanceof Error ? err.message : `Unable to ${action} vendor products.`);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
      <KycApprovalRequiredModal
        open={showKycRestriction}
        itemLabel="product"
        onComplete={() => {
          setShowKycRestriction(false);
          navigate('/kyc');
        }}
        onClose={() => setShowKycRestriction(false)}
      />
    <SectionShell title="Inventory" subtitle="Stock levels and product availability" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Inventory' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-4">
          <KycPublishWarning onComplete={() => navigate('/kyc')} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">{selected.length ? `${selected.length} selected` : 'Stock levels reflect the latest vendor product data.'}</p>
            <Link to="/vendor/create-product-wizard" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#155EEF] px-4 text-sm font-semibold text-white hover:bg-blue-700"><Plus aria-hidden="true" className="h-4 w-4" />Create product</Link>
          </div>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            {[
              { label: 'Total products', value: products.length },
              { label: 'Total stock', value: totalStock },
              { label: 'In stock', value: inStockCount },
              { label: 'Low stock', value: lowStockCount },
              { label: 'Out of stock', value: outOfStockCount },
            ].map((metric) => <Card key={metric.label} className="p-3 sm:p-4"><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className="mt-1 text-xl font-bold text-[#101B45]">{loading ? '—' : metric.value}</p></Card>)}
          </div>
          <Card className="space-y-3 p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1fr)_170px_170px_160px_auto]">
              <label className="relative min-w-0"><span className="sr-only">Search products or SKU</span><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search products or SKU..." className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500" /></label>
              <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800"><option value="All">All categories</option>{Array.from(new Set(products.map((product) => product.categoryId).filter((value): value is number => value != null))).map((categoryId) => <option key={categoryId} value={String(categoryId)}>Category {categoryId}</option>)}</select>
              <select aria-label="Filter by stock status" value={healthFilter} onChange={(event) => { setHealthFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800">{['All', 'Healthy', 'Low stock', 'Out of stock'].map((status) => <option key={status}>{status}</option>)}</select>
              <select aria-label="Sort inventory" value={sortKey} onChange={(event) => setSortKey(event.target.value as 'name' | 'stock' | 'health')} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800"><option value="name">Sort by name</option><option value="stock">Sort by stock</option><option value="health">Sort by health</option></select>
              <button type="button" onClick={() => setSortDir((previous) => previous === 'asc' ? 'desc' : 'asc')} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sort {sortDir === 'asc' ? 'ascending' : 'descending'}</button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <label className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" checked={allCurrentSelected} onChange={toggleSelectAll} />Select all on this page</label>
              <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void handleBulkAction('publish')} disabled={!selected.length || actionLoading} className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 disabled:opacity-40">Publish selected</button><button type="button" onClick={() => void handleBulkAction('delete')} disabled={!selected.length || actionLoading} className="min-h-10 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 disabled:opacity-40">Delete selected</button></div>
            </div>
          </Card>

          <Card className="overflow-hidden p-0">
            {loading ? (
              <SkeletonTable />
            ) : error ? (
              <ErrorState title="Inventory error" description={error} />
            ) : filteredInventory.length === 0 ? (
              <EmptyState title="No inventory found" description="Try adjusting your search or filter options to find listings." />
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[920px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600"><tr><th className="px-3 py-3">Select</th><th className="px-3 py-3">Product</th><th className="px-3 py-3">SKU</th><th className="px-3 py-3">Category</th><th className="px-3 py-3">Available</th><th className="px-3 py-3">Reserved</th><th className="px-3 py-3">Stock status</th><th className="px-3 py-3">Updated</th><th className="px-3 py-3">Actions</th></tr></thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {currentInventory.map((item) => <tr key={item.sku} className="hover:bg-blue-50/30">
                        <td className="px-3 py-3"><input aria-label={`Select ${item.name}`} type="checkbox" checked={selected.includes(item.sku)} onChange={() => toggleSelection(item.sku)} /></td>
                        <td className="px-3 py-3"><div className="flex min-w-48 items-center gap-3"><img src={item.image} alt="" className="h-11 w-11 rounded-lg bg-slate-100 object-cover" /><span className="font-semibold text-slate-950">{item.name}</span></div></td>
                        <td className="px-3 py-3">{item.sku}</td><td className="px-3 py-3">{item.categoryId ? `Category ${item.categoryId}` : '—'}</td>
                        <td className="px-3 py-3 font-semibold text-slate-900">{item.stock}</td><td className="px-3 py-3">—</td>
                        <td className="px-3 py-3"><Badge className={item.health === 'Low stock' ? 'bg-orange-50 text-orange-700' : item.health === 'Out of stock' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}>{item.healthLabel}</Badge></td>
                        <td className="px-3 py-3">{item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-IN') : '—'}</td>
                        <td className="px-3 py-3"><div className="flex min-w-[160px] flex-wrap gap-2"><button type="button" onClick={() => navigate(`/vendor/edit-product-wizard/${item.id}`)} className="min-h-9 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700">Edit stock</button><button type="button" onClick={() => void handlePublish(item.id)} disabled={actionLoading} className="min-h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50">Publish</button><button type="button" onClick={() => void handleDelete(item.id)} disabled={actionLoading} className="min-h-9 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-700 disabled:opacity-50">Delete</button></div></td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
                <div className="divide-y divide-slate-100 md:hidden">
                  {currentInventory.map((item) => <article key={item.sku} className="space-y-3 p-4">
                    <div className="flex items-start gap-3"><input aria-label={`Select ${item.name}`} type="checkbox" checked={selected.includes(item.sku)} onChange={() => toggleSelection(item.sku)} className="mt-1" /><img src={item.image} alt="" className="h-14 w-14 rounded-xl bg-slate-100 object-cover" /><div className="min-w-0 flex-1"><h3 className="truncate font-semibold text-slate-950">{item.name}</h3><p className="text-xs text-slate-600">SKU {item.sku} · {item.categoryId ? `Category ${item.categoryId}` : 'Uncategorized'}</p><Badge className={item.health === 'Low stock' ? 'mt-2 bg-orange-50 text-orange-700' : item.health === 'Out of stock' ? 'mt-2 bg-rose-50 text-rose-700' : 'mt-2 bg-emerald-50 text-emerald-700'}>{item.healthLabel}</Badge></div></div>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs"><div><p className="text-slate-500">Available stock</p><p className="font-semibold text-slate-900">{item.stock}</p></div><div><p className="text-slate-500">Reserved</p><p className="font-semibold text-slate-900">Not provided</p></div></div>
                    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => navigate(`/vendor/edit-product-wizard/${item.id}`)} className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700">Edit stock</button><button type="button" onClick={() => void handlePublish(item.id)} disabled={actionLoading} className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700">Publish</button><button type="button" onClick={() => void handleDelete(item.id)} disabled={actionLoading} className="min-h-10 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700">Delete</button></div>
                  </article>)}
                </div>
              </>
            )}

            {!loading && filteredInventory.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="px-4 text-sm text-slate-600">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredInventory.length)} of {filteredInventory.length} items</p>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setPage(() => Math.max(1, currentPage - 1))} disabled={currentPage === 1} className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">Previous</button>
                  <span className="text-sm text-slate-600">{currentPage} / {pageCount}</span>
                  <button type="button" onClick={() => setPage(() => Math.min(pageCount, currentPage + 1))} disabled={currentPage === pageCount} className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">Next</button>
                </div>
              </div>
            )}
          </Card>
          <Card className="border-orange-100 bg-orange-50/60 p-4"><p className="text-sm text-slate-700">Stock adjustments use the existing product editor. Reserved quantities and stock movement history are not exposed by the current vendor APIs.</p></Card>
        </main>
      </div>
      </SectionShell>
      </>
  );
}

export function VendorProductsPage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState('All');
  const [featuredFilter, setFeaturedFilter] = useState('All');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [sortKey, setSortKey] = useState<'newest' | 'oldest' | 'price-asc' | 'price-desc' | 'name'>('newest');
  const [selected, setSelected] = useState<number[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showKycRestriction, setShowKycRestriction] = useState(false);

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getVendorProducts();
      const enriched = await Promise.all(data.map(async (product) => {
        try {
          const detail = await getProductById(product.id);
          const detailImages = (detail.gallery || []).map((url) => ({ url }));
          return {
            ...product,
            imageUrl: product.imageUrl || detail.image || undefined,
            image: product.image || detail.image || undefined,
            images: product.images?.length ? product.images : detailImages,
            stock: product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? detail.availableQuantity,
            quantity: product.quantity ?? product.stockQuantity ?? product.availableQuantity ?? detail.availableQuantity,
            availableQuantity: product.availableQuantity ?? detail.availableQuantity,
          };
        } catch {
          return product;
        }
      }));
      setProducts(enriched.filter((product) => String(product.status || '').toUpperCase() !== 'DISCONTINUED'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load vendor products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await getVendorProducts();
        const enriched = await Promise.all(data.map(async (product) => {
          try {
            const detail = await getProductById(product.id);
            const detailImages = (detail.gallery || []).map((url) => ({ url }));
            return {
              ...product,
              imageUrl: product.imageUrl || detail.image || undefined,
              image: product.image || detail.image || undefined,
              images: product.images?.length ? product.images : detailImages,
              stock: product.stock ?? product.stockQuantity ?? product.quantity ?? product.availableQuantity ?? detail.availableQuantity,
              quantity: product.quantity ?? product.stockQuantity ?? product.availableQuantity ?? detail.availableQuantity,
              availableQuantity: product.availableQuantity ?? detail.availableQuantity,
            };
          } catch {
            return product;
          }
        }));
        if (active) setProducts(enriched.filter((product) => String(product.status || '').toUpperCase() !== 'DISCONTINUED'));
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load vendor products.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const normalizedProducts = useMemo(() => products.map((item) => {
    const rawStatus = String(item.status || 'PENDING').trim().toUpperCase();
    const status = ['ACTIVE', 'LIVE', 'PUBLISHED'].includes(rawStatus) ? 'Published'
      : rawStatus.includes('DRAFT') ? 'Draft'
        : rawStatus.includes('PENDING') || rawStatus.includes('REVIEW') ? 'Pending'
          : rawStatus.includes('ARCHIVED') || rawStatus.includes('DISCONTINUED') ? 'Archived'
            : rawStatus.charAt(0) + rawStatus.slice(1).toLowerCase();
    const sellingType = String(item.sellingType || 'DIRECT_BUY').trim().toUpperCase();
    const stock = Number(item.stock ?? item.stockQuantity ?? item.quantity ?? item.availableQuantity ?? 0);
    const views = item.viewCount ?? item.views ?? null;
    const favorites = item.favoriteCount ?? item.favorites ?? null;
    return {
      id: item.id,
      source: item,
      sku: String(item.sku || item.id),
      name: item.name,
      categoryId: item.categoryId == null ? 'General' : String(item.categoryId),
      category: item.categoryId != null ? `Category ${item.categoryId}` : 'General',
      price: Number(item.price) || 0,
      stock,
      status,
      sellingType,
      typeLabel: mapSellingTypeLabel(item.sellingType),
      image: getProductImage(item),
      views,
      favorites,
      featured: item.featured,
      createdAt: item.createdAt || '',
    };
  }).filter((item) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || `${item.name} ${item.sku} ${item.categoryId}`.toLowerCase().includes(query);
    const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
    const matchesCategory = categoryFilter === 'All' || item.categoryId === categoryFilter;
    const matchesType = typeFilter === 'All' || (typeFilter === 'Auction' ? item.sellingType === 'AUCTION' : item.sellingType !== 'AUCTION');
    const matchesStock = stockFilter === 'All' || (stockFilter === 'In stock' && item.stock > 0) || (stockFilter === 'Low stock' && item.stock > 0 && item.stock < 5) || (stockFilter === 'Out of stock' && item.stock === 0);
    const matchesFeatured = featuredFilter === 'All' || (featuredFilter === 'Featured' ? item.featured === true : item.featured === false);
    return matchesSearch && matchesStatus && matchesCategory && matchesType && matchesStock && matchesFeatured;
  }).sort((a, b) => {
    if (sortKey === 'price-asc') return a.price - b.price;
    if (sortKey === 'price-desc') return b.price - a.price;
    if (sortKey === 'name') return a.name.localeCompare(b.name);
    const dateA = Date.parse(a.createdAt);
    const dateB = Date.parse(b.createdAt);
    const safeA = Number.isFinite(dateA) ? dateA : a.id;
    const safeB = Number.isFinite(dateB) ? dateB : b.id;
    return sortKey === 'newest' ? safeB - safeA : safeA - safeB;
  }), [categoryFilter, featuredFilter, products, search, sortKey, statusFilter, stockFilter, typeFilter]);

  const pageCount = Math.max(1, Math.ceil(normalizedProducts.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const currentProducts = normalizedProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const allSelected = currentProducts.length > 0 && currentProducts.every((item) => selected.includes(item.id));
  const categories = Array.from(new Set(products.map((item) => item.categoryId == null ? 'General' : String(item.categoryId))));
  const firstProduct = normalizedProducts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastProduct = Math.min(currentPage * pageSize, normalizedProducts.length);
  const visiblePages = Array.from({ length: Math.min(5, pageCount) }, (_, index) => {
    const first = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
    return first + index;
  });

  const toggleSelectAll = () => {
    setSelected((previous) => allSelected
      ? previous.filter((id) => !currentProducts.some((item) => item.id === id))
      : [...new Set([...previous, ...currentProducts.map((item) => item.id)])]);
  };

  const toggleSelect = (productId: number) => {
    setSelected((previous) => previous.includes(productId)
      ? previous.filter((id) => id !== productId)
      : [...previous, productId]);
  };

  const buildProductPayload = (product: VendorProductApiResponse, status: 'PUBLISHED' | 'DRAFT') => ({
    name: product.name,
    description: product.description ?? '',
    price: product.price,
    sku: product.sku,
    status,
    brandId: product.brandId ?? null,
    categoryId: product.categoryId ?? null,
    sellingType: product.sellingType ?? 'DIRECT_BUY',
    quantity: product.quantity ?? product.stock ?? product.stockQuantity ?? 0,
  });

  const runProductAction = async (action: 'publish' | 'unpublish' | 'delete', ids: number[]) => {
    const selectedProducts = products.filter((product) => ids.includes(product.id));
    if (selectedProducts.length === 0) return;
    if (action === 'delete' && !window.confirm(`Delete ${selectedProducts.length === 1 ? `"${selectedProducts[0].name}"` : `${selectedProducts.length} selected products`}? This cannot be undone.`)) return;
    setActionLoading(true);
    setError(null);
    try {
      if (action === 'delete') {
        await Promise.all(selectedProducts.map((product) => deleteVendorProduct(product.id)));
      } else {
        const status = action === 'publish' ? 'PUBLISHED' : 'DRAFT';
        await Promise.all(selectedProducts.map((product) => updateVendorProduct(product.id, buildProductPayload(product, status))));
      }
      setSelected((previous) => previous.filter((id) => !ids.includes(id)));
      await loadProducts();
    } catch (reason) {
      if (isVendorKycPublishRestrictionError(reason)) {
        showToast('KYC Approval Required', 'Complete vendor verification before publishing products.', 'warning');
        setShowKycRestriction(true);
        setError('KYC approval is required before these products can be published.');
      } else {
        setError(reason instanceof Error ? reason.message : `Unable to ${action} selected products.`);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const productActions = (product: (typeof normalizedProducts)[number]) => (
    <div className="flex flex-wrap gap-1.5">
      <Link to={`/vendor/edit-product-wizard/${product.id}`} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Edit</Link>
      <Link to={`/product/${product.id}`} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"><Eye aria-hidden="true" className="h-3.5 w-3.5" />View</Link>
      <Link to="/vendor/analytics" className="inline-flex min-h-8 items-center gap-1 rounded-full bg-violet-50 px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"><BarChart3 aria-hidden="true" className="h-3.5 w-3.5" />Stats</Link>
      <Link to={`/vendor/create-auction-wizard?productId=${product.id}`} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-orange-50 px-2.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"><Gavel aria-hidden="true" className="h-3.5 w-3.5" />Create Auction</Link>
    </div>
  );

  const statusBadgeClass = (status: string) => status === 'Published'
    ? 'bg-emerald-50 text-emerald-700'
    : status === 'Draft'
      ? 'bg-slate-100 text-slate-700'
      : status === 'Pending'
        ? 'bg-orange-50 text-orange-700'
        : 'bg-rose-50 text-rose-700';

  const selectClassName = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500';

  return (
    <>
      <KycApprovalRequiredModal
        open={showKycRestriction}
        itemLabel="product"
        onComplete={() => {
          setShowKycRestriction(false);
          navigate('/kyc');
        }}
        onClose={() => setShowKycRestriction(false)}
      />
      <SectionShell
        title="Products"
        subtitle="Manage your active catalog and promotions"
        headingClassName="vendor-dashboard-heading"
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Products' }]}
      >
        <div className="min-w-0 lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-6">
          <VendorSidebar />
          <main className="min-w-0">
            <KycPublishWarning onComplete={() => navigate('/kyc')} />
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-600">Find and manage your vendor listings.</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl border border-slate-200 bg-white p-1">
                  <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')} className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${view === 'cards' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-50'}`}><Grid2X2 aria-hidden="true" className="h-4 w-4" />Card view</button>
                  <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')} className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${view === 'table' ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-50'}`}><List aria-hidden="true" className="h-4 w-4" />Table view</button>
                </div>
                <Link to="/vendor/create-product-wizard" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"><Plus aria-hidden="true" className="h-4 w-4" />Create Product</Link>
              </div>
            </div>

            <Card className="mb-4 p-3 sm:p-4">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1.4fr)_repeat(3,minmax(120px,1fr))_minmax(150px,1fr)_auto]">
                <label className="relative min-w-0">
                  <span className="sr-only">Search products</span>
                  <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search products..." className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-500" />
                </label>
                <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }} className={selectClassName}>
                  <option value="All">All Categories</option>
                  {categories.map((category) => <option key={category} value={category}>{category === 'General' ? category : `Category ${category}`}</option>)}
                </select>
                <select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className={selectClassName}>
                  {['All', 'Published', 'Draft', 'Pending', 'Archived'].map((status) => <option key={status} value={status}>{status === 'All' ? 'All Status' : status}</option>)}
                </select>
                <select aria-label="Filter by product type" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }} className={selectClassName}>
                  <option value="All">All Types</option>
                  <option value="Direct Buy">Direct Buy</option>
                  <option value="Auction">Auction</option>
                </select>
                <select aria-label="Sort products" value={sortKey} onChange={(event) => { setSortKey(event.target.value as typeof sortKey); setPage(1); }} className={selectClassName}>
                  <option value="newest">Sort by: Newest</option>
                  <option value="oldest">Sort by: Oldest</option>
                  <option value="price-asc">Price: Low to high</option>
                  <option value="price-desc">Price: High to low</option>
                  <option value="name">Name: A to Z</option>
                </select>
                <button type="button" aria-expanded={showAdvancedFilters} onClick={() => setShowAdvancedFilters((open) => !open)} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${showAdvancedFilters ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}><Filter aria-hidden="true" className="h-4 w-4" /><span className="xl:hidden">Filters</span></button>
              </div>
              {showAdvancedFilters ? (
                <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                  <select aria-label="Filter by stock" value={stockFilter} onChange={(event) => { setStockFilter(event.target.value); setPage(1); }} className={selectClassName}>
                    <option value="All">Any stock level</option>
                    <option value="In stock">In stock</option>
                    <option value="Low stock">Low stock (under 5)</option>
                    <option value="Out of stock">Out of stock</option>
                  </select>
                  <select aria-label="Filter by featured status" value={featuredFilter} onChange={(event) => { setFeaturedFilter(event.target.value); setPage(1); }} className={selectClassName}>
                    <option value="All">Featured: Any</option>
                    <option value="Featured">Featured only</option>
                    <option value="Standard">Standard only</option>
                  </select>
                </div>
              ) : null}
            </Card>

            {!loading && !error && products.length > 0 ? (
              <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3 sm:px-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-semibold text-slate-900">{normalizedProducts.length} products</span>
                  <span className="hidden h-4 w-px bg-slate-200 sm:block" />
                  <span className="text-slate-600">{selected.length} selected</span>
                  <label className="ml-1 inline-flex items-center gap-2 text-slate-700">
                    <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
                    Select page
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!selected.length || actionLoading} onClick={() => void runProductAction('publish', selected)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />Publish</button>
                  <button type="button" disabled={!selected.length || actionLoading} onClick={() => void runProductAction('unpublish', selected)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Unpublish</button>
                  <button type="button" disabled={!selected.length || actionLoading} onClick={() => void runProductAction('delete', selected)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" />Delete</button>
                </div>
              </Card>
            ) : null}

            {error ? <div role="alert" className="mb-4"><ErrorState title="Products error" description={error} /></div> : null}
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <SkeletonCard key={index} />)}</div>
            ) : !error && normalizedProducts.length === 0 ? (
              <EmptyState title={products.length ? 'No products match these filters' : 'No products yet'} description={products.length ? 'Adjust your search or filters to see more vendor listings.' : 'Create your first product to start building your catalog.'} />
            ) : !error ? (
              <>
                {view === 'cards' ? (
                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {currentProducts.map((product) => (
                      <Card key={product.id} className="group min-w-0 overflow-hidden p-3 transition hover:-translate-y-0.5 hover:shadow-md sm:p-4">
                        <div className="relative">
                          <img src={product.image} alt={product.name} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-xl bg-slate-50 object-contain" />
                          <input aria-label={`Select ${product.name}`} type="checkbox" checked={selected.includes(product.id)} onChange={() => toggleSelect(product.id)} className="absolute left-2 top-2 h-4 w-4 rounded border-slate-300 bg-white text-blue-600 shadow focus:ring-blue-500" />
                          <span className={`absolute left-8 top-2 rounded-full px-2 py-1 text-[10px] font-bold ${product.sellingType === 'AUCTION' ? 'bg-orange-100 text-orange-800' : 'bg-emerald-100 text-emerald-800'}`}>{product.typeLabel}</span>
                          <span className={`absolute right-2 top-2 rounded-full px-2 py-1 text-[10px] font-bold ${statusBadgeClass(product.status)}`}>{product.status}</span>
                        </div>
                        <div className="px-1 pt-3">
                          <div className="flex min-w-0 items-start justify-between gap-2">
                            <h2 className="line-clamp-2 min-w-0 text-base font-bold text-slate-950">{product.name}</h2>
                            <span className="shrink-0 text-xs font-medium text-slate-500">#{product.id}</span>
                          </div>
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-600"><PackageCheck aria-hidden="true" className="h-3.5 w-3.5" />{product.category}</p>
                          <p className="mt-3 text-xl font-bold text-slate-950">{formatProductCurrency(product.price)}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span>{product.stock} in stock</span>
                            <span><Eye aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" />{product.views ?? '—'} views</span>
                            <span><Heart aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" />{product.favorites ?? '—'} favorites</span>
                          </div>
                          <div className="mt-3 border-t border-slate-100 pt-3">{productActions(product)}</div>
                          <div className="mt-2 flex justify-end">
                            <button type="button" disabled={actionLoading} onClick={() => void runProductAction(product.status === 'Published' ? 'unpublish' : 'publish', [product.id])} className="text-xs font-semibold text-blue-700 hover:underline disabled:opacity-50">{product.status === 'Published' ? 'Unpublish' : 'Publish'}</button>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <table className="w-full min-w-[980px] text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-3"><input type="checkbox" aria-label="Select all products on page" checked={allSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded border-slate-300 text-blue-600" /></th>
                          {['Product', 'SKU / ID', 'Category', 'Type', 'Price', 'Stock', 'Status', 'Created', 'Actions'].map((label) => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {currentProducts.map((product) => (
                          <tr key={product.id} className="hover:bg-blue-50/40">
                            <td className="px-3 py-3"><input type="checkbox" aria-label={`Select ${product.name}`} checked={selected.includes(product.id)} onChange={() => toggleSelect(product.id)} className="h-4 w-4 rounded border-slate-300 text-blue-600" /></td>
                            <td className="px-3 py-3">
                              <div className="flex min-w-48 items-center gap-2">
                                <img src={product.image} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-slate-50 object-contain" />
                                <span className="max-w-48 truncate font-semibold text-slate-900">{product.name}</span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3">{product.category}</td>
                            <td className="whitespace-nowrap px-3 py-3">{product.typeLabel}</td>
                            <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">{formatProductCurrency(product.price)}</td>
                            <td className="whitespace-nowrap px-3 py-3">{product.stock}</td>
                            <td className="whitespace-nowrap px-3 py-3"><span className={`rounded-full px-2 py-1 font-semibold ${statusBadgeClass(product.status)}`}>{product.status}</span></td>
                            <td className="whitespace-nowrap px-3 py-3">{product.createdAt ? new Date(product.createdAt).toLocaleDateString('en-IN') : '—'}</td>
                            <td className="px-3 py-3"><div className="flex gap-1">{productActions(product)}</div></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-4">
                  <p className="text-slate-600">Showing {firstProduct}–{lastProduct} of {normalizedProducts.length} products</p>
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="flex items-center gap-1" aria-label="Product pages">
                      <button type="button" aria-label="Previous page" onClick={() => setPage((current) => Math.max(1, currentPage - 1))} disabled={currentPage === 1} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 disabled:opacity-40"><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
                      {visiblePages.map((pageNumber) => <button key={pageNumber} type="button" aria-current={pageNumber === currentPage ? 'page' : undefined} onClick={() => setPage(pageNumber)} className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold ${pageNumber === currentPage ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}>{pageNumber}</button>)}
                      {pageCount > 5 ? <span className="px-1 text-slate-500">… {pageCount}</span> : null}
                      <button type="button" aria-label="Next page" onClick={() => setPage((current) => Math.min(pageCount, currentPage + 1))} disabled={currentPage === pageCount} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 disabled:opacity-40"><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      Per page
                      <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800">
                        {[12, 24, 48].map((size) => <option key={size} value={size}>{size}</option>)}
                      </select>
                    </label>
                  </div>
                </div>
              </>
            ) : null}
          </main>
        </div>
      </SectionShell>
    </>
  );
}

export function VendorProductVariantsPage() {
  return (
    <SectionShell title="Product variants" subtitle="Offer size, color and model variations">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p>Color: Black, Silver • Storage: 256GB, 512GB</p>
      </div>
    </SectionShell>
  );
}

export function VendorCreateProductPage() {
  return (
    <SectionShell title="Create product" subtitle="Launch a new listing with rich details">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p>Form includes title, category, price, inventory, SEO tags, and shipment policy.</p>
      </div>
    </SectionShell>
  );
}

export function VendorEditProductPage() {
  return (
    <SectionShell title="Edit product" subtitle="Adjust pricing, stock and product visibility">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p>Use this workspace to update offers, add new images, and revise copy quickly.</p>
        <div className="mt-4 flex gap-3">
          <Link to="/vendor/edit-product-wizard/1" className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white">Open editor for product #1</Link>
          <Link to="/vendor/products" className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200">Back to products</Link>
        </div>
      </div>
    </SectionShell>
  );
}

export function VendorDeleteProductPage() {
  return (
    <SectionShell title="Delete product" subtitle="Remove an outdated listing carefully">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p>Deletion is blocked when the item has active bids or pending orders.</p>
      </div>
    </SectionShell>
  );
}

export function VendorCreateAuctionPage() {
  return (
    <SectionShell title="Create auction" subtitle="Start a new live bidding experience">
      <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
        <p>Reserve price, auto-bid rules, duration, and item descriptions are managed here.</p>
      </div>
    </SectionShell>
  );
}

export function VendorEditAuctionPage() {
  const [searchParams] = useSearchParams();
  const auctionId = Number(searchParams.get('id') || 0);
  const [auction, setAuction] = useState<Awaited<ReturnType<typeof getAuctionById>> | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoPublicId, setVideoPublicId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!auctionId) return;
    getAuctionById(auctionId).then((result) => {
      setAuction(result);
      setVideoUrl(result.videoUrl || null);
      setVideoPublicId(result.videoPublicId || null);
    }).catch(() => setMessage('Unable to load auction.'));
  }, [auctionId]);

  const saveAuctionVideo = async () => {
    if (!auction) return;
    setSaving(true);
    setMessage('');
    try {
      let nextVideoUrl = videoUrl;
      let nextVideoPublicId = videoPublicId;
      if (videoFile) {
        setMessage('Uploading video...');
        const uploaded = await uploadToCloudinaryAsset(videoFile, 'video');
        nextVideoUrl = uploaded.secureUrl;
        nextVideoPublicId = uploaded.publicId;
      }
      await updateAuction(auction.id, { videoUrl: nextVideoUrl || null, videoPublicId: nextVideoPublicId || null }, []);
      setVideoFile(null);
      setVideoUrl(nextVideoUrl);
      setVideoPublicId(nextVideoPublicId);
      setMessage('Auction video saved.');
    } catch {
      setMessage('Video upload failed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionShell title="Edit auction" subtitle="Fine-tune reserve price and time controls">
      {!auctionId ? <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">Open this page with an auction id to manage optional media.</div> : (
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-6 text-sm text-slate-300">
          <p className="font-semibold text-white">{auction?.title || 'Loading auction...'}</p>
          <div className="mt-4"><VideoUploadField file={videoFile} existingUrl={videoUrl} onChange={(file) => { setVideoFile(file); if (!file && !videoFile) { setVideoUrl(null); setVideoPublicId(null); } }} label="Auction video (optional)" disabled={saving} /></div>
          {message ? <p className="mt-3 text-sm text-blue-200">{message}</p> : null}
          <button type="button" onClick={() => void saveAuctionVideo()} disabled={saving || !auction} className="mt-4 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? 'Saving...' : 'Save video'}</button>
        </div>
      )}
    </SectionShell>
  );
}

export function VendorAuctionAnalyticsPage() {
  const [auctions, setAuctions] = useState<VendorAuctionApiResponse[]>([]);
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [productWarning, setProductWarning] = useState<string | null>(null);
  const [tab, setTab] = useState<'Live' | 'Scheduled' | 'Ended'>('Live');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [bidActivityByAuction, setBidActivityByAuction] = useState<Record<number, VendorAuctionBidActivity>>({});
  const [bidActivityErrors, setBidActivityErrors] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadAuctions = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getVendorAuctions();
        if (active) {
          setAuctions(data);
        }
        try {
          const vendorProducts = await getVendorProducts();
          if (active) setProducts(vendorProducts);
        } catch (productError) {
          if (active) setProductWarning(productError instanceof Error ? productError.message : 'Product metadata is unavailable.');
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load vendor auctions.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadAuctions();
    return () => {
      active = false;
    };
  }, []);

  const productById = useMemo(() => new Map(products.map((product) => [String(product.id), product])), [products]);
  const normalizedAuctions = useMemo(() => auctions.map((auction) => {
    const product = auction.productId == null ? undefined : productById.get(String(auction.productId));
    const effectiveStatus = getEffectiveAuctionStatus(auction.status, auction.startAt, auction.endAt);
    const normalizedStatus = effectiveStatus === 'RUNNING' ? 'Live'
      : effectiveStatus === 'SCHEDULED' ? 'Scheduled'
        : effectiveStatus === 'ENDED' ? 'Ended'
          : effectiveStatus === 'CANCELLED' ? 'Cancelled'
            : String(auction.status || 'Scheduled');
    const categoryId = auction.categoryId ?? product?.categoryId;
    return {
      ...auction,
      id: Number(auction.id),
      title: auction.title,
      productName: auction.productName || product?.name || auction.title,
      productSku: auction.productSku || product?.sku || '',
      category: auction.categoryName || (categoryId != null ? `Category ${categoryId}` : 'Not specified'),
      categoryKey: categoryId == null ? 'Not specified' : String(categoryId),
      image: auction.imageUrl || auction.image || (product ? getProductImage(product) : '/logo.png'),
      status: normalizedStatus,
      effectiveStatus,
      startingPrice: Number(auction.startingPrice) || 0,
      currentBid: auction.currentBid == null ? null : Number(auction.currentBid),
      bidCount: auction.bidCount == null ? null : Number(auction.bidCount),
      endsAt: auction.endAt || '',
    };
  }), [auctions, productById]);

  const liveAuctions = normalizedAuctions.filter((auction) => auction.effectiveStatus === 'RUNNING');
  const scheduledAuctions = normalizedAuctions.filter((auction) => auction.effectiveStatus === 'SCHEDULED');
  const endedAuctions = normalizedAuctions.filter((auction) => auction.effectiveStatus === 'ENDED' || auction.effectiveStatus === 'CANCELLED');
  const startingPrices = auctions.map((auction) => Number(auction.startingPrice)).filter(Number.isFinite);
  const averageStartingPrice = auctions.length > 0 && startingPrices.length === auctions.length
    ? startingPrices.reduce((sum, value) => sum + value, 0) / startingPrices.length
    : null;
  const endedAuctionRecords = auctions.filter((auction) => getEffectiveAuctionStatus(auction.status, auction.startAt, auction.endAt) === 'ENDED');
  const winningAmounts = endedAuctionRecords.map((auction) => Number(auction.winningAmount)).filter(Number.isFinite);
  const averageWinningBid = endedAuctionRecords.length > 0 && winningAmounts.length === endedAuctionRecords.length
    ? winningAmounts.reduce((sum, value) => sum + value, 0) / winningAmounts.length
    : null;
  const bidCounts = auctions.map((auction) => auction.bidCount == null ? Number.NaN : Number(auction.bidCount));
  const totalBidCount = auctions.length > 0 && bidCounts.every(Number.isFinite)
    ? bidCounts.reduce((sum, value) => sum + value, 0)
    : null;
  const tabs = [
    { label: 'Live', count: liveAuctions.length },
    { label: 'Scheduled', count: scheduledAuctions.length },
    { label: 'Ended', count: endedAuctions.length },
  ];

  const categories = Array.from(new Map(normalizedAuctions.map((auction) => [auction.categoryKey, auction.category])).entries());
  const filteredAuctions = (tab === 'Live' ? liveAuctions : tab === 'Scheduled' ? scheduledAuctions : endedAuctions)
    .filter((auction) => {
      const query = search.trim().toLowerCase();
      const auctionCode = `AUC-${String(auction.id).padStart(5, '0')}`;
      const matchesSearch = !query || `${auction.title} ${auction.id} ${auctionCode} ${auction.productSku}`.toLowerCase().includes(query);
      const matchesCategory = categoryFilter === 'All' || auction.categoryKey === categoryFilter;
      const matchesStatus = statusFilter === 'All' || auction.status === statusFilter;
      const auctionEndDate = auction.endsAt.slice(0, 10);
      const matchesStartDate = !startDate || auctionEndDate >= startDate;
      const matchesEndDate = !endDate || auctionEndDate <= endDate;
      return matchesSearch && matchesCategory && matchesStatus && matchesStartDate && matchesEndDate;
    });
  const pageCount = Math.max(1, Math.ceil(filteredAuctions.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const current = filteredAuctions.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageAuctionKey = current.map((auction) => auction.id).join(',');

  useEffect(() => {
    if (!pageAuctionKey) return undefined;
    let active = true;
    let requestInFlight = false;
    const ids = pageAuctionKey.split(',').map(Number).filter(Number.isSafeInteger);
    const refreshBidActivity = async () => {
      if (requestInFlight || !active) return;
      requestInFlight = true;
      const results = await Promise.allSettled(ids.map((auctionId) => getVendorAuctionBidActivity(auctionId)));
      if (active) {
        const nextActivity: Record<number, VendorAuctionBidActivity> = {};
        const nextErrors: Record<number, string> = {};
        results.forEach((result, index) => {
          const auctionId = ids[index];
          if (result.status === 'fulfilled') nextActivity[auctionId] = result.value;
          else nextErrors[auctionId] = result.reason instanceof Error ? result.reason.message : 'Unable to load bid activity.';
        });
        setBidActivityByAuction((previous) => ({ ...previous, ...nextActivity }));
        setBidActivityErrors((previous) => {
          const updated = { ...previous };
          ids.forEach((auctionId) => {
            if (nextActivity[auctionId]) delete updated[auctionId];
          });
          return { ...updated, ...nextErrors };
        });
      }
      requestInFlight = false;
    };
    void refreshBidActivity();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshBidActivity();
    }, 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [pageAuctionKey]);

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('All');
    setStatusFilter('All');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const auctionActions = (auction: (typeof normalizedAuctions)[number]) => (
    <div className="flex flex-wrap gap-2">
      {auction.effectiveStatus === 'SCHEDULED' ? (
        <>
          <Link to={`/auctions/${auction.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">View auction</Link>
          <Link to={`/vendor/edit-auction?id=${auction.id}`} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Edit</Link>
          <Link to={`/vendor/auction-analytics/${auction.id}`} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Analytics</Link>
          <Link to={`/auction/${auction.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Details</Link>
        </>
      ) : auction.effectiveStatus === 'RUNNING' ? (
        <>
          <Link to={`/auctions/${auction.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">View auction</Link>
          <Link to={`/vendor/auction-analytics/${auction.id}`} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Analytics</Link>
          <Link to={`/auctions/${auction.id}#auction-bid-history-heading`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Bid history</Link>
          <Link to={`/auction/${auction.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Details</Link>
          <VendorAuctionBroadcastControl auctionId={auction.id} />
        </>
      ) : (
        <>
          <Link to={`/auctions/${auction.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">View results</Link>
          <Link to={`/vendor/auction-analytics/${auction.id}`} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Analytics</Link>
          <Link to={`/auction/${auction.id}`} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">Winning bid</Link>
          <Link to={`/auctions/${auction.id}#auction-bid-history-heading`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Bid history</Link>
          <Link to={`/auction/${auction.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Details</Link>
        </>
      )}
    </div>
  );

  return (
    <SectionShell title="Manage Your Auctions" subtitle="Create, track and manage live, scheduled and completed auctions." headingClassName="vendor-dashboard-heading" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Auctions' }]}>
      <div className="min-w-0 lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0">
          <div className="mb-4 flex justify-end">
            <Link to="/vendor/create-auction-wizard" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"><Plus aria-hidden="true" className="h-4 w-4" />Create Auction</Link>
          </div>

          <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Auction status">
            {tabs.map((item) => (
              <button key={item.label} type="button" role="tab" aria-selected={tab === item.label} onClick={() => { setTab(item.label as 'Live' | 'Scheduled' | 'Ended'); setPage(1); }} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${tab === item.label ? 'bg-blue-600 text-white shadow-sm' : 'bg-blue-50 text-slate-700 hover:bg-blue-100'}`}>
                {item.label}<span className={tab === item.label ? 'text-blue-100' : 'text-slate-500'}>({item.count})</span>
              </button>
            ))}
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Total Auctions', value: auctions.length, icon: Gavel, tone: 'orange' },
              { label: 'Live Auctions', value: liveAuctions.length, icon: Radio, tone: 'emerald' },
              { label: 'Scheduled', value: scheduledAuctions.length, icon: CalendarDays, tone: 'blue' },
              { label: 'Ended', value: endedAuctions.length, icon: CheckCircle2, tone: 'slate' },
              { label: 'Average Starting Price', value: averageStartingPrice === null ? '—' : formatCurrencyValue(averageStartingPrice), icon: Wallet2, tone: 'blue' },
              { label: 'Average Winning Bid', value: averageWinningBid === null ? '—' : formatCurrencyValue(averageWinningBid), icon: Trophy, tone: 'orange' },
              { label: 'Total Bids', value: totalBidCount === null ? 'Not provided' : totalBidCount.toLocaleString('en-IN'), icon: Gavel, tone: 'emerald' },
              { label: 'Conversion Rate', value: 'Not provided', icon: BarChart3, tone: 'slate' },
            ].map((metric) => {
              const Icon = metric.icon;
              return (
                <Card key={metric.label} className="flex min-h-[92px] items-center gap-3 p-3 sm:p-4">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    metric.tone === 'orange' ? 'bg-orange-50 text-orange-600' :
                      metric.tone === 'emerald' ? 'bg-emerald-50 text-emerald-600' :
                        metric.tone === 'blue' ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-600'
                  }`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
                  <div><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className="text-xl font-bold text-slate-950">{metric.value}</p></div>
                </Card>
              );
            })}
          </div>

          <Card className="p-3 sm:p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1.4fr)_repeat(3,minmax(130px,1fr))_auto]">
              <label className="relative min-w-0">
                <span className="sr-only">Search auctions</span>
                <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search title, ID or SKU..." className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-500" />
              </label>
              <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800">
                <option value="All">All Categories</option>
                {categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <select aria-label="Filter by auction status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800">
                {['All', 'Live', 'Scheduled', 'Ended', 'Cancelled'].map((status) => <option key={status} value={status}>{status === 'All' ? 'All Status' : status}</option>)}
              </select>
              <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold ${filtersOpen ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}><Filter aria-hidden="true" className="h-4 w-4" /><span className="xl:hidden">Date filter</span></button>
              <button type="button" onClick={resetFilters} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">Reset filters</button>
            </div>
            {filtersOpen ? (
              <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium text-slate-600">Ending date from<input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800" /></label>
                <label className="space-y-1 text-xs font-medium text-slate-600">Ending date to<input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800" /></label>
              </div>
            ) : null}
          </Card>

          {productWarning ? <p role="status" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-800">Some product details are unavailable: {productWarning}</p> : null}
          {loading ? (
            <div className="mt-4"><SkeletonTable /></div>
          ) : error ? (
            <div role="alert" className="mt-4"><ErrorState title="Auction error" description={error} /></div>
          ) : filteredAuctions.length === 0 ? (
            <div className="mt-4"><EmptyState title="No auctions found" description="No auctions match this status and filter selection." /></div>
          ) : (
            <>
              <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
                <table className="w-full min-w-[1120px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>{['Auction ID', 'Auction', 'Category', 'Starting Price', 'Current Bid', 'Bids', 'Status', 'Ends At', 'Actions'].map((heading) => <th key={heading} className="px-3 py-3 font-semibold">{heading}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {current.map((auction) => {
                      const activity = bidActivityByAuction[auction.id];
                      const bidError = bidActivityErrors[auction.id];
                      const currentBid = activity ? (activity.highestBid ?? auction.startingPrice) : auction.currentBid ?? auction.startingPrice;
                      const bidCount = activity?.totalBids ?? auction.bidCount;
                      return (
                        <tr key={auction.id} className="hover:bg-blue-50/30">
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-800">AUC-{String(auction.id).padStart(5, '0')}</td>
                          <td className="px-3 py-3">
                            <div className="flex min-w-52 items-center gap-3">
                              <img src={auction.image} alt="" className="h-14 w-14 shrink-0 rounded-xl bg-slate-50 object-cover" />
                              <div className="min-w-0"><Link to={`/auctions/${auction.id}`} className="line-clamp-2 font-semibold text-slate-950 hover:text-blue-700">{auction.title}</Link><span className="text-[11px] text-slate-500">{auction.productName}{auction.productSku ? ` · SKU ${auction.productSku}` : ''}</span></div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">{auction.category}</td>
                          <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">{formatCurrencyValue(auction.startingPrice)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-sm font-bold text-emerald-700">{bidError ? 'Unavailable' : activity ? formatCurrencyValue(currentBid) : <span className="text-slate-500">Loading…</span>}</td>
                          <td className="px-3 py-3">{bidError ? <span title={bidError}>Unavailable</span> : bidCount ?? <span className="text-slate-500">Loading…</span>}</td>
                          <td className="whitespace-nowrap px-3 py-3"><span className={`rounded-full px-2 py-1 font-semibold ${auction.status === 'Live' ? 'bg-emerald-50 text-emerald-700' : auction.status === 'Scheduled' ? 'bg-blue-50 text-blue-700' : auction.status === 'Cancelled' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{auction.status}</span></td>
                          <td className="whitespace-nowrap px-3 py-3">{auction.endsAt ? new Date(auction.endsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td>
                          <td className="max-w-[300px] px-3 py-3">{auctionActions(auction)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 grid gap-3 md:hidden">
                {current.map((auction) => {
                  const activity = bidActivityByAuction[auction.id];
                  const currentBid = activity ? (activity.highestBid ?? auction.startingPrice) : auction.currentBid ?? auction.startingPrice;
                  return (
                    <Card key={auction.id} className="p-3">
                      <div className="flex items-start gap-3">
                        <img src={auction.image} alt="" className="h-16 w-16 shrink-0 rounded-xl bg-slate-50 object-cover" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-500">AUC-{String(auction.id).padStart(5, '0')}</span>
                            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${auction.status === 'Live' ? 'bg-emerald-50 text-emerald-700' : auction.status === 'Scheduled' ? 'bg-blue-50 text-blue-700' : auction.status === 'Cancelled' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{auction.status}</span>
                          </div>
                          <h2 className="mt-1 line-clamp-2 text-sm font-bold text-slate-950">{auction.title}</h2>
                          <p className="mt-1 truncate text-xs text-slate-600">{auction.category} · {auction.productSku ? `SKU ${auction.productSku}` : auction.productName}</p>
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                        <div><p className="text-slate-500">Starting price</p><p className="mt-0.5 font-semibold text-slate-900">{formatCurrencyValue(auction.startingPrice)}</p></div>
                        <div><p className="text-slate-500">Current highest bid</p><p className="mt-0.5 font-bold text-emerald-700">{bidActivityErrors[auction.id] ? 'Unavailable' : bidActivityByAuction[auction.id] ? formatCurrencyValue(currentBid) : 'Loading…'}</p></div>
                        <div><p className="text-slate-500">Bids</p><p className="mt-0.5 font-semibold text-slate-900">{bidActivityErrors[auction.id] ? 'Unavailable' : bidActivityByAuction[auction.id]?.totalBids ?? auction.bidCount ?? 'Loading…'}</p></div>
                        <div><p className="text-slate-500">Ends at</p><p className="mt-0.5 font-semibold text-slate-900">{auction.endsAt ? new Date(auction.endsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</p></div>
                      </div>
                      <div className="mt-3">{auctionActions(auction)}</div>
                    </Card>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <p className="text-slate-600">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredAuctions.length)} of {filteredAuctions.length} auctions</p>
                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setPage((value) => Math.max(1, currentPage - 1))} disabled={currentPage === 1} className="min-h-9 rounded-lg border border-slate-200 px-3 font-medium text-slate-700 disabled:opacity-40">Previous</button>
                    <span className="text-slate-600">{currentPage} / {pageCount}</span>
                    <button type="button" onClick={() => setPage((value) => Math.min(pageCount, currentPage + 1))} disabled={currentPage === pageCount} className="min-h-9 rounded-lg border border-slate-200 px-3 font-medium text-slate-700 disabled:opacity-40">Next</button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-600">Per page<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800">{[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorAuctionAnalyticsDetailPage() {
  const { auctionId: auctionIdParam } = useParams();
  const auctionId = Number(auctionIdParam);
  const validAuctionId = Number.isSafeInteger(auctionId) && auctionId > 0;
  const [auction, setAuction] = useState<VendorAuctionApiResponse | null>(null);
  const [product, setProduct] = useState<VendorProductApiResponse | null>(null);
  const [activity, setActivity] = useState<VendorAuctionBidActivity | null>(null);
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productWarning, setProductWarning] = useState<string | null>(null);
  const [bidError, setBidError] = useState<string | null>(null);

  useEffect(() => {
    if (!validAuctionId) {
      setLoading(false);
      setError('Invalid auction ID.');
      return undefined;
    }

    let active = true;
    const loadAuction = async () => {
      setLoading(true);
      setError(null);
      try {
        const [auctionResult, productResult] = await Promise.allSettled([
          getVendorAuctions(),
          getVendorProducts(),
        ]);
        if (!active) return;
        if (auctionResult.status === 'rejected') throw auctionResult.reason;
        if (productResult.status === 'rejected') {
          setProductWarning(productResult.reason instanceof Error ? productResult.reason.message : 'Product information is unavailable.');
        } else {
          setProductWarning(null);
        }
        const selectedAuction = auctionResult.value.find((item) => Number(item.id) === auctionId);
        if (!selectedAuction) {
          setAuction(null);
          setError('This auction is unavailable or you do not have permission to view it.');
          return;
        }
        setAuction(selectedAuction);
        setProduct(productResult.status === 'fulfilled'
          ? productResult.value.find((item) => Number(item.id) === Number(selectedAuction.productId)) ?? null
          : null);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load auction analytics.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadAuction();
    return () => { active = false; };
  }, [auctionId, validAuctionId]);

  useEffect(() => {
    if (!validAuctionId || !auction) return undefined;
    let active = true;
    let inFlight = false;
    const refreshActivity = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        const result = await getVendorAuctionBidActivity(auctionId);
        if (active) {
          setActivity(result);
          setBidError(null);
        }
      } catch (reason) {
        if (active) setBidError(reason instanceof Error ? reason.message : 'Unable to load vendor bid activity.');
      } finally {
        inFlight = false;
      }
    };
    void refreshActivity();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshActivity();
    }, 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [auction, auctionId, validAuctionId]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const effectiveStatus = auction
    ? getEffectiveAuctionStatus(auction.status, auction.startAt, auction.endAt)
    : null;
  const sortedBids = useMemo(() => (activity?.bids ?? [])
    .slice()
    .sort((left, right) => {
      const leftTime = left.placedAt ? new Date(left.placedAt).getTime() : 0;
      const rightTime = right.placedAt ? new Date(right.placedAt).getTime() : 0;
      return rightTime - leftTime || right.bidId - left.bidId;
    }), [activity]);
  const currentBid = activity?.highestBid ?? auction?.currentBid ?? auction?.startingPrice;
  const highestBidder = activity?.bids.find((bid) => bid.highestBidder);
  const remaining = effectiveStatus === 'SCHEDULED' && auction?.startAt
    ? new Date(auction.startAt).getTime() - now
    : effectiveStatus === 'RUNNING' && auction?.endAt
      ? new Date(auction.endAt).getTime() - now
      : null;
  const timeRemaining = remaining !== null && Number.isFinite(remaining) && remaining > 0
    ? `${Math.floor(remaining / 86400000)}d ${Math.floor((remaining % 86400000) / 3600000)}h ${Math.floor((remaining % 3600000) / 60000)}m`
    : effectiveStatus === 'ENDED' || effectiveStatus === 'CANCELLED' ? 'Ended' : 'Unavailable';
  const image = auction?.imageUrl || auction?.image || (product ? getProductImage(product) : '/logo.png');

  return (
    <SectionShell title="Auction Analytics" subtitle="Auction performance, bid activity and broadcast status." headingClassName="vendor-dashboard-heading" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Auctions', to: '/vendor/auction-analytics' }, { label: auction?.title || 'Analytics' }]}>
      <div className="min-w-0 lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link to="/vendor/auction-analytics" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ChevronLeft aria-hidden="true" className="h-4 w-4" />All auctions</Link>
            {auction && effectiveStatus === 'RUNNING' ? <VendorAuctionBroadcastControl auctionId={auctionId} /> : null}
          </div>
          {productWarning ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">Product information could not be loaded: {productWarning}</p> : null}
          {loading ? <SkeletonTable /> : error ? <div role="alert"><ErrorState title="Auction analytics unavailable" description={error} /></div> : auction ? (
            <>
              <Card className="overflow-hidden p-0">
                <div className="grid gap-0 md:grid-cols-[240px_minmax(0,1fr)]">
                  <img src={image} alt={auction.productName || product?.name || auction.title} className="h-56 w-full bg-slate-50 object-cover md:h-full md:min-h-56" />
                  <div className="p-4 sm:p-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">AUC-{String(auctionId).padStart(5, '0')}</span>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${effectiveStatus === 'RUNNING' ? 'bg-emerald-50 text-emerald-700' : effectiveStatus === 'SCHEDULED' ? 'bg-blue-50 text-blue-700' : effectiveStatus === 'CANCELLED' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{effectiveStatus}</span>
                    </div>
                    <h2 className="mt-3 text-xl font-bold text-slate-950 sm:text-2xl">{auction.title}</h2>
                    <p className="mt-1 text-sm text-slate-600">{auction.productName || product?.name || 'Product details unavailable'}{auction.productSku || product?.sku ? ` · SKU ${auction.productSku || product?.sku}` : ''}</p>
                    {product?.description ? <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{product.description}</p> : null}
                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Starting price</p><p className="mt-1 font-bold text-slate-950">{formatCurrencyValue(Number(auction.startingPrice) || 0)}</p></div>
                      <div className="rounded-xl bg-blue-50 p-3"><p className="text-xs text-blue-700">Current highest bid</p><p className="mt-1 font-bold text-blue-900">{currentBid == null ? '—' : formatCurrencyValue(Number(currentBid))}</p></div>
                      <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Total bids</p><p className="mt-1 font-bold text-slate-950">{activity?.totalBids ?? auction.bidCount ?? '—'}</p></div>
                      <div className="rounded-xl bg-orange-50 p-3"><p className="text-xs text-orange-700">{effectiveStatus === 'SCHEDULED' ? 'Starts in' : effectiveStatus === 'RUNNING' ? 'Time remaining' : 'Auction result'}</p><p className="mt-1 font-bold text-orange-900">{effectiveStatus === 'ENDED' && auction.winningAmount != null ? formatCurrencyValue(Number(auction.winningAmount)) : timeRemaining}</p></div>
                    </div>
                  </div>
                </div>
              </Card>

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><h2 className="text-lg font-bold text-slate-950">Bid activity</h2><p className="text-sm text-slate-600">Newest accepted bid first. Refreshes automatically.</p></div>
                    {highestBidder?.bidderDisplayName ? <span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800">Highest bidder: {highestBidder.bidderDisplayName}</span> : null}
                  </div>
                  {bidError ? <p role="status" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-800">{bidError}</p> : !activity ? <div className="mt-4"><SkeletonTable /></div> : sortedBids.length === 0 ? <div className="mt-4"><EmptyState title="No bids yet" description="Accepted bid activity will appear here when available." /></div> : (
                    <ol className="mt-4 divide-y divide-slate-100">
                      {sortedBids.map((bid, index) => (
                        <li key={bid.bidId} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-3 ${index === 0 ? 'bg-orange-50' : ''}`}>
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-slate-600">{index + 1}</span>
                            <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{bid.bidderDisplayName || 'Bidder'}</p><p className="text-xs text-slate-500">{bid.placedAt ? new Date(bid.placedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Time unavailable'}</p></div>
                            {index === 0 ? <span className="rounded-full bg-orange-100 px-2 py-1 text-[10px] font-bold tracking-wide text-orange-800">LATEST BID</span> : null}
                          </div>
                          <p className="font-bold text-slate-950">{formatCurrencyValue(Number(bid.amount))}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
                <Card className="p-4 sm:p-5">
                  <h2 className="text-lg font-bold text-slate-950">Auction timeline</h2>
                  <dl className="mt-4 space-y-4">
                    <div className="border-l-2 border-blue-200 pl-3"><dt className="text-xs font-medium text-slate-500">Auction starts</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{auction.startAt ? new Date(auction.startAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not provided'}</dd></div>
                    <div className="border-l-2 border-orange-200 pl-3"><dt className="text-xs font-medium text-slate-500">Auction ends</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{auction.endAt ? new Date(auction.endAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not provided'}</dd></div>
                    <div className="border-l-2 border-emerald-200 pl-3"><dt className="text-xs font-medium text-slate-500">Auction status</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{effectiveStatus}</dd></div>
                    <div className="border-l-2 border-slate-200 pl-3"><dt className="text-xs font-medium text-slate-500">Product category</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{auction.categoryName || (product?.categoryId != null ? `Category ${product.categoryId}` : 'Not provided')}</dd></div>
                    {effectiveStatus === 'ENDED' ? <div className="border-l-2 border-orange-200 pl-3"><dt className="text-xs font-medium text-slate-500">Winning amount</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{auction.winningAmount != null ? formatCurrencyValue(Number(auction.winningAmount)) : currentBid != null ? formatCurrencyValue(Number(currentBid)) : 'Not provided'}</dd></div> : null}
                  </dl>
                </Card>
              </div>
            </>
          ) : null}
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorMessagesPage() {
  return (
    <SectionShell title="Messages" subtitle="Buyer conversations and notifications" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Messages' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1">
          <Card className="p-6 sm:p-8">
            <div className="mx-auto max-w-xl text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><MessageCircleMore aria-hidden="true" className="h-6 w-6" /></span>
              <h2 className="mt-4 text-xl font-bold text-slate-950">Vendor conversations aren’t connected yet</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">The current messaging endpoints are customer-scoped. This page does not load customer conversations for a vendor account; a vendor-authorized messaging API is needed to protect participant access.</p>
              <Link to="/vendor/notifications" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#155EEF] px-4 text-sm font-semibold text-white hover:bg-blue-700">View notifications</Link>
            </div>
          </Card>
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorNotificationsPage() {
  const { markAllRead } = useNotificationContext();
  return (
    <SectionShell title="Notifications" subtitle="Alerts for bids, order updates and payments" breadcrumbs={[{ label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Notifications' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="flex-1">
          <div className="mb-4 flex justify-end"><button type="button" onClick={() => void markAllRead()} className="rounded-full border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5">Mark all as read</button></div>
          <NotificationList />
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorReviewsPage() {
  return (
    <SectionShell title="Reviews" subtitle="Buyer feedback and store credibility">
      <EmptyState title="No recent reviews yet" description="Buyer reviews will appear here once customers start sharing feedback." />
    </SectionShell>
  );
}

export function VendorSupportTicketsPage() {
  return (
    <SectionShell title="Support" subtitle="Seller help and issue resolution" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Support' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1">
          <Card className="p-6 sm:p-8">
            <div className="mx-auto max-w-xl text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-700"><AlertCircle aria-hidden="true" className="h-6 w-6" /></span>
              <h2 className="mt-4 text-xl font-bold text-slate-950">Vendor support tickets aren’t available</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">The existing support ticket API is customer-scoped. Vendor ticket creation, status changes, conversations and attachments require vendor-authorized endpoints, so no customer ticket data or unsupported actions are shown here.</p>
              <Link to="/help" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-100">Open Help Center</Link>
            </div>
          </Card>
        </main>
      </div>
    </SectionShell>
  );
}

export function VendorReportsPage() {
  const [auctions, setAuctions] = useState<VendorAuctionApiResponse[]>([]);
  const [products, setProducts] = useState<VendorProductApiResponse[]>([]);
  const [orders, setOrders] = useState<VendorOrderApiResponse[]>([]);
  const [revenue, setRevenue] = useState<Awaited<ReturnType<typeof getVendorRevenue>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    const loadReports = async () => {
      const results = await Promise.allSettled([
        getVendorAuctions(),
        getVendorProducts(),
        getVendorOrders(0, 20),
        getVendorRevenue(),
      ]);
      if (!active) return;
      const nextErrors: string[] = [];
      if (results[0].status === 'fulfilled') setAuctions(results[0].value);
      else nextErrors.push(results[0].reason instanceof Error ? results[0].reason.message : 'Auction data is unavailable.');
      if (results[1].status === 'fulfilled') setProducts(results[1].value);
      else nextErrors.push(results[1].reason instanceof Error ? results[1].reason.message : 'Product data is unavailable.');
      if (results[2].status === 'fulfilled') setOrders(results[2].value.orders);
      else nextErrors.push(results[2].reason instanceof Error ? results[2].reason.message : 'Order data is unavailable.');
      if (results[3].status === 'fulfilled') setRevenue(results[3].value);
      else nextErrors.push(results[3].reason instanceof Error ? results[3].reason.message : 'Revenue data is unavailable.');
      setErrors(nextErrors);
      setLoading(false);
    };
    void loadReports();
    return () => { active = false; };
  }, []);

  return (
    <SectionShell title="Reports" subtitle="Performance summaries for your business" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Reports' }]}>
      <div className="lg:flex lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0 flex-1 space-y-4">
          {errors.map((message) => <p key={message} role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">{message}</p>)}
          {loading ? <SkeletonTable /> : (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {[
                  { label: 'Total revenue', value: revenue ? toMoney(revenue.totalRevenue) : '—' },
                  { label: 'Orders', value: revenue ? String(revenue.totalOrders) : '—' },
                  { label: 'Products', value: products.length },
                  { label: 'Auctions', value: auctions.length },
                ].map((metric) => <Card key={metric.label} className="p-4"><p className="text-xs font-medium text-slate-600">{metric.label}</p><p className="mt-1 text-xl font-bold text-[#101B45]">{metric.value}</p></Card>)}
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                <Card className="p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-950">Auction performance</h2><Link to="/vendor/auction-analytics" className="text-sm font-semibold text-blue-700 hover:underline">Manage auctions</Link></div>
                  {auctions.length ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600"><tr><th className="px-3 py-2">Auction</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Starting price</th><th className="px-3 py-2">Ends</th></tr></thead><tbody className="divide-y divide-slate-100 text-slate-700">{auctions.slice(0, 10).map((auction) => <tr key={auction.id}><td className="px-3 py-2 font-medium text-slate-900">{auction.title}</td><td className="px-3 py-2">{auction.status || '—'}</td><td className="px-3 py-2">{auction.startingPrice == null ? '—' : formatCurrencyValue(auction.startingPrice)}</td><td className="px-3 py-2">{auction.endAt ? new Date(auction.endAt).toLocaleDateString('en-IN') : '—'}</td></tr>)}</tbody></table></div> : <EmptyState title="No auction data" description="Vendor auction records will appear here." />}
                </Card>
                <Card className="p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-950">Recent order report</h2><Link to="/vendor/orders" className="text-sm font-semibold text-blue-700 hover:underline">View orders</Link></div>
                  {orders.length ? <div className="mt-3 space-y-2">{orders.slice(0, 6).map((order) => <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm"><div className="min-w-0"><p className="truncate font-semibold text-slate-950">{formatOrderNumber(order)}</p><p className="truncate text-xs text-slate-600">{getOrderProductName(order)}</p></div><div className="shrink-0 text-right"><p className="font-semibold text-slate-900">{toMoney(getOrderTotal(order))}</p><p className="text-xs text-slate-600">{getOrderStatus(order)}</p></div></div>)}</div> : <EmptyState title="No order data" description="Vendor orders will appear here." />}
                </Card>
              </div>
              <Card className="border-orange-100 bg-orange-50/60 p-4"><h2 className="font-semibold text-slate-900">Report data coverage</h2><p className="mt-1 text-sm text-slate-700">Revenue is provided as aggregate daily, weekly and monthly totals. The current report API is not implemented, so date-range comparisons, product/category performance, inventory reports, bid-activity exports and CSV/PDF downloads are not available.</p></Card>
            </>
          )}
        </main>
      </div>
    </SectionShell>
  );
  
}
