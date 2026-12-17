import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileText,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, SOCKET_URL } from '../lib/api';

interface PrinterStat {
  id: string;
  name: string;
  model?: string;
  printerNumber?: string;
  status: string;
  isDefault: boolean;
  isSimulated: boolean;
  totalJobs: number;
  customerOrders: number;
  completedJobs: number;
  printedJobs: number;
  printedPages: number;
  activePages: number;
}

interface DailyPrintVolume {
  date: string;
  jobs: number;
  pages: number;
}

interface OverviewStats {
  windowDays: number;
  todayRevenueDemoBdt: number;
  todayJobsCount: number;
  pendingJobs: number;
  waitingForPrinterJobs: number;
  printingJobs: number;
  completedJobs: number;
  failedOrCancelledJobs: number;
  totalPrintedSides: number;
  printerSummary: { total: number; online: number };
  printerStats: PrinterStat[];
  dailyPrintVolume: DailyPrintVolume[];
}

export function AdminOverviewPage() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const result = await apiFetch<OverviewStats>(`/api/admin/overview?window=${windowDays}`, {}, true);
      setStats(result);
    } catch {
      // Keep the last successful dashboard snapshot if a refresh briefly fails.
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, [windowDays]);

  useEffect(() => {
    void load();
    const socket = io(SOCKET_URL);
    socket.on('job:created', () => void load());
    socket.on('job:updated', () => void load());
    socket.on('printer:updated', () => void load());
    const timer = window.setInterval(() => void load(), 15000);
    return () => {
      window.clearInterval(timer);
      socket.disconnect();
    };
  }, [load]);

  const chartData = useMemo(() => {
    const pagesByDate = new Map((stats?.dailyPrintVolume || []).map((item) => [item.date, item]));
    const today = new Date();
    return Array.from({ length: windowDays }, (_, index) => {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (windowDays - index - 1)));
      const key = date.toISOString().slice(0, 10);
      const item = pagesByDate.get(key);
      return {
        date: key,
        label: date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }),
        pages: item?.pages || 0,
        jobs: item?.jobs || 0,
      };
    });
  }, [stats?.dailyPrintVolume, windowDays]);

  const maxPages = Math.max(1, ...chartData.map((item) => item.pages));
  const chartPoints = chartData.map((item, index) => {
    const x = chartData.length === 1 ? 400 : (index / (chartData.length - 1)) * 760 + 20;
    const y = 178 - (item.pages / maxPages) * 148;
    return { ...item, x, y };
  });
  const linePath = chartPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const areaPath = `${linePath} L 780 190 L 20 190 Z`;
  const labelIndices = Array.from(new Set([0, Math.floor((chartPoints.length - 1) / 2), chartPoints.length - 1]));

  const cards = [
    { label: "Today's checkout volume", value: stats ? `৳ ${stats.todayRevenueDemoBdt.toLocaleString()}` : '—', detail: 'Verified checkout total', icon: CreditCard, color: 'bg-violet-50 text-violet-700' },
    { label: "Today's orders", value: stats?.todayJobsCount ?? '—', detail: 'New print orders', icon: FileText, color: 'bg-blue-50 text-blue-700' },
    { label: 'In print queue', value: stats?.pendingJobs ?? '—', detail: stats ? `${stats.waitingForPrinterJobs} waiting for an online printer` : 'Paid orders', icon: Clock3, color: 'bg-amber-50 text-amber-700' },
    { label: 'Printing now', value: stats?.printingJobs ?? '—', detail: 'Active print jobs', icon: Printer, color: 'bg-indigo-50 text-indigo-700' },
    { label: 'Pages printed', value: stats?.totalPrintedSides ?? '—', detail: 'Sent to printer or completed', icon: Activity, color: 'bg-cyan-50 text-cyan-700' },
    { label: 'Completed orders', value: stats?.completedJobs ?? '—', detail: 'Ready for pickup', icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-700' },
    { label: 'Printers online', value: stats ? `${stats.printerSummary.online} / ${stats.printerSummary.total}` : '—', detail: 'Live Print Agent status', icon: Printer, color: 'bg-teal-50 text-teal-700' },
    { label: 'Needs attention', value: stats?.failedOrCancelledJobs ?? '—', detail: 'Failed or cancelled jobs', icon: AlertTriangle, color: 'bg-rose-50 text-rose-700' },
  ];

  const maxActivePages = Math.max(1, ...(stats?.printerStats || []).map((printer) => printer.activePages));

  return (
    <div className="space-y-6 pb-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-indigo-800 px-6 py-6 text-white shadow-lg sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-200">SmartPrint operations</p>
            <h1 className="mt-2 text-2xl font-bold">Shop overview</h1>
            <p className="mt-1 text-sm text-indigo-100/80">Live order flow, printer output, and workload balance.</p>
          </div>
          <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.label} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{card.value}</p>
                </div>
                <span className={`rounded-xl p-2.5 ${card.color}`}><Icon className="h-5 w-5" /></span>
              </div>
              <p className="mt-3 text-xs text-slate-400">{card.detail}</p>
            </article>
          );
        })}
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Print output</h2>
              <p className="mt-1 text-xs text-slate-500">Completed pages by day</p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1" aria-label="Chart time range">
              {([7, 30] as const).map((days) => (
                <button key={days} type="button" onClick={() => setWindowDays(days)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${windowDays === days ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  {days} days
                </button>
              ))}
            </div>
          </div>
          <div className="mt-5 overflow-hidden">
            <svg viewBox="0 0 800 220" className="h-56 w-full" role="img" aria-label={`Print output chart for ${windowDays} days`}>
              {[30, 80, 130, 180].map((y) => <line key={y} x1="20" x2="780" y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 6" />)}
              <defs>
                <linearGradient id="print-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#6366f1" stopOpacity="0.24" /><stop offset="1" stopColor="#6366f1" stopOpacity="0.01" /></linearGradient>
              </defs>
              {chartPoints.some((point) => point.pages > 0) && <path d={areaPath} fill="url(#print-area)" />}
              {chartPoints.some((point) => point.pages > 0) && <path d={linePath} fill="none" stroke="#4f46e5" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
              {chartPoints.map((point) => (
                <circle key={point.date} cx={point.x} cy={point.y} r="4" fill={point.pages > 0 ? '#4f46e5' : '#cbd5e1'} stroke="white" strokeWidth="2">
                  <title>{`${point.label}: ${point.pages} pages across ${point.jobs} jobs`}</title>
                </circle>
              ))}
              {labelIndices.map((index) => <text key={chartPoints[index].date} x={chartPoints[index].x} y="212" textAnchor={index === 0 ? 'start' : index === chartPoints.length - 1 ? 'end' : 'middle'} className="fill-slate-400 text-[11px]">{chartPoints[index].label}</text>)}
            </svg>
          </div>
          {chartData.every((item) => item.pages === 0) && <p className="-mt-5 text-center text-xs text-slate-400">No completed print output in this period yet.</p>}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Printer workload</h2>
              <p className="mt-1 text-xs text-slate-500">Auto-assigned to the lightest active page queue</p>
            </div>
            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-700">Balanced</span>
          </div>
          <div className="mt-5 space-y-4">
            {(stats?.printerStats || []).length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No printer devices have reported to the Print Agent yet.</p>
            ) : stats!.printerStats.map((printer) => (
              <div key={printer.id} className="rounded-xl border border-slate-100 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{printer.printerNumber ? `${printer.printerNumber} · ` : ''}{printer.model || printer.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{printer.customerOrders} customer orders · {printer.printedPages} pages sent</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${printer.status === 'online' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {printer.status}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${printer.activePages === 0 ? 0 : Math.max(5, (printer.activePages / maxActivePages) * 100)}%` }} />
                  </div>
                  <span className="w-24 text-right text-[11px] font-medium text-slate-500">{printer.activePages} active pages</span>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-400">
            Jobs go to the online printer with the fewest active pages. Past output breaks ties to spread work over time.
          </p>
        </article>
      </section>
    </div>
  );
}
