import { motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';

type Breadcrumb = { label: string; to?: string };

export function SectionShell({ title, subtitle, children, breadcrumbs, compact = false, headingClassName = '' }: { title: string; subtitle: string; children: React.ReactNode; breadcrumbs?: Breadcrumb[]; compact?: boolean; headingClassName?: string }) {
  const { pathname } = useLocation();
  const vendorPage = pathname.startsWith('/vendor') || pathname === '/dashboards/vendor';

  return (
    <section className={`mx-auto w-full max-w-[1440px] px-4 ${compact ? 'py-4' : 'py-6'} sm:px-6 lg:px-8 ${vendorPage ? 'vendor-page-shell' : ''}`}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className={`w-full min-w-0 ${vendorPage ? 'overflow-x-clip' : 'overflow-x-hidden'}`}>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className={`mb-3 text-sm ${vendorPage ? 'text-slate-500' : 'text-slate-400'}`} aria-label="Breadcrumb">
            {breadcrumbs.map((b, i) => (
              <span key={b.label} className="inline-block">
                {b.to ? <Link className={vendorPage ? 'text-slate-500 hover:text-blue-700 hover:underline' : 'text-slate-400 hover:underline'} to={b.to}>{b.label}</Link> : <span className={vendorPage ? 'text-slate-500' : 'text-slate-400'}>{b.label}</span>}
                {i < breadcrumbs.length - 1 && <span className="px-2">/</span>}
              </span>
            ))}
          </nav>
        )}

        <div className={`${compact ? 'mb-3 gap-1' : 'mb-5 gap-2'} flex min-w-0 flex-col sm:flex-row sm:items-end sm:justify-between ${headingClassName}`}>
          <div>
            <p className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${vendorPage ? 'text-blue-700' : 'text-emerald-300'}`}>{title}</p>
            <h1 className={`mt-1 text-2xl font-bold leading-tight tracking-tight sm:text-3xl ${vendorPage ? 'text-[#101B45]' : 'text-white'}`}>{subtitle}</h1>
          </div>
        </div>
        {children}
      </motion.div>
    </section>
  );
}
