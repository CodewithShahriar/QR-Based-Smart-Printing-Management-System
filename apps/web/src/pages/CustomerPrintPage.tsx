import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  Upload,
  Printer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileText,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import {
  calculatePrintPrice,
  parsePageRange,
  ColorMode,
  DuplexMode,
  PricingConfig,
  DEFAULT_PRICING,
  PriceBreakdown,
  JobStatus,
} from '@qr-print/shared';
import { API_URL, SOCKET_URL, apiFetch } from '../lib/api';
import { PdfPreview } from '../components/PdfPreview';

interface ShopInfo {
  name: string;
  address: string;
  phone: string;
  pricing: PricingConfig;
  maxFileSizeMb: number;
}

interface JobData {
  orderId: string;
  originalFilename: string;
  totalPages: number;
  selectedPagesRange: string;
  selectedPagesCount: number;
  copies: number;
  colorMode: ColorMode;
  duplexMode: DuplexMode;
  priceBreakdown: PriceBreakdown;
  status: JobStatus;
  paymentStatus: string;
  queuePosition?: number;
}

export function CustomerPrintPage() {
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [step, setStep] = useState<'upload' | 'configure' | 'payment' | 'confirmed'>('upload');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [job, setJob] = useState<JobData | null>(null);
  const [rangeMode, setRangeMode] = useState<'all' | 'custom'>('all');
  const [customRange, setCustomRange] = useState('1-1');
  const [copies, setCopies] = useState(1);
  const [colorMode, setColorMode] = useState<ColorMode>('bw');
  const [duplexMode, setDuplexMode] = useState<DuplexMode>('single');
  const [customerNote, setCustomerNote] = useState('');
  const [txRef, setTxRef] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ShopInfo>('/api/public/shop')
      .then(setShop)
      .catch(() => setError('Unable to load shop information.'));
  }, []);

  useEffect(() => {
    if (!job?.orderId || step !== 'confirmed') return;
    const socket = io(SOCKET_URL);
    socket.on('job:updated', (payload: { orderId: string; status: JobStatus }) => {
      if (payload.orderId === job.orderId) {
        apiFetch<JobData>(`/api/public/jobs/${job.orderId}`).then(setJob).catch(() => {});
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [job?.orderId, step]);

  const pricing = shop?.pricing || DEFAULT_PRICING;

  const liveRange = useMemo(() => {
    if (!job) return { valid: true, pages: [1] };
    const expr = rangeMode === 'all' ? 'all' : customRange;
    return parsePageRange(expr, job.totalPages);
  }, [job, rangeMode, customRange]);

  const livePrice = useMemo(() => {
    if (!job || !liveRange.valid) return null;
    try {
      return calculatePrintPrice({
        selectedPagesCount: liveRange.pages.length,
        copies,
        colorMode,
        duplexMode,
        pricing,
      });
    } catch {
      return null;
    }
  }, [job, liveRange, copies, colorMode, duplexMode, pricing]);

  async function handleFileUpload(file: File) {
    setError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF file.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<{ job: JobData }>('/api/public/jobs/upload', {
        method: 'POST',
        body: formData,
      });
      setJob(res.job);
      setRangeMode('all');
      setCustomRange(`1-${res.job.totalPages}`);
      setCopies(1);
      setColorMode('bw');
      setDuplexMode('single');
      setStep('configure');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleProceedToPayment() {
    if (!job || !liveRange.valid) return;
    setError(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ job: JobData }>(
        `/api/public/jobs/${job.orderId}/configure`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            selectedPagesRange: rangeMode === 'all' ? 'all' : customRange,
            copies,
            colorMode,
            duplexMode,
            customerNote,
          }),
        }
      );
      setJob(res.job);
      setStep('payment');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save print options.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDemoPayment(scenario: 'success' | 'failure') {
    if (!job) return;
    setError(null);
    setPaying(true);
    try {
      const idempotencyKey = `${job.orderId}-${scenario}-${Date.now()}`;
      const res = await apiFetch<{
        transaction: { transactionRef: string; status: string; failureReason?: string };
        job: JobData;
      }>(`/api/public/jobs/${job.orderId}/demo-payment`, {
        method: 'POST',
        body: JSON.stringify({ scenario, idempotencyKey }),
      });

      if (res.transaction.status === 'verified') {
        setTxRef(res.transaction.transactionRef);
        const fullJob = await apiFetch<JobData>(`/api/public/jobs/${job.orderId}`);
        setJob(fullJob);
        setStep('confirmed');
      } else {
        setError(
          res.transaction.failureReason ||
            'Demo payment failed. This job was NOT added to the print queue.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment error.');
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                {shop?.name || 'SmartPrint BD'}
              </h1>
              <p className="text-xs text-slate-500">{shop?.address || 'QR Self-Service Printing'}</p>
            </div>
          </div>
          <Link
            to="/admin/login"
            className="text-xs font-medium text-slate-500 hover:text-indigo-600"
          >
            Shop Admin
          </Link>
        </div>
      </header>

      <main className="mx-auto mt-6 max-w-3xl px-4">
        {error && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 'upload' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Upload your PDF</h2>
            <p className="mt-1 text-sm text-slate-500">
              No WhatsApp needed. Upload your PDF, choose print options, and pay in seconds.
            </p>

            <label className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 px-6 py-12 text-center transition hover:border-indigo-400 hover:bg-indigo-50">
              {uploading ? (
                <>
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
                  <span className="mt-3 text-sm font-medium text-slate-700">
                    Validating PDF and counting pages...
                  </span>
                </>
              ) : (
                <>
                  <Upload className="h-10 w-10 text-indigo-600" />
                  <span className="mt-3 text-sm font-semibold text-slate-900">
                    Tap to select a PDF file
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    PDF only, up to {shop?.maxFileSizeMb || 25} MB
                  </span>
                </>
              )}
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                }}
              />
            </label>

            <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-900">B&W Rate:</span> BDT{' '}
                {pricing.bwPerSideBdt} / printed side
              </div>
              <div>
                <span className="font-semibold text-slate-900">Color Rate:</span> BDT{' '}
                {pricing.colorPerSideBdt} / printed side
              </div>
            </div>
          </div>
        )}

        {step === 'configure' && job && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FileText className="h-5 w-5 text-indigo-600" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{job.originalFilename}</h2>
                    <p className="text-xs text-slate-500">
                      {job.totalPages} pages • Order {job.orderId}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('upload')}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  Change file
                </button>
              </div>
              <PdfPreview url={`${API_URL}/api/public/jobs/${job.orderId}/pdf`} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
              <h3 className="text-base font-semibold text-slate-900">Print Settings</h3>

              <div>
                <label className="block text-sm font-medium text-slate-700">Pages</label>
                <div className="mt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setRangeMode('all')}
                    className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium ${
                      rangeMode === 'all'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    All Pages ({job.totalPages})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeMode('custom')}
                    className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium ${
                      rangeMode === 'custom'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Custom Range
                  </button>
                </div>
                {rangeMode === 'custom' && (
                  <div className="mt-2">
                    <input
                      type="text"
                      value={customRange}
                      onChange={(e) => setCustomRange(e.target.value)}
                      placeholder="e.g. 1-3, 5"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    {!liveRange.valid && (
                      <p className="mt-1 text-xs text-red-600">{liveRange.error}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Copies</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={copies}
                    onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Color</label>
                  <select
                    value={colorMode}
                    onChange={(e) => setColorMode(e.target.value as ColorMode)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="bw">Black & White (BDT {pricing.bwPerSideBdt}/side)</option>
                    <option value="color">Color (BDT {pricing.colorPerSideBdt}/side)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Sides</label>
                  <select
                    value={duplexMode}
                    onChange={(e) => setDuplexMode(e.target.value as DuplexMode)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="single">Single-sided</option>
                    <option value="double">Double-sided</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Note for shop (optional)
                </label>
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="e.g. Spiral binding, staple top-left"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {livePrice && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Selected pages × copies</span>
                    <span>
                      {livePrice.selectedPages} × {livePrice.copies} = {livePrice.printedSides}{' '}
                      printed sides
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-slate-600">
                    <span>Physical sheets</span>
                    <span>{livePrice.physicalSheets} sheets</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-indigo-200 pt-2 text-base font-bold text-slate-900">
                    <span>Total Amount</span>
                    <span>BDT {livePrice.totalAmountBdt}</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={!liveRange.valid || saving}
                onClick={handleProceedToPayment}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Review Order & Pay (Demo)'}
              </button>
            </div>
          </div>
        )}

        {step === 'payment' && job && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  DEMO PAYMENT SIMULATOR
                </span>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Order {job.orderId}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Server-Verified Total</p>
                <p className="text-2xl font-bold text-indigo-600">
                  BDT {job.priceBreakdown.totalAmountBdt}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 space-y-1">
              <p>
                <strong>File:</strong> {job.originalFilename}
              </p>
              <p>
                <strong>Pages:</strong> {job.selectedPagesCount} selected ({job.selectedPagesRange}) •{' '}
                {job.copies} {job.copies === 1 ? 'copy' : 'copies'}
              </p>
              <p>
                <strong>Mode:</strong> {job.colorMode === 'bw' ? 'Black & White' : 'Color'} •{' '}
                {job.duplexMode === 'single' ? 'Single-sided' : 'Double-sided'} (
                {job.priceBreakdown.physicalSheets} sheets)
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <strong>Demo Notice:</strong> This is a simulated payment for MVP demonstration. No
              real bKash or financial transaction is processed.
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={paying}
                onClick={() => handleDemoPayment('success')}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                Simulate Payment Success
              </button>
              <button
                type="button"
                disabled={paying}
                onClick={() => handleDemoPayment('failure')}
                className="flex items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                Simulate Payment Failure
              </button>
            </div>
          </div>
        )}

        {step === 'confirmed' && job && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Print Job Confirmed!</h2>
            <p className="text-sm text-slate-600">
              Show Order ID <strong className="text-slate-900">{job.orderId}</strong> at the counter
              when picking up your prints.
            </p>

            <div className="mx-auto max-w-sm rounded-xl bg-slate-50 p-4 text-left text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold uppercase text-indigo-600">{job.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Queue Position</span>
                <span className="font-semibold text-slate-900">
                  {job.queuePosition ? `#${job.queuePosition}` : 'In progress'}
                </span>
              </div>
              {txRef && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Demo Ref</span>
                  <span className="font-mono text-xs text-slate-700">{txRef}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid (Demo)</span>
                <span className="font-semibold text-slate-900">
                  BDT {job.priceBreakdown.totalAmountBdt}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setJob(null);
                setStep('upload');
              }}
              className="mt-2 inline-flex items-center rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Print Another PDF
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
