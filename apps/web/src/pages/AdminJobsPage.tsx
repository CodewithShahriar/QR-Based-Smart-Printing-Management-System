import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Search, Play, RotateCcw, XCircle, Eye } from 'lucide-react';
import { apiFetch, API_URL, SOCKET_URL } from '../lib/api';
import { PdfPreview } from '../components/PdfPreview';

interface PrintJobRow {
  _id: string;
  orderId: string;
  originalFilename: string;
  selectedPagesRange: string;
  copies: number;
  colorMode: string;
  duplexMode: string;
  priceBreakdown: { totalAmountBdt: number; printedSides: number };
  status: string;
  paymentStatus: string;
  assignedPrinterName?: string | null;
  failureReason?: string | null;
  createdAt: string;
}

interface PrinterRow {
  _id: string;
  name: string;
  status: string;
}

export function AdminJobsPage() {
  const [jobs, setJobs] = useState<PrintJobRow[]>([]);
  const [printers, setPrinters] = useState<PrinterRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedJob, setSelectedJob] = useState<PrintJobRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    apiFetch<{ jobs: PrintJobRow[] }>(`/api/admin/jobs?${params.toString()}`, {}, true)
      .then((res) => setJobs(res.jobs))
      .catch(() => {});
  };

  useEffect(() => {
    loadJobs();
    apiFetch<{ printers: PrinterRow[] }>('/api/admin/printers', {}, true)
      .then((res) => setPrinters(res.printers))
      .catch(() => {});

    const socket = io(SOCKET_URL);
    socket.on('job:created', loadJobs);
    socket.on('job:updated', loadJobs);
    return () => {
      socket.disconnect();
    };
  }, [statusFilter]);

  async function runAction(orderId: string, action: 'queue' | 'cancel' | 'retry') {
    setError(null);
    try {
      await apiFetch(`/api/admin/jobs/${orderId}/${action}`, { method: 'POST' }, true);
      loadJobs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function assignPrinter(orderId: string, printerId: string) {
    if (!printerId) return;
    setError(null);
    try {
      await apiFetch(
        `/api/admin/jobs/${orderId}/assign-printer`,
        { method: 'POST', body: JSON.stringify({ printerId }) },
        true
      );
      loadJobs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign printer.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">Print Jobs</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadJobs()}
              placeholder="Search Order ID or file..."
              className="rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="queued">Queued</option>
            <option value="printing">Printing</option>
            <option value="sent_to_printer">Sent to Printer</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Order ID</th>
              <th className="px-4 py-3">Document</th>
              <th className="px-4 py-3">Options</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Printer</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No print jobs found.
                </td>
              </tr>
            ) : (
              jobs.map((job) => (
                <tr key={job._id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {job.orderId}
                  </td>
                  <td className="px-4 py-3">
                    <div className="max-w-[180px] truncate font-medium text-slate-800">
                      {job.originalFilename}
                    </div>
                    <div className="text-xs text-slate-400">
                      {new Date(job.createdAt).toLocaleTimeString()}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    Pages: {job.selectedPagesRange} • {job.copies}x •{' '}
                    {job.colorMode.toUpperCase()} • {job.duplexMode}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    BDT {job.priceBreakdown.totalAmountBdt}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        job.paymentStatus === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {job.paymentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {job.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value=""
                      onChange={(e) => assignPrinter(job.orderId, e.target.value)}
                      className="max-w-[150px] rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    >
                      <option value="">{job.assignedPrinterName || 'Assign printer...'}</option>
                      {printers.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} ({p.status})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        title="Preview PDF"
                        onClick={() => setSelectedJob(job)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      {job.paymentStatus === 'verified' && job.status === 'paid' && (
                        <button
                          type="button"
                          title="Approve & Queue for Print"
                          onClick={() => runAction(job.orderId, 'queue')}
                          className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                      )}
                      {job.status === 'failed' && job.paymentStatus === 'verified' && (
                        <button
                          type="button"
                          title="Retry"
                          onClick={() => runAction(job.orderId, 'retry')}
                          className="rounded-lg bg-amber-500 p-1.5 text-white hover:bg-amber-600"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      {['uploaded', 'awaiting_payment', 'paid', 'queued'].includes(job.status) && (
                        <button
                          type="button"
                          title="Cancel Job"
                          onClick={() => runAction(job.orderId, 'cancel')}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Job {selectedJob.orderId} — {selectedJob.originalFilename}
                </h2>
                {selectedJob.failureReason && (
                  <p className="text-xs text-red-600">Error: {selectedJob.failureReason}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium"
              >
                Close
              </button>
            </div>
            <PdfPreview url={`${API_URL}/api/public/jobs/${selectedJob.orderId}/pdf`} />
          </div>
        </div>
      )}
    </div>
  );
}
