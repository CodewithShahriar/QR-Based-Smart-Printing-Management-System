import { useEffect, useState } from 'react';
import { ArrowRight, Printer, QrCode } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';

export function QrStartPage() {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ qrDataUrl: string }>('/api/public/qr')
      .then((result) => setQrDataUrl(result.qrDataUrl))
      .catch(() => setError('QR code is unavailable. Continue to upload your PDF.'));
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white">
          <Printer className="h-6 w-6" />
        </div>
        <p className="mt-5 text-sm font-bold leading-tight text-indigo-700">Smart QR-Based Printing Management System</p>
        <p className="mt-1 text-xs text-slate-500">Boteshwar Bazar, Sylhet</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Start with the shop QR</h1>
        <p className="mt-2 text-sm text-slate-500">Scan the code or click it to upload a PDF and place your print order.</p>

        {qrDataUrl ? (
          <Link to="/upload" aria-label="Open PDF upload" className="mx-auto mt-6 block w-fit rounded-2xl border border-slate-100 p-3 transition hover:scale-[1.02] hover:border-indigo-300">
            <img src={qrDataUrl} alt="QR code to start a print order" className="h-56 w-56" />
          </Link>
        ) : error ? (
          <div className="mx-auto mt-6 flex h-56 w-56 flex-col items-center justify-center rounded-2xl bg-slate-50 text-sm text-slate-500">
            <QrCode className="mb-2 h-8 w-8" />{error}
          </div>
        ) : (
          <div className="mx-auto mt-6 h-56 w-56 animate-pulse rounded-2xl bg-slate-100" />
        )}

        <Link to="/upload" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700">
          Continue to PDF upload <ArrowRight className="h-4 w-4" />
        </Link>
        <p className="mt-3 text-xs text-slate-400">PDF upload · print options · checkout</p>
      </section>
    </main>
  );
}
