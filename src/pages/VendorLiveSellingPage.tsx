import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CircleDollarSign, Clock3, Eye, Filter, Plus, Radio, Search, Video } from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import { Card } from '../components/common/Card';
import { PrimaryButton } from '../components/common/Buttons';
import VendorSidebar from '../components/layout/VendorSidebar';
import { EmptyState, ErrorState, SkeletonDashboard } from '../components/loading/LoadingComponents';
import { getVendorLiveSellingSessions } from '../api/liveSellingApi';
import type { LiveSellingSession, LiveSellingSessionStatus } from '../types/liveSelling';
import { countSessionsByStatus } from '../utils/liveSelling';

const statusOptions: Array<'ALL' | LiveSellingSessionStatus> = [
  'ALL', 'DRAFT', 'SCHEDULED', 'STARTING', 'LIVE', 'ENDING', 'ENDED', 'CANCELLED', 'FAILED',
];

const statusStyles: Record<LiveSellingSessionStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  SCHEDULED: 'bg-blue-50 text-blue-700',
  STARTING: 'bg-amber-50 text-amber-800',
  LIVE: 'bg-rose-50 text-rose-700',
  ENDING: 'bg-amber-50 text-amber-800',
  ENDED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-slate-100 text-slate-600',
  FAILED: 'bg-red-50 text-red-700',
};

function formatSessionDate(value?: string | null): string {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function StatCard({ title, value, caption, icon: Icon, tone }: {
  title: string;
  value: number;
  caption: string;
  icon: typeof Video;
  tone: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{caption}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}>
          <Icon aria-hidden="true" className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

export function VendorLiveSellingPage() {
  const [sessions, setSessions] = useState<LiveSellingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LiveSellingSessionStatus>('ALL');

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      setSessions(await getVendorLiveSellingSessions());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load Live Selling sessions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const counts = useMemo(() => ({
    total: sessions.length,
    upcoming: countSessionsByStatus(sessions, 'SCHEDULED'),
    live: sessions.filter((session) => session.status === 'LIVE' || session.status === 'STARTING').length,
    completed: countSessionsByStatus(sessions, 'ENDED'),
  }), [sessions]);

  const visibleSessions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sessions.filter((session) => {
      const matchesSearch = !query || `${session.title} ${session.description ?? ''} ${session.id}`.toLowerCase().includes(query);
      return matchesSearch && (statusFilter === 'ALL' || session.status === statusFilter);
    }).sort((a, b) => {
      const aTime = Date.parse(a.scheduledStartAt ?? a.startedAt ?? '');
      const bTime = Date.parse(b.scheduledStartAt ?? b.startedAt ?? '');
      return (Number.isFinite(aTime) ? aTime : 0) - (Number.isFinite(bTime) ? bTime : 0);
    });
  }, [search, sessions, statusFilter]);

  return (
    <SectionShell
      title="Vendor workspace"
      subtitle="Live Selling"
      breadcrumbs={[{ label: 'Vendor', to: '/dashboards/vendor' }, { label: 'Live Selling' }]}
    >
      <div className="grid min-w-0 gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <VendorSidebar />
        <div className="min-w-0 space-y-5">
          <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-5 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-100">Broadcast commerce</p>
              <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Manage your live sessions</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">Create a session, set its schedule, and manage it from one place.</p>
            </div>
            <Link to="/vendor/live-selling/create" className="shrink-0">
              <PrimaryButton icon={<Plus aria-hidden="true" className="h-4 w-4" />}>Create session</PrimaryButton>
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Total sessions" value={counts.total} caption="All your sessions" icon={Video} tone="bg-blue-50 text-blue-700" />
            <StatCard title="Upcoming" value={counts.upcoming} caption="Scheduled sessions" icon={CalendarClock} tone="bg-indigo-50 text-indigo-700" />
            <StatCard title="Live now" value={counts.live} caption="Starting or live" icon={Radio} tone="bg-rose-50 text-rose-700" />
            <StatCard title="Completed" value={counts.completed} caption="Ended sessions" icon={CircleDollarSign} tone="bg-emerald-50 text-emerald-700" />
          </div>

          <Card className="overflow-hidden p-0">
            <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div>
                <h3 className="text-lg font-semibold text-slate-950">Your sessions</h3>
                <p className="mt-1 text-sm text-slate-500">Search and filter your Live Selling schedule.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-[minmax(12rem,1fr)_auto]">
                <label className="relative block">
                  <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sessions" aria-label="Search sessions" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                </label>
                <label className="relative">
                  <Filter aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} aria-label="Filter by status" className="min-h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                    {statusOptions.map((status) => <option key={status} value={status}>{status === 'ALL' ? 'All statuses' : status.replace('_', ' ')}</option>)}
                  </select>
                </label>
              </div>
            </div>
            {loading ? (
              <div className="p-5"><SkeletonDashboard /></div>
            ) : error ? (
              <div className="p-5">
                <ErrorState title="Sessions could not be loaded" description={error} />
                <button type="button" onClick={() => void loadSessions()} className="mt-3 min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Try again</button>
              </div>
            ) : visibleSessions.length === 0 ? (
              <div className="p-5">
                <EmptyState title={sessions.length ? 'No matching sessions' : 'No sessions yet'} description={sessions.length ? 'Try another search or status filter.' : 'Create your first Live Selling session to get started.'} />
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr><th className="px-5 py-3 font-semibold">Session</th><th className="px-5 py-3 font-semibold">Schedule</th><th className="px-5 py-3 font-semibold">Viewers</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleSessions.map((session) => (
                        <tr key={session.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-4"><p className="font-semibold text-slate-900">{session.title}</p><p className="mt-1 text-xs text-slate-500">Session #{session.id}</p></td>
                          <td className="px-5 py-4 text-slate-600">{formatSessionDate(session.scheduledStartAt)}</td>
                          <td className="px-5 py-4 text-slate-600">{session.viewerCount ?? 0}</td>
                          <td className="px-5 py-4"><StatusBadge status={session.status} /></td>
                          <td className="px-5 py-4 text-right"><Link to={`/vendor/live-selling/${session.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Eye aria-hidden="true" className="h-4 w-4" />Manage</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-3 p-4 md:hidden">
                  {visibleSessions.map((session) => (
                    <article key={session.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0"><h4 className="truncate font-semibold text-slate-950">{session.title}</h4><p className="mt-1 text-xs text-slate-500">Session #{session.id}</p></div>
                        <StatusBadge status={session.status} />
                      </div>
                      <p className="mt-3 flex items-center gap-2 text-sm text-slate-600"><Clock3 aria-hidden="true" className="h-4 w-4 shrink-0" />{formatSessionDate(session.scheduledStartAt)}</p>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-xs text-slate-500">{session.viewerCount ?? 0} viewers</span>
                        <Link to={`/vendor/live-selling/${session.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Eye aria-hidden="true" className="h-4 w-4" />Manage</Link>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </SectionShell>
  );
}

export function StatusBadge({ status }: { status: LiveSellingSessionStatus }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${statusStyles[status] ?? statusStyles.DRAFT}`}>{status.replace('_', ' ')}</span>;
}
