import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  ChevronRight,
  FileText,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
  Store,
  X,
  type LucideIcon,
} from 'lucide-react';
import Logo from '../Logo';
import { useAuth } from '../../context/AuthContext';
import { useNotificationContext } from '../../context/NotificationContext';
import { NotificationList } from '../notifications/NotificationList';

type Breadcrumb = { label: string; to?: string };
type AdminNavLink = { label: string; to: string };
type AdminNavGroup = { id: string; label: string; icon: LucideIcon; items: AdminNavLink[] };

type AdminShellProps = {
  title: string;
  subtitle: string;
  breadcrumbs?: Breadcrumb[];
  children: ReactNode;
  activePath: string;
  actions?: ReactNode;
};

const dashboardLink: AdminNavLink = { label: 'Dashboard', to: '/admin/super-dashboard' };

const navGroups: AdminNavGroup[] = [
  {
    id: 'marketplace',
    label: 'Marketplace',
    icon: Store,
    items: [
      { label: 'User accounts', to: '/admin/users' },
      { label: 'Customers', to: '/admin/customers' },
      { label: 'Vendors', to: '/admin/vendors' },
      { label: 'Products', to: '/admin/products' },
      { label: 'Categories', to: '/admin/content/categories' },
      { label: 'Auctions', to: '/admin/auctions' },
      { label: 'Live auctions', to: '/admin/auctions/live' },
      { label: 'Upcoming auctions', to: '/admin/auctions/upcoming' },
      { label: 'Completed auctions', to: '/admin/auctions/completed' },
      { label: 'Pending auctions', to: '/admin/auctions/pending' },
    ],
  },
  {
    id: 'approvals',
    label: 'Approvals',
    icon: ShieldCheck,
    items: [
      { label: 'Approval center', to: '/admin/approvals' },
      { label: 'Vendor approvals', to: '/admin/approvals/vendors' },
      { label: 'Product approvals', to: '/admin/approvals/products' },
      { label: 'Auction approvals', to: '/admin/approvals/auctions' },
      { label: 'KYC approvals', to: '/admin/approvals/kyc' },
      { label: 'Franchise approvals', to: '/admin/approvals/franchises' },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    icon: Boxes,
    items: [
      { label: 'Orders', to: '/admin/orders' },
      { label: 'Payments', to: '/admin/payments' },
      { label: 'Delivery', to: '/admin/delivery' },
      { label: 'Wallet overview', to: '/admin/wallet' },
      { label: 'Transactions', to: '/admin/wallet/transactions' },
      { label: 'Withdrawals', to: '/admin/wallet/withdrawals' },
      { label: 'Refunds', to: '/admin/wallet/refunds' },
      { label: 'Settlements', to: '/admin/wallet/settlements' },
      { label: 'Commissions', to: '/admin/wallet/commissions' },
    ],
  },
  {
    id: 'content',
    label: 'Content & growth',
    icon: Megaphone,
    items: [
      { label: 'CMS overview', to: '/admin/cms' },
      { label: 'CMS pages', to: '/admin/cms/pages' },
      { label: 'FAQs', to: '/admin/cms/faq' },
      { label: 'Banners', to: '/admin/cms/banners' },
      { label: 'Categories', to: '/admin/cms/categories' },
      { label: 'Blog', to: '/admin/cms/blog' },
      { label: 'Testimonials', to: '/admin/cms/testimonials' },
      { label: 'Newsletter', to: '/admin/cms/newsletter' },
      { label: 'Announcements', to: '/admin/content/announcements' },
      { label: 'Help content', to: '/admin/content/help' },
      { label: 'Promotional banners', to: '/admin/promotional-banners' },
      { label: 'Advertisements', to: '/admin/advertisements' },
      { label: 'Offers', to: '/admin/offers' },
      { label: 'Notifications', to: '/admin/notifications' },
      { label: 'Contact messages', to: '/admin/contact' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: FileText,
    items: [
      { label: 'Report center', to: '/admin/reports' },
      { label: 'Sales', to: '/admin/reports/sales' },
      { label: 'Revenue', to: '/admin/reports/revenue' },
      { label: 'Auctions', to: '/admin/reports/auctions' },
      { label: 'Vendors', to: '/admin/reports/vendors' },
      { label: 'Customers', to: '/admin/reports/customers' },
      { label: 'Orders', to: '/admin/reports/orders' },
      { label: 'Payments', to: '/admin/reports/payments' },
      { label: 'Delivery', to: '/admin/reports/delivery' },
      { label: 'Wallet', to: '/admin/reports/wallet' },
      { label: 'Commission', to: '/admin/reports/commission' },
      { label: 'Franchise', to: '/admin/reports/franchise' },
    ],
  },
  {
    id: 'settings',
    label: 'Platform settings',
    icon: Settings2,
    items: [
      { label: 'Settings overview', to: '/admin/settings' },
      { label: 'General', to: '/admin/settings/general' },
      { label: 'Auction rules', to: '/admin/settings/auction-rules' },
      { label: 'Registration fee', to: '/admin/settings/registration-fee' },
      { label: 'Commission rules', to: '/admin/settings/commission-rules' },
      { label: 'Platform charges', to: '/admin/settings/platform-charges' },
      { label: 'Shipping rules', to: '/admin/settings/shipping-rules' },
      { label: 'Tax', to: '/admin/settings/tax' },
      { label: 'Email', to: '/admin/settings/email' },
      { label: 'SMS', to: '/admin/settings/sms' },
      { label: 'Notification templates', to: '/admin/settings/notification-templates' },
      { label: 'Security', to: '/admin/settings/security' },
      { label: 'Localization', to: '/admin/settings/localization' },
      { label: 'Rewards', to: '/admin/settings/rewards' },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: Building2,
    items: [
      { label: 'Permissions', to: '/admin/permissions' },
      { label: 'Role manager', to: '/admin/roles' },
      { label: 'Roles', to: '/admin/permissions/roles' },
      { label: 'Permission matrix', to: '/admin/permissions/matrix' },
      { label: 'Franchises', to: '/admin/franchise' },
      { label: 'Franchise directory', to: '/admin/franchises' },
      { label: 'Locations', to: '/admin/locations' },
      { label: 'Organization hierarchy', to: '/admin/organization-hierarchy' },
    ],
  },
];

const allNavLinks = [dashboardLink, ...navGroups.flatMap((group) => group.items)];

function isPathMatch(pathname: string, route: string): boolean {
  if (route === '/admin/super-dashboard') {
    return pathname === route || pathname === '/admin/dashboard' || pathname === '/dashboards/admin';
  }
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function AdminShell({ title, subtitle, breadcrumbs = [], children, activePath, actions }: AdminShellProps) {
  const { user, logout } = useAuth();
  const { unreadCount, refresh, markAllRead } = useNotificationContext();
  const location = useLocation();
  const navigate = useNavigate();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navigationSearch, setNavigationSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const notificationAnchorRef = useRef<HTMLDivElement>(null);
  const notificationPanelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const [notificationPosition, setNotificationPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const currentPath = location.pathname === '/admin/dashboard' || location.pathname === '/dashboards/admin'
    ? activePath
    : location.pathname;
  const activeGroup = navGroups.find((group) => group.items.some((item) => isPathMatch(currentPath, item.to)));
  const activeLink = allNavLinks
    .filter((item) => isPathMatch(currentPath, item.to))
    .sort((left, right) => right.to.length - left.to.length)[0];
  const visibleBreadcrumbs = breadcrumbs[0]?.label.toLowerCase() === 'admin' ? breadcrumbs.slice(1) : breadcrumbs;
  const displayName = user?.name || user?.username || 'Administrator';
  const displayRole = String(user?.role || 'Admin').replaceAll('_', ' ');
  const searchResults = navigationSearch.trim()
    ? allNavLinks.filter((item) => item.label.toLowerCase().includes(navigationSearch.trim().toLowerCase())).slice(0, 6)
    : [];

  useEffect(() => {
    setOpenGroup(activeGroup?.id ?? null);
    setMobileNavOpen(false);
    setSearchOpen(false);
  }, [location.pathname, activeGroup?.id]);

  useLayoutEffect(() => {
    if (!notificationsOpen || !notificationAnchorRef.current) return undefined;

    const updateNotificationPosition = () => {
      const anchorRect = notificationAnchorRef.current?.getBoundingClientRect();
      if (!anchorRect) return;

      const safeMargin = 12;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      const width = Math.min(400, Math.max(0, viewportWidth - safeMargin * 2));
      const left = Math.min(
        Math.max(safeMargin, anchorRect.right - width),
        Math.max(safeMargin, viewportWidth - safeMargin - width),
      );
      const maximumHeight = Math.min(480, Math.max(0, viewportHeight - safeMargin * 2));
      const spaceBelow = viewportHeight - anchorRect.bottom - 8 - safeMargin;
      const spaceAbove = anchorRect.top - 8 - safeMargin;
      const placeBelow = spaceBelow >= Math.min(maximumHeight, 240) || spaceBelow >= spaceAbove;
      const top = placeBelow ? anchorRect.bottom + 8 : Math.max(safeMargin, anchorRect.top - 8 - maximumHeight);
      const maxHeight = Math.max(0, Math.min(maximumHeight, viewportHeight - top - safeMargin));
      setNotificationPosition({ top, left, width, maxHeight });
    };

    updateNotificationPosition();
    window.addEventListener('resize', updateNotificationPosition);
    window.addEventListener('scroll', updateNotificationPosition, true);
    return () => {
      window.removeEventListener('resize', updateNotificationPosition);
      window.removeEventListener('scroll', updateNotificationPosition, true);
    };
  }, [notificationsOpen]);

  useEffect(() => {
    if (!notificationsOpen && !profileOpen && !searchOpen) return undefined;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!notificationAnchorRef.current?.contains(target) && !notificationPanelRef.current?.contains(target)) setNotificationsOpen(false);
      if (!profileRef.current?.contains(target)) setProfileOpen(false);
      if (!searchRef.current?.contains(target)) setSearchOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [notificationsOpen, profileOpen, searchOpen]);

  const openRoute = (route: string) => {
    navigate(route);
    setSearchOpen(false);
    setNavigationSearch('');
    setMobileNavOpen(false);
  };

  const renderNavLink = (item: AdminNavLink, compact = false) => {
    const active = activeLink?.to === item.to;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => setMobileNavOpen(false)}
        aria-current={active ? 'page' : undefined}
        className={`admin-nav-link flex min-h-7 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition ${
          active ? 'bg-blue-50 text-[#155EEF] ring-1 ring-blue-100' : 'text-slate-600 hover:bg-slate-50 hover:text-[#101B45]'
        } ${compact ? 'ml-2' : ''}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? 'bg-[#155EEF]' : 'bg-slate-300'}`} />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.to === '/admin/notifications' && unreadCount > 0 ? <span className="rounded-full bg-rose-100 px-1.5 text-[10px] font-bold leading-5 text-rose-700">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}
      </Link>
    );
  };

  return (
    <div className="admin-console flex min-h-screen flex-col bg-[#F4F7FC] text-[#101B45] lg:flex-row">
      {mobileNavOpen ? <button type="button" aria-label="Close admin navigation" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-40 bg-[#0f172a]/40 backdrop-blur-[2px] lg:hidden" /> : null}

      <aside className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[276px] shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-3 shadow-xl shadow-slate-900/10 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:shadow-none ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="admin-sidebar-brand mb-3 flex min-h-14 items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3">
          <Link to="/" aria-label="BIDZO home" onClick={() => setMobileNavOpen(false)} className="inline-flex min-w-0 items-center"><Logo /></Link>
          <button type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white lg:hidden"><X className="h-4 w-4" /></button>
        </div>
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Admin workspace</span>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">{displayRole}</span>
        </div>

        <nav aria-label="Admin navigation" className="admin-nav-groups min-h-0 flex-1 space-y-0.5">
          <div className="mb-1">{renderNavLink(dashboardLink)}</div>
          {navGroups.map((group) => {
            const Icon = group.icon;
            const groupActive = group.items.some((item) => isPathMatch(currentPath, item.to));
            const expanded = openGroup === group.id;
            return (
              <section key={group.id} className="min-w-0">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenGroup((current) => current === group.id ? null : group.id)}
                  className={`admin-nav-toggle flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-semibold transition ${
                    groupActive ? 'text-[#155EEF]' : 'text-slate-600 hover:bg-slate-50 hover:text-[#101B45]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${groupActive ? 'text-[#155EEF]' : 'text-slate-400'}`} />
                  <span className="min-w-0 flex-1 truncate">{group.label}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded ? <div className="admin-nav-subgroup ml-2 border-l border-slate-200 pl-1.5">{group.items.map((item) => renderNavLink(item, true))}</div> : null}
              </section>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer mt-2 flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">{displayName.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">{displayName}</p>
            <p className="truncate text-[10px] text-slate-500">{user?.email || displayRole}</p>
          </div>
          <button type="button" onClick={logout} aria-label="Sign out" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"><LogOut className="h-4 w-4" /></button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="admin-header sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 px-4 py-3 shadow-sm shadow-slate-900/[0.03] backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" aria-label="Open admin navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm lg:hidden"><Menu className="h-5 w-5" /></button>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">{title}</p>
                <h1 className="truncate text-lg font-bold leading-tight text-[#101B45] sm:text-xl">{subtitle}</h1>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div ref={searchRef} className="relative hidden w-[min(34vw,300px)] min-w-[180px] md:block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={navigationSearch}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(event) => { setNavigationSearch(event.target.value); setSearchOpen(true); }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && searchResults[0]) {
                      event.preventDefault();
                      openRoute(searchResults[0].to);
                    }
                    if (event.key === 'Escape') setSearchOpen(false);
                  }}
                  placeholder="Find an admin module"
                  aria-label="Find an admin module"
                  aria-expanded={searchOpen && searchResults.length > 0}
                  className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
                {searchOpen && searchResults.length > 0 ? (
                  <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    {searchResults.map((item) => <button key={item.to} type="button" onClick={() => openRoute(item.to)} className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm text-slate-700 hover:bg-blue-50 hover:text-blue-800"><span>{item.label}</span><ChevronRight className="h-3.5 w-3.5" /></button>)}
                  </div>
                ) : null}
              </div>
              {actions}
              <div ref={notificationAnchorRef} className="relative shrink-0">
                <button type="button" aria-label="Notifications" aria-haspopup="dialog" aria-expanded={notificationsOpen} onClick={() => { const nextOpen = !notificationsOpen; setNotificationsOpen(nextOpen); setProfileOpen(false); if (nextOpen) void refresh(); }} className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-blue-700">
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 ? <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-4 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}
                </button>
                {notificationsOpen && typeof document !== 'undefined' ? createPortal(
                  <div ref={notificationPanelRef} role="dialog" aria-label="Notifications" style={{ position: 'fixed', top: notificationPosition?.top ?? 12, left: notificationPosition?.left ?? 12, width: notificationPosition?.width ?? 400, maxWidth: 'calc(100vw - 24px)', maxHeight: notificationPosition?.maxHeight ?? 'min(480px, calc(100vh - 24px))', boxSizing: 'border-box', visibility: notificationPosition ? 'visible' : 'hidden' }} className="z-[100] flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-2xl shadow-slate-900/20">
                    <div className="mb-3 flex min-w-0 shrink-0 items-center justify-between gap-3 border-b border-slate-100 pb-2"><h2 className="min-w-0 whitespace-nowrap text-sm font-semibold text-slate-900">Notifications</h2><div className="ml-auto flex shrink-0 items-center gap-3"><span className="whitespace-nowrap text-xs text-slate-500">{unreadCount} unread</span>{unreadCount > 0 ? <button type="button" onClick={() => void markAllRead()} className="whitespace-nowrap text-xs font-medium text-blue-700 hover:text-blue-800">Mark all read</button> : null}</div></div>
                    <div className="min-h-0 min-w-0 w-full flex-1 overflow-y-auto overscroll-contain"><NotificationList compact limit={10} /></div>
                    <Link to="/admin/notifications" onClick={() => setNotificationsOpen(false)} className="mt-3 flex shrink-0 justify-center border-t border-slate-100 pt-3 text-xs font-medium text-blue-700 hover:text-blue-800">View all notifications</Link>
                  </div>,
                  document.body,
                ) : null}
              </div>
              <div ref={profileRef} className="relative shrink-0">
                <button type="button" aria-label="Admin account" aria-expanded={profileOpen} onClick={() => { setProfileOpen((current) => !current); setNotificationsOpen(false); }} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-left shadow-sm transition hover:bg-slate-50 sm:px-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">{displayName.slice(0, 1).toUpperCase()}</span>
                  <span className="hidden max-w-32 sm:block"><span className="block truncate text-xs font-semibold text-slate-800">{displayName}</span><span className="block truncate text-[10px] text-slate-500">{displayRole}</span></span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
                </button>
                {profileOpen ? <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                  <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{user?.email || ''}</p>
                  <p className="mt-3 rounded-lg bg-blue-50 px-2.5 py-2 text-xs font-medium text-blue-800">{displayRole}</p>
                  <button type="button" onClick={logout} className="mt-2 flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"><LogOut className="h-4 w-4" />Sign out</button>
                </div> : null}
              </div>
            </div>
          </div>

          {visibleBreadcrumbs.length > 0 ? (
            <nav className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
              <Link to="/admin/super-dashboard" className="transition hover:text-blue-700">Admin</Link>
              {visibleBreadcrumbs.map((item, index) => (
                <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                  {item.to ? <Link to={item.to} className="transition hover:text-blue-700">{item.label}</Link> : <span aria-current={index === visibleBreadcrumbs.length - 1 ? 'page' : undefined} className={index === visibleBreadcrumbs.length - 1 ? 'font-medium text-slate-700' : ''}>{item.label}</span>}
                </span>
              ))}
            </nav>
          ) : null}
        </header>

        <main className="admin-page-content min-w-0 px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1680px] min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
