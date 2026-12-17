import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export function AdminPricingPage() {
  const [bwPerSideBdt, setBwPerSideBdt] = useState(2);
  const [colorPerSideBdt, setColorPerSideBdt] = useState(10);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<{ shop: { pricing: { bwPerSideBdt: number; colorPerSideBdt: number } } }>(
      '/api/admin/shop',
      {},
      true
    ).then((res) => {
      if (res.shop?.pricing) {
        setBwPerSideBdt(res.shop.pricing.bwPerSideBdt);
        setColorPerSideBdt(res.shop.pricing.colorPerSideBdt);
      }
    });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    await apiFetch(
      '/api/admin/shop/pricing',
      {
        method: 'PATCH',
        body: JSON.stringify({ bwPerSideBdt, colorPerSideBdt }),
      },
      true
    );
    setSaved(true);
  }

  return (
    <div className="max-w-lg space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Pricing Settings</h1>
        <p className="text-sm text-slate-500">
          Rates are calculated per printed side on the server.
        </p>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Pricing updated successfully.
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label className="block text-sm font-medium text-slate-700">
            Black & White (BDT per printed side)
          </label>
          <input
            type="number"
            step="0.5"
            min="0.5"
            value={bwPerSideBdt}
            onChange={(e) => setBwPerSideBdt(Number(e.target.value))}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">
            Color (BDT per printed side)
          </label>
          <input
            type="number"
            step="0.5"
            min="1"
            value={colorPerSideBdt}
            onChange={(e) => setColorPerSideBdt(Number(e.target.value))}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Save Pricing
        </button>
      </form>
    </div>
  );
}
