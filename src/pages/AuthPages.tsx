import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  CircleAlert,
  Clock3,
  CreditCard,
  FileCheck2,
  Gavel,
  Gift,
  Landmark,
  LoaderCircle,
  Lock,
  Mail,
  MapPin,
  Phone,
  PackageCheck,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  ShoppingBag,
  Sparkles,
  Store,
  Upload,
  UserRound,
  Wallet,
  Eye,
  EyeOff,
} from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import Logo from '../components/Logo';
import { markAuctionAsRegistered, markRegistrationPaid, readAuctionFlowState, writeAuctionFlowState } from '../utils/auctionFlowState';
import { getPortalHome, useAuth } from '../context/AuthContext';
import { useThemeContext } from '../context/ThemeContext';
import { getOtpDeliveryPreference, normalizeOtpDeliveryChannel, type OtpDeliveryChannel } from '../api/adminSettingsApi';
import {
  forgotPassword,
  getStoredResetToken,
  getStoredVendorProfileId,
  resendRegistrationOtp,
  resetPassword,
  resolveVendorProfileId,
  setStoredVendorProfileId,
  validatePasswordRules,
  verifyRegistrationOtp,
  verifyResetOtp,
} from '../api/authApi';
import { getVendorDocuments, getVendorProfile, saveVendorKyc, updateVendorProfile, uploadVendorDocument, type VendorDocumentRecord } from '../api/vendorApi';
import { reverseGeocode } from '../utils/customerLocation';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';

function friendlyAuthError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : '';
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid') && (normalized.includes('otp') || normalized.includes('code'))) return 'That OTP is incorrect. Please check the code and try again.';
  if (normalized.includes('expired')) return 'This OTP has expired. Please request a new code.';
  if (normalized.includes('already') || normalized.includes('exist') || normalized.includes('duplicate')) return 'An account with these details already exists. Try signing in instead.';
  if (normalized.includes('network') || normalized.includes('fetch') || normalized.includes('failed to fetch')) return "We couldn't complete your request right now. Please try again.";
  if (message && !/exception|stack|at\s+\w+\s*\(/i.test(message)) return message;
  return fallback;
}

const verificationSteps = [
  { title: 'Email verification', done: true },
  { title: 'Phone verification', done: true },
  { title: 'KYC review', done: false },
];

const progressSteps = [
  { title: 'Create account', subtitle: 'Secure details' },
  { title: 'Verify identity', subtitle: 'OTP & KYC' },
  { title: 'Complete profile', subtitle: 'Preferences' },
  { title: 'Go live', subtitle: 'Ready to use' },
];

function ProgressIndicator({ activeStep, compact = false }: { activeStep: number; compact?: boolean }) {
  const { theme } = useThemeContext();
  const shortStepTitles = ['Create', 'Verify', 'Profile', 'Go live'];

  return (
    <div className={`mb-5 grid gap-2 ${compact ? 'grid-cols-4' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
      {progressSteps.map((step, index) => {
        const status = index < activeStep ? 'complete' : index === activeStep ? 'current' : 'upcoming';
        const base = `min-w-0 rounded-xl border p-2 text-left transition sm:p-3 ${compact ? '' : 'rounded-2xl'}`;
        const classes =
          status === 'complete'
            ? theme === 'dark' ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100' : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : status === 'current'
              ? theme === 'dark' ? 'border-blue-400/30 bg-blue-500/10 text-white shadow-[0_0_0_1px_rgba(59,130,246,0.2)]' : 'border-blue-300 bg-blue-50 text-blue-900 shadow-[0_0_0_1px_rgba(59,130,246,0.12)]'
              : theme === 'dark' ? 'border-white/10 bg-slate-950/40 text-slate-400' : 'border-slate-300 bg-slate-100 text-slate-600';

        return (
          <div key={step.title} className={`${base} ${classes}`}>
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold sm:gap-2 sm:text-sm">
              {status === 'complete' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${status === 'current' ? theme === 'dark' ? 'bg-blue-500/20 text-blue-200' : 'bg-blue-100 text-blue-700' : theme === 'dark' ? 'bg-white/10 text-slate-400' : 'bg-slate-200 text-slate-500'}`}>{index + 1}</div>}
              <span className={`truncate ${compact ? 'sm:hidden' : 'hidden'}`}>{shortStepTitles[index]}</span>
              <span className={`truncate ${compact ? 'hidden sm:inline' : ''}`}>{step.title}</span>
            </div>
            <p className={`mt-1 text-[10px] opacity-80 sm:text-xs ${compact ? 'hidden sm:block' : ''}`}>{step.subtitle}</p>
          </div>
        );
      })}
    </div>
  );
}

