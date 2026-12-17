import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Power, Printer, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface PrinterDevice {
  _id: string;
  agentId: string;
  name: string;
  model?: string;
  printerNumber?: string;
  systemName: string;
  status: 'online' | 'offline' | 'unknown' | 'error';
  isDefault: boolean;
  isSimulated: boolean;
  technology?: string;
  paperSize?: string;
  connectionType?: string;
  printSpeedPpm?: number;
  lastSeenAt: string | null;
  lastError: string | null;
}

export function AdminPrintersPage() {
  const [printers, setPrinters] = useState<PrinterDevice[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyPrinterId, setBusyPrinterId] = useState<string | null>(null);

  async function load() {
    try {
      const result = await apiFetch<{ printers: PrinterDevice[] }>('/api/admin/printers', {}, true);
      setPrinters(result.printers);
    } catch {
      // Keep the last known printer list while the API reconnects.
    }
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function setDefault(printer: PrinterDevice) {
    setError(null);
    setBusyPrinterId(printer._id);
    try {
      await apiFetch(`/api/admin/printers/${printer._id}/default`, { method: 'POST' }, true);
      setMessage(`${printer.name} is now the preferred printer when workloads are equal.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the default printer.');
    } finally {
      setBusyPrinterId(null);
    }
  }

  async function toggleDemoPrinter(printer: PrinterDevice) {
    setError(null);
    setMessage(null);
    setBusyPrinterId(printer._id);
    try {
      const status = printer.status === 'online' ? 'offline' : 'online';
      await apiFetch(`/api/admin/printers/${printer._id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }, true);
      setMessage(`${printer.name} is now ${status}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change printer status.');
    } finally {
      setBusyPrinterId(null);
    }
  }

  async function sendTestPage(printer: PrinterDevice) {
    if (!window.confirm(`Send a one-page test print to ${printer.name}?`)) return;
    setError(null);
    setBusyPrinterId(printer._id);
    try {
      const result = await apiFetch<{ message: string }>(
        `/api/admin/printers/${printer._id}/test-page`,
        { method: 'POST', body: JSON.stringify({ confirmed: true }) },
        true
      );
      setMessage(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send a test page.');
    } finally {
      setBusyPrinterId(null);
    }
  }

  const demoPrinters = printers.filter((printer) => printer.agentId === 'demo-simulator');
  const connectedPrinters = printers.filter((printer) => printer.agentId !== 'demo-simulator');
  const onlineCount = printers.filter((printer) => printer.status === 'online').length;

  function renderPrinter(printer: PrinterDevice, isDemo: boolean) {
    const isOnline = printer.status === 'online';
    const isBusy = busyPrinterId === printer._id;
    return (
      <article key={printer._id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
        <div className="flex h-40 items-center justify-center bg-gradient-to-br from-slate-50 to-slate-200 p-4">
          <img src="/printer-demo.svg" alt="Printer device" className="h-full w-full object-contain" />
        </div>
        <div className="space-y-4 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">{printer.printerNumber || 'NETWORK PRINTER'}</p>
              <h3 className="mt-1 truncate text-sm font-bold text-slate-900">{printer.model || printer.name}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{printer.technology || (printer.isSimulated ? 'Print simulation' : 'Discovered by local agent')}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
              {isOnline ? 'Online' : printer.status}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-xs">
            <dt className="text-slate-400">Paper</dt><dd className="text-right font-medium text-slate-700">{printer.paperSize || 'A4'}</dd>
            <dt className="text-slate-400">Speed</dt><dd className="text-right font-medium text-slate-700">{printer.printSpeedPpm ? `${printer.printSpeedPpm} pages/min` : 'Agent managed'}</dd>
            <dt className="text-slate-400">Connection</dt><dd className="text-right font-medium text-slate-700">{printer.connectionType || printer.agentId}</dd>
            <dt className="text-slate-400">Agent</dt><dd className="text-right font-medium text-slate-700">{isDemo ? 'Demo simulator' : printer.agentId}</dd>
          </dl>

          {printer.lastError && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {printer.lastError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="text-[11px] text-slate-400">
              {printer.isDefault ? <span className="inline-flex items-center gap-1 font-semibold text-indigo-600"><CheckCircle2 className="h-3.5 w-3.5" /> Preferred</span> : `Seen ${printer.lastSeenAt ? new Date(printer.lastSeenAt).toLocaleTimeString() : '—'}`}
            </div>
            <div className="flex gap-2">
              {isDemo ? (
                <button type="button" disabled={isBusy} onClick={() => void toggleDemoPrinter(printer)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${isOnline ? 'border border-slate-200 text-slate-600 hover:bg-slate-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}>
                  <Power className="h-3.5 w-3.5" /> {isOnline ? 'Set offline' : 'Set online'}
                </button>
              ) : null}
              {!printer.isDefault && (
                <button type="button" disabled={!isOnline || isBusy} onClick={() => void setDefault(printer)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Set preferred</button>
              )}
              <button type="button" disabled={!isOnline || isBusy} onClick={() => void sendTestPage(printer)} className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                {isBusy ? 'Working…' : 'Test print'}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Printers & Local Print Agent</h1>
          <p className="mt-1 text-sm text-slate-500">Demo printers are controllable here. Physical printers report through the shop PC Print Agent.</p>
          <p className="mt-1 text-xs text-slate-400">To connect a physical printer, run <code>python agent.py</code> from <code>apps/print-agent</code>.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm">{onlineCount} / {printers.length} online</span>
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
        </div>
      </header>

      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div><h2 className="font-semibold text-slate-900">Demo printer fleet</h2><p className="mt-1 text-xs text-slate-500">Switch a demo device offline to see how automatic assignment responds.</p></div>
          <span className="text-xs font-medium text-slate-400">{demoPrinters.length} simulated devices</span>
        </div>
        {demoPrinters.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">Demo devices are being prepared. Refresh this page in a moment.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{demoPrinters.map((printer) => renderPrinter(printer, true))}</div>
        )}
      </section>

      <section className="space-y-3">
        <div><h2 className="font-semibold text-slate-900">Physical printers</h2><p className="mt-1 text-xs text-slate-500">Live devices discovered from the local Print Agent.</p></div>
        {connectedPrinters.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">No physical printer is connected. Demo orders will print in the simulator.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{connectedPrinters.map((printer) => renderPrinter(printer, false))}</div>
        )}
      </section>
    </div>
  );
}
