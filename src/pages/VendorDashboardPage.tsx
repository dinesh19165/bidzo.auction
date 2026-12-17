import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowUpRight, Bike, CheckCircle2, ChevronRight, CircleDollarSign, Clock3, FileCheck2, Gavel, LoaderCircle, PackageCheck, ShieldCheck, ShoppingBag, TrendingUp, Upload, Wallet, Zap } from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import { Card } from '../components/common/Card';
import SalesChart from '../components/common/SalesChart';
import VendorSidebar from '../components/layout/VendorSidebar';
import { ErrorState, SkeletonCard } from '../components/loading/LoadingComponents';
import { getVendorDashboard, type VendorDashboardResponse } from '../api/vendorDashboardApi';
import { getStoredVendorProfileId } from '../api/authApi';
import { getVendorDocuments, uploadVendorDocument, type VendorDocumentRecord } from '../api/vendorApi';
import { useAuth } from '../context/AuthContext';
import { getVendorOrders, type VendorOrderApiResponse } from '../api/vendorOrderApi';
import { formatOrderNumber, getOrderCustomer, getOrderItem, getOrderProductName, getOrderStatus, getOrderTotal } from '../utils/orderDisplay';

const formatCurrency = (value: number | string | undefined | null) => {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) {
    return '₹0';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
};

type KycIdType = 'aadhaar' | 'pan' | 'selfie';

const formatFileSize = (bytes: number | undefined) => {
  const safeSize = typeof bytes === 'number' && Number.isFinite(bytes) ? bytes : 0;

  if (safeSize <= 0) {
    return '0 KB';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(safeSize) / Math.log(1024)), units.length - 1);
  const value = safeSize / (1024 ** index);
  return `${value < 10 && index > 0 ? value.toFixed(1) : value.toFixed(0)} ${units[index]}`;
};

function getRecentOrderImage(order: VendorOrderApiResponse): string {
  const item = getOrderItem(order);
  const product = item.product && typeof item.product === 'object' ? item.product as Record<string, unknown> : {};
  const image = [
    item.productImageUrl,
    item.imageUrl,
    item.image,
    product.imageUrl,
    product.image,
  ].find((value): value is string => typeof value === 'string' && value.trim().length > 0);
  return image || '/logo.png';
}

