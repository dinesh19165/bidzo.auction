import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

type AdminStatCardProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  to?: string | null;
};

export function AdminStatCard({ label, value, icon: Icon, to }: AdminStatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#155EEF]"><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-4 text-2xl font-bold tracking-tight text-[#101B45]">{value}</p>
    </>
  );
  const className = 'block min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.03] transition hover:border-blue-200 hover:shadow-md';

  return to
    ? <Link to={to} className={`${className} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}>{content}</Link>
    : <div className={className}>{content}</div>;
}
