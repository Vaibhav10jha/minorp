import React, { useEffect, useState, useCallback } from 'react';
import { Plus, FileDown, Truck, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatDate } from '../utils/format';
import { generateDeliveryChallanPDF } from '../utils/pdf';
import { Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';
import { useSettings } from '../context/SettingsContext';

export function DeliveriesPage() {
  const { settings } = useSettings();
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [form, setForm] = useState({
    customerId: '',
    saleId: '',
    deliveryAddress: '',
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    notes: '',
  });
  const [items, setItems] = useState<{ productId: string; orderedQty: number; deliveredQty: number }[]>([]);
  const [saving, setSaving] = useState(false);

  const [partialModal, setPartialModal] = useState<any>(null);
  const [deliverNowMap, setDeliverNowMap] = useState<Record<string, number>>({});
  const [partialStatus, setPartialStatus] = useState('Partially Delivered');
  const [partialNotes, setPartialNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/deliveries', { params: { search: debounced, status: statusFilter } });
      setDeliveries(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!createOpen) return;
    Promise.all([
      api.get('/customers', { params: { limit: 100 } }),
      api.get('/products', { params: { limit: 200 } }),
      api.get('/sales', { params: { limit: 50 } }),
    ])
      .then(([c, p, s]) => {
        setCustomers(c.data.data);
        setProducts(p.data.data);
        setSales(s.data.data);
      })
      .catch(() => {});
  }, [createOpen]);

  const handleSelectInvoice = (saleId: string) => {
    const sale = sales.find((s) => s._id === saleId);
    if (!sale) {
      setForm({ ...form, saleId: '' });
      return;
    }
    const cust = customers.find((c) => c._id === sale.customerId);
    setForm({
      ...form,
      saleId,
      customerId: sale.customerId,
      deliveryAddress: cust?.address || sale.siteName || '',
    });
    setItems(
      sale.items.map((i: any) => ({
        productId: i.productId,
        orderedQty: i.quantity,
        deliveredQty: 0,
      }))
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerId || items.length === 0) {
      toast.error('Select a customer and at least one item');
      return;
    }
    setSaving(true);
    try {
      await api.post('/deliveries', { ...form, items });
      toast.success('Delivery challan created');
      setCreateOpen(false);
      setItems([]);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openPartial = (d: any) => {
    setPartialModal(d);
    const map: Record<string, number> = {};
    for (const i of d.items) {
      map[i.productId] = i.pendingQty;
    }
    setDeliverNowMap(map);
    setPartialStatus(d.status);
    setPartialNotes('');
  };

  const handleRecordPartial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialModal) return;
    try {
      await api.patch(`/deliveries/${partialModal._id}`, {
        status: partialStatus,
        notes: partialNotes,
        deliveries: Object.entries(deliverNowMap).map(([productId, deliverNowQty]) => ({
          productId,
          deliverNowQty: Number(deliverNowQty || 0),
        })),
      });
      toast.success('Delivery quantities & status updated');
      setPartialModal(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Challan #, Customer, Vehicle..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            {['Pending', 'Preparing', 'Dispatched', 'Partially Delivered', 'Delivered', 'Cancelled'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          New Delivery Challan
        </button>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading deliveries...</div>
        ) : deliveries.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            No delivery orders found.
          </div>
        ) : (
          deliveries.map((d) => (
            <div key={d._id} className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-blue-700">{d.challanNumber}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-sm font-semibold text-slate-900">{d.customerName}</span>
                    {d.invoiceNumber && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-xs text-slate-500">Inv: {d.invoiceNumber}</span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Address: {d.deliveryAddress}
                    {d.vehicleNumber ? ` · Vehicle: ${d.vehicleNumber}` : ''}
                    {d.driverName ? ` · Driver: ${d.driverName}` : ''}
                    {d.dispatchDate ? ` · Dispatch: ${formatDate(d.dispatchDate)}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <StatusText status={d.status} />
                  <button
                    type="button"
                    onClick={() => generateDeliveryChallanPDF(d, settings)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Challan PDF
                  </button>
                  {d.status !== 'Delivered' && d.status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => openPartial(d)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Update Delivery
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-100">
                      <th className="py-1.5 pr-4">Material</th>
                      <th className="py-1.5 px-4 text-right">Ordered</th>
                      <th className="py-1.5 px-4 text-right">Delivered</th>
                      <th className="py-1.5 pl-4 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {d.items.map((item: any, idx: number) => (
                      <tr key={idx}>
                        <td className="py-2 pr-4 font-medium text-slate-800">{item.productName}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums">
                          {item.orderedQty} {item.unit}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                          {item.deliveredQty} {item.unit}
                        </td>
                        <td className="py-2 pl-4 text-right font-mono tabular-nums text-amber-700 font-semibold">
                          {item.pendingQty} {item.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Delivery Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Delivery Order & Challan"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Link to Invoice (Optional)</label>
              <select
                value={form.saleId}
                onChange={(e) => handleSelectInvoice(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Manual Delivery Order</option>
                {sales.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.invoiceNumber} — {s.customerName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer *</label>
              <select
                required
                value={form.customerId}
                onChange={(e) => {
                  const cust = customers.find((c) => c._id === e.target.value);
                  setForm({ ...form, customerId: e.target.value, deliveryAddress: cust?.address || form.deliveryAddress });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select Customer...</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.customerId})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Address *</label>
              <input
                type="text"
                required
                value={form.deliveryAddress}
                onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vehicle Number</label>
              <input
                type="text"
                value={form.vehicleNumber}
                onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                placeholder="MH-12-PQ-4490"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Driver Name</label>
              <input
                type="text"
                value={form.driverName}
                onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">Delivery Items</span>
              <button
                type="button"
                onClick={() => {
                  if (products[0]) {
                    setItems((prev) => [...prev, { productId: products[0]._id, orderedQty: 100, deliveredQty: 0 }]);
                  }
                }}
                className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded-md"
              >
                + Add Item
              </button>
            </div>
            <div className="space-y-2">
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={it.productId}
                    onChange={(e) =>
                      setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, productId: e.target.value } : r)))
                    }
                    className="col-span-6 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Ordered"
                    value={it.orderedQty}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, orderedQty: Number(e.target.value) } : r))
                      )
                    }
                    className="col-span-3 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Delivered now"
                    value={it.deliveredQty}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, deliveredQty: Number(e.target.value) } : r))
                      )
                    }
                    className="col-span-3 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg"
            >
              {saving ? 'Creating...' : 'Create Challan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Partial Delivery Modal */}
      <Modal
        open={Boolean(partialModal)}
        onClose={() => setPartialModal(null)}
        title={`Record Delivery Trip: ${partialModal?.challanNumber || ''}`}
        subtitle="Enter quantities delivered in this trip. Pending balances update automatically."
      >
        {partialModal && (
          <form onSubmit={handleRecordPartial} className="space-y-4">
            <div className="space-y-2.5">
              {partialModal.items.map((item: any) => (
                <div key={item.productId} className="flex items-center justify-between gap-4 p-3 border border-slate-200 rounded-xl text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{item.productName}</div>
                    <div className="text-slate-500">
                      Ordered: {item.orderedQty} · Already Delivered: {item.deliveredQty} · Pending: {item.pendingQty} {item.unit}
                    </div>
                  </div>
                  <div className="w-28">
                    <label className="block text-[10px] text-slate-500 mb-0.5">Deliver Now</label>
                    <input
                      type="number"
                      min="0"
                      max={item.pendingQty}
                      step="0.01"
                      value={deliverNowMap[item.productId] ?? 0}
                      onChange={(e) =>
                        setDeliverNowMap({ ...deliverNowMap, [item.productId]: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={partialStatus}
                  onChange={(e) => setPartialStatus(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {['Preparing', 'Dispatched', 'Partially Delivered', 'Delivered', 'Cancelled'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Trip Notes</label>
                <input
                  type="text"
                  value={partialNotes}
                  onChange={(e) => setPartialNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setPartialModal(null)} className="px-4 py-2 text-xs text-slate-600">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
                Save Delivery Update
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