function getRecentOrderDate(order: VendorOrderApiResponse): string {
  const value = typeof order.orderDate === 'string'
    ? order.orderDate
    : typeof order.createdAt === 'string'
      ? order.createdAt
      : '';
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function VendorDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState<VendorDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recentOrders, setRecentOrders] = useState<VendorOrderApiResponse[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [selectedRevenuePeriod, setSelectedRevenuePeriod] = useState(0);
  const [kycOpen, setKycOpen] = useState(false);
  const [vendorId, setVendorId] = useState<string | number | undefined>(() => {
    const authenticatedVendorId = user?.vendorProfileId ?? user?.vendorId ?? getStoredVendorProfileId();
    return authenticatedVendorId !== undefined && authenticatedVendorId !== null && authenticatedVendorId !== '' ? String(authenticatedVendorId) : undefined;
  });
  const [documentMap, setDocumentMap] = useState<Record<KycIdType, VendorDocumentRecord | null>>({
    aadhaar: null,
    pan: null,
    selfie: null,
  });
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [panFile, setPanFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [uploadingField, setUploadingField] = useState<KycIdType | null>(null);
  const [kycMessage, setKycMessage] = useState<string | null>(null);
  const [kycError, setKycError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadDashboard = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getVendorDashboard();
        if (!cancelled) {
          setDashboard(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load vendor dashboard.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadRecentOrders = async () => {
      setOrdersLoading(true);
      setOrdersError(null);
      try {
        const result = await getVendorOrders(0, 6);
        if (!cancelled) {
          setRecentOrders([...result.orders].sort((a, b) => {
            const dateA = typeof a.orderDate === 'string' ? Date.parse(a.orderDate) : 0;
            const dateB = typeof b.orderDate === 'string' ? Date.parse(b.orderDate) : 0;
            return (Number.isFinite(dateB) ? dateB : 0) - (Number.isFinite(dateA) ? dateA : 0);
          }).slice(0, 6));
        }
      } catch (err) {
        if (!cancelled) {
          setOrdersError(err instanceof Error ? err.message : 'Unable to load recent orders.');
        }
      } finally {
        if (!cancelled) {
          setOrdersLoading(false);
        }
      }
    };

    void loadRecentOrders();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const authenticatedVendorId = user?.vendorProfileId ?? user?.vendorId;
    const resolved = authenticatedVendorId !== undefined && authenticatedVendorId !== null && authenticatedVendorId !== '' ? String(authenticatedVendorId) : undefined;
    setVendorId(resolved);
  }, [user]);

  const loadKycDocuments = async (resolvedVendorId?: string | number) => {
    if (!resolvedVendorId) {
      setDocumentMap({ aadhaar: null, pan: null, selfie: null });
      return;
    }

    try {
      const docs = await getVendorDocuments(resolvedVendorId);
      const nextMap: Record<KycIdType, VendorDocumentRecord | null> = { aadhaar: null, pan: null, selfie: null };

      for (const doc of docs) {
        const type = String(doc.documentType ?? doc.type ?? '').toUpperCase();
        const selfieMatch = doc.documentType === 'SELFIE' || doc.type === 'SELFIE' || type === 'SELFIE';
        if (type === 'ID_PROOF') {
          nextMap.aadhaar = doc;
        }
        if (type === 'PAN') {
          nextMap.pan = doc;
        }
        if (selfieMatch || type === 'SELFIE') {
          nextMap.selfie = doc;
        }
      }

      setDocumentMap(nextMap);
      setAadhaarNumber(nextMap.aadhaar?.documentNumber || '');
      setPanNumber(nextMap.pan?.documentNumber || '');
      setKycError(null);
    } catch (err) {
      setKycError(err instanceof Error ? err.message : 'Unable to load KYC documents.');
    }
  };

  useEffect(() => {
    if (!vendorId) {
      setDocumentMap({ aadhaar: null, pan: null, selfie: null });
      return;
    }

    void loadKycDocuments(vendorId);
  }, [vendorId]);

  const normalizeDocumentStatus = (status?: string) => String(status ?? '').toUpperCase();

  const getDocumentStatusLabel = (status?: string) => {
    const normalized = normalizeDocumentStatus(status);
    if (normalized === 'CHANGES_REQUESTED') return 'Changes Requested';
    if (normalized === 'APPROVED' || normalized === 'VERIFIED') return 'Approved';
    if (normalized === 'REJECTED') return 'Rejected';
    if (normalized === 'IN_REVIEW') return 'In Review';
    if (normalized === 'PENDING') return 'Pending Review';
    return 'Pending Verification';
  };

  const getDocumentReason = (doc?: VendorDocumentRecord | null) => {
    const reason = doc?.remarks ?? doc?.reason ?? '';
    return reason.trim() || 'Admin requested this document to be re-uploaded.';
  };

  const handleFileSelection = (field: KycIdType, file: File | null) => {
    if (!file) {
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setKycError('File size must be 10 MB or less.');
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(jpg|jpeg|png)$/i)) {
      setKycError('Only JPG, JPEG, and PNG files are allowed.');
      return;
    }

    setKycError(null);
    if (field === 'aadhaar') {
      setAadhaarFile(file);
    } else if (field === 'pan') {
      setPanFile(file);
    } else {
      setSelfieFile(file);
    }
  };

  const uploadDocument = async (field: KycIdType) => {
    if (!vendorId) {
      setKycError('Vendor profile ID is missing. Please complete registration and log in again.');
      return;
    }

    const file = field === 'aadhaar' ? aadhaarFile : field === 'pan' ? panFile : selfieFile;
    const number = field === 'aadhaar' ? aadhaarNumber : panNumber;
    const isSelfie = field === 'selfie';

    if (!file) {
      setKycError(`Please choose a ${isSelfie ? 'SELFIE' : field === 'aadhaar' ? 'Aadhaar' : 'PAN'} file first.`);
      return;
    }

    if (!isSelfie && !number.trim()) {
      setKycError(`Please enter the ${field === 'aadhaar' ? 'Aadhaar' : 'PAN'} number.`);
      return;
    }

    setUploadingField(field);
    setKycError(null);
    setKycMessage(null);

    try {
      const documentType = isSelfie ? 'SELFIE' as const : field === 'aadhaar' ? 'ID_PROOF' as const : 'PAN' as const;
      await uploadVendorDocument(vendorId, documentType, file, isSelfie ? '' : number.trim());
      setKycMessage(`${isSelfie ? 'SELFIE' : field === 'aadhaar' ? 'Aadhaar' : 'PAN'} uploaded successfully.`);
      await loadKycDocuments(vendorId);
    } catch (err) {
      setKycError(err instanceof Error ? err.message : `Unable to upload ${isSelfie ? 'SELFIE' : field === 'aadhaar' ? 'Aadhaar' : 'PAN'} document.`);
    } finally {
      setUploadingField(null);
    }
  };

  const stats = dashboard ? [
    { label: 'Live Products', value: String(dashboard.liveProducts), icon: PackageCheck, tone: 'blue' },
    { label: 'Open Auctions', value: String(dashboard.openAuctions), icon: Gavel, tone: 'emerald' },
    { label: 'Orders', value: String(dashboard.totalOrders), icon: ShoppingBag, tone: 'orange' },
    { label: 'Revenue', value: formatCurrency(dashboard.totalRevenue), icon: CircleDollarSign, tone: 'violet' },
  ] : [];

  const salesMetrics = dashboard ? [
    { label: 'Daily revenue', value: formatCurrency(dashboard.dailyRevenue), amount: Number(dashboard.dailyRevenue) || 0 },
    { label: 'Weekly revenue', value: formatCurrency(dashboard.weeklyRevenue), amount: Number(dashboard.weeklyRevenue) || 0 },
    { label: 'Monthly revenue', value: formatCurrency(dashboard.monthlyRevenue), amount: Number(dashboard.monthlyRevenue) || 0 },
  ] : [];

  const verificationSteps = dashboard ? [
    { title: 'Business details', done: dashboard.verificationStatus.businessDetails === 'COMPLETE' },
    { title: 'GST and bank info', done: dashboard.verificationStatus.gstAndBank === 'COMPLETE' },
    { title: 'Identity verification', done: dashboard.verificationStatus.identityVerification === 'COMPLETE' },
  ] : [];

  const chartData = salesMetrics.map(({ label, amount }) => ({ name: label.replace(' revenue', ''), value: amount }));

  return (
    <SectionShell title="Vendor dashboard" subtitle="Manage inventory, orders and growth from one trusted workspace" headingClassName="vendor-dashboard-heading" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Dashboard' }] }>
      <div className="min-w-0 lg:grid lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <VendorSidebar />
        <main className="min-w-0">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => <SkeletonCard key={index} />)}
            </div>
          ) : error ? (
            <ErrorState title="Dashboard error" description={error} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {stats.map((item) => (
                  <Card key={item.label} className="flex min-h-[104px] items-center gap-3 p-3 sm:p-4">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      item.tone === 'blue' ? 'bg-blue-50 text-blue-600' :
                        item.tone === 'emerald' ? 'bg-emerald-50 text-emerald-600' :
                          item.tone === 'orange' ? 'bg-orange-50 text-orange-600' :
                            'bg-violet-50 text-violet-600'
                    }`}>
                      <item.icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-600 sm:text-sm">{item.label}</p>
                      <p className="mt-1 break-words text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{item.value}</p>
                    </div>
                  </Card>
                ))}
              </div>

              <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.9fr)]">
                <div className="min-w-0 space-y-5">
                  <Card>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Activity aria-hidden="true" className="h-5 w-5" /></span>
                        <div>
                          <h2 className="text-lg font-bold text-slate-950">Sales Overview</h2>
                          <p className="text-sm text-slate-600">Performance this month</p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        {Number(dashboard?.monthlyRevenue ?? 0) > 0 ? 'Revenue recorded' : 'Awaiting first sale'}
                      </span>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                      {salesMetrics.map((report, index) => (
                        <button
                          key={report.label}
                          type="button"
                          aria-pressed={selectedRevenuePeriod === index}
                          onClick={() => setSelectedRevenuePeriod(index)}
                          className={`min-w-0 rounded-xl border p-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${
                            selectedRevenuePeriod === index
                              ? 'border-blue-200 bg-blue-50'
                              : 'border-slate-200 bg-slate-50 hover:border-blue-200'
                          }`}
                        >
                          <span className="block truncate text-[11px] font-medium text-slate-600 sm:text-xs">{report.label}</span>
                          <span className="mt-1 block truncate text-base font-bold text-slate-950 sm:text-lg">{report.value}</span>
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-600">Selected period</p>
                          <p className="text-sm font-semibold text-slate-950">{salesMetrics[selectedRevenuePeriod]?.label}: {salesMetrics[selectedRevenuePeriod]?.value}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><TrendingUp aria-hidden="true" className="h-4 w-4" /> Revenue</span>
                      </div>
                      <SalesChart
                        data={chartData}
                        height={112}
                        activeIndex={selectedRevenuePeriod}
                        onSelect={setSelectedRevenuePeriod}
                      />
                      <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-500">
                        {chartData.map((point) => <span key={point.name}>{point.name}</span>)}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50 px-4 py-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-orange-700"><TrendingUp aria-hidden="true" className="h-4 w-4" /> Repeat customer rate</div>
                      <span className="text-lg font-bold text-orange-700">{Number(dashboard?.repeatCustomers ?? 0)}%</span>
                    </div>
                  </Card>

                  <Card className="overflow-hidden p-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                      <div className="flex items-center gap-2">
                        <ShoppingBag aria-hidden="true" className="h-5 w-5 text-blue-600" />
                        <h2 className="text-lg font-bold text-slate-950">Recent Orders</h2>
                      </div>
                      <Link to="/vendor/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:text-blue-800">
                        View All Orders <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </div>
                    {ordersError ? (
                      <p role="alert" className="mx-4 mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{ordersError}</p>
                    ) : ordersLoading ? (
                      <div className="space-y-2 px-4 pb-4" aria-label="Loading recent orders">
                        {Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}
                      </div>
                    ) : recentOrders.length === 0 ? (
                      <p className="px-5 pb-5 text-sm text-slate-600">Your recent orders will appear here.</p>
                    ) : (
                      <>
                        <div className="hidden overflow-x-auto sm:block">
                          <table className="w-full min-w-[680px] text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>{['Order ID', 'Product', 'Buyer', 'Amount', 'Status', 'Date', ''].map((label) => <th key={label || 'action'} className="px-3 py-2 font-semibold">{label}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {recentOrders.map((order) => {
                                const status = getOrderStatus(order);
                                const normalizedStatus = status.toUpperCase();
                                return (
                                  <tr key={order.id} className="text-slate-700">
                                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">{formatOrderNumber(order)}</td>
                                    <td className="min-w-44 px-3 py-3">
                                      <div className="flex min-w-0 items-center gap-2">
                                        <img src={getRecentOrderImage(order)} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-slate-100 object-cover" />
                                        <span className="line-clamp-2 font-medium text-slate-900">{getOrderProductName(order)}</span>
                                      </div>
                                    </td>
                                    <td className="max-w-32 truncate px-3 py-3">{getOrderCustomer(order)}</td>
                                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">{getOrderTotal(order)}</td>
                                    <td className="whitespace-nowrap px-3 py-3">
                                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${
                                        ['COMPLETED', 'DELIVERED'].includes(normalizedStatus) ? 'bg-emerald-50 text-emerald-700' :
                                          ['PENDING', 'PROCESSING', 'PACKING'].includes(normalizedStatus) ? 'bg-orange-50 text-orange-700' :
                                            'bg-blue-50 text-blue-700'
                                      }`}>{status}</span>
                                    </td>
                                    <td className="whitespace-nowrap px-3 py-3">{getRecentOrderDate(order)}</td>
                                    <td className="px-3 py-3">
                                      <button type="button" onClick={() => navigate('/vendor/orders', { state: { orderId: order.id } })} className="font-semibold text-blue-700 hover:underline">View</button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="space-y-3 px-4 pb-4 sm:hidden">
                          {recentOrders.map((order) => (
                            <article key={order.id} className="rounded-xl border border-slate-200 p-3">
                              <div className="flex items-start gap-3">
                                <img src={getRecentOrderImage(order)} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-slate-100 object-cover" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="truncate text-sm font-semibold text-slate-950">{formatOrderNumber(order)}</p>
                                    <span className="shrink-0 text-sm font-semibold text-slate-950">{getOrderTotal(order)}</span>
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-sm text-slate-700">{getOrderProductName(order)}</p>
                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                                    <span>{getOrderCustomer(order)}</span>
                                    <span>{getRecentOrderDate(order)}</span>
                                  </div>
                                  <div className="mt-2 flex items-center justify-between">
                                    <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">{getOrderStatus(order)}</span>
                                    <button type="button" onClick={() => navigate('/vendor/orders', { state: { orderId: order.id } })} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">View details <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" /></button>
                                  </div>
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </Card>
                </div>

                <div className="space-y-5">
                  <Card>
                    <div className="flex items-center gap-2">
                      <ShieldCheck aria-hidden="true" className="h-5 w-5 text-blue-600" />
                      <h2 className="text-lg font-bold text-slate-950">Verification Status</h2>
                    </div>
                    <div className="mt-4 space-y-3">
                      {verificationSteps.map((step) => {
                        const route = step.title === 'Business details' ? '/vendor/business-info'
                          : step.title === 'GST and bank info' ? '/vendor/bank'
                            : '/vendor/identity';
                        const row = (
                          <div key={step.title} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                            <span className="flex min-w-0 items-center gap-2 text-slate-800">
                              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${step.done ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-600'}`}>
                                {step.done ? <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> : <Clock3 aria-hidden="true" className="h-4 w-4" />}
                              </span>
                              <span className="truncate">{step.title}</span>
                            </span>
                            <span className={`shrink-0 text-xs font-semibold ${step.done ? 'text-emerald-700' : 'text-orange-700'}`}>{step.done ? 'Complete' : 'Pending'}</span>
                          </div>
                        );

                        return (
                          <Link key={step.title} to={route} className="block rounded-xl transition hover:border-blue-200 hover:bg-blue-50/50">
                            {row}
                          </Link>
                        );
                      })}
                      <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><FileCheck2 aria-hidden="true" className="h-4 w-4 text-blue-600" />Identity documents</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setKycOpen((current) => !current)}
                          className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
                        >
                          {kycOpen ? 'Hide identity document tools' : 'Manage identity documents'}
                        </button>

                        {kycOpen ? (
                          <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-3">
                            {kycMessage ? <p className="text-sm text-emerald-700">{kycMessage}</p> : null}
                            {kycError ? <p className="text-sm text-rose-700">{kycError}</p> : null}

                            {(['aadhaar', 'pan', 'selfie'] as KycIdType[]).map((field) => {
                              const isAadhaar = field === 'aadhaar';
                              const isSelfie = field === 'selfie';
                              const file = isAadhaar ? aadhaarFile : field === 'pan' ? panFile : selfieFile;
                              const label = isAadhaar ? 'Aadhaar Card' : field === 'pan' ? 'PAN Card' : 'SELFIE';
                              const number = isAadhaar ? aadhaarNumber : panNumber;
                              const setNumber = isAadhaar ? setAadhaarNumber : setPanNumber;
                              const existingDoc = documentMap[field];
                              const uploaded = Boolean(existingDoc);
                              const status = normalizeDocumentStatus(existingDoc?.status);
                              const isChangesRequested = status === 'CHANGES_REQUESTED';
                              const isApproved = status === 'APPROVED' || status === 'VERIFIED';
                              const isRejected = status === 'REJECTED';

                              return (
                                <div key={field} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm font-semibold text-slate-900">{label}</p>
                                    <span className={isChangesRequested ? 'text-orange-700' : isApproved ? 'text-emerald-700' : isRejected ? 'text-rose-700' : uploaded ? 'text-orange-700' : 'text-slate-600'}>{
                                      isChangesRequested ? 'Changes Requested' : uploaded ? getDocumentStatusLabel(existingDoc?.status) : 'Pending'
                                    }</span>
                                  </div>

                                  {isChangesRequested ? (
                                    <div className="mt-3 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
                                      <div className="font-medium">Admin requested changes</div>
                                      <div className="mt-1">Reason: {getDocumentReason(existingDoc)}</div>
                                    </div>
                                  ) : null}

                                  <div className="mt-3 space-y-2">
                                    {!isSelfie ? (
                                      <>
                                        <label className="block text-xs uppercase tracking-[0.2em] text-slate-600">{isAadhaar ? 'Aadhaar number' : 'PAN number'}</label>
                                        <input
                                          value={number}
                                          onChange={(event) => {
                                            setNumber(event.target.value);
                                            setKycError(null);
                                          }}
                                          placeholder={isAadhaar ? 'Enter Aadhaar number' : 'Enter PAN number'}
                                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-500"
                                        />
                                      </>
                                    ) : (
                                      <div className="text-xs text-slate-600">No document number required for SELFIE uploads.</div>
                                    )}
                                    <label className="mt-2 block">
                                      <span className="text-xs uppercase tracking-[0.2em] text-slate-600">Upload file</span>
                                      <input
                                        type="file"
                                        accept="image/jpeg,image/jpg,image/png"
                                        onChange={(event) => {
                                          const selectedFile = event.target.files?.[0] ?? null;
                                          handleFileSelection(field, selectedFile);
                                          event.currentTarget.value = '';
                                        }}
                                        className="mt-2 block w-full text-sm text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-blue-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
                                      />
                                    </label>
                                    <div className="text-xs text-slate-600">
                                      Accept: JPG, JPEG, PNG • Max 10 MB
                                    </div>
                                    {(file || existingDoc?.fileName) ? (
                                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                                        <div>Selected: {file ? file.name : existingDoc?.fileName || 'No file selected'}</div>
                                        <div>Size: {file ? formatFileSize(file.size) : existingDoc?.fileName ? 'Stored on backend' : '0 KB'}</div>
                                      </div>
                                    ) : null}
                                  </div>

                                  <button
                                    type="button"
                                    disabled={uploadingField !== null || !file || (!isSelfie && !number.trim())}
                                    onClick={() => uploadDocument(field)}
                                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    {uploadingField === field ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                                    {uploadingField === field ? 'Uploading…' : isChangesRequested ? `Re-upload ${isSelfie ? 'SELFIE' : isAadhaar ? 'Aadhaar' : 'PAN'}` : isSelfie ? 'Upload SELFIE' : 'Upload'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                  <Card>
                    <div className="flex items-center gap-2">
                      <Zap aria-hidden="true" className="h-5 w-5 text-orange-500" />
                      <h2 className="text-lg font-bold text-slate-950">Quick Actions</h2>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      {[
                        { label: 'Inventory', icon: PackageCheck, route: '/vendor/inventory', tone: 'blue' },
                        { label: 'Create product', icon: ShoppingBag, route: '/vendor/create-product-wizard', tone: 'emerald' },
                        { label: 'Create auction', icon: Gavel, route: '/vendor/create-auction-wizard', tone: 'orange' },
                        { label: 'Create bike auction', icon: Bike, route: '/vendor/create-auction-wizard?type=bike', tone: 'violet' },
                        { label: 'Wallet', icon: Wallet, route: '/vendor/wallet', tone: 'blue' },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link key={item.label} to={item.route} className={`group flex min-h-14 items-center gap-2 rounded-xl border p-3 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:shadow-sm ${
                            item.tone === 'blue' ? 'border-blue-100 bg-blue-50 hover:border-blue-200' :
                              item.tone === 'emerald' ? 'border-emerald-100 bg-emerald-50 hover:border-emerald-200' :
                                item.tone === 'orange' ? 'border-orange-100 bg-orange-50 hover:border-orange-200' :
                                  'border-violet-100 bg-violet-50 hover:border-violet-200'
                          }`}>
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white ${
                              item.tone === 'blue' ? 'text-blue-600' :
                                item.tone === 'emerald' ? 'text-emerald-600' :
                                  item.tone === 'orange' ? 'text-orange-600' :
                                    'text-violet-600'
                            }`}><Icon aria-hidden="true" className="h-4 w-4" /></span>
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>
                  </Card>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </SectionShell>
  );
}
