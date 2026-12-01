import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, FileDown, Eye, RotateCcw, Printer, Share2, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR, formatDate, paiseToRupees } from '../utils/format';
import { generateInvoicePDF } from '../utils/pdf';
import { Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

interface LineDraft {
  productId: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxPercent: number;
  labourChargeOverride: number | null;
}

interface SelectedLabourDraft {
  labourerId: string;
  name: string;
  labourerCode: string;
  wageAmount: string;
  customEdited: boolean;
}

export function SalesPage() {
  const { hasRole } = useAuth();
  const { settings } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Builder state
  const [builderOpen, setBuilderOpen] = useState(searchParams.get('new') === '1');
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [labourers, setLabourers] = useState<any[]>([]);

  const [customerId, setCustomerId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paidAmount, setPaidAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [upiReference, setUpiReference] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [selectedLabourers, setSelectedLabourers] = useState<SelectedLabourDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Quick add customer inline
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({ name: '', phone: '', address: '' });

  // Preview modal
  const [previewSale, setPreviewSale] = useState<any>(null);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/sales', {
        params: { search: debounced, status: statusFilter, fromDate, toDate, limit: 50 },
      });
      setSales(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced, statusFilter, fromDate, toDate]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const loadBuilderLookups = useCallback(async () => {
    try {
      const [custRes, prodRes, labRes] = await Promise.all([
        api.get('/customers', { params: { limit: 100 } }),
        api.get('/products', { params: { limit: 200 } }),
        api.get('/labour/labourers', { params: { activeOnly: true } }),
      ]);
      setCustomers(custRes.data.data);
      setProducts(prodRes.data.data);
      setLabourers(labRes.data.data?.labourers || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (builderOpen) {
      loadBuilderLookups();
    }
  }, [builderOpen, loadBuilderLookups]);

  useEffect(() => {
    if (!customerId) {
      setSites([]);
      setSiteId('');
      return;
    }
    api
      .get('/sites', { params: { customerId } })
      .then((res) => setSites(res.data.data || []))
      .catch(() => setSites([]));
  }, [customerId]);

  const addLine = () => {
    const first = products[0];
    if (!first) return;
    setLines((prev) => [
      ...prev,
      {
        productId: first._id,
        quantity: 1,
        unitPrice: paiseToRupees(first.sellingPricePaise),
        discountPercent: 0,
        taxPercent: first.taxPercent ?? 18,
        labourChargeOverride: null,
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (patch.productId && patch.productId !== l.productId) {
          const prod = products.find((p) => p._id === patch.productId);
          if (prod) {
            return {
              ...l,
              productId: prod._id,
              unitPrice: paiseToRupees(prod.sellingPricePaise),
              taxPercent: prod.taxPercent ?? 18,
              labourChargeOverride: null,
            };
          }
        }
        return { ...l, ...patch };
      })
    );
  };

  const computeLinePreview = (l: LineDraft) => {
    const prod = products.find((p) => p._id === l.productId);
    const gross = l.quantity * l.unitPrice;
    const disc = (gross * (l.discountPercent || 0)) / 100;
    const taxable = Math.max(0, gross - disc);
    const tax = (taxable * (l.taxPercent || 0)) / 100;
    const autoLabour = l.quantity * paiseToRupees(prod?.labourRatePaise || 0);
    const labour = l.labourChargeOverride !== null ? l.labourChargeOverride : autoLabour;
    return { gross, disc, tax, labour, total: taxable + tax + labour, unit: prod?.unit || '', autoLabour };
  };

  const totals = lines.reduce(
    (acc, l) => {
      const c = computeLinePreview(l);
      acc.subtotal += c.gross;
      acc.discount += c.disc;
      acc.tax += c.tax;
      acc.labour += c.labour;
      acc.grand += c.total;
      return acc;
    },
    { subtotal: 0, discount: 0, tax: 0, labour: 0, grand: 0 }
  );

  const paidNum = Number(paidAmount === '' ? (paymentMethod === 'Credit' ? 0 : totals.grand) : paidAmount);
  const remainingNum = Math.max(0, totals.grand - paidNum);

  const toggleLabourerSelection = (lab: any) => {
    setSelectedLabourers((prev) => {
      const exists = prev.some((x) => x.labourerId === lab._id);
      const nextList = exists
        ? prev.filter((x) => x.labourerId !== lab._id)
        : [
            ...prev,
            {
              labourerId: lab._id,
              name: lab.name,
              labourerCode: lab.labourerId,
              wageAmount: '0',
              customEdited: false,
            },
          ];

      if (nextList.length === 0) return [];
      const hasCustom = nextList.some((x) => x.customEdited);
      if (hasCustom) return nextList;

      const split = totals.labour / nextList.length;
      return nextList.map((item) => ({
        ...item,
        wageAmount: split.toFixed(2),
      }));
    });
  };

  const applyEqualSplitToSelected = () => {
    setSelectedLabourers((prev) => {
      if (prev.length === 0) return prev;
      const split = totals.labour / prev.length;
      return prev.map((item) => ({
        ...item,
        wageAmount: split.toFixed(2),
        customEdited: false,
      }));
    });
  };

  // Keep auto-split wages synced when material quantities change and user hasn't manually edited wages
  useEffect(() => {
    setSelectedLabourers((prev) => {
      if (prev.length === 0 || prev.some((x) => x.customEdited)) return prev;
      const split = (totals.labour / prev.length).toFixed(2);
      if (prev.every((x) => x.wageAmount === split)) return prev;
      return prev.map((x) => ({ ...x, wageAmount: split }));
    });
  }, [totals.labour]);

  const totalAssignedWorkerWages = selectedLabourers.reduce(
    (sum, l) => sum + (Number(l.wageAmount) || 0),
    0
  );

  const handleQuickAddCustomer = async () => {
    if (!quickCust.name || !quickCust.phone) {
      toast.error('Customer name and phone are required');
      return;
    }
    try {
      const res = await api.post('/customers', quickCust);
      const created = res.data.data;
      setCustomers((prev) => [created, ...prev]);
      setCustomerId(created._id);
      setQuickCustOpen(false);
      setQuickCust({ name: '', phone: '', address: '' });
      toast.success(`Added ${created.name} (${created.customerId})`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      toast.error('Select a customer first');
      return;
    }
    if (lines.length === 0) {
      toast.error('Add at least one product to the invoice');
      return;
    }
    if (remainingNum > 0 && !dueDate) {
      toast.error('Please set a Payment Due Date for credit/partially paid invoices');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/sales', {
        customerId,
        siteId,
        paymentMethod,
        paidAmount: paidNum,
        dueDate: dueDate || undefined,
        upiReference,
        notes,
        labourAssignments: selectedLabourers.map((l) => ({
          labourerId: l.labourerId,
          wageAmount: Number(l.wageAmount || 0),
        })),
        items: lines,
      });
      const createdSale = res.data.data;
      toast.success(`Invoice ${createdSale.invoiceNumber} saved!`);
      setBuilderOpen(false);
      setSearchParams({});
      setLines([]);
      setSelectedLabourers([]);
      setPaidAmount('');
      setNotes('');
      setPreviewSale(createdSale);
      loadSales();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnSale = async (sale: any) => {
    try {
      await api.post(`/sales/${sale._id}/return`, { reason: 'Customer sales return' });
      toast.success(`Sales return processed for ${sale.invoiceNumber}. Stock restored.`);
      loadSales();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleShare = (sale: any) => {
    const text = `${settings?.shopName || 'MaterialX'} Invoice ${sale.invoiceNumber}\nCustomer: ${sale.customerName}\nTotal: ${formatINR(sale.grandTotalPaise)}\nPaid: ${formatINR(sale.paidAmountPaise)}\nBalance Due: ${formatINR(sale.remainingAmountPaise)}`;
    navigator.clipboard.writeText(text);
    toast.success('Invoice summary copied to clipboard for sharing');
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or customer..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Overdue">Overdue</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
            aria-label="From date"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
            aria-label="To date"
          />
        </div>

        {hasRole('owner', 'manager', 'billing_staff') && (
          <button
            type="button"
            onClick={() => {
              setBuilderOpen(true);
              if (lines.length === 0 && products.length > 0) addLine();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Create Invoice
          </button>
        )}
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer & Site</th>
                <th className="py-3 px-4 text-right">Labour</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No invoices found.
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-700 whitespace-nowrap">
                      {s.invoiceNumber}
                      {s.status === 'returned' && <div className="text-[10px] text-rose-600">RETURNED</div>}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      <div>{formatDate(s.invoiceDate)}</div>
                      {s.dueDate && <div className="text-[11px] text-slate-400">Due {formatDate(s.dueDate)}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.customerName}</div>
                      <div className="text-slate-500">
                        {s.customerCode}
                        {s.siteName ? ` · ${s.siteName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      <div>{formatINR(s.labourTotalPaise)}</div>
                      {s.labourAssignments?.length > 0 && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[140px] ml-auto">
                          {s.labourAssignments.map((l: any) => l.labourerName.split(' ')[0]).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(s.grandTotalPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(s.paidAmountPaise)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-rose-700">
                      {formatINR(s.remainingAmountPaise)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={s.status === 'returned' ? 'Returned' : s.paymentStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewSale(s)}
                          title="Preview Invoice"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => generateInvoicePDF(s, settings)}
                          title="Download PDF"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShare(s)}
                          title="Share Summary"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        {s.status === 'completed' && hasRole('owner', 'manager') && (
                          <button
                            type="button"
                            onClick={() => handleReturnSale(s)}
                            title="Process Sales Return"
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      <Modal
        open={builderOpen}
        onClose={() => {
          setBuilderOpen(false);
          setSearchParams({});
        }}
        title="Create GST Sales Invoice"
        subtitle="Automatic stock deduction, product-wise loading labour, and Udhaar ledger tracking"
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">Customer *</label>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen((v) => !v)}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  {quickCustOpen ? 'Close quick add' : '+ New Customer'}
                </button>
              </div>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Construction Site (Optional)</label>
              <select
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">General / Counter Pickup</option>
                {sites.map((st) => (
                  <option key={st._id} value={st._id}>
                    {st.siteName} ({st.siteId})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {quickCustOpen && (
            <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={quickCust.name}
                  onChange={(e) => setQuickCust({ ...quickCust, name: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Phone *</label>
                <input
                  type="text"
                  value={quickCust.phone}
                  onChange={(e) => setQuickCust({ ...quickCust, phone: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={quickCust.address}
                  onChange={(e) => setQuickCust({ ...quickCust, address: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
              <button
                type="button"
                onClick={handleQuickAddCustomer}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md"
              >
                Save Customer
              </button>
            </div>
          )}

          {/* Product Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-800">Invoice Materials & Loading Labour</h3>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Material
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Product</th>
                    <th className="py-2 px-2 w-20">Qty</th>
                    <th className="py-2 px-2 w-24">Price (₹)</th>
                    <th className="py-2 px-2 w-16">Disc %</th>
                    <th className="py-2 px-2 w-16">GST %</th>
                    <th className="py-2 px-2 w-24">Labour (₹)</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-slate-400">
                        Click "Add Material" to add items.
                      </td>
                    </tr>
                  ) : (
                    lines.map((l, idx) => {
                      const calc = computeLinePreview(l);
                      const canOverride = hasRole('owner', 'manager');
                      return (
                        <tr key={idx}>
                          <td className="py-2 px-3 min-w-[200px]">
                            <select
                              value={l.productId}
                              onChange={(e) => updateLine(idx, { productId: e.target.value })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white"
                            >
                              {products.map((p) => (
                                <option key={p._id} value={p._id}>
                                  {p.name} ({p.currentStock} {p.unit})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={l.quantity}
                              onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={!canOverride}
                              value={l.unitPrice}
                              onChange={(e) => updateLine(idx, { unitPrice: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md disabled:bg-slate-50"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={l.discountPercent}
                              onChange={(e) => updateLine(idx, { discountPercent: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={l.taxPercent}
                              onChange={(e) => updateLine(idx, { taxPercent: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={!canOverride}
                              value={l.labourChargeOverride !== null ? l.labourChargeOverride : calc.autoLabour}
                              onChange={(e) =>
                                updateLine(idx, {
                                  labourChargeOverride: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1.5 font-mono border border-slate-200 rounded-md disabled:bg-slate-50"
                            />
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                            ₹{calc.total.toFixed(2)}
                          </td>
                          <td className="py-2 px-2">
                            <button
                              type="button"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Shifting / Loading Labour Worker Assignment */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-800">
                    Shifting & Loading Labourers Who Worked on This Order
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Select worker(s) who shifted the goods to track their work log and wages owed by the owner.
                  </p>
                </div>
              </div>
              {selectedLabourers.length > 0 && (
                <button
                  type="button"
                  onClick={applyEqualSplitToSelected}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Auto-split ₹{totals.labour.toFixed(2)} equally
                </button>
              )}
            </div>

            {labourers.length === 0 ? (
              <div className="text-xs text-slate-400">
                No active labourers registered yet. Add workers under Labour Management.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {labourers.map((lab) => {
                  const isChecked = selectedLabourers.some((s) => s.labourerId === lab._id);
                  return (
                    <label
                      key={lab._id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors text-xs ${
                        isChecked
                          ? 'bg-blue-50/80 border-blue-400 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleLabourerSelection(lab)}
                        className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{lab.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{lab.role}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {selectedLabourers.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedLabourers.map((sel) => (
                    <div
                      key={sel.labourerId}
                      className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium text-slate-800">{sel.name}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                          {sel.labourerCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Wage ₹</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={sel.wageAmount}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedLabourers((prev) =>
                              prev.map((x) =>
                                x.labourerId === sel.labourerId
                                  ? { ...x, wageAmount: val, customEdited: true }
                                  : x
                              )
                            );
                          }}
                          className="w-24 px-2 py-1 text-right font-mono border border-slate-200 rounded-md"
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 px-1">
                  <span>Billed to Customer: ₹{totals.labour.toFixed(2)}</span>
                  <span className="font-medium text-slate-700">
                    Total Payable to Selected Labourers: ₹{totalAssignedWorkerWages.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Payment & Totals Split */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentMethod(val);
                      if (val === 'Credit') setPaidAmount('0');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {(settings?.paymentMethods || ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Credit']).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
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
                    placeholder={paymentMethod === 'Credit' ? '0.00' : totals.grand.toFixed(2)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {remainingNum > 0 && (
                <div>
                  <label className="block text-xs font-medium text-rose-700 mb-1">
                    Udhaar Payment Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-rose-300 rounded-lg"
                  />
                </div>
              )}

              {paymentMethod === 'UPI' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">UPI Reference / UTR</label>
                  <input
                    type="text"
                    value={upiReference}
                    onChange={(e) => setUpiReference(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Materials Subtotal</span>
                <span className="font-mono tabular-nums">₹{totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono tabular-nums">- ₹{totals.discount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST / Tax</span>
                <span className="font-mono tabular-nums">₹{totals.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-blue-700 font-medium">
                <span>Loading & Labour Charges</span>
                <span className="font-mono tabular-nums">₹{totals.labour.toFixed(2)}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">₹{totals.grand.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Paid Now</span>
                <span className="font-mono tabular-nums">₹{paidNum.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-rose-700 font-semibold">
                <span>Remaining Balance (Udhaar)</span>
                <span className="font-mono tabular-nums">₹{remainingNum.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setBuilderOpen(false);
                setSearchParams({});
              }}
              className="px-4 py-2 text-xs text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {submitting ? 'Generating Invoice...' : 'Save & Generate Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invoice Preview Modal */}
      <Modal
        open={Boolean(previewSale)}
        onClose={() => setPreviewSale(null)}
        title={`Invoice ${previewSale?.invoiceNumber || ''}`}
        subtitle={`${previewSale?.customerName || ''} · ${formatDate(previewSale?.invoiceDate)}`}
        maxWidthClass="max-w-3xl"
      >
        {previewSale && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <StatusText status={previewSale.paymentStatus} />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => generateInvoicePDF(previewSale, settings)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Material</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Tax</th>
                    <th className="py-2 px-3 text-right">Labour</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewSale.items.map((item: any, idx: number) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-medium text-slate-900">{item.productName}</td>
                      <td className="py-2 px-3 text-right font-mono">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{formatINR(item.unitPricePaise)}</td>
                      <td className="py-2 px-3 text-right font-mono">{formatINR(item.taxPaise)}</td>
                      <td className="py-2 px-3 text-right font-mono text-blue-700">
                        {formatINR(item.labourChargePaise)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">
                        {formatINR(item.lineTotalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-64 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal:</span>
                  <span className="font-mono">{formatINR(previewSale.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Taxes:</span>
                  <span className="font-mono">{formatINR(previewSale.taxTotalPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Labour Charges:</span>
                  <span className="font-mono text-blue-700">{formatINR(previewSale.labourTotalPaise)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-slate-200">
                  <span>Grand Total:</span>
                  <span className="font-mono">{formatINR(previewSale.grandTotalPaise)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Paid:</span>
                  <span className="font-mono">{formatINR(previewSale.paidAmountPaise)}</span>
                </div>
                <div className="flex justify-between text-rose-700 font-semibold">
                  <span>Balance Due:</span>
                  <span className="font-mono">{formatINR(previewSale.remainingAmountPaise)}</span>
                </div>
              </div>
            </div>

            {previewSale.labourAssignments?.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
                <div className="font-semibold text-slate-800 mb-2">
                  Shifting & Loading Labourers Assigned
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {previewSale.labourAssignments.map((la: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-1.5"
                    >
                      <span className="text-slate-700">
                        {la.labourerName}{' '}
                        <span className="font-mono text-[11px] text-slate-400">({la.labourerCode})</span>
                      </span>
                      <span className="font-mono font-semibold text-blue-700">
                        {formatINR(la.wagePaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
