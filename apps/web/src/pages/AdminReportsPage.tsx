import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiFetch, API_URL, getAdminToken } from '../lib/api';

interface ReportsData {
  isDemoNote: string;
  dailyRevenueBdt: number;
  weeklyRevenueBdt: number;
  monthlyRevenueBdt: number;
}

interface TxRow {
  _id: string;
  transactionRef: string;
  orderId: string;
  amountBdt: number;
  provider: string;
  isDemo: boolean;
  status: string;
  createdAt: string;
}

export function AdminReportsPage() {
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [transactions, setTransactions] = useState<TxRow[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const loadTransactions = () => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    apiFetch<{ transactions: TxRow[] }>(`/api/admin/transactions?${params.toString()}`, {}, true)
      .then((res) => setTransactions(res.transactions))
      .catch(() => {});
  };

  useEffect(() => {
    apiFetch<ReportsData>('/api/admin/reports', {}, true).then(setReports).catch(() => {});
    loadTransactions();
  }, []);

  async function downloadCsv() {
    const res = await fetch(`${API_URL}/api/admin/reports/export.csv`, {
      headers: { Authorization: `Bearer ${getAdminToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'demo-revenue-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Revenue & Transactions</h1>
          <p className="text-xs text-amber-700 font-medium mt-0.5">
            {reports?.isDemoNote || 'All figures represent verified DEMO payments.'}
          </p>
        </div>
        <button
          type="button"
          onClick={downloadCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Daily Demo Revenue</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            BDT {reports?.dailyRevenueBdt ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Weekly Demo Revenue</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            BDT {reports?.weeklyRevenueBdt ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Monthly Demo Revenue</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            BDT {reports?.monthlyRevenueBdt ?? 0}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={loadTransactions}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Filter
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3">Order ID</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {transactions.map((t) => (
              <tr key={t._id}>
                <td className="px-4 py-3 font-mono text-xs">{t.transactionRef}</td>
                <td className="px-4 py-3 font-mono text-xs">{t.orderId}</td>
                <td className="px-4 py-3 font-semibold">BDT {t.amountBdt}</td>
                <td className="px-4 py-3 text-xs">
                  {t.isDemo ? 'DEMO_SIMULATOR' : t.provider}
                </td>
                <td className="px-4 py-3 text-xs font-semibold">{t.status}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {new Date(t.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
