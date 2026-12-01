import React, { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { formatINR, formatDateTime } from '../utils/format';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { StatusText } from '../components/StatusText';

export function InventoryPage() {
  const { hasRole } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'stock' | 'low' | 'movements' | 'velocity'>('stock');
  const [adjustModal, setAdjustModal] = useState<any>(null);
  const [delta, setDelta] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .get('/inventory')
      .then((res) => setData(res.data.data))
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    setSaving(true);
    try {
      await api.post('/inventory/adjust', {
        productId: adjustModal._id,
        quantityDelta: Number(delta),
        notes,
      });
      toast.success('Inventory stock adjusted');
      setAdjustModal(null);
      setDelta('');
      setNotes('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading inventory analytics...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Valuation KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Products</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {data.valuation.totalProducts}
          </div>
        </div>
        <div className="bg-[#FDF2F8] border border-rose-200 rounded-xl p-4">
          <div className="text-xs text-rose-700">Low-Stock Alerts</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-rose-900">
            {data.valuation.lowStockCount}
          </div>
        </div>
        <div className="bg-[#EFF6FF] border border-blue-200 rounded-xl p-4">
          <div className="text-xs text-blue-700">Stock Valuation (Cost)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(data.valuation.totalCostValuationPaise)}
          </div>
        </div>
        <div className="bg-[#ECFDF5] border border-emerald-200 rounded-xl p-4">
          <div className="text-xs text-emerald-700">Potential Retail Value</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(data.valuation.totalRetailValuationPaise)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center gap-1 bg-slate-50/50">
          {[
            { id: 'stock', label: `All Stock (${data.products.length})` },
            { id: 'low', label: `Low-Stock (${data.lowStockProducts.length})` },
            { id: 'movements', label: `Stock Movements (${data.movements.length})` },
            { id: 'velocity', label: 'Fast & Slow Moving' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(tab === 'stock' || tab === 'low') && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Material</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4 text-right">Min Threshold</th>
                  <th className="py-3 px-4 text-right">Cost Value</th>
                  <th className="py-3 px-4">Status</th>
                  {hasRole('owner', 'manager') && <th className="py-3 px-4 text-right">Adjust</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(tab === 'stock' ? data.products : data.lowStockProducts).map((p: any) => {
                  const isLow = p.currentStock <= p.minStockThreshold;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono font-semibold text-blue-700">{p.productId}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-slate-500">{p.category}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {p.currentStock} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                        {p.minStockThreshold} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatINR(Math.round(Math.max(0, p.currentStock) * p.purchasePricePaise))}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={isLow ? 'Low Stock' : 'Nominal'} />
                      </td>
                      {hasRole('owner', 'manager') && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setAdjustModal(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            Adjust
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'movements' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4 text-right">Qty Change</th>
                  <th className="py-3 px-4 text-right">Stock After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.movements.map((m: any) => (
                  <tr key={m._id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-slate-900">{m.productName}</span>{' '}
                      <span className="font-mono text-slate-400">({m.productCode})</span>
                    </td>
                    <td className="py-2.5 px-4 capitalize text-slate-700">{m.movementType.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 px-4 font-mono text-blue-700">{m.referenceId || '—'}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                        m.quantityDelta > 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta} {m.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {m.newStock} {m.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'velocity' && (
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Fast-Moving Materials</h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {data.fastMoving.map((p: any) => (
                  <div key={p._id} className="p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-slate-500">{p.productId}</div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-emerald-700">
                      {p.totalSoldQty} {p.unit} sold
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Slow-Moving Materials</h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {data.slowMoving.map((p: any) => (
                  <div key={p._id} className="p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-slate-500">{p.productId}</div>
                    </div>
                    <div className="font-mono tabular-nums text-slate-600">
                      {p.totalSoldQty} {p.unit} sold
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(adjustModal)}
        onClose={() => setAdjustModal(null)}
        title={`Adjust Stock: ${adjustModal?.name || ''}`}
        subtitle={`Current Stock: ${adjustModal?.currentStock} ${adjustModal?.unit}`}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Quantity Delta (use negative for shrinkage/damage, positive to add)
            </label>
            <input
              type="number"
              required
              step="0.01"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              placeholder="e.g. -5 or +20"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Notes *</label>
            <input
              type="text"
              required
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Yard physical count reconciliation"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setAdjustModal(null)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {saving ? 'Updating...' : 'Apply Stock Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
