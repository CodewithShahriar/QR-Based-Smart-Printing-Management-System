import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  Upload,
  Printer,
  CheckCircle2,
  AlertCircle,
  FileText,
  Loader2,
  ArrowLeft,
  Smartphone,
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
  assignedPrinterName?: string | null;
  assignedPrinterNumber?: string | null;
  printProgressPercent?: number;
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
  const [paymentScreen, setPaymentScreen] = useState<'number' | 'otp'>('number');
  const [paymentPhone, setPaymentPhone] = useState('');
  const [demoOtp, setDemoOtp] = useState('');

  useEffect(() => {
    apiFetch<ShopInfo>('/api/public/shop')
      .then(setShop)
      .catch(() => setError('Unable to load shop information.'));
  }, []);

  useEffect(() => {
    if (!job?.orderId || step !== 'confirmed') return;
    const socket = io(SOCKET_URL);
    const refreshJob = () => {
      apiFetch<JobData>(`/api/public/jobs/${job.orderId}`).then(setJob).catch(() => {});
    };
    socket.on('job:updated', (payload: { orderId: string; status: JobStatus }) => {
      if (payload.orderId === job.orderId) {
        refreshJob();
      }
    });
    const refreshInterval = window.setInterval(refreshJob, 4000);
    return () => {
      window.clearInterval(refreshInterval);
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
      setPaymentScreen('number');
      setDemoOtp('');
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
            <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">QR SELF-SERVICE PRINTING</span>
            <h2 className="mt-3 text-lg font-semibold text-slate-900">Start your print order</h2>
            <p className="mt-1 text-sm text-slate-500">
              You’re at the shop’s QR page. Upload a PDF, choose print options, and continue to checkout.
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
                {saving ? 'Saving...' : 'Review Order & Pay'}
              </button>
            </div>
          </div>
        )}

        {step === 'payment' && job && (
          <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
            <div className="bg-[#e2136e] px-5 pb-5 pt-4 text-white">
              <div className="flex items-center justify-between">
                {paymentScreen === 'otp' ? (
                  <button type="button" onClick={() => setPaymentScreen('number')} aria-label="Back" className="rounded-full p-1 hover:bg-white/15">
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                ) : <span className="h-7 w-7" />}
                <div className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
                  <img src="/bkash-mark.svg" alt="bKash" className="h-9 w-9 rounded-lg" />
                  bKash
                </div>
                <span className="h-7 w-7" />
              </div>
              <p className="mt-4 text-center text-sm text-white/90">Payment to {shop?.name || 'SmartPrint BD'}</p>
              <p className="mt-1 text-center text-3xl font-bold">BDT {job.priceBreakdown.totalAmountBdt}</p>
              <p className="mt-1 text-center text-xs text-white/80">Order {job.orderId}</p>
            </div>
            <div className="space-y-5 p-5">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                <p><strong>File:</strong> {job.originalFilename}</p>
                <p className="mt-1"><strong>Print:</strong> {job.selectedPagesCount} pages · {job.copies} {job.copies === 1 ? 'copy' : 'copies'} · {job.colorMode === 'bw' ? 'B&W' : 'Color'}</p>
              </div>
              {paymentScreen === 'number' ? (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (!/^01[3-9]\d{8}$/.test(paymentPhone.replace(/\s/g, ''))) {
                    setError('Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).');
                    return;
                  }
                  setError(null);
                  setPaymentScreen('otp');
                }} className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Smartphone className="h-4 w-4 text-[#e2136e]" /> Enter your bKash account number
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-500">Mobile number</span>
                    <div className="flex rounded-xl border border-slate-300 focus-within:border-[#e2136e] focus-within:ring-2 focus-within:ring-pink-100">
                      <span className="border-r border-slate-200 px-3 py-3 text-sm text-slate-500">+88</span>
                      <input value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value)} inputMode="numeric" autoComplete="tel-national" placeholder="01XXXXXXXXX" maxLength={13} className="min-w-0 flex-1 rounded-r-xl px-3 py-3 text-sm outline-none" />
                    </div>
                  </label>
                  <p className="text-xs text-slate-500">Use any valid-format number. No SMS will be sent.</p>
                  <button type="submit" className="w-full rounded-xl bg-[#e2136e] px-4 py-3 text-sm font-bold text-white hover:bg-[#c71060]">Continue</button>
                </form>
              ) : (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (demoOtp !== '123456') {
                    setError('Incorrect verification code. Enter 123456 to continue.');
                    return;
                  }
                  void handleDemoPayment('success');
                }} className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">Enter verification code</h3>
                    <p className="mt-1 text-xs text-slate-500">Use verification code <strong className="text-slate-700">123456</strong> to continue.</p>
                  </div>
                  <input value={demoOtp} onChange={(event) => setDemoOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit verification code" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-center text-lg tracking-[0.4em] outline-none focus:border-[#e2136e]" />
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                    This checkout does not contact bKash, send an OTP, ask for a PIN, or process a real payment.
                  </div>
                  <button type="submit" disabled={paying || demoOtp.length !== 6} className="w-full rounded-xl bg-[#e2136e] px-4 py-3 text-sm font-bold text-white hover:bg-[#c71060] disabled:opacity-50">
                    {paying ? 'Verifying payment…' : `Pay BDT ${job.priceBreakdown.totalAmountBdt}`}
                  </button>
                </form>
              )}
              <p className="text-center text-[11px] text-slate-400">No real payment will be processed.</p>
            </div>
          </div>
        )}
        {step === 'confirmed' && job && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Payment successful!</h2>
            <p className="text-sm text-slate-600">
              Keep this order number and show it at the print counter.
            </p>

            <div className="mx-auto max-w-sm rounded-xl bg-slate-50 p-4 text-left text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Order number</span>
                <span className="font-mono font-bold text-slate-900">{job.orderId}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Printer</span>
                <span className="text-right font-semibold text-slate-900">
                  {job.assignedPrinterName
                    ? `${job.assignedPrinterNumber ? `${job.assignedPrinterNumber} - ` : ''}${job.assignedPrinterName}`
                    : 'Waiting for an online printer'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Print quantity</span>
                <span className="text-right font-semibold text-slate-900">
                  {job.selectedPagesCount} pages x {job.copies} {job.copies === 1 ? 'copy' : 'copies'} = {job.selectedPagesCount * job.copies} printed pages
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paper sheets</span>
                <span className="font-semibold text-slate-900">{job.priceBreakdown.physicalSheets}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Print status</span>
                <span className={`font-semibold capitalize ${job.status === 'completed' ? 'text-emerald-700' : 'text-indigo-600'}`}>{job.status.replaceAll('_', ' ')}</span>
              </div>
              {txRef && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment reference</span>
                  <span className="font-mono text-xs text-slate-700">{txRef}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Amount</span>
                <span className="font-semibold text-slate-900">
                  BDT {job.priceBreakdown.totalAmountBdt}
                </span>
              </div>
            </div>

            {job.status === 'completed' ? (
              <div className="mx-auto max-w-sm rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center shadow-sm">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h3 className="mt-3 text-base font-bold text-emerald-900">Print complete!</h3>
                <p className="mt-1 text-sm leading-relaxed text-emerald-800">
                  Collect your pages from {job.assignedPrinterNumber ? `${job.assignedPrinterNumber} - ` : ''}{job.assignedPrinterName || 'the assigned printer'}.
                </p>
              </div>
            ) : (
            <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Live print progress</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {job.assignedPrinterNumber
                      ? `${job.assignedPrinterNumber} · ${job.assignedPrinterName}`
                      : 'Finding an online printer'}
                  </p>
                </div>
                {job.status === 'printing' && (
                  <span className="text-xs font-bold text-indigo-700">{job.printProgressPercent || 0}%</span>
                )}
              </div>

              <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-700"
                  style={{ width: `${job.status === 'completed' ? 100 : job.status === 'sent_to_printer' ? 95 : job.printProgressPercent || 0}%` }}
                />
              </div>

              <ol className="space-y-3">
                {[
                  {
                    label: 'Payment Verified',
                    detail: 'Payment confirmed',
                    done: job.paymentStatus === 'verified',
                    active: false,
                  },
                  {
                    label: 'Queued for Printing',
                    detail: job.queuePosition ? `Queue number ${job.queuePosition}` : 'Order received',
                    done: ['queued', 'printing', 'sent_to_printer', 'completed'].includes(job.status),
                    active: job.status === 'paid',
                  },
                  {
                    label: 'Assigned to Printer',
                    detail: job.assignedPrinterName
                      ? `${job.assignedPrinterNumber || ''} ${job.assignedPrinterName}`.trim()
                      : 'Waiting for an online printer',
                    done: Boolean(job.assignedPrinterName),
                    active: false,
                  },
                  {
                    label: 'Printing',
                    detail: job.status === 'printing' ? `${job.printProgressPercent || 0}% complete` : 'Print job in progress',
                    done: ['sent_to_printer', 'completed'].includes(job.status),
                    active: job.status === 'printing',
                  },
                  {
                    label: job.status === 'sent_to_printer' ? 'Awaiting Confirmation' : 'Print Completed',
                    detail: job.status === 'sent_to_printer'
                      ? 'The printer accepted the job; shop confirmation is pending.'
                      : job.status === 'completed' ? 'Your pages are ready.' : 'Final print status',
                    done: job.status === 'completed',
                    active: job.status === 'sent_to_printer',
                  },
                ].map((stage, index) => (
                  <li key={stage.label} className="flex items-start gap-3">
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${stage.done ? 'bg-emerald-100 text-emerald-700' : stage.active ? 'bg-indigo-100 text-indigo-700 ring-2 ring-indigo-100' : 'bg-slate-100 text-slate-400'}`}>
                      {stage.done ? '✓' : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-xs font-semibold ${stage.done || stage.active ? 'text-slate-900' : 'text-slate-400'}`}>{stage.label}</span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{stage.detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            )}

            {job.status !== 'completed' && <p className="mx-auto max-w-sm text-xs leading-relaxed text-slate-500">
              {job.assignedPrinterName
                ? `Your order will print on ${job.assignedPrinterNumber ? `${job.assignedPrinterNumber} · ` : ''}${job.assignedPrinterName}. Progress updates here automatically.`
                : 'Payment is complete. An online printer will be assigned automatically as soon as one is available; no shop approval is needed.'}
            </p>}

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
