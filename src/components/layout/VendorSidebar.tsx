import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  CircleHelp,
  Gavel,
  LayoutDashboard,
  Mail,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Package,
  Percent,
  Plus,
  Radio,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const items = [
  { label: 'Dashboard', to: '/dashboards/vendor', icon: LayoutDashboard, end: true },
  { label: 'Products', to: '/vendor/products', icon: Package },
  { label: 'Create Product', to: '/vendor/create-product-wizard', icon: Plus },
  { label: 'Auctions', to: '/vendor/auction-analytics', icon: Gavel },
  { label: 'Live Selling', to: '/vendor/live-selling', icon: Radio },
  { label: 'Offers', to: '/vendor/offers', icon: Percent },
  { label: 'Advertisements', to: '/vendor/advertisements', icon: Megaphone },
  { label: 'Inventory', to: '/vendor/inventory', icon: Boxes },
  { label: 'Orders', to: '/vendor/orders', icon: ShoppingBag },
  { label: 'Wallet', to: '/vendor/wallet', icon: Wallet },
  { label: 'Messages', to: '/vendor/messages', icon: Mail },
  { label: 'Reports', to: '/vendor/reports', icon: BarChart3 },
  { label: 'Sales analytics', to: '/vendor/sales-analytics', icon: BarChart3 },
  { label: 'Support', to: '/vendor/support', icon: CircleHelp },
];

export function VendorSidebar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const renderLinks = (mobile = false) => items.map(({ label, to, icon: Icon, end }) => (
    <NavLink
      key={label}
      to={to}
      end={end}
      title={!mobile && collapsed ? label : undefined}
      aria-label={!mobile && collapsed ? label : undefined}
      onClick={() => {
        if (mobile) setDrawerOpen(false);
      }}
      className={({ isActive }) => `flex items-center rounded-lg font-medium transition ${
        isActive
          ? 'bg-blue-100 text-blue-800'
          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
      } ${mobile ? 'min-h-11 gap-3 px-3 py-2 text-sm' : `vendor-sidebar-link min-h-10 gap-2.5 px-2.5 py-1.5 text-[13px] ${collapsed ? 'justify-center px-2' : ''}`}`}
    >
      <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${pathname.startsWith(to) ? 'text-blue-600' : 'text-slate-500'}`} />
      {!collapsed || mobile ? <span>{label}</span> : null}
    </NavLink>
  ));

  return (
    <>
      <button
        type="button"
        aria-expanded={drawerOpen}
        aria-controls="vendor-mobile-navigation"
        onClick={() => setDrawerOpen((open) => !open)}
        className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm lg:hidden"
      >
        {drawerOpen ? <X aria-hidden="true" className="h-4 w-4" /> : <Menu aria-hidden="true" className="h-4 w-4" />}
        {drawerOpen ? 'Close menu' : 'Vendor menu'}
      </button>

      {drawerOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button type="button" aria-label="Close vendor menu" onClick={() => setDrawerOpen(false)} className="absolute inset-0 bg-slate-950/40" />
          <aside id="vendor-mobile-navigation" className="scrollbar-hidden absolute bottom-0 left-0 top-16 w-[min(20rem,85vw)] overflow-y-auto overscroll-contain rounded-r-2xl border-r border-slate-200 bg-white p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-950">{user?.name || 'Vendor workspace'}</p>
                <p className="truncate text-xs text-slate-500">Seller account</p>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close vendor menu" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X aria-hidden="true" className="h-4 w-4" /></button>
            </div>
            <nav aria-label="Vendor modules" className="space-y-1">{renderLinks(true)}</nav>
          </aside>
        </div>
      ) : null}

      <aside
        data-vendor-sidebar-collapsed={collapsed}
        className={`vendor-sidebar-desktop sticky hidden shrink-0 self-start rounded-2xl border border-slate-200 bg-white shadow-sm transition-[width] duration-200 lg:block ${collapsed ? 'w-[4.5rem] p-2' : 'w-64 p-2.5'}`}
      >
        <div className={`vendor-sidebar-profile mb-2 flex items-center border-b border-slate-100 px-1.5 pb-2.5 pt-1 ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <div title={collapsed ? user?.name || 'Vendor' : undefined} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
            {(user?.name || 'V').trim().charAt(0).toUpperCase()}
          </div>
          {!collapsed ? <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-950">{user?.name || 'Vendor'}</p>
            <p className="text-[10px] text-slate-500">Seller workspace</p>
          </div> : null}
        </div>
        <button type="button" onClick={() => setCollapsed((value) => !value)} title={collapsed ? 'Expand vendor navigation' : 'Collapse vendor navigation'} aria-label={collapsed ? 'Expand vendor navigation' : 'Collapse vendor navigation'} aria-expanded={!collapsed} className={`vendor-sidebar-collapse mb-1 flex min-h-7 w-full items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 ${collapsed ? 'justify-center' : 'justify-end px-2.5'}`}>
          {collapsed ? <PanelLeftOpen aria-hidden="true" className="h-4 w-4" /> : <><span className="mr-2 text-xs font-medium">Collapse</span><PanelLeftClose aria-hidden="true" className="h-4 w-4" /></>}
        </button>
        <nav aria-label="Vendor modules" className="vendor-sidebar-links flex flex-col gap-0.5">{renderLinks()}</nav>
      </aside>
    </>
  );
}

export default VendorSidebar;
