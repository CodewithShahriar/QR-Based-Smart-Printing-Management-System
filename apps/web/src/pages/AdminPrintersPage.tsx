import { useEffect, useState } from 'react';
import { Printer, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface PrinterDevice {
  _id: string;
  agentId: string;
  name: string;
  systemName: string;
  status: 'online' | 'offline' | 'unknown' | 'error';
  isDefault: boolean;
  isSimulated: boolean;
  lastSeenAt: string | null;
  lastError: string | null;
}

export function AdminPrintersPage() {
  const [printers, setPrinters] = useState<PrinterDevice[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = () => {
    apiFetch<{ printers: PrinterDevice[] }>('/api/admin/printers', {}, true)
      .then((res) => setPrinters(res.printers))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  async function setDefault(id: string) {
    await apiFetch(`/api/admin/printers/${id}/default`, { method: 'POST' }, true);
    load();
  }

  async function sendTestPage(p: PrinterDevice) {
    if (!window.confirm(`Send a test page to "${p.name}"?`)) return;
    const res = await apiFetch<{ message: string }>(
      `/api/admin/printers/${p._id}/test-page`,
      { method: 'POST', body: JSON.stringify({ confirmed: true }) },
      true
    );
    setMessage(res.message);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Printers & Local Print Agent</h1>
        <p className="text-sm text-slate-500">
          Connect a printer to the shop PC, then run <code className="rounded bg-slate-100 px-1">python agent.py</code> from <code className="rounded bg-slate-100 px-1">apps/print-agent</code>.
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {printers.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <Printer className="h-6 w-6 text-indigo-600" />
                <div>
                  <h3 className="font-semibold text-slate-900">Demo Printer 01</h3>
                  <p className="text-xs text-slate-500">Simulated printer · preview only</p>
                </div>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Agent offline</span>
            </div>
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
              This sample printer is for the screen preview. Start the Print Agent to discover printers and process jobs.
            </p>
          </div>
          <div className="flex items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">
            No printers have reported to the system yet. Install the printer on this PC and start the Print Agent to connect it.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {printers.map((p) => (
            <div key={p._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <Printer className="h-6 w-6 text-indigo-600" />
                  <div>
                    <h3 className="font-semibold text-slate-900">{p.name}</h3>
                    <p className="text-xs text-slate-500">
                      Agent: {p.agentId} {p.isSimulated && '• SIMULATION MODE'}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    p.status === 'online'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {p.status}
                </span>
              </div>

              {p.lastError && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{p.lastError}</span>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-400">
                  Last seen: {p.lastSeenAt ? new Date(p.lastSeenAt).toLocaleTimeString() : 'Never'}
                </span>
                <div className="flex gap-2">
                  {p.isDefault ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Default
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDefault(p._id)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => sendTestPage(p)}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-700"
                  >
                    Test Page
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
