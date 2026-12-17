import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { apiFetch, SOCKET_URL } from '../lib/api';

interface OverviewStats {
  todayRevenueDemoBdt: number;
  todayJobsCount: number;
  pendingJobs: number;
  printingJobs: number;
  completedJobs: number;
  failedOrCancelledJobs: number;
  totalPrintedSides: number;
  printerSummary: { total: number; online: number };
}

export function AdminOverviewPage() {
  const [stats, setStats] = useState<OverviewStats | null>(null);

  const load = () => {
    apiFetch<OverviewStats>('/api/admin/overview', {}, true)
      .then(setStats)
      .catch(() => {});
  };

  useEffect(() => {
    load();
    const socket = io(SOCKET_URL);
    socket.on('job:created', load);
    socket.on('job:updated', load);
    socket.on('printer:updated', load);
    return () => {
      socket.disconnect();
    };
  }, []);

  const cards = [
    {
      label: "Today's Demo Revenue",
      value: stats ? `BDT ${stats.todayRevenueDemoBdt}` : '—',
      sub: 'Verified demo payments',
    },
    { label: "Today's Jobs", value: stats?.todayJobsCount ?? '—', sub: 'Created today' },
    { label: 'Pending / Queued', value: stats?.pendingJobs ?? '—', sub: 'Ready to print' },
    { label: 'Printing Now', value: stats?.printingJobs ?? '—', sub: 'Active on agent' },
    { label: 'Completed', value: stats?.completedJobs ?? '—', sub: 'All time' },
    { label: 'Failed / Cancelled', value: stats?.failedOrCancelledJobs ?? '—', sub: 'Needs review' },
    { label: 'Total Printed Sides', value: stats?.totalPrintedSides ?? '—', sub: 'Paid jobs' },
    {
      label: 'Printers Online',
      value: stats ? `${stats.printerSummary.online} / ${stats.printerSummary.total}` : '—',
      sub: 'Reported by Print Agent',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Dashboard Overview</h1>
        <p className="text-sm text-slate-500">
          Real-time shop metrics. Demo revenue is clearly separated from real settlements.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{c.label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{c.value}</p>
            <p className="mt-1 text-xs text-slate-400">{c.sub}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
