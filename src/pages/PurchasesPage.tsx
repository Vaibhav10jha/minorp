import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR, formatDate, paiseToRupees } from '../utils/format';
import { Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';

export function PurchasesPage() {
  const { hasRole } = useAuth();
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [paidAmount, setPaidAmount] = useState('');
  const [items, setItems] = useState<
    { productId: string; quantity: number; purchasePrice: number; taxPercent: number }[]
  >([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/purchases', { params: { search: debounced } });
      setPurchases(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (modalOpen) {
      Promise.all([api.get('/suppliers'), api.get('/products', { params: { limit: 200 } })])
        .then(([sRes, pRes]) => {
          setSuppliers(sRes.data.data);
          setProducts(pRes.data.data);
        })
        .catch(() => {});
    }
  }, [modalOpen]);

  const addItem = () => {
    const p = products[0];
    if (!p) return;
    setItems((prev) => [
      ...prev,
      {
        productId: p._id,
        quantity: 10,
        purchasePrice: paiseToRupees(p.purchasePricePaise),
        taxPercent: p.taxPercent ?? 18,
      },
    ]);
  };

  const grandTotal = items.reduce((sum, i) => {
    const base = i.quantity * i.purchasePrice;
    return sum + base + (base * i.taxPercent) / 100;
  }, 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || items.length === 0) {
      toast.error('Select a supplier and add at least one item');
      return;
    }
    setSaving(true);
    try {
      await api.post('/purchases', {
        supplierId,
        supplierInvoiceNumber,
        paymentMethod,
        paidAmount: paidAmount === '' ? grandTotal : Number(paidAmount),
        items,
      });
      toast.success('Purchase recorded & inventory stock increased');
      setModalOpen(false);
      setItems([]);
      setPaidAmount('');
      setSupplierInvoiceNumber('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReturn = async (pur: any) => {
    try {
      await api.post(`/purchases/${pur._id}/return`);
      toast.success(`Purchase return processed for ${pur.purchaseId}`);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Purchase ID or Supplier..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>
        {hasRole('owner', 'manager') && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Record Purchase
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Purchase ID</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Payable</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Loading purchases...
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No purchase records found.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-700">{p.purchaseId}</td>
                    <td className="py-3 px-4 text-slate-600">{formatDate(p.purchaseDate)}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{p.supplierName}</div>
                      {p.supplierInvoiceNumber && (
                        <div className="text-slate-500 font-mono">Bill: {p.supplierInvoiceNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatINR(p.grandTotalPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(p.paidAmountPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                      {formatINR(p.remainingAmountPaise)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={p.status === 'returned' ? 'Returned' : p.paymentStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {p.status === 'completed' && hasRole('owner', 'manager') && (
                        <button
                          type="button"
                          onClick={() => handleReturn(p)}
                          title="Return Purchase"
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Stock Purchase"
        subtitle="Automatically increases inventory quantities and updates supplier ledger"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier *</label>
              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select Supplier...</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.supplierId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Bill / Invoice #</label>
              <input
                type="text"
                value={supplierInvoiceNumber}
                onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">Purchased Materials</span>
              <button
                type="button"
                onClick={addItem}
                className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded-md"
              >
                + Add Item
              </button>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Product</th>
                    <th className="py-2 px-2 w-24">Qty</th>
                    <th className="py-2 px-2 w-28">Buy Price (₹)</th>
                    <th className="py-2 px-2 w-20">GST %</th>
                    <th className="py-2 px-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3">
                        <select
                          value={it.productId}
                          onChange={(e) => {
                            const prod = products.find((p) => p._id === e.target.value);
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      productId: e.target.value,
                                      purchasePrice: prod ? paiseToRupees(prod.purchasePricePaise) : row.purchasePrice,
                                      taxPercent: prod?.taxPercent ?? row.taxPercent,
                                    }
                                  : row
                              )
                            );
                          }}
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white"
                        >
                          {products.map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name} ({p.unit})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={it.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) } : row))
                            )
                          }
                          className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={it.purchasePrice}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, purchasePrice: Number(e.target.value) } : row
                              )
                            )
                          }
                          className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={it.taxPercent}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, taxPercent: Number(e.target.value) } : row))
                            )
                          }
                          className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Credit">Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Paid Amount (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder={grandTotal.toFixed(2)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-right">
              <div className="text-[11px] text-slate-500">Grand Total (incl. GST)</div>
              <div className="font-mono tabular-nums text-sm font-bold text-slate-900">
                ₹{grandTotal.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {saving ? 'Saving...' : 'Save Purchase & Add Stock'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
