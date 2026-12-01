import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR, paiseToRupees } from '../utils/format';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';

const STANDARD_UNITS = [
  'Bags',
  'Pieces',
  'Kilograms',
  'Quintals',
  'Metric tons',
  'Cubic feet',
  'Cubic meters',
  'Running feet',
  'Litres',
];

export function ProductsPage() {
  const { hasRole } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [customUnitMode, setCustomUnitMode] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'Cement',
    description: '',
    unit: 'Bags',
    purchasePrice: '',
    sellingPrice: '',
    taxPercent: '18',
    currentStock: '0',
    minStockThreshold: '20',
    labourRate: '0',
    supplierId: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('/products', { params: { search: debounced, category: selectedCategory, limit: 100 } }),
        api.get('/products/categories'),
      ]);
      setProducts(prodRes.data.data);
      setCategories(catRes.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced, selectedCategory]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (hasRole('owner', 'manager', 'accountant')) {
      api
        .get('/suppliers', { params: { limit: 100 } })
        .then((res) => setSuppliers(res.data.data || []))
        .catch(() => {});
    }
  }, [hasRole]);

  const openCreate = () => {
    setEditing(null);
    setCustomUnitMode(false);
    setForm({
      name: '',
      category: categories[0]?.name || 'Cement',
      description: '',
      unit: 'Bags',
      purchasePrice: '',
      sellingPrice: '',
      taxPercent: '18',
      currentStock: '0',
      minStockThreshold: '20',
      labourRate: '5',
      supplierId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: any) => {
    setEditing(p);
    setCustomUnitMode(!STANDARD_UNITS.includes(p.unit));
    setForm({
      name: p.name,
      category: p.category,
      description: p.description || '',
      unit: p.unit,
      purchasePrice: String(paiseToRupees(p.purchasePricePaise)),
      sellingPrice: String(paiseToRupees(p.sellingPricePaise)),
      taxPercent: String(p.taxPercent ?? 18),
      currentStock: String(p.currentStock),
      minStockThreshold: String(p.minStockThreshold),
      labourRate: String(paiseToRupees(p.labourRatePaise)),
      supplierId: p.supplierId || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        category: form.category,
        description: form.description,
        unit: form.unit,
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        taxPercent: Number(form.taxPercent || 0),
        currentStock: editing ? undefined : Number(form.currentStock || 0),
        minStockThreshold: Number(form.minStockThreshold || 0),
        labourRate: Number(form.labourRate || 0),
        supplierId: form.supplierId,
      };
      if (editing) {
        await api.put(`/products/${editing._id}`, payload);
        toast.success('Product updated');
      } else {
        await api.post('/products', payload);
        toast.success('Product added to catalog');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: any) => {
    try {
      const res = await api.delete(`/products/${p._id}`);
      toast.success(res.data.message);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Product ID or Name..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {hasRole('owner', 'manager') && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Product ID</th>
                <th className="py-3 px-4">Product Name & Category</th>
                <th className="py-3 px-4">Unit</th>
                <th className="py-3 px-4 text-right">Purchase Price</th>
                <th className="py-3 px-4 text-right">Selling Price</th>
                <th className="py-3 px-4 text-right">GST</th>
                <th className="py-3 px-4 text-right">Labour Rate</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-slate-400">
                    Loading products...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-slate-400">
                    No products found.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const isLow = p.currentStock <= p.minStockThreshold;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">
                        {p.productId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {p.category}
                          {p.supplierName ? ` · ${p.supplierName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{p.unit}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                        {formatINR(p.purchasePricePaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {formatINR(p.sellingPricePaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                        {p.taxPercent}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-blue-700">
                        {formatINR(p.labourRatePaise)}/{p.unit}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold ${
                          isLow ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {p.currentStock} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {hasRole('owner', 'manager') && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(p)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Product (${editing.productId})` : 'Add Building Material Product'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. UltraTech PPC Cement 50kg"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
              <input
                type="text"
                required
                list="mx-categories"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
              <datalist id="mx-categories">
                {categories.map((c) => (
                  <option key={c._id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">Unit of Measurement *</label>
                <button
                  type="button"
                  onClick={() => setCustomUnitMode((v) => !v)}
                  className="text-[11px] text-blue-600 hover:underline"
                >
                  {customUnitMode ? 'Use standard unit' : 'Custom unit'}
                </button>
              </div>
              {customUnitMode ? (
                <input
                  type="text"
                  required
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="e.g. Bundle, Roll, Sq ft"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              ) : (
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {STANDARD_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Price (₹) *</label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GST Rate (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={form.taxPercent}
                onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fixed Labour Rate per {form.unit} (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.labourRate}
                onChange={(e) => setForm({ ...form, labourRate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            {!editing && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Opening Stock</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.currentStock}
                  onChange={(e) => setForm({ ...form, currentStock: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Min Stock Threshold</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.minStockThreshold}
                onChange={(e) => setForm({ ...form, minStockThreshold: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Primary Supplier</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">None / Multiple Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.supplierId})
                  </option>
                ))}
              </select>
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
              {saving ? 'Saving...' : editing ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