function FormField({
  label,
  placeholder,
  value,
  onChange,
  type = 'text',
  icon: Icon,
  accent = 'blue',
  required = false,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  icon?: any;
  accent?: 'blue' | 'emerald';
  required?: boolean;
}) {
  const { theme } = useThemeContext();
  const isFilled = Boolean(value);
  const accentClasses = accent === 'emerald'
    ? theme === 'dark'
      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
      : 'border-blue-200 bg-blue-50 text-slate-900'
    : theme === 'dark'
      ? 'border-blue-400/30 bg-blue-500/10 text-blue-100'
      : 'border-blue-200 bg-blue-50 text-slate-900';
  const normalClasses = theme === 'dark'
    ? 'border-white/10 bg-slate-950/60 text-white placeholder:text-slate-500'
    : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-500';
  const labelClasses = theme === 'dark'
    ? 'mb-2 flex items-center gap-2 text-sm font-medium text-slate-300'
    : 'mb-2 flex items-center gap-2 text-sm font-medium text-slate-900';
  const iconClasses = theme === 'dark' ? 'h-4 w-4 text-slate-400' : 'h-4 w-4 text-slate-500';

  return (
    <label className="block">
      <span className={labelClasses}>
        {Icon ? <Icon className={iconClasses} /> : <Shield className={iconClasses} />}
        {label}
        {required ? <span aria-hidden="true" className="text-orange-600">*</span> : null}
      </span>
      <div className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 transition focus-within:ring-2 focus-within:ring-blue-500/15 ${isFilled ? accentClasses : normalClasses}`}>
        <input
          value={value}
          type={type}
          required={required}
          onChange={onChange}
          placeholder={placeholder}
          className="min-w-0 w-full bg-transparent text-sm outline-none"
        />
      </div>
    </label>
  );
}

function CustomerRegistrationField({
  id,
  label,
  placeholder,
  value,
  onChange,
  type = 'text',
  icon: Icon,
  prefix,
  action,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  icon: any;
  prefix?: string;
  action?: React.ReactNode;
}) {
  const { theme } = useThemeContext();
  const labelClasses = theme === 'dark'
    ? 'mb-2 flex items-center gap-2 text-sm font-medium text-slate-300'
    : 'mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900';
  const iconClasses = theme === 'dark' ? 'h-4 w-4 text-slate-400' : 'h-4 w-4 text-slate-700';
  const inputClasses = theme === 'dark'
    ? 'border-white/10 bg-slate-950/60 text-white placeholder:text-slate-500'
    : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-500';

  return (
    <div className="customer-registration-field min-w-0">
      <label htmlFor={id} className={labelClasses}>
        <Icon className={iconClasses} />
        {label}
      </label>
      <div className={`customer-registration-input flex min-h-11 items-center rounded-xl border transition focus-within:ring-2 focus-within:ring-blue-500/15 ${inputClasses}`}>
        {prefix ? <span className="shrink-0 border-r border-slate-200 px-3 text-sm font-medium text-slate-700">{prefix}</span> : null}
        <input
          id={id}
          value={value}
          type={type}
          onChange={onChange}
          placeholder={placeholder}
          className="min-w-0 w-full bg-transparent px-3 text-sm outline-none"
        />
        {action}
      </div>
    </div>
  );
}

function FieldError({ message }: { message?: string | null }) {
  const { theme } = useThemeContext();
  if (!message) return null;

  return (
    <p role="alert" className={`mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm leading-5 ${theme === 'dark' ? 'border-rose-400/30 bg-rose-500/10 text-rose-200' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function FormError({ message }: { message?: string | null }) {
  const { theme } = useThemeContext();
  if (!message) return null;

  return (
    <div role="alert" className={`mb-4 flex items-start gap-2 rounded-xl border px-3 py-3 text-sm leading-5 ${theme === 'dark' ? 'border-rose-400/30 bg-rose-500/10 text-rose-200' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function BrandJourneyPanel({ heading = 'Your marketplace journey starts here.', description = 'Explore products. Discover opportunities. Bid with confidence. Buy with ease.', theme }: { heading?: string; description?: string; theme: 'dark' | 'light' }) {
  const stages = [
    { label: 'Explore', icon: Search },
    { label: 'Discover', icon: Sparkles },
    { label: 'Bid', icon: Gavel },
    { label: 'Buy', icon: ShoppingBag },
    { label: 'Deliver', icon: PackageCheck },
  ];

  return (
    <div className={`bidzo-journey-panel relative overflow-hidden rounded-[24px] border p-5 shadow-[0_18px_44px_rgba(15,23,42,0.06)] sm:p-7 ${theme === 'dark' ? 'border-cyan-400/20 bg-gradient-to-br from-blue-600/20 via-slate-950 to-cyan-500/10' : 'border-sky-200 bg-gradient-to-br from-blue-50 via-white to-orange-50'}`}>
      <div className="bidzo-journey-grid absolute inset-0 opacity-40" aria-hidden="true" />
      <div className={`bidzo-journey-watermark absolute -right-5 -top-7 select-none text-[160px] font-black leading-none ${theme === 'dark' ? 'text-white/[0.055]' : 'text-sky-900/[0.045]'}`} aria-hidden="true">B</div>
      <div className="relative z-10 flex h-full min-h-[420px] flex-col">
        <div className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] ${theme === 'dark' ? 'text-cyan-200' : 'text-sky-700'}`}><Sparkles className="h-4 w-4" /> The Bidzo journey</div>
        <h3 className={`mt-4 max-w-md text-3xl font-semibold leading-tight ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}>{heading}</h3>
        <p className={`mt-3 max-w-md text-sm leading-6 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{description}</p>

        <div className="bidzo-journey-track relative mt-6 flex-1" aria-label="Explore, Discover, Bid, Buy and Deliver journey">
          <div className={`bidzo-journey-orbit absolute left-7 top-3 h-[245px] w-[150px] rounded-[50%] border-l-2 border-dashed ${theme === 'dark' ? 'border-cyan-300/30' : 'border-sky-400/40'}`} aria-hidden="true" />
          {stages.map((stage, index) => {
            const Icon = stage.icon;
            return <div key={stage.label} className={`bidzo-journey-stage absolute left-0 flex items-center gap-3 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`} style={{ top: `${index * 58}px`, animationDelay: `${index * 0.9}s` }}>
              <span className={`bidzo-journey-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-full border ${theme === 'dark' ? 'border-cyan-300/25 bg-slate-950/80 text-cyan-200' : 'border-sky-200 bg-white text-sky-700 shadow-sm'}`}><Icon className="h-5 w-5" /></span>
              <span className="text-sm font-semibold">{stage.label}</span>
            </div>;
          })}
          <div className={`absolute right-3 top-10 hidden rounded-full border px-3 py-2 text-xs ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-white/80 text-slate-600'} sm:block`}>Simple, secure, yours.</div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[{ label: 'Secure', icon: ShieldCheck }, { label: 'Live Auctions', icon: Gavel }, { label: 'Marketplace', icon: ShoppingBag }].map(({ label, icon: Icon }) => <div key={label} className={`rounded-lg border px-2 py-2 text-center text-[11px] font-medium ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-white/80 text-slate-700'}`}><Icon className={`mx-auto mb-1 h-4 w-4 ${theme === 'dark' ? 'text-cyan-300' : 'text-sky-600'}`} />{label}</div>)}
        </div>
      </div>
    </div>
  );
}

function VendorRegistrationProgress() {
  const steps = ['Create Account', 'Verify Identity', 'Complete Profile', 'Go Live'];
  return (
    <div className="vendor-registration-stepper" aria-label="Registration progress">
      {steps.map((step, index) => (
        <div className={`vendor-registration-step ${index === 0 ? 'is-active' : ''}`} key={step}>
          <span>{index + 1}</span>
          <p>{step}</p>
        </div>
      ))}
    </div>
  );
}

function VendorJourneyPanel() {
  const features = [
    { label: 'List Products', description: 'Showcase your catalog.', icon: PackageCheck },
    { label: 'Run Auctions', description: 'Create & manage auctions easily.', icon: Gavel },
    { label: 'Grow Sales', description: 'Reach more buyers.', icon: Store },
  ];

  return (
    <aside className="vendor-journey-panel">
      <div className="vendor-journey-copy">
        <p className="vendor-journey-eyebrow"><Store className="h-4 w-4" /> The Bidzo vendor journey</p>
        <h2>Grow Your Business</h2>
        <p>List products, run auctions and reach thousands of buyers on Bidzo.</p>
      </div>
      <svg className="vendor-journey-art" viewBox="0 0 520 300" role="img" aria-label="Online storefront with product packages and an auction gavel">
        <ellipse cx="260" cy="254" rx="190" ry="18" fill="#c5e1ff" />
        <path d="M25 218c57-40 96-20 142-30s91-22 146-5c53 17 111 14 182-20v137H25z" fill="#d9edff" />
        <g>
          <path d="M39 184h79v67H39z" fill="#f3b64c" />
          <path d="M39 184l17-18h79l-17 18z" fill="#ffd47a" />
          <path d="M118 184l17-18v67l-17 18z" fill="#dc9132" />
          <path d="M65 184v67m-26-34h79" stroke="#fff1cd" strokeWidth="5" opacity=".8" />
          <path d="M393 193h78v58h-78z" fill="#f3b64c" />
          <path d="M393 193l16-17h78l-16 17z" fill="#ffd47a" />
          <path d="M455 193l16-17v58l-16 17z" fill="#dc9132" />
          <path d="M419 193v58m-26-29h62" stroke="#fff1cd" strokeWidth="5" opacity=".8" />
        </g>
        <g>
          <rect x="123" y="91" width="275" height="156" rx="17" fill="#1468ec" />
          <rect x="137" y="105" width="247" height="128" rx="8" fill="#fff" />
          <path d="M125 117h270v25H125z" fill="#f97316" />
          <path d="M143 117h30v25h-30zm60 0h30v25h-30zm60 0h30v25h-30zm60 0h30v25h-30z" fill="#fff" />
          <path d="M137 142h247v91H137z" fill="#eef6ff" />
          <path d="M169 167h183v56H169z" fill="#fff" stroke="#d7e5f6" strokeWidth="3" />
          <path d="M211 182h98l-8 29h-82z" fill="none" stroke="#1769e8" strokeWidth="7" strokeLinejoin="round" />
          <path d="M199 171l12 11 13 42m15-42 2 40m27-40-4 40m28-40-10 40" fill="none" stroke="#1769e8" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="231" cy="229" r="6" fill="#172554" />
          <circle cx="302" cy="229" r="6" fill="#172554" />
        </g>
        <g transform="rotate(-35 390 179)">
          <rect x="388" y="150" width="88" height="20" rx="10" fill="#f97316" />
          <rect x="417" y="137" width="27" height="47" rx="12" fill="#fb923c" />
          <rect x="422" y="179" width="17" height="60" rx="8" fill="#98451f" />
          <path d="M424 150h13m-13 9h13" stroke="#ffddb7" strokeWidth="3" strokeLinecap="round" />
        </g>
        <path d="M95 90l10 15m-17-7 14-7m338 28 11-11m-5 23 14-5" stroke="#ffae00" strokeWidth="7" strokeLinecap="round" />
      </svg>
      <div className="vendor-journey-features">
        {features.map(({ label, description, icon: Icon }) => (
          <div className="vendor-journey-feature" key={label}>
            <Icon aria-hidden="true" />
            <strong>{label}</strong>
            <span>{description}</span>
          </div>
        ))}
      </div>
      <div className="vendor-journey-wave" aria-hidden="true" />
    </aside>
  );
}

function CustomerJourneyPanel() {
  const features = [
    { label: 'Secure', description: 'Trusted & safe transactions.', icon: ShieldCheck },
    { label: 'Live Auctions', description: 'Bid in real time and win.', icon: Gavel },
    { label: 'Marketplace', description: 'Shop from verified sellers.', icon: ShoppingBag },
  ];

  return (
    <aside className="customer-journey-panel">
      <div className="customer-journey-copy">
        <p className="customer-journey-eyebrow"><Sparkles className="h-4 w-4" /> The Bidzo journey</p>
        <h2>Discover <span>•</span> Bid <span>•</span> Buy</h2>
        <p>Explore a wide range of products, participate in live auctions and shop with confidence on Bidzo.</p>
      </div>
      <div className="customer-journey-art">
        <svg viewBox="0 0 560 310" role="img" aria-label="Shopping cart, gifts and an auction gavel">
          <defs>
            <linearGradient id="customer-cart" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#2785ff" />
              <stop offset="1" stopColor="#0754d9" />
            </linearGradient>
            <linearGradient id="customer-orange" x1="0" x2="1">
              <stop offset="0" stopColor="#ff9a19" />
              <stop offset="1" stopColor="#f15a24" />
            </linearGradient>
            <linearGradient id="customer-gold" x1="0" x2="0.9" y1="0" y2="1">
              <stop offset="0" stopColor="#ffe17a" />
              <stop offset="1" stopColor="#ffae00" />
            </linearGradient>
          </defs>
          <path d="M0 238c80-38 119-8 184-26s103-26 176-4 129 10 200-23v125H0z" fill="#dbeeff" />
          <ellipse cx="288" cy="266" rx="191" ry="19" fill="#b9d8ff" opacity=".8" />
          <g>
            <path d="M53 184h88v73H53z" fill="#f3b64c" />
            <path d="M53 184l18-18h87l-18 18z" fill="#ffd47a" />
            <path d="M141 184l17-18v73l-17 18z" fill="#dc9132" />
            <path d="M79 184v73m-26-37h88" stroke="#fff1cd" strokeWidth="5" opacity=".8" />
            <path d="M391 183h81v78h-81z" fill="#ffb400" />
            <path d="M391 183l15-18h76l-15 18z" fill="#ffd34e" />
            <path d="M457 183l15-18v78l-15 18z" fill="#ec8900" />
            <path d="M414 183v78m-23-40h66" stroke="#fff0bd" strokeWidth="5" opacity=".85" />
            <path d="M408 165c0-17 27-17 27 0v18h-27z" fill="none" stroke="#ef4e36" strokeWidth="7" />
          </g>
          <g>
            <path d="M148 74l37 8 37 44" fill="none" stroke="#1b2b4d" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M184 126h208l-31 99H215z" fill="url(#customer-cart)" stroke="#fff" strokeWidth="8" strokeLinejoin="round" />
            <path d="M218 143l16 68m34-68 5 68m35-68-5 68m35-68-15 68" stroke="#bfe4ff" strokeWidth="7" opacity=".9" />
            <path d="M195 163h184m-171 31h156" stroke="#bfe4ff" strokeWidth="7" opacity=".9" />
            <path d="M225 229l-13 22h143l12-22" fill="none" stroke="#1b2b4d" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="238" cy="257" r="13" fill="#1b2b4d" />
            <circle cx="339" cy="257" r="13" fill="#1b2b4d" />
            <circle cx="238" cy="257" r="5" fill="#b8d7f4" />
            <circle cx="339" cy="257" r="5" fill="#b8d7f4" />
          </g>
          <g transform="rotate(-34 362 79)">
            <rect x="335" y="46" width="130" height="28" rx="14" fill="url(#customer-orange)" />
            <rect x="384" y="27" width="34" height="68" rx="14" fill="url(#customer-orange)" />
            <rect x="393" y="89" width="17" height="92" rx="8" fill="#9a4a21" />
            <path d="M394 50h14m-14 15h14" stroke="#ffd49b" strokeWidth="4" strokeLinecap="round" />
          </g>
          <path d="M247 74l9 15m-15-9 16-2m192 13 12-10m-9 19 15-2m-301 13 11 8m-19 0 13-12" stroke="#ff9b00" strokeWidth="7" strokeLinecap="round" />
          <path d="M99 143l12-7m322-36 11 4" stroke="#328aff" strokeWidth="7" strokeLinecap="round" />
        </svg>
      </div>
      <div className="customer-journey-features">
        {features.map(({ label, description, icon: Icon }) => (
          <div className="customer-journey-feature" key={label}>
            <Icon aria-hidden="true" />
            <strong>{label}</strong>
            <span>{description}</span>
          </div>
        ))}
      </div>
      <div className="customer-journey-wave" aria-hidden="true" />
    </aside>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, user } = useAuth();
  const { theme } = useThemeContext();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [touched, setTouched] = useState({ identifier: false, password: false });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState((location.state as { message?: string } | null)?.message ?? '');
  const expiryRole = typeof window !== 'undefined' ? sessionStorage.getItem('bidzo_expired_login_role') : null;
  const locationRole = (location.state as { role?: 'customer' | 'vendor' } | null)?.role;
  const returnTo = (location.state as { returnTo?: string } | null)?.returnTo;
  const [selectedRole, setSelectedRole] = useState<'customer' | 'vendor'>(locationRole ?? (expiryRole === 'vendor' ? 'vendor' : 'customer'));

  useEffect(() => {
    if (locationRole) setSelectedRole(locationRole);
  }, [locationRole]);

  useEffect(() => {
    if (expiryRole) sessionStorage.removeItem('bidzo_expired_login_role');
  }, [expiryRole]);

  useEffect(() => {
    if (user) {
      navigate(returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : getPortalHome(user), { replace: true });
    }
  }, [navigate, returnTo, user]);

  const validate = (nextIdentifier = identifier, nextPassword = password) => {
    const nextErrors: { identifier?: string; password?: string } = {};
    if (!nextIdentifier.trim()) {
      nextErrors.identifier = 'Enter your registered email or phone number.';
    }
    if (!nextPassword.trim()) {
      nextErrors.password = 'Enter your password to continue.';
    }
    return nextErrors;
  };

  const handleLogin = async () => {
    const nextErrors = validate();
    setTouched({ identifier: true, password: true });
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(identifier, password, selectedRole);
      const redirectTo = returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : getPortalHome(user);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setErrors({ identifier: friendlyAuthError(error, 'Email/mobile number or password is incorrect.') });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleIdentifierChange = (value: string) => {
    setIdentifier(value);
    setNotice('');
    if (errors.identifier) {
      setErrors((prev) => ({ ...prev, identifier: undefined }));
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    setNotice('');
    if (errors.password) {
      setErrors((prev) => ({ ...prev, password: undefined }));
    }
  };

  return (
    <section className={`login-page mx-auto w-full max-w-[608px] px-4 py-4 sm:px-6 sm:py-8 md:flex md:min-h-[calc(100dvh-4rem)] md:max-w-[512px] md:flex-col md:justify-center md:px-4 md:py-3 lg:px-4 ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}>
      <div className={`overflow-hidden rounded-[28px] border shadow-[0_20px_60px_rgba(15,23,42,0.10)] ${theme === 'dark' ? 'border-white/10 bg-slate-950' : 'border-slate-200 bg-white'}`}>
        <div className={`relative overflow-hidden px-5 pb-5 pt-4 sm:px-8 sm:pb-7 sm:pt-6 md:px-6 md:pb-4 md:pt-3 ${theme === 'dark' ? 'bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950' : 'bg-gradient-to-br from-blue-50 via-white to-orange-50'}`}>
          <div aria-hidden="true" className="pointer-events-none absolute -right-7 -top-10 h-40 w-40 rounded-full bg-blue-500/10 blur-2xl sm:h-52 sm:w-52" />
          <div className="relative flex min-h-12 items-center justify-between gap-4">
            <Link to="/" aria-label="Bidzo home" className="inline-flex items-center">
              <Logo className="h-auto w-[138px] object-contain object-left sm:w-[170px] md:w-[140px]" />
            </Link>
            <Link to="/help" className={`text-sm font-medium transition ${theme === 'dark' ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-blue-700'}`}>Need help?</Link>
          </div>
          <div className="relative mt-5 flex min-h-[120px] items-center justify-between gap-3 sm:mt-7 sm:min-h-[150px] md:mt-2 md:min-h-0">
            <div className="max-w-[65%] md:max-w-none">
              <div className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] sm:text-xs ${theme === 'dark' ? 'text-cyan-300' : 'text-blue-600'}`}>
                <Sparkles className="h-3.5 w-3.5" /> Bidzo online auctions
              </div>
              <h1 className={`mt-2 text-[1.7rem] font-extrabold leading-[1.08] tracking-tight sm:text-4xl md:text-2xl ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}>Welcome Back to Bidzo</h1>
              <p className={`mt-2 text-sm leading-5 sm:text-base md:mt-1 md:text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Sign in to continue your auction journey</p>
            </div>
            <div aria-hidden="true" className="relative mr-1 flex h-28 w-28 shrink-0 items-center justify-center sm:mr-3 sm:h-36 sm:w-36 md:hidden">
              <span className="absolute inset-0 rounded-full bg-blue-200/50" />
              <span className="absolute right-0 top-0 h-16 w-16 rounded-full bg-orange-200/70 sm:h-20 sm:w-20" />
              <span className={`relative flex h-20 w-20 rotate-[-8deg] items-center justify-center rounded-[24px] shadow-lg sm:h-24 sm:w-24 ${theme === 'dark' ? 'bg-gradient-to-br from-blue-600 to-cyan-500 text-white' : 'bg-gradient-to-br from-orange-400 to-orange-600 text-white'}`}>
                <Gavel className="h-10 w-10 sm:h-12 sm:w-12" strokeWidth={1.8} />
              </span>
              <span className={`absolute -bottom-1 -left-2 flex h-10 w-10 items-center justify-center rounded-xl border shadow-md sm:h-12 sm:w-12 ${theme === 'dark' ? 'border-white/10 bg-slate-900 text-cyan-300' : 'border-white bg-white text-blue-700'}`}><ShoppingBag className="h-5 w-5 sm:h-6 sm:w-6" /></span>
            </div>
          </div>
        </div>

        <div className="px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6 md:px-6 md:pb-4 md:pt-4">
          <div className={`grid grid-cols-2 rounded-full border p-1 ${theme === 'dark' ? 'border-white/10 bg-slate-900' : 'border-slate-200 bg-slate-50'}`} role="group" aria-label="Choose account type">
            <button type="button" aria-pressed={selectedRole === 'customer'} onClick={() => setSelectedRole('customer')} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-2 text-xs font-semibold transition sm:text-sm md:min-h-10 ${selectedRole === 'customer' ? 'bg-blue-700 text-white shadow-md shadow-blue-900/20' : theme === 'dark' ? 'text-slate-300 hover:bg-white/5' : 'text-slate-700 hover:bg-white'}`}>
              <UserRound className="h-5 w-5 md:h-4 md:w-4" /> Customer Login
            </button>
            <button type="button" aria-pressed={selectedRole === 'vendor'} onClick={() => setSelectedRole('vendor')} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-2 text-xs font-semibold transition sm:text-sm md:min-h-10 ${selectedRole === 'vendor' ? 'bg-blue-700 text-white shadow-md shadow-blue-900/20' : theme === 'dark' ? 'text-slate-300 hover:bg-white/5' : 'text-slate-700 hover:bg-white'}`}>
              <Store className="h-5 w-5 md:h-4 md:w-4" /> Seller / Host Login
            </button>
          </div>

          <form className="mt-5 space-y-4 sm:mt-6 sm:space-y-5 md:mt-4 md:space-y-3" onSubmit={(event) => { event.preventDefault(); void handleLogin(); }}>
            {notice ? <p role="status" className={`rounded-xl border px-3 py-2.5 text-sm ${theme === 'dark' ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{notice}</p> : null}
            <label className="block">
              <span className={`mb-2 flex items-center gap-2 text-sm font-semibold md:mb-1 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-900'}`}>
                <Mail className={`h-5 w-5 ${theme === 'dark' ? 'text-cyan-300' : 'text-slate-700'}`} /> Email or Phone Number
              </span>
              <span className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 transition focus-within:ring-2 md:min-h-11 md:rounded-xl ${touched.identifier && errors.identifier ? (theme === 'dark' ? 'border-amber-400/60 bg-amber-500/10' : 'border-amber-400 bg-amber-50') : theme === 'dark' ? 'border-white/10 bg-slate-900 focus-within:border-blue-400 focus-within:ring-blue-400/15' : 'border-slate-300 bg-slate-50 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-blue-500/15'}`}>
                <input
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(event) => handleIdentifierChange(event.target.value)}
                  onBlur={() => setTouched((previous) => ({ ...previous, identifier: true }))}
                  className={`min-w-0 w-full bg-transparent text-sm outline-none ${theme === 'dark' ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-500'}`}
                  placeholder="Enter your email or mobile number"
                />
              </span>
              {touched.identifier && errors.identifier ? <FieldError message={errors.identifier} /> : null}
            </label>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3 md:mb-1">
                <label htmlFor="login-password" className={`flex items-center gap-2 text-sm font-semibold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-900'}`}>
                  <Lock className={`h-5 w-5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`} /> Password
                </label>
              </div>
              <div className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 transition focus-within:ring-2 md:min-h-11 md:rounded-xl ${touched.password && errors.password ? (theme === 'dark' ? 'border-amber-400/60 bg-amber-500/10' : 'border-amber-400 bg-amber-50') : theme === 'dark' ? 'border-white/10 bg-slate-900 focus-within:border-blue-400 focus-within:ring-blue-400/15' : 'border-slate-300 bg-slate-50 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-blue-500/15'}`}>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => handlePasswordChange(event.target.value)}
                  onBlur={() => setTouched((previous) => ({ ...previous, password: true }))}
                  className={`min-w-0 w-full bg-transparent text-sm outline-none ${theme === 'dark' ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-500'}`}
                  placeholder="Enter your password"
                />
                <button type="button" onClick={() => setShowPassword((previous) => !previous)} className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${theme === 'dark' ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-200'}`} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {touched.password && errors.password ? <FieldError message={errors.password} /> : null}
            </div>

            <div className="flex min-w-0 items-center justify-between gap-2">
              <label className={`flex min-h-8 shrink-0 items-center gap-2 whitespace-nowrap text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  className="h-[18px] w-[18px] shrink-0 accent-blue-600"
                  style={{ width: 18, height: 18, minWidth: 18, minHeight: 18, maxWidth: 18, maxHeight: 18, flex: '0 0 18px' }}
                />
                Remember me
              </label>
              <Link to="/forgot-password" className="shrink-0 whitespace-nowrap text-xs font-semibold text-blue-600 underline-offset-2 hover:underline sm:text-sm">Forgot Password?</Link>
            </div>

            <button type="submit" disabled={isSubmitting} className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3 text-base font-bold text-white shadow-[0_10px_24px_rgba(249,115,22,0.24)] transition hover:from-orange-600 hover:to-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 md:min-h-12 md:rounded-xl">
              {isSubmitting ? 'Signing in…' : 'Sign In'} <ArrowRight className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 py-1">
              <span className={`h-px flex-1 ${theme === 'dark' ? 'bg-white/15' : 'bg-slate-300'}`} />
              <span className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Don’t have an account?</span>
              <span className={`h-px flex-1 ${theme === 'dark' ? 'bg-white/15' : 'bg-slate-300'}`} />
            </div>

            <Link to={selectedRole === 'vendor' ? '/register/vendor' : '/register/customer'} className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border-2 px-4 text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-blue-400 md:min-h-11 ${theme === 'dark' ? 'border-blue-400 text-blue-300 hover:bg-blue-500/10' : 'border-blue-600 text-blue-800 hover:bg-blue-50'}`}>
              <UserRound className="h-5 w-5" /> Create an Account
            </Link>
          </form>

          <div className={`mt-6 grid grid-cols-3 divide-x md:hidden ${theme === 'dark' ? 'divide-white/10' : 'divide-slate-200'}`}>
            {[
              { label: 'Secure Access', icon: ShieldCheck },
              { label: 'Live Auctions', icon: Gavel },
              { label: 'Best Deals', icon: Sparkles },
            ].map(({ label, icon: Icon }) => (
              <div key={label} className={`flex flex-col items-center gap-1.5 px-2 text-center text-xs font-medium ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                <Icon className={`h-6 w-6 ${label === 'Secure Access' ? 'text-blue-600' : 'text-orange-500'}`} />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function RegisterPage() {
  return (
    <SectionShell title="Create your Bidzo account" subtitle="Choose how you want to use Bidzo.">
      <div className="mx-auto max-w-4xl rounded-[28px] border border-white/10 bg-slate-900/70 p-4 sm:p-8">
        <ProgressIndicator activeStep={0} />
        <div className="grid gap-4 md:grid-cols-2">
          <Link to="/register/customer" className="group rounded-[24px] border border-blue-400/30 bg-blue-500/10 p-6 transition hover:-translate-y-1 hover:border-blue-300/60">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-200"><ShoppingBag className="h-6 w-6" /></div>
            <h2 className="mt-5 text-xl font-semibold text-white">Customer</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">Shop, bid and manage your purchases.</p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-200">Create customer account <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </Link>
          <Link to="/register/vendor" className="group rounded-[24px] border border-emerald-400/30 bg-emerald-500/10 p-6 transition hover:-translate-y-1 hover:border-emerald-300/60">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-200"><Briefcase className="h-6 w-6" /></div>
            <h2 className="mt-5 text-xl font-semibold text-white">Vendor</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">Sell products, create auctions and receive payouts.</p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-emerald-200">Create vendor account <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </Link>
        </div>
        <p className="mt-6 text-center text-sm text-slate-400">Already have an account? <Link to="/login" className="font-semibold text-cyan-300 hover:text-cyan-200">Sign in</Link></p>
      </div>
    </SectionShell>
  );
}

export function CustomerRegisterPage() {
  const navigate = useNavigate();
  const { registerCustomer } = useAuth();
  const { theme } = useThemeContext();
  const [form, setForm] = useState({ name: '', email: '', phone: '', referralCode: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<{ name?: string; email?: string; phone?: string; referralCode?: string; password?: string; confirmPassword?: string; termsAccepted?: string }>({});
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const validate = () => {
    const nextErrors: { name?: string; email?: string; phone?: string; referralCode?: string; password?: string; confirmPassword?: string; termsAccepted?: string } = {};
    if (!form.name.trim()) nextErrors.name = 'Full name is required.';
    if (!form.email.trim()) nextErrors.email = 'Email is required.';
    if (!form.phone.trim()) nextErrors.phone = 'Phone number is required.';
    else if (!/^[6-9]\d{9}$/.test(form.phone.trim())) nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (!form.password.trim()) nextErrors.password = 'Password is required.';
    if (!form.confirmPassword.trim()) nextErrors.confirmPassword = 'Please confirm your password.';
    if (form.password && form.confirmPassword && form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!termsAccepted) nextErrors.termsAccepted = 'Accept the Terms and Conditions to continue.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);
    setIsSubmitting(true);

    if (!validate()) {
      setIsSubmitting(false);
      return;
    }

    try {
      await registerCustomer(form, 'customer');
      navigate('/otp', { replace: true, state: { role: 'customer', email: form.email, phone: form.phone, registrationData: { phone: form.phone } } });
    } catch (error: any) {
      const message = friendlyAuthError(error, "We couldn't complete your request right now. Please try again.");
      if (form.referralCode.trim() && /referral/i.test(message)) {
        setErrors((current) => ({ ...current, referralCode: message }));
      } else {
        setSubmitError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SectionShell title="Create your customer account" subtitle="Join Bidzo to discover products, bid in auctions and shop securely." compact headingClassName="customer-registration-shell-heading">
      <div className="registration-stage customer-registration-stage">
        <div className="registration-layout customer-registration-layout">
          <form onSubmit={submit} noValidate className={`registration-form-card customer-registration-card min-w-0 rounded-[24px] border p-4 shadow-[0_18px_48px_rgba(15,23,42,0.07)] sm:p-6 lg:p-7 ${theme === 'dark' ? 'border-white/10 bg-slate-900/70' : 'border-slate-200 bg-white'}`}>
            <div className="customer-registration-card-heading">
              <div>
                <p>CREATE YOUR CUSTOMER ACCOUNT</p>
                <h1>Join Bidzo to discover products, bid in auctions and shop securely.</h1>
              </div>
              <p>Already have an account? <Link to="/login">Sign In</Link></p>
            </div>
            <div className="customer-registration-mobile-step-label flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-700">
              <Sparkles className="h-4 w-4" /> Step 1 of 4
            </div>
            <div className="customer-registration-compact-progress">
              <ProgressIndicator activeStep={0} compact />
            </div>
            <div className="customer-registration-desktop-stepper" aria-label="Registration progress">
              {['Create Account', 'Verify Identity', 'Complete Profile', 'Go Live'].map((step, index) => (
                <div className={`customer-registration-step ${index === 0 ? 'is-active' : ''}`} key={step}>
                  <span>{index + 1}</span>
                  <p>{step}</p>
                </div>
              ))}
            </div>
            <div className="customer-registration-form-heading">
              <h2>Create Your Customer Account</h2>
              <p>It only takes a few minutes to get started.</p>
            </div>
            <div className="registration-fields customer-registration-fields">
              <div className="sm:col-span-2"><FormError message={submitError} /></div>
              <div>
                <CustomerRegistrationField id="customer-name" label="Full Name" placeholder="Enter your full name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} icon={UserRound} />
                <FieldError message={errors.name} />
              </div>
              <div>
                <CustomerRegistrationField id="customer-email" label="Email Address" placeholder="Enter your email address" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} icon={Mail} />
                <FieldError message={errors.email} />
              </div>
              <div>
                <CustomerRegistrationField id="customer-phone" label="Mobile Number" placeholder="Enter mobile number" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} icon={Phone} prefix="+91" />
                <FieldError message={errors.phone} />
              </div>
              <div>
                <CustomerRegistrationField id="customer-referral" label="Referral Code (Optional)" placeholder="Enter referral code" value={form.referralCode} onChange={(event) => setForm((current) => ({ ...current, referralCode: event.target.value }))} icon={Gift} />
                <p className="mt-1 text-xs text-slate-500">Have a referral code? Enter it to earn your welcome reward.</p>
                <FieldError message={errors.referralCode} />
              </div>
              <div>
                <CustomerRegistrationField
                  id="customer-password"
                  label="Password"
                  placeholder="Create a strong password"
                  value={form.password}
                  onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                  icon={Lock}
                  type={showPassword ? 'text' : 'password'}
                  action={<button type="button" className="customer-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff /> : <Eye />}</button>}
                />
                <FieldError message={errors.password} />
              </div>
              <div>
                <CustomerRegistrationField
                  id="customer-confirm-password"
                  label="Confirm Password"
                  placeholder="Re-enter your password"
                  value={form.confirmPassword}
                  onChange={(event) => setForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                  icon={Lock}
                  type={showConfirmPassword ? 'text' : 'password'}
                  action={<button type="button" className="customer-password-toggle" aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'} onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? <EyeOff /> : <Eye />}</button>}
                />
                <FieldError message={errors.confirmPassword} />
              </div>
            </div>
            <label className={`customer-registration-terms mt-4 flex cursor-pointer items-start gap-2 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
              <input type="checkbox" checked={termsAccepted} onChange={(event) => { setTermsAccepted(event.target.checked); if (event.target.checked) setErrors((current) => ({ ...current, termsAccepted: undefined })); }} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, maxWidth: 16, maxHeight: 16, flex: '0 0 16px' }} />
              <span>I agree to Bidzo’s <Link to="/terms" className="font-semibold text-blue-700 underline underline-offset-2">Terms and Conditions</Link> and <Link to="/privacy" className="font-semibold text-blue-700 underline underline-offset-2">Privacy Policy</Link>.</span>
            </label>
            <FieldError message={errors.termsAccepted} />
            <div className={`customer-registration-security-note mt-3 flex items-start gap-2 rounded-xl border p-3 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-blue-100 bg-blue-50 text-slate-700'}`}>
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              We’ll verify your email and phone before activation so your account is ready for secure bidding.
            </div>
            <button type="submit" disabled={isSubmitting} className="customer-registration-submit mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(249,115,22,0.2)] transition hover:from-orange-600 hover:to-orange-700 disabled:cursor-not-allowed disabled:opacity-60">
              {isSubmitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Sending OTP…</> : <><span>Continue to Verify Identity</span><ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>
          <div className="registration-promo customer-registration-promo">
            <CustomerJourneyPanel />
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export function VendorRegisterPage() {
  const navigate = useNavigate();
  const { registerVendor } = useAuth();
  const { theme } = useThemeContext();
  const [form, setForm] = useState({ businessName: '', ownerName: '', email: '', phone: '', gst: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<{ businessName?: string; ownerName?: string; email?: string; phone?: string; password?: string; confirmPassword?: string; termsAccepted?: string }>({});
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showVendorPassword, setShowVendorPassword] = useState(false);
  const [showVendorConfirmPassword, setShowVendorConfirmPassword] = useState(false);

  const validate = () => {
    const nextErrors: { businessName?: string; ownerName?: string; email?: string; phone?: string; password?: string; confirmPassword?: string; termsAccepted?: string } = {};
    if (!form.businessName.trim()) nextErrors.businessName = 'Business name is required.';
    if (!form.ownerName.trim()) nextErrors.ownerName = 'Owner name is required.';
    if (!form.email.trim()) nextErrors.email = 'Email is required.';
    if (!form.phone.trim()) nextErrors.phone = 'Phone number is required.';
    else if (!/^[6-9]\d{9}$/.test(form.phone.trim())) nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (!form.password.trim()) nextErrors.password = 'Password is required.';
    if (!form.confirmPassword.trim()) nextErrors.confirmPassword = 'Please confirm your password.';
    if (form.password && form.confirmPassword && form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!termsAccepted) nextErrors.termsAccepted = 'Accept the Terms and Conditions to continue.';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);
    setIsSubmitting(true);

    if (!validate()) {
      setIsSubmitting(false);
      return;
    }

    try {
      const registrationResult = await registerVendor(form, 'vendor');
      const vendorId = resolveVendorProfileId(registrationResult);
      console.debug('[Bidzo registration] register response', {
        id: registrationResult?.id,
        userId: registrationResult?.userId,
        vendorId: registrationResult?.vendorId,
        vendorProfileId: registrationResult?.vendorProfileId,
        vendor_profile_id: (registrationResult as { vendor_profile_id?: string | number } | undefined)?.vendor_profile_id,
      });
      console.debug('[Bidzo registration] resolved vendor profile id', {
        vendorId,
        userId: registrationResult?.userId,
        vendorIdFromBackend: registrationResult?.vendorId,
        vendorProfileIdFromBackend: registrationResult?.vendorProfileId,
      });

      if (vendorId === undefined) {
        throw new Error('Vendor profile ID was not returned by the registration API. Please try again.');
      }

      setStoredVendorProfileId(vendorId);
      navigate('/otp', { replace: true, state: { role: 'vendor', email: form.email, phone: form.phone, registrationData: { phone: form.phone }, vendorId } });
    } catch (error: any) {
      setSubmitError(friendlyAuthError(error, "We couldn't complete your request right now. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SectionShell title="Create your vendor account" subtitle="Start selling products and managing auctions on Bidzo." compact headingClassName="vendor-registration-shell-heading">
      <div className="registration-stage vendor-registration-stage">
        <div className="registration-layout vendor-registration-layout">
          <form onSubmit={submit} noValidate className={`registration-form-card vendor-registration-card min-w-0 rounded-[24px] border p-4 shadow-[0_18px_48px_rgba(15,23,42,0.07)] sm:p-6 lg:p-7 ${theme === 'dark' ? 'border-white/10 bg-slate-900/70' : 'border-slate-200 bg-white'}`}>
            <div className="vendor-registration-card-heading">
              <div>
                <p>CREATE YOUR VENDOR ACCOUNT</p>
                <h1>Start selling products and managing auctions on Bidzo.</h1>
              </div>
              <p>Already have an account? <Link to="/login">Sign In</Link></p>
            </div>
            <div className="vendor-registration-mobile-step-label flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-700">
              <Briefcase className="h-4 w-4" /> Step 1 of 4
            </div>
            <div className="vendor-registration-compact-progress">
              <ProgressIndicator activeStep={0} compact />
            </div>
            <VendorRegistrationProgress />
            <div className="registration-fields vendor-registration-fields">
              <div className="sm:col-span-2">
                <FormError message={submitError} />
              </div>
              <div>
                <FormField label="Business name" required placeholder="Your registered business" value={form.businessName} onChange={(e) => setForm((s) => ({ ...s, businessName: e.target.value }))} icon={Building2} />
                <FieldError message={errors.businessName} />
              </div>
              <div>
                <FormField label="Owner name" required placeholder="Legal representative" value={form.ownerName} onChange={(e) => setForm((s) => ({ ...s, ownerName: e.target.value }))} icon={BadgeCheck} />
                <FieldError message={errors.ownerName} />
              </div>
              <div>
                <FormField label="Email address" required placeholder="team@yourbrand.com" value={form.email} onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))} icon={Mail} />
                <FieldError message={errors.email} />
              </div>
              <div>
                <FormField label="Phone number" required placeholder="Business contact number" value={form.phone} onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))} icon={Phone} />
                <FieldError message={errors.phone} />
              </div>
              <div>
                <div className="vendor-registration-password-field">
                  <FormField label="Password" required placeholder="Create a strong password" value={form.password} onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))} icon={Lock} type={showVendorPassword ? 'text' : 'password'} />
                  <button type="button" className="vendor-password-toggle" aria-label={showVendorPassword ? 'Hide password' : 'Show password'} onClick={() => setShowVendorPassword((visible) => !visible)}>{showVendorPassword ? <EyeOff /> : <Eye />}</button>
                </div>
                <FieldError message={errors.password} />
              </div>
              <div>
                <div className="vendor-registration-password-field">
                  <FormField label="Confirm password" required placeholder="Re-enter your password" value={form.confirmPassword} onChange={(e) => setForm((s) => ({ ...s, confirmPassword: e.target.value }))} icon={Lock} type={showVendorConfirmPassword ? 'text' : 'password'} />
                  <button type="button" className="vendor-password-toggle" aria-label={showVendorConfirmPassword ? 'Hide confirm password' : 'Show confirm password'} onClick={() => setShowVendorConfirmPassword((visible) => !visible)}>{showVendorConfirmPassword ? <EyeOff /> : <Eye />}</button>
                </div>
                <FieldError message={errors.confirmPassword} />
              </div>
              <div className="sm:col-span-2 vendor-registration-gst-field">
                <FormField label="GST / tax ID (optional)" placeholder="Optional for faster onboarding" value={form.gst} onChange={(e) => setForm((s) => ({ ...s, gst: e.target.value }))} icon={FileCheck2} />
              </div>
            </div>
            <label className={`vendor-registration-terms mt-4 flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
              <input type="checkbox" checked={termsAccepted} onChange={(event) => { setTermsAccepted(event.target.checked); if (event.target.checked) setErrors((current) => ({ ...current, termsAccepted: undefined })); }} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, maxWidth: 16, maxHeight: 16, flex: '0 0 16px' }} />
              <span>I agree to Bidzo’s <Link to="/terms" className="font-semibold text-blue-700 underline underline-offset-2">Terms and Conditions</Link>.</span>
            </label>
            <FieldError message={errors.termsAccepted} />
            <div className={`vendor-registration-kyc-note mt-3 flex items-start gap-2 rounded-xl border p-3 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-blue-100 bg-blue-50 text-slate-700'}`}>
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <span><strong>Next step: Complete KYC verification.</strong> Your account must be verified before you can start selling.</span>
            </div>
            <button type="submit" disabled={isSubmitting} className="vendor-registration-submit mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(249,115,22,0.2)] transition hover:from-orange-600 hover:to-orange-700 disabled:cursor-not-allowed disabled:opacity-60">
              {isSubmitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Sending OTP…</> : <><span>Continue to Verification</span><ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>
          <div className="registration-promo vendor-registration-promo">
            <VendorJourneyPanel />
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

function CustomerOtpProgress() {
  const steps = ['Create Account', 'Verify Identity', 'Complete Profile', 'Go Live'];
  return (
    <div className="customer-otp-progress" aria-label="Registration progress">
      {steps.map((step, index) => (
        <div className={`customer-otp-progress-step ${index === 0 ? 'is-complete' : index === 1 ? 'is-active' : ''}`} key={step}>
          <span>{index === 0 ? <CheckCircle2 aria-hidden="true" /> : index + 1}</span>
          <p>{step}</p>
          {index === 1 ? <small>OTP &amp; KYC</small> : null}
        </div>
      ))}
    </div>
  );
}

function CustomerOtpIllustration() {
  return (
    <svg className="customer-otp-illustration" viewBox="0 0 180 110" role="img" aria-label="Email verification code illustration">
      <circle cx="87" cy="58" r="48" fill="#e1f2ff" />
      <circle cx="45" cy="65" r="20" fill="#eaf6ff" />
      <circle cx="132" cy="68" r="23" fill="#eaf6ff" />
      <rect x="44" y="40" width="92" height="55" rx="9" fill="#ffb21b" />
      <path d="M46 47l44 32 44-32v39a8 8 0 0 1-8 8H54a8 8 0 0 1-8-8z" fill="#ff8a00" />
      <rect x="61" y="22" width="58" height="44" rx="6" fill="#fff" stroke="#d7e5fa" strokeWidth="2" />
      <path d="M71 38h38M71 48h26" stroke="#18284c" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 9" />
      <path d="M136 22l6-9m4 18 10-4m-18 2 3-10" stroke="#ffb000" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function CustomerOtpJourneyPanel() {
  const features = [
    { label: 'Secure', description: 'Your data is always protected.', icon: ShieldCheck },
    { label: 'Fast', description: 'Quick & easy verification.', icon: Clock3 },
    { label: 'Trusted', description: 'A safe and reliable bidding platform.', icon: Lock },
  ];

  return (
    <aside className="customer-otp-journey">
      <div className="customer-otp-journey-copy">
        <p className="customer-otp-journey-eyebrow"><Sparkles className="h-4 w-4" /> The Bidzo journey</p>
        <h2>Secure &amp; Verified</h2>
        <p>Verify your email to keep your account safe and continue your Bidzo journey.</p>
      </div>
      <svg className="customer-otp-journey-art" viewBox="0 0 500 290" role="img" aria-label="Laptop displaying a verified email">
        <ellipse cx="250" cy="247" rx="184" ry="20" fill="#c5e1ff" />
        <path d="M45 218c55-43 92-17 140-29 54-14 112-7 169 4 41 8 78-3 101-26v123H45z" fill="#d9edff" />
        <rect x="111" y="78" width="280" height="155" rx="18" fill="#1468ec" />
        <rect x="124" y="91" width="254" height="128" rx="10" fill="#eaf5ff" />
        <path d="M91 236h321l-31 20H121z" fill="#b9d8fa" />
        <path d="M122 235h258l-20 11H143z" fill="#fff" />
        <rect x="176" y="112" width="159" height="99" rx="10" fill="#fff" />
        <path d="M184 126l71 53 71-53v70a8 8 0 0 1-8 8H192a8 8 0 0 1-8-8z" fill="#ff9c00" />
        <rect x="205" y="96" width="99" height="76" rx="9" fill="#f8fbff" stroke="#d5e5fb" strokeWidth="3" />
        <path d="M223 119h64m-64 16h52" stroke="#1b2b4d" strokeWidth="8" strokeLinecap="round" strokeDasharray="1 14" />
        <circle cx="317" cy="187" r="31" fill="#20c978" />
        <path d="M302 187l10 10 20-22" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M89 89l-13-15m25 8-7-20m280 49 15-15m-4 28 20-5" stroke="#ffb000" strokeWidth="7" strokeLinecap="round" />
      </svg>
      <div className="customer-otp-journey-features">
        {features.map(({ label, description, icon: Icon }) => (
          <div className="customer-otp-journey-feature" key={label}>
            <Icon aria-hidden="true" />
            <strong>{label}</strong>
            <span>{description}</span>
          </div>
        ))}
      </div>
      <div className="customer-otp-journey-wave" aria-hidden="true" />
    </aside>
  );
}

function VendorOtpProgress() {
  const steps = ['Create Account', 'Verify Identity', 'Complete Profile', 'Go Live'];

  return (
    <div className="vendor-otp-progress">
      {steps.map((step, index) => (
        <div className={`vendor-otp-progress-step ${index === 0 ? 'is-complete' : index === 1 ? 'is-active' : ''}`} key={step}>
          <span>{index === 0 ? <CheckCircle2 aria-hidden="true" /> : index + 1}</span>
          <p>{step}</p>
        </div>
      ))}
    </div>
  );
}

function VendorOtpJourneyPanel() {
  const features = [
    { label: 'Secure Verification', description: 'Your vendor account stays protected.', icon: ShieldCheck },
    { label: 'Quick & Easy', description: 'Verify and continue setup.', icon: Clock3 },
    { label: 'Protected Account', description: 'A safer way to sell on Bidzo.', icon: Lock },
  ];

  return (
    <aside className="vendor-otp-journey">
      <div className="vendor-otp-journey-copy">
        <p className="vendor-otp-journey-eyebrow"><Sparkles aria-hidden="true" /> THE BIDZO VENDOR JOURNEY</p>
        <h2>Secure Your Account</h2>
        <p>Verify your identity to keep your vendor account safe and continue setup.</p>
      </div>
      <svg className="vendor-otp-journey-art" viewBox="0 0 500 300" role="img" aria-label="Secure vendor storefront with packages">
        <ellipse cx="250" cy="266" rx="190" ry="17" fill="#c5e1ff" />
        <path d="M56 246c56-30 106-11 149-27 53-19 117-8 165 0 47 8 79-2 104-20v67H56z" fill="#d9edff" />
        <rect x="83" y="95" width="247" height="151" rx="13" fill="#fff" stroke="#bfd8fa" strokeWidth="4" />
        <path d="M71 100h271l-26-45H96z" fill="#1769e8" />
        <path d="M71 100h271v25H71z" fill="#ff9c00" />
        <path d="M96 55l-15 45m61-45-8 45m67-45v45m62-45 8 45m57-45 15 45" stroke="#fff" strokeWidth="5" />
        <rect x="105" y="139" width="85" height="88" rx="7" fill="#eaf4ff" />
        <rect x="206" y="139" width="100" height="61" rx="7" fill="#f3f8ff" />
        <path d="M219 155h72m-72 15h54" stroke="#9bb8df" strokeWidth="6" strokeLinecap="round" />
        <rect x="197" y="208" width="63" height="38" rx="4" fill="#ffb21b" />
        <path d="M228 208v38m-31-22h63" stroke="#fff" strokeWidth="3" />
        <rect x="344" y="181" width="69" height="65" rx="8" fill="#ffb21b" />
        <path d="M378 181v65m-34-39h69" stroke="#fff" strokeWidth="4" />
        <path d="M375 139c0-22 18-40 40-40s40 18 40 40v28l-40 23-40-23z" fill="#1769e8" />
        <path d="M394 141l15 15 28-31" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="92" cy="44" r="7" fill="#ffb21b" />
        <path d="M418 57l7-15m9 27 16-2m-30 2 2-16" stroke="#ffb21b" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <div className="vendor-otp-journey-features">
        {features.map(({ label, description, icon: Icon }) => (
          <div className="vendor-otp-journey-feature" key={label}>
            <Icon aria-hidden="true" />
            <strong>{label}</strong>
            <span>{description}</span>
          </div>
        ))}
      </div>
      <div className="vendor-otp-journey-wave" aria-hidden="true" />
    </aside>
  );
}

export function OTPPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { pendingRole, clearPendingRole } = useAuth();
  const { theme } = useThemeContext();
  const state = (location.state || {}) as { role?: 'customer' | 'vendor'; email?: string; phone?: string; flow?: 'registration' | 'reset'; registrationData?: Record<string, string>; vendorId?: string | number; vendorProfileId?: string | number };
  const email = state.email || '';
  const phone = state.phone || state.registrationData?.phone || '';
  const flow = state.flow || 'registration';
  const isVendorRegistrationFlow = flow === 'registration' && (state.role || pendingRole) === 'vendor';
  const isCustomerRegistrationFlow = flow === 'registration' && !isVendorRegistrationFlow;
  const [otp, setOtp] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(flow === 'reset' ? 180 : 600);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState('');
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [otpChannel, setOtpChannel] = useState<OtpDeliveryChannel>('EMAIL');
  const [channelLoaded, setChannelLoaded] = useState(false);
  const [resendNotice, setResendNotice] = useState('');
  const [resendCooldown, setResendCooldown] = useState(flow === 'reset' ? 30 : 0);

  useEffect(() => {
    if (flow !== 'registration') {
      setOtpChannel('EMAIL');
      setChannelLoaded(true);
      return;
    }

    let isCancelled = false;
    getOtpDeliveryPreference()
      .then((channel) => {
        if (!isCancelled) {
          setOtpChannel(normalizeOtpDeliveryChannel(channel));
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setOtpChannel('EMAIL');
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setChannelLoaded(true);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [flow]);

  const deliveryLabel = otpChannel === 'SMS' ? 'phone number' : 'email';
  const deliveryValue = otpChannel === 'SMS' ? (phone || 'your registered phone number') : (email || 'your registered email');

  useEffect(() => {
    if (flow === 'reset') {
      setMessage(`A password reset OTP has been sent to ${email || 'your registered email'}.`);
      return;
    }

    setMessage(`A verification OTP has been sent to ${deliveryValue}.`);
  }, [flow, email, otpChannel, phone]);

  const [message, setMessage] = useState('');

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = window.setInterval(() => setSecondsLeft((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setInterval(() => setResendCooldown((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const submit = async () => {
    if (isSubmitting) return;
    if (flow !== 'reset' && otpChannel === 'SMS' && !phone) { setError('Your phone number is missing. Please start again.'); return; }
    if (flow !== 'reset' && !email && otpChannel === 'EMAIL') { setError('Your email is missing. Please start again.'); return; }
    if (flow === 'reset' && !email) { setError('Your email is missing. Please start again.'); return; }
    if (!/^\d{6}$/.test(otp)) { setError(`Enter the 6-digit OTP sent to your ${deliveryLabel}.`); return; }
    setIsSubmitting(true);
    setError('');
    setResendNotice('');
    try {
      if (flow === 'reset') {
        const resetToken = await verifyResetOtp({ email, otp });
        navigate('/reset-password', { replace: true, state: { email, otp, resetToken: resetToken ?? getStoredResetToken() } });
      } else {
        setMessage(isVendorRegistrationFlow ? 'Verifying your vendor account...' : 'Creating your account...');
        await verifyRegistrationOtp({
          email: otpChannel === 'EMAIL' ? email : undefined,
          phoneNumber: otpChannel === 'SMS' ? phone : undefined,
          otp,
          channel: otpChannel,
        });
        clearPendingRole();
        if ((state.role || pendingRole) === 'vendor') {
          const vendorId = state.vendorId ?? state.vendorProfileId ?? getStoredVendorProfileId();
          if (vendorId !== undefined && vendorId !== null && vendorId !== '') {
            setStoredVendorProfileId(vendorId);
          }
        }
        const role = (state.role || pendingRole) === 'vendor' ? 'vendor' : 'customer';
        navigate('/login', { replace: true, state: { role, message: 'Account created successfully! Please log in to continue.' } });
      }
    } catch (reason: unknown) {
      if (flow !== 'reset') {
        setMessage(`A verification OTP has been sent to ${deliveryValue}.`);
      }
      setError(friendlyAuthError(reason, "We couldn't complete your request right now. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const resend = async () => {
    if (flow !== 'reset' && otpChannel === 'SMS' && !phone) { setError('Your phone number is missing. Please start again.'); return; }
    if (flow === 'reset' && !email) { setError('Your email is missing. Please start again.'); return; }
    if (flow !== 'reset' && otpChannel === 'EMAIL' && !email) { setError('Your email is missing. Please start again.'); return; }
    setIsResending(true);
    setError('');
    setResendNotice('');
    try {
      if (flow === 'reset') {
        await forgotPassword(email);
        setResendCooldown(30);
        setMessage(`A new password reset OTP has been sent to ${email}.`);
      } else {
        const payload = {
          email: otpChannel === 'EMAIL' ? email : undefined,
          phoneNumber: otpChannel === 'SMS' ? phone : undefined,
          channel: otpChannel,
        };
        await resendRegistrationOtp(payload);
        const contact = otpChannel === 'SMS' ? phone : email;
        const successMessage = `✓ New OTP sent successfully to ${contact}`;
        setResendNotice(successMessage);
        setMessage(`A verification OTP has been sent to ${deliveryValue}.`);
      }
      setOtp(''); setSecondsLeft(flow === 'reset' ? 180 : 600);
    } catch (reason: unknown) {
      setError(friendlyAuthError(reason, "We couldn't complete your request right now. Please try again."));
    } finally {
      setIsResending(false);
    }
  };

  const minutes = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
  const seconds = (secondsLeft % 60).toString().padStart(2, '0');
  const updateOtpDigit = (index: number, value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      if (isCustomerRegistrationFlow || isVendorRegistrationFlow) {
        const next = otp.padEnd(6, ' ').split('');
        next[index] = ' ';
        setOtp(next.join('').slice(0, 6));
        setError('');
      }
      return;
    }
    const next = otp.padEnd(6, ' ').split('');
    digits.slice(0, 6 - index).split('').forEach((digit, offset) => { next[index + offset] = digit; });
    const nextOtp = isCustomerRegistrationFlow || isVendorRegistrationFlow ? next.join('').slice(0, 6) : next.join('').replace(/\s/g, '').slice(0, 6);
    setOtp(nextOtp);
    setError('');
    otpRefs.current[Math.min(index + digits.length, 5)]?.focus();
  };

  return (
    <SectionShell title="Verify your account" subtitle={channelLoaded ? `OTP sent to your ${deliveryLabel}` : 'OTP sent to your email'} compact headingClassName={isCustomerRegistrationFlow ? 'customer-otp-shell-heading' : isVendorRegistrationFlow ? 'vendor-otp-shell-heading' : ''}>
      <div className={isCustomerRegistrationFlow ? 'customer-otp-stage' : isVendorRegistrationFlow ? 'vendor-otp-stage' : ''}>
        <div className={isCustomerRegistrationFlow ? 'customer-otp-layout' : isVendorRegistrationFlow ? 'vendor-otp-layout' : ''}>
          <div className={`rounded-[24px] border p-4 text-center shadow-[0_18px_48px_rgba(15,23,42,0.07)] sm:p-8 ${isCustomerRegistrationFlow ? 'customer-otp-card' : isVendorRegistrationFlow ? 'vendor-otp-card' : 'mx-auto w-full max-w-2xl'} ${theme === 'dark' ? 'border-white/10 bg-slate-900/70' : 'border-slate-200 bg-white'}`}>
            {isCustomerRegistrationFlow ? (
              <div className="customer-otp-card-heading">
                <div>
                  <p>CREATE YOUR CUSTOMER ACCOUNT</p>
                  <h1>OTP sent to your {deliveryLabel}</h1>
                  <p className="customer-otp-contact-line">We’ve sent a 6-digit verification code to <strong>{deliveryValue}</strong>.</p>
                </div>
                <p>Already have an account? <Link to="/login">Sign In</Link></p>
              </div>
            ) : isVendorRegistrationFlow ? (
              <div className="vendor-otp-card-heading">
                <div>
                  <p>THE BIDZO VENDOR JOURNEY</p>
                  <h1>Verify your {deliveryLabel} with OTP</h1>
                  <p className="vendor-otp-contact-line">OTP sent to <strong>{deliveryValue}</strong></p>
                </div>
                <p>Already have an account? <Link to="/login">Sign In</Link></p>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-blue-700">
                <ShieldCheck className="h-4 w-4" /> Secure confirmation
              </div>
            )}
            {isCustomerRegistrationFlow ? (
              <>
                <div className="customer-otp-desktop-progress"><CustomerOtpProgress /></div>
                <div className="customer-otp-compact-progress"><ProgressIndicator activeStep={1} compact /></div>
              </>
            ) : isVendorRegistrationFlow ? (
              <>
                <div className="vendor-otp-desktop-progress"><VendorOtpProgress /></div>
                <div className="vendor-otp-compact-progress"><ProgressIndicator activeStep={1} compact /></div>
              </>
            ) : <ProgressIndicator activeStep={1} compact />}
            {isCustomerRegistrationFlow ? (
              <div className="customer-otp-main-heading">
                <CustomerOtpIllustration />
                <h2>Enter Verification OTP</h2>
                <p>{message || `A verification OTP has been sent to ${deliveryValue}.`}</p>
              </div>
            ) : isVendorRegistrationFlow ? (
              <div className="vendor-otp-main-heading">
                <svg className="vendor-otp-mail-art" viewBox="0 0 160 105" role="img" aria-label="Email verification code">
                  <circle cx="78" cy="55" r="44" fill="#e6f2ff" />
                  <rect x="35" y="36" width="88" height="57" rx="9" fill="#1769e8" />
                  <path d="M39 43l40 30 40-30v41a7 7 0 0 1-7 7H46a7 7 0 0 1-7-7z" fill="#ff9c00" />
                  <rect x="54" y="17" width="53" height="45" rx="6" fill="#fff" stroke="#cfe0f8" strokeWidth="2" />
                  <path d="M64 32h33m-33 10h25" stroke="#8ba6ce" strokeWidth="4" strokeLinecap="round" />
                  <circle cx="120" cy="27" r="15" fill="#16b978" />
                  <path d="M113 27l5 5 9-11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <h2>OTP sent to your {deliveryLabel}</h2>
                <p>{message || `A verification OTP has been sent to ${deliveryValue}.`}</p>
              </div>
            ) : (
              <p className={`mt-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{message || `A verification OTP has been sent to ${deliveryValue}.`}</p>
            )}
            {resendNotice ? <p className={`mt-2 text-sm font-medium ${theme === 'dark' ? 'text-emerald-300' : 'text-emerald-700'}`} role="status">{resendNotice}</p> : null}
            {error ? <p className={`mt-3 text-sm ${theme === 'dark' ? 'text-red-400' : 'text-red-700'}`} role="alert">{error}</p> : null}
            <div className={isCustomerRegistrationFlow ? 'customer-otp-inputs' : isVendorRegistrationFlow ? 'vendor-otp-inputs' : 'mx-auto mt-5 flex max-w-xs justify-center gap-2'} onPaste={(event) => { event.preventDefault(); const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); setOtp(pasted); setError(''); otpRefs.current[Math.min(pasted.length, 5)]?.focus(); }}>
              {Array.from({ length: 6 }).map((_, index) => <input key={index} ref={(element) => { otpRefs.current[index] = element; }} aria-label={`OTP digit ${index + 1}`} inputMode="numeric" maxLength={1} autoComplete={index === 0 ? 'one-time-code' : 'off'} value={otp[index] && otp[index] !== ' ' ? otp[index] : ''} onChange={(event) => updateOtpDigit(index, event.target.value)} onKeyDown={(event) => { if (event.key === 'Backspace') { if (isCustomerRegistrationFlow || isVendorRegistrationFlow) { event.preventDefault(); if (otp[index] && otp[index] !== ' ') updateOtpDigit(index, ''); else if (index > 0) otpRefs.current[index - 1]?.focus(); } else if (!otp[index] && index > 0) otpRefs.current[index - 1]?.focus(); } }} className={`${isCustomerRegistrationFlow ? 'customer-otp-digit' : isVendorRegistrationFlow ? 'vendor-otp-digit' : `h-12 w-10 rounded-xl border text-center text-xl font-semibold outline-none transition focus:ring-2 sm:h-14 sm:w-12 ${theme === 'dark' ? 'border-blue-400/20 bg-slate-950/60 text-white focus:border-cyan-300 focus:ring-cyan-400/20' : 'border-slate-300 bg-slate-50 text-slate-950 focus:border-blue-500 focus:ring-blue-500/15'}`}`} />)}
            </div>
            <p className={`mt-3 text-sm ${secondsLeft ? theme === 'dark' ? 'text-slate-400' : 'text-slate-600' : theme === 'dark' ? 'text-red-400' : 'text-red-700'} ${isCustomerRegistrationFlow ? 'customer-otp-expiry' : isVendorRegistrationFlow ? 'vendor-otp-expiry' : ''}`}>
              {isCustomerRegistrationFlow ? <span className="customer-otp-expiry-content"><Clock3 aria-hidden="true" />{secondsLeft ? `OTP expires in ${minutes}:${seconds}` : 'This OTP has expired.'}</span> : isVendorRegistrationFlow ? <span className="vendor-otp-expiry-content"><Clock3 aria-hidden="true" />{secondsLeft ? `OTP expires in ${minutes}:${seconds}` : 'This OTP has expired.'}</span> : secondsLeft ? `OTP expires in ${minutes}:${seconds}` : 'This OTP has expired.'}
            </p>
            {flow === 'reset' && resendCooldown > 0 ? <p className={`mt-2 text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Resend available in {resendCooldown}s</p> : null}
            <div className={`mt-6 rounded-2xl border p-4 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-blue-100 bg-blue-50 text-slate-700'} ${isCustomerRegistrationFlow ? 'customer-otp-security-note' : isVendorRegistrationFlow ? 'vendor-otp-security-note' : ''}`}>
              {isCustomerRegistrationFlow || isVendorRegistrationFlow ? <><ShieldCheck aria-hidden="true" /><span>A one-time code keeps your account protected while we verify your identity.</span></> : 'A one-time code keeps your account protected while we verify your identity.'}
            </div>
            <div className={`mt-6 flex flex-col justify-center gap-3 sm:flex-row ${isCustomerRegistrationFlow ? 'customer-otp-actions' : isVendorRegistrationFlow ? 'vendor-otp-actions' : ''}`}>
              <button onClick={submit} disabled={isSubmitting || isResending || secondsLeft === 0 || ((isCustomerRegistrationFlow || isVendorRegistrationFlow) && !/^\d{6}$/.test(otp))} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-2 text-sm font-bold text-white transition hover:from-orange-600 hover:to-orange-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
                {isSubmitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> {flow === 'reset' || isCustomerRegistrationFlow || isVendorRegistrationFlow ? 'Verifying…' : 'Creating account…'}</> : flow === 'reset' ? 'Verify OTP' : isCustomerRegistrationFlow ? <>Verify Account <ArrowRight className="h-4 w-4" /></> : isVendorRegistrationFlow ? 'Verify Account' : 'Verify account'}
              </button>
              <button onClick={resend} disabled={isSubmitting || isResending || (flow === 'reset' && resendCooldown > 0)} className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto ${theme === 'dark' ? 'border-white/10 text-slate-200 hover:bg-white/5' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                {isResending ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Sending OTP…</> : flow === 'reset' && resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : <>{isCustomerRegistrationFlow || isVendorRegistrationFlow ? <RefreshCw className="h-4 w-4" /> : null}Resend OTP</>}
              </button>
            </div>
          </div>
          {isCustomerRegistrationFlow ? <CustomerOtpJourneyPanel /> : null}
          {isVendorRegistrationFlow ? <VendorOtpJourneyPanel /> : null}
        </div>
      </div>
    </SectionShell>
  );
}

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { theme } = useThemeContext();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const submit = async () => {
    if (!email.trim()) {
      setError('Enter your registered email.');
      setSuccessMessage('');
      return;
    }

    setIsSubmitting(true);
    setError('');
    setSuccessMessage('');

    try {
      await forgotPassword(email.trim());
      setSuccessMessage('A reset OTP has been sent to your email.');
      navigate('/otp', { replace: true, state: { email: email.trim(), flow: 'reset' } });
    } catch (reason: unknown) {
      setError(friendlyAuthError(reason, "We couldn't complete your request right now. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SectionShell title="Forgot password" subtitle="Reset access securely">
      <div className={`mx-auto max-w-xl rounded-[24px] border p-4 sm:p-8 ${theme === 'dark' ? 'border-white/10 bg-slate-900/70' : 'border-slate-200 bg-white shadow-sm'}`}>
        <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] text-blue-300">
          <Shield className="h-4 w-4" /> Recovery request
        </div>
        <div className={`mt-4 flex items-center gap-3 rounded-2xl border px-4 py-3 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60' : 'border-slate-300 bg-slate-100'}`}>
          <Mail className="h-4 w-4 text-blue-300" />
          <input type="email" value={email} onChange={(event) => { setEmail(event.target.value); setError(''); setSuccessMessage(''); }} className={`w-full bg-transparent text-sm outline-none placeholder:text-slate-500 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`} placeholder="Registered email" />
        </div>
        <div className={`mt-4 grid gap-2 text-xs sm:grid-cols-5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>{['Enter email', 'Receive OTP', 'Verify OTP', 'New password', 'Sign in'].map((step, index) => <div key={step} className="rounded-xl border border-white/10 px-2 py-2 text-center"><span className="mr-1 font-semibold text-cyan-300">{index + 1}</span>{step}</div>)}</div>
        {error ? <p className="mt-3 text-sm text-amber-300">{error}</p> : null}
        {successMessage ? <p className="mt-3 text-sm text-emerald-300">{successMessage}</p> : null}
        <div className={`mt-4 rounded-2xl border p-4 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
          We’ll send a one-time code to your registered email so you can securely restore access.
        </div>
        <button onClick={submit} disabled={isSubmitting} className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-60 sm:w-auto">{isSubmitting ? 'Sending…' : 'Send reset OTP'}</button>
      </div>
    </SectionShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme } = useThemeContext();
  const state = (location.state || {}) as { email?: string; otp?: string; resetToken?: string };
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [passwordHints, setPasswordHints] = useState<string[]>([]);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (!state.email || !state.otp) {
      const storedToken = getStoredResetToken();
      if (!storedToken) {
        setError('Verify your password reset OTP first.');
      }
    }
  }, [state.email, state.otp]);

  const submit = async () => {
    if (!state.email || !state.otp) {
      setError('Verify your password reset OTP first.');
      return;
    }
    const rules = validatePasswordRules(password);
    setPasswordHints(rules);
    if (rules.length > 0) {
      setError('Choose a stronger password.');
      return;
    }
    if (!password) {
      setError('Enter a new password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    setError('');
    setSuccessMessage('');
    try {
      const resetToken = state.resetToken ?? getStoredResetToken();
      await resetPassword({ email: state.email, otp: state.otp, newPassword: password, resetToken });
      setSuccessMessage('Password reset successful. Redirecting to login…');
      navigate('/login', { replace: true, state: { message: 'Password reset successfully. Please sign in.' } });
    } catch (reason: unknown) {
      setError(friendlyAuthError(reason, "We couldn't complete your request right now. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SectionShell title="Reset password" subtitle="Create a new password">
      <div className={`mx-auto max-w-xl rounded-[24px] border p-4 sm:p-8 ${theme === 'dark' ? 'border-white/10 bg-slate-900/70' : 'border-slate-200 bg-white shadow-sm'}`}>
        <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] text-blue-300">
          <Lock className="h-4 w-4" /> New credentials
        </div>
        <div className="mt-4 space-y-4">
          <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60' : 'border-slate-300 bg-slate-100'}`}>
            <Lock className="h-4 w-4 text-slate-400" />
            <input type="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(''); setPasswordHints(validatePasswordRules(event.target.value)); }} className={`w-full bg-transparent text-sm outline-none placeholder:text-slate-500 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`} placeholder="New password" />
          </div>
          <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60' : 'border-slate-300 bg-slate-100'}`}>
            <Lock className="h-4 w-4 text-slate-400" />
            <input type="password" value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(''); }} className={`w-full bg-transparent text-sm outline-none placeholder:text-slate-500 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`} placeholder="Confirm password" />
          </div>
        </div>
        {passwordHints.length > 0 ? (
          <ul className="mt-3 space-y-1 text-sm text-amber-300">
            {passwordHints.map((hint) => <li key={hint}>• {hint}</li>)}
          </ul>
        ) : null}
        <div className={`mt-4 rounded-2xl border p-4 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
          Use a strong password with letters, numbers, and special characters for better protection.
        </div>
        {error ? <p className="mt-3 text-sm text-amber-300">{error}</p> : null}
        {successMessage ? <p className="mt-3 text-sm text-emerald-300">{successMessage}</p> : null}
        <button onClick={submit} disabled={isSubmitting} className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-60 sm:w-auto">{isSubmitting ? 'Updating…' : 'Update password'}</button>
      </div>
    </SectionShell>
  );
}

export function KYCPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { theme } = useThemeContext();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locationForm, setLocationForm] = useState({ businessAddress: '', city: '', state: '', pincode: '', latitude: null as number | null, longitude: null as number | null });
  const [locationDetected, setLocationDetected] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const initialLocationRef = useRef<typeof locationForm | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [panFile, setPanFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [existingDocuments, setExistingDocuments] = useState<Record<'aadhaar' | 'pan' | 'selfie', VendorDocumentRecord | null>>({ aadhaar: null, pan: null, selfie: null });
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [draggingField, setDraggingField] = useState<'aadhaar' | 'pan' | 'selfie' | null>(null);
  const [uploadingField, setUploadingField] = useState<'aadhaar' | 'pan' | 'selfie' | null>(null);
  const [documentErrors, setDocumentErrors] = useState<Record<'aadhaar' | 'pan' | 'selfie', string | null>>({ aadhaar: null, pan: null, selfie: null });
  const [kycError, setKycError] = useState<string | null>(null);

  const kycStorageKey = 'bidzo_vendor_kyc_documents';

  useEffect(() => {
    let active = true;
    getVendorProfile().then((profile) => {
      if (!active) return;
      const latitude = profile.latitude === null || profile.latitude === undefined || profile.latitude === '' ? Number.NaN : Number(profile.latitude);
      const longitude = profile.longitude === null || profile.longitude === undefined || profile.longitude === '' ? Number.NaN : Number(profile.longitude);
      const savedLocation = {
        businessAddress: String(profile.businessAddress ?? ''),
        city: String(profile.city ?? ''),
        state: String(profile.state ?? ''),
        pincode: String(profile.pincode ?? ''),
        latitude: Number.isFinite(latitude) ? latitude : null,
        longitude: Number.isFinite(longitude) ? longitude : null,
      };
      initialLocationRef.current = savedLocation;
      setLocationForm(savedLocation);
      setLocationDetected(Number.isFinite(latitude) && Number.isFinite(longitude));
      setLocationError(null);
    }).catch(() => {
      if (active) setLocationError('Unable to load saved business location. You can enter it manually.');
    }).finally(() => {
      if (active) setProfileLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const detectBusinessLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Current location is not available in this browser. Please enter your location manually.');
      return;
    }
    setLocationLoading(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const detected = await reverseGeocode(coords.latitude, coords.longitude);
        setLocationForm((current) => ({
          ...current,
          businessAddress: detected.displayName || current.businessAddress,
          city: detected.city || current.city,
          state: detected.state || current.state,
          pincode: detected.pincode || current.pincode,
          latitude: coords.latitude,
          longitude: coords.longitude,
        }));
        setLocationDetected(true);
      } catch (error) {
        setLocationError(error instanceof Error ? error.message : 'Unable to identify this location. Please enter it manually.');
      } finally {
        setLocationLoading(false);
      }
    }, (error) => {
      setLocationLoading(false);
      setLocationError(error.code === error.PERMISSION_DENIED ? 'Location permission was denied. Please enter your business location manually.' : 'Unable to access your current location. Please enter it manually.');
    }, { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 });
  };

  const validateBusinessLocation = () => {
    const hasLocationDetails = Boolean(locationForm.businessAddress.trim() || locationForm.city.trim() || locationForm.state.trim() || locationForm.pincode.trim() || locationForm.latitude !== null || locationForm.longitude !== null);
    if (!hasLocationDetails) return null;
    if (!locationForm.businessAddress.trim()) return 'Business address is required when location details are provided.';
    if (!locationForm.city.trim()) return 'City is required when location details are provided.';
    if (!locationForm.state.trim()) return 'State is required when location details are provided.';
    if ((locationForm.latitude !== null && (locationForm.latitude < -90 || locationForm.latitude > 90)) || (locationForm.longitude !== null && (locationForm.longitude < -180 || locationForm.longitude > 180))) return 'The detected latitude or longitude is outside the supported range.';
    return null;
  };

  const formatFileSize = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / (1024 ** index);
    return `${value < 10 && index > 0 ? value.toFixed(1) : value.toFixed(0)} ${units[index]}`;
  };

  const createStoredFile = (name: string, size: number, type: string) => {
    const file = new File([''], name, { type });
    Object.defineProperty(file, 'size', { value: size, configurable: true });
    return file;
  };

  useEffect(() => {
    const routeState = location.state as { vendorId?: string | number; vendorProfileId?: string | number } | null;
    const authenticatedVendorId = user?.vendorProfileId ?? user?.vendorId;
    const stateVendorId = routeState?.vendorId ?? routeState?.vendorProfileId ?? authenticatedVendorId;
    const vendorProfileId = stateVendorId !== undefined && stateVendorId !== null && stateVendorId !== '' ? Number(stateVendorId) || String(stateVendorId) : undefined;

    if (vendorProfileId === undefined) {
      setDocumentsLoading(false);
      setDocumentsError('Vendor profile ID is missing. Please authenticate and reopen the KYC flow.');
      return;
    }

    let active = true;
    getVendorDocuments(vendorProfileId)
      .then((documents) => {
        if (!active) return;
        const next: Record<'aadhaar' | 'pan' | 'selfie', VendorDocumentRecord | null> = { aadhaar: null, pan: null, selfie: null };
        documents.forEach((document) => {
          const type = String(document.documentType ?? document.type ?? '').toUpperCase();
          if (type === 'ID_PROOF' || type.includes('AADHAAR') || type.includes('IDENTITY')) next.aadhaar = document;
          if (type === 'PAN') next.pan = document;
          if (type === 'SELFIE') next.selfie = document;
        });
        setExistingDocuments(next);
        setDocumentsError(null);
      })
      .catch((error) => {
        if (active) setDocumentsError(error instanceof Error ? error.message : 'Unable to load existing KYC documents.');
      })
      .finally(() => {
        if (active) setDocumentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location.state, user?.vendorId, user?.vendorProfileId]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(kycStorageKey);
      if (!raw) return;
      const stored = JSON.parse(raw) as Partial<Record<'aadhaar' | 'pan' | 'selfie', { name: string; size: number; type: string }>>;
      if (stored.aadhaar) setAadhaarFile(createStoredFile(stored.aadhaar.name, stored.aadhaar.size, stored.aadhaar.type));
      if (stored.pan) setPanFile(createStoredFile(stored.pan.name, stored.pan.size, stored.pan.type));
      if (stored.selfie) setSelfieFile(createStoredFile(stored.selfie.name, stored.selfie.size, stored.selfie.type));
    } catch {
      // Ignore corrupted local state and keep blank uploads.
    }
  }, []);

  useEffect(() => {
    const payload = {
      aadhaar: aadhaarFile ? { name: aadhaarFile.name, size: aadhaarFile.size, type: aadhaarFile.type } : null,
      pan: panFile ? { name: panFile.name, size: panFile.size, type: panFile.type } : null,
      selfie: selfieFile ? { name: selfieFile.name, size: selfieFile.size, type: selfieFile.type } : null,
    };
    window.localStorage.setItem(kycStorageKey, JSON.stringify(payload));
  }, [aadhaarFile, panFile, selfieFile]);

  const submitKyc = async () => {
    const isApproved = (document?: VendorDocumentRecord | null) => ['APPROVED', 'VERIFIED', 'COMPLETED', 'COMPLETE'].includes(String(document?.status ?? '').toUpperCase());
    if ((!aadhaarFile && !existingDocuments.aadhaar) || (!panFile && !existingDocuments.pan)) {
      return;
    }

    const locationValidationError = validateBusinessLocation();
    if (locationValidationError) {
      setLocationError(locationValidationError);
      return;
    }

    setIsSubmitting(true);
    setDocumentErrors({ aadhaar: null, pan: null, selfie: null });
    setKycError(null);

    try {
      const routeState = location.state as { vendorId?: string | number; vendorProfileId?: string | number } | null;
      const authenticatedVendorId = user?.vendorProfileId ?? user?.vendorId;
      const stateVendorId = routeState?.vendorId ?? routeState?.vendorProfileId ?? authenticatedVendorId;
      const vendorProfileId = stateVendorId !== undefined && stateVendorId !== null && stateVendorId !== ''
        ? Number(stateVendorId) || String(stateVendorId)
        : undefined;

      if (vendorProfileId === undefined) {
        throw new Error('Vendor profile ID is missing. Please authenticate and reopen the KYC flow from the vendor dashboard.');
      }

      const hasLocationDetails = Boolean(locationForm.businessAddress.trim() || locationForm.city.trim() || locationForm.state.trim() || locationForm.pincode.trim() || locationForm.latitude !== null || locationForm.longitude !== null);
      const normalizedLocation = {
        businessAddress: locationForm.businessAddress.trim(),
        city: locationForm.city.trim(),
        state: locationForm.state.trim(),
        pincode: locationForm.pincode.trim(),
        latitude: hasLocationDetails ? locationForm.latitude : null,
        longitude: hasLocationDetails ? locationForm.longitude : null,
      };
      const locationChanged = JSON.stringify(normalizedLocation) !== JSON.stringify(initialLocationRef.current);
      if (locationChanged) {
        try {
          await updateVendorProfile(normalizedLocation);
          initialLocationRef.current = normalizedLocation;
        } catch (error) {
          setLocationError(error instanceof Error ? error.message : 'Unable to save business location.');
          setIsSubmitting(false);
          return;
        }
      }

      console.debug('[Bidzo vendor KYC] vendor profile id resolved', {
        vendorProfileId,
        routeStateVendorId: routeState?.vendorId,
        routeStateVendorProfileId: routeState?.vendorProfileId,
        authenticatedVendorId,
        fromRouteState: routeState?.vendorId !== undefined || routeState?.vendorProfileId !== undefined,
      });

      const uploadAadhaar = async () => {
        if (!aadhaarFile || isApproved(existingDocuments.aadhaar)) return;
        setUploadingField('aadhaar');
        console.debug('[Bidzo vendor KYC] uploading ID_PROOF before vendor document call', {
          vendorId: vendorProfileId,
          fileName: aadhaarFile.name,
          fileSize: aadhaarFile.size,
        });
        await uploadVendorDocument(vendorProfileId, 'ID_PROOF', aadhaarFile);
      };

      const uploadPan = async () => {
        if (!panFile || isApproved(existingDocuments.pan)) return;
        setUploadingField('pan');
        console.debug('[Bidzo vendor KYC] uploading PAN before vendor document call', {
          vendorId: vendorProfileId,
          fileName: panFile.name,
          fileSize: panFile.size,
        });
        await uploadVendorDocument(vendorProfileId, 'PAN', panFile);
      };

      const uploadSelfie = async () => {
        if (!selfieFile) return;
        setUploadingField('selfie');
        await uploadVendorDocument(vendorProfileId, 'SELFIE', selfieFile);
      };

      await uploadAadhaar();
      await uploadPan();
      await uploadSelfie();

      const uploadedDocs = await getVendorDocuments(vendorProfileId);
      const nextDocuments: Record<'aadhaar' | 'pan' | 'selfie', VendorDocumentRecord | null> = { aadhaar: null, pan: null, selfie: null };
      const normalizedTypes = uploadedDocs.map((doc) => String(doc.documentType ?? doc.type ?? '').toUpperCase());
      uploadedDocs.forEach((doc) => {
        const type = String(doc.documentType ?? doc.type ?? '').toUpperCase();
        if (type === 'ID_PROOF' || type.includes('AADHAAR') || type.includes('IDENTITY')) nextDocuments.aadhaar = doc;
        if (type === 'PAN') nextDocuments.pan = doc;
        if (type === 'SELFIE') nextDocuments.selfie = doc;
      });
      setExistingDocuments(nextDocuments);
      const hasIdProof = normalizedTypes.some((type) => type === 'ID_PROOF' || type.includes('AADHAAR') || type.includes('IDENTITY'));
      const hasPan = normalizedTypes.includes('PAN');
      console.debug('[Bidzo vendor KYC] persisted documents', { vendorProfileId, normalizedTypes });

      if (!hasIdProof || !hasPan) {
        throw new Error('The backend did not confirm both Aadhaar and PAN document rows were created.');
      }

      try {
        const idProofUrl = nextDocuments.aadhaar?.documentUrl ?? nextDocuments.aadhaar?.url ?? '';
        await saveVendorKyc(vendorProfileId, {
          documentType: 'ID_PROOF',
          documentNumber: nextDocuments.aadhaar?.documentNumber ?? '',
          documentUrl: idProofUrl,
          status: 'PENDING',
          remarks: '',
        });
      } catch (error) {
        setKycError(error instanceof Error ? error.message : 'Unable to save KYC record.');
        return;
      }

      navigate('/login', { replace: true, state: { role: 'vendor' } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to complete KYC upload.';
      setDocumentErrors({
        aadhaar: message,
        pan: message,
        selfie: message,
      });
    } finally {
      setUploadingField(null);
      setIsSubmitting(false);
    }
  };

  const validateDocument = (file: File | null, field: 'aadhaar' | 'pan' | 'selfie') => {
    if (!file) return null;
    setDocumentErrors((current) => ({ ...current, [field]: null }));
    return file;
  };

  const handleFileSelection = async (file: File | null, field: 'aadhaar' | 'pan' | 'selfie') => {
    if (!file) return;

    const validFile = validateDocument(file, field);
    if (!validFile) return;

    if (field === 'aadhaar') setAadhaarFile(validFile);
    else if (field === 'pan') setPanFile(validFile);
    else setSelfieFile(validFile);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>, field: 'aadhaar' | 'pan' | 'selfie') => {
    const file = event.target.files?.[0] ?? null;
    handleFileSelection(file, field);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, field: 'aadhaar' | 'pan' | 'selfie') => {
    event.preventDefault();
    setDraggingField(null);
    const file = event.dataTransfer.files?.[0] ?? null;
    handleFileSelection(file, field);
  };

  const renderUploadCard = ({
    title,
    description,
    field,
    file,
    existingDocument,
    accent,
    accept,
    note,
  }: {
    title: string;
    description: string;
    field: 'aadhaar' | 'pan' | 'selfie';
    file: File | null;
    existingDocument: VendorDocumentRecord | null;
    accent: 'blue' | 'emerald';
    accept: string;
    note: string;
  }) => {
    const isActive = draggingField === field;
    const accentClass = theme === 'dark'
      ? 'border-blue-400/20 bg-blue-500/10'
      : 'border-blue-100 bg-blue-50/60';
    const isUploading = uploadingField === field;
    const existingStatus = String(existingDocument?.status ?? '').toUpperCase();
    const statusLabel = existingDocument ? existingStatus === 'APPROVED' || existingStatus === 'VERIFIED' ? 'Approved' : existingStatus === 'REJECTED' ? 'Rejected' : existingStatus === 'CHANGES_REQUESTED' ? 'Requires changes' : existingStatus === 'IN_REVIEW' ? 'In review' : 'Pending' : 'Not uploaded';
    const statusClass = statusLabel === 'Approved'
      ? theme === 'dark' ? 'text-emerald-300' : 'text-emerald-700'
      : statusLabel === 'Rejected' || statusLabel === 'Requires changes'
        ? theme === 'dark' ? 'text-red-300' : 'text-red-700'
        : statusLabel === 'Pending' || statusLabel === 'In review'
          ? theme === 'dark' ? 'text-amber-300' : 'text-amber-700'
          : theme === 'dark' ? 'text-slate-300' : 'text-slate-600';
    const uploadCardClass = isActive
      ? theme === 'dark' ? 'border-blue-300/50 bg-blue-500/15' : 'border-blue-400 bg-blue-50'
      : theme === 'dark' ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-white';

    return (
      <div
        role="button"
        tabIndex={0}
        onDragOver={(event) => {
          event.preventDefault();
          setDraggingField(field);
        }}
        onDragLeave={() => setDraggingField(null)}
        onDrop={(event) => handleDrop(event, field)}
        className={`rounded-2xl border p-4 shadow-sm transition ${uploadCardClass} ${accentClass}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={`text-sm font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{title}</p>
            <p className={`mt-1 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>{description}</p>
          </div>
          <span className={`text-xs font-medium ${statusClass}`}>{statusLabel}</span>
        </div>
        <div className={`mt-3 rounded-xl border px-3 py-2 text-xs ${theme === 'dark' ? 'border-white/10 bg-slate-950/40 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
          {file ? <span className={theme === 'dark' ? 'text-emerald-200' : 'text-emerald-700'}>Selected: {file.name} • {formatFileSize(file.size)}</span> : existingDocument?.fileName ? <span>Stored: {existingDocument.fileName}</span> : note}
        </div>
        {existingDocument?.documentUrl || existingDocument?.url ? <a href={existingDocument.documentUrl ?? existingDocument.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium text-blue-700 underline">Preview existing document</a> : null}
        {['REJECTED', 'CHANGES_REQUESTED'].includes(existingStatus) ? <p className="mt-2 text-xs text-red-700">{existingDocument?.reason ?? existingDocument?.remarks ?? 'Please re-upload this document.'}</p> : null}
        {documentErrors[field] ? <p className="mt-2 text-xs text-red-700">{documentErrors[field]}</p> : null}
        <label className={`mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${theme === 'dark' ? 'border-white/10 bg-slate-950/50 text-slate-200 hover:border-white/20 hover:text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50'} ${isUploading ? 'cursor-not-allowed opacity-60' : ''}`}>
          {isUploading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {isUploading ? 'Uploading…' : 'Choose file'}
          <input type="file" accept={accept} className="sr-only" disabled={isUploading} onChange={(event) => handleInputChange(event, field)} />
        </label>
      </div>
    );
  };

  const hasAllRequiredDocuments = Boolean((aadhaarFile || existingDocuments.aadhaar) && (panFile || existingDocuments.pan));

  return (
    <SectionShell title="Vendor verification" subtitle="Complete identity verification" compact>
      <div className="registration-layout">
        <div className={`vendor-kyc-card min-w-0 rounded-[24px] border p-4 shadow-[0_18px_48px_rgba(15,23,42,0.07)] sm:p-6 lg:p-7 ${theme === 'dark' ? 'border-white/10 bg-slate-900/70' : 'border-slate-200 bg-white'}`}>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-700">
            <FileCheck2 className="h-4 w-4" /> Verified identity
          </div>
          <ProgressIndicator activeStep={2} compact />
          <p className={`text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Upload the identity documents required to complete seller verification.</p>
          <section className={`mt-5 rounded-2xl border p-4 sm:p-5 ${theme === 'dark' ? 'border-blue-400/20 bg-blue-500/10' : 'border-blue-100 bg-blue-50/70'}`} aria-labelledby="business-location-heading">
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme === 'dark' ? 'bg-blue-500/20 text-blue-200' : 'bg-white text-blue-700'}`}><MapPin className="h-5 w-5" /></span>
              <div>
                <h3 id="business-location-heading" className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}>Business Location</h3>
                <p className={`mt-1 text-sm leading-5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Add your business/store location. This location will be used to show your products to nearby customers.</p>
              </div>
            </div>
            {profileLoading ? <p className={`mt-4 text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Loading saved business location...</p> : null}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="block md:col-span-2">
                <span className={`mb-2 block text-sm font-medium ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Business Address</span>
                <textarea value={locationForm.businessAddress} onChange={(event) => setLocationForm((current) => ({ ...current, businessAddress: event.target.value }))} placeholder="Enter complete business/store address" rows={3} className={`w-full resize-y rounded-xl border px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-500 focus:border-blue-500 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60 text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
              </label>
              <label className="block">
                <span className={`mb-2 block text-sm font-medium ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>City</span>
                <input value={locationForm.city} onChange={(event) => setLocationForm((current) => ({ ...current, city: event.target.value }))} placeholder="Enter city" className={`w-full rounded-xl border px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-500 focus:border-blue-500 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60 text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
              </label>
              <label className="block">
                <span className={`mb-2 block text-sm font-medium ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>State</span>
                <input value={locationForm.state} onChange={(event) => setLocationForm((current) => ({ ...current, state: event.target.value }))} placeholder="Select or enter state" className={`w-full rounded-xl border px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-500 focus:border-blue-500 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60 text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
              </label>
              <label className="block">
                <span className={`mb-2 block text-sm font-medium ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Pincode</span>
                <input value={locationForm.pincode} onChange={(event) => setLocationForm((current) => ({ ...current, pincode: event.target.value }))} placeholder="Enter pincode" inputMode="numeric" className={`w-full rounded-xl border px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-500 focus:border-blue-500 ${theme === 'dark' ? 'border-white/10 bg-slate-950/60 text-white' : 'border-slate-200 bg-white text-slate-900'}`} />
              </label>
              <div className="flex items-end">
                <button type="button" onClick={detectBusinessLocation} disabled={locationLoading} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-blue-300/30 bg-blue-600/20 px-4 py-3 text-sm font-semibold text-blue-100 transition hover:bg-blue-600/30 disabled:cursor-not-allowed disabled:opacity-60">
                  {locationLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
                  {locationLoading ? 'Detecting location...' : 'Use my current location'}
                </button>
              </div>
            </div>
            {locationDetected ? <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2 text-sm text-emerald-100"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /><div><p className="font-semibold">Location detected</p><p className="mt-1 break-words text-emerald-200">{locationForm.city}{locationForm.state ? `, ${locationForm.state}` : ''}</p><p className="mt-1 text-emerald-200">{locationForm.pincode || 'Pincode not available'}</p></div></div>
                <button type="button" onClick={() => { setLocationDetected(false); setLocationForm((current) => ({ ...current, latitude: null, longitude: null })); }} className="shrink-0 text-xs font-semibold text-emerald-200 underline hover:text-white">Change location</button>
              </div>
            </div> : null}
            {locationError ? <p role="alert" className={`mt-3 text-sm leading-5 ${theme === 'dark' ? 'text-amber-200' : 'text-amber-800'}`}>{locationError}</p> : null}
            <p className={`mt-3 text-xs leading-5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Latitude and longitude are captured automatically when available. You can continue with manual location details if permission is denied.</p>
          </section>
          <div className={`mt-4 rounded-2xl border border-dashed p-5 text-center text-sm sm:p-6 ${theme === 'dark' ? 'border-blue-400/20 bg-blue-500/10 text-slate-300' : 'border-blue-200 bg-blue-50/70 text-slate-600'}`}>
            <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${theme === 'dark' ? 'bg-slate-950/50' : 'bg-white'}`}>
              <Upload className={`h-5 w-5 ${theme === 'dark' ? 'text-blue-200' : 'text-blue-700'}`} />
            </div>
            <p className={`mt-3 font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>Upload your KYC documents for secure vendor verification</p>
            <p className={theme === 'dark' ? 'mt-1 text-slate-300' : 'mt-1 text-slate-600'}>JPG, JPEG, PNG up to 10MB</p>
            <div className={`mt-4 flex flex-wrap justify-center gap-2 text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
              <span className={`rounded-full border px-3 py-1 ${theme === 'dark' ? 'border-white/10 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>Aadhaar</span>
              <span className={`rounded-full border px-3 py-1 ${theme === 'dark' ? 'border-white/10 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>PAN</span>
              <span className={`rounded-full border px-3 py-1 ${theme === 'dark' ? 'border-white/10 bg-slate-950/40' : 'border-slate-200 bg-white'}`}>Selfie / Live Photo</span>
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {documentsLoading ? <div className={`md:col-span-2 rounded-2xl border p-4 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>Loading existing KYC documents...</div> : null}
            {documentsError ? <div className={`md:col-span-2 rounded-2xl border p-4 text-sm ${theme === 'dark' ? 'border-red-400/20 bg-red-500/10 text-red-300' : 'border-red-200 bg-red-50 text-red-700'}`}>Unable to load existing KYC documents. You can retry by refreshing the page.</div> : null}
            {renderUploadCard({ title: 'Aadhaar / ID proof', description: 'Required for identity verification', field: 'aadhaar', file: aadhaarFile, existingDocument: existingDocuments.aadhaar, accent: 'blue', accept: 'image/*,.pdf', note: 'Drag and drop or browse to upload' })}
            {renderUploadCard({ title: 'PAN card', description: 'Required for tax and compliance review', field: 'pan', file: panFile, existingDocument: existingDocuments.pan, accent: 'blue', accept: 'image/*,.pdf', note: 'Drag and drop or browse to upload' })}
            {renderUploadCard({ title: 'Selfie / Live Photo', description: 'Use the existing selfie verification requirement', field: 'selfie', file: selfieFile, existingDocument: existingDocuments.selfie, accent: 'blue', accept: 'image/*', note: 'Upload a clear face photo for identity verification' })}
          </div>
          <div className={`mt-4 rounded-xl border p-3 text-sm ${theme === 'dark' ? 'border-white/10 bg-white/5 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
            <div className={`flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}><CircleAlert className="h-4 w-4 shrink-0 text-amber-500" /> Required documents and their approval status are checked by the backend.</div>
          </div>
          {kycError ? <div role="alert" className={`mt-3 rounded-xl border p-3 text-sm ${theme === 'dark' ? 'border-amber-400/25 bg-amber-500/10 text-amber-200' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{kycError}</div> : null}
          <button onClick={submitKyc} disabled={!hasAllRequiredDocuments || isSubmitting} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-2 text-sm font-bold text-white transition hover:from-orange-600 hover:to-orange-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
            {isSubmitting ? 'Submitting verification…' : 'Submit KYC'} <ArrowRight className="h-4 w-4" />
          </button>
          {!hasAllRequiredDocuments ? <p className={`mt-3 text-sm ${theme === 'dark' ? 'text-red-400' : 'text-red-700'}`}>Aadhaar and PAN are required for vendor approval. Upload both to continue.</p> : null}
        </div>
        <div className={`rounded-[24px] border p-4 sm:p-6 ${theme === 'dark' ? 'border-white/10 bg-gradient-to-br from-blue-600/15 to-amber-500/10' : 'border-blue-100 bg-gradient-to-br from-blue-50 via-white to-orange-50 shadow-sm'}`}>
          <h3 className={`text-xl font-semibold ${theme === 'dark' ? 'text-white' : 'text-slate-950'}`}>Verification checklist</h3>
          <ul className={`mt-4 space-y-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
            <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />Aadhaar card upload</li>
            <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />PAN card upload</li>
            <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />Selfie / Live Photo upload</li>
          </ul>
          <div className={`mt-6 rounded-xl border p-4 text-sm ${theme === 'dark' ? 'border-white/10 bg-slate-950/40 text-slate-300' : 'border-slate-200 bg-white text-slate-700'}`}>
            <div className={`flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}><LoaderCircle className="h-4 w-4 shrink-0 text-blue-600" /> Reviews are usually completed within the same business day.</div>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export function RegistrationFeePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [flowState, setFlowState] = useState(() => readAuctionFlowState());
  const [isJoiningLive, setIsJoiningLive] = useState(false);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      event.preventDefault();
      window.history.pushState(null, '', window.location.pathname);
    };

    window.history.pushState(null, '', window.location.pathname);
    window.addEventListener('popstate', handlePopState);

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (flowState.auctionStage === 'BID_CONFIRMATION') {
      const nextState = writeAuctionFlowState({ ...flowState, auctionStage: 'REGISTRATION_FEE' });
      setFlowState(nextState);
    }
  }, [flowState.auctionStage]);

  if (flowState.auctionStage === 'LIVE_AUCTION' || flowState.auctionStage === 'AUCTION_ENDED') {
    return <Navigate to="/customer/auction-live" replace />;
  }

  if (flowState.auctionStage === 'WINNER' || flowState.auctionStage === 'FINAL_PAYMENT' || flowState.auctionStage === 'ORDER_SUCCESS' || flowState.auctionStage === 'INVOICE' || flowState.auctionStage === 'OUTBID') {
    return <Navigate to="/customer/winner" replace />;
  }

  if (flowState.auctionStage !== 'REGISTRATION_FEE' && flowState.auctionStage !== 'REGISTRATION_PAYMENT' && flowState.auctionStage !== 'BID_CONFIRMATION') {
    return <Navigate to="/customer/watch-auction" replace />;
  }

  const methods = [
    { label: 'UPI', icon: Smartphone, accent: 'border-blue-400/30 bg-blue-500/10 text-blue-200' },
    { label: 'Cards', icon: CreditCard, accent: 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200' },
    { label: 'Wallet', icon: Wallet, accent: 'border-amber-400/20 bg-amber-500/10 text-amber-200' },
    { label: 'Net banking', icon: Landmark, accent: 'border-slate-400/20 bg-white/5 text-slate-200' },
  ];

  return (
    <SectionShell title="Registration fee" subtitle="Complete registration to activate your account">
      <div className="mb-6 rounded-[24px] border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium text-white">Step 3 of 6 – Registration Required</p>
          <p className="text-slate-400">Registration</p>
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="rounded-[24px] border border-white/10 bg-slate-900/70 p-4 sm:p-8">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-semibold text-white">Fee will be confirmed by the backend</p>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-200"><ShieldCheck className="h-3.5 w-3.5" /> Secure</span>
            </div>
            <p className="mt-2">Payment summary: secure verification + bidding access</p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {methods.map((method) => {
              const Icon = method.icon;
              return (
                <button key={method.label} type="button" className={`rounded-2xl border p-4 text-center text-sm transition hover:-translate-y-0.5 ${method.accent}`}>
                  <Icon className="mx-auto mb-2 h-5 w-5" />
                  {method.label}
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              disabled={isJoiningLive}
              onClick={() => {
                setIsJoiningLive(true);
                window.setTimeout(() => {
                  markAuctionAsRegistered(flowState.auctionId);
                  const nextState = markRegistrationPaid();
                  setFlowState(nextState);
                  if (user?.type === 'vendor') {
                    navigate('/login', { replace: true, state: { role: 'vendor' } });
                  } else {
                    navigate('/customer/auction-live', { replace: true });
                  }
                }, 3000);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-center text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isJoiningLive ? 'Joining Live Auction...' : 'Pay now'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="rounded-[24px] border border-white/10 bg-gradient-to-br from-blue-600/15 to-amber-500/10 p-4 sm:p-8">
          <div className="flex items-center gap-2 text-amber-300"><Wallet className="h-4 w-4" /> Protected payment</div>
          <p className="mt-3 text-sm text-slate-300">Every transaction is encrypted and backed by real-time confirmation.</p>
          <div className="mt-4 flex items-center gap-2 text-sm text-slate-300"><Smartphone className="h-4 w-4" /> Instant receipts and status updates</div>
          <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/40 p-4 text-sm text-slate-300">
            <div className="flex items-center gap-2 text-white"><LoaderCircle className="h-4 w-4 animate-spin text-blue-300" /> Processing your secure payment</div>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}
