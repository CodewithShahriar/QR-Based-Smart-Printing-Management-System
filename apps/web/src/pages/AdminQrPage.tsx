import { useEffect, useState } from 'react';
import { Copy, Download, Printer } from 'lucide-react';
import { apiFetch } from '../lib/api';

export function AdminQrPage() {
  const [publicUrl, setPublicUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<{ publicUrl: string; qrDataUrl: string }>('/api/admin/qr', {}, true)
      .then((res) => {
        setPublicUrl(res.publicUrl);
        setQrDataUrl(res.qrDataUrl);
      })
      .catch(() => {});
  }, []);

  function copyUrl() {
    navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Shop Counter QR Code</h1>
        <p className="text-sm text-slate-500">
          Display this QR code at your counter so customers can scan and upload PDFs directly.
        </p>
      </div>

      <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt="Shop Print QR Code"
            className="h-64 w-64 rounded-xl border border-slate-100 p-2"
          />
        )}
        <p className="mt-4 font-mono text-xs text-slate-600">{publicUrl}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={copyUrl}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Copy className="h-4 w-4" />
            {copied ? 'Copied!' : 'Copy URL'}
          </button>
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download="smartprint-shop-qr.png"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" />
              Download PNG
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Print Poster
          </button>
        </div>
      </div>
    </div>
  );
}
