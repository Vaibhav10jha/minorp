import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR, formatDate, paiseToRupees } from '../utils/format';
import { Modal } from '../components/Modal';

export function PaymentsPage() {
  const [searchParams] = useSearchParams();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const [partyFilter, setPartyFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(Boolean(searchParams.get('customerId') || searchParams.get('saleId')));
  const [partyType, setPartyType] = useState<'customer' | 'supplier'>('customer');
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [partyId, setPartyId] = useState(searchParams.get('customerId') || '');
  const [pendingDocs, setPendingDocs] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get('saleId') || '');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [upiReference, setUpiReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/payments', {
        params: { search: debounced, partyType: partyFilter === 'all' ? undefined : partyFilter },
      });
      setPayments(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced, partyFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!modalOpen) return;
    api.get('/customers', { params: { limit: 100 } }).then((r) => setCustomers(r.data.data)).catch(() => {});
    api.get('/suppliers', { params: { limit: 100 } }).then((r) => setSuppliers(r.data.data)).catch(() => {});
  }, [modalOpen]);

  useEffect(() => {
    if (!partyId) {
      setPendingDocs([]);
      return;
    }
    if (partyType === 'customer') {
      api
        .get(`/customers/${partyId}`)
        .then((res) => {
          const unpaid = (res.data.data.sales || []).filter((s: any) => s.remainingAmountPaise > 0);
          setPendingDocs(unpaid);
          if (selectedDocId) {
            const found = unpaid.find((s: any) => s._id === selectedDocId);
            if (found) setAmount(String(paiseToRupees(found.remainingAmountPaise)));
          }
        })
        .catch(() => setPendingDocs([]));
    } else {
      api
        .get(`/suppliers/${partyId}`)
        .then((res) => {
          const unpaid = (res.data.data.purchases || []).filter((p: any) => p.remainingAmountPaise > 0);
          setPendingDocs(unpaid);
        })
        .catch(() => setPendingDocs([]));
    }
  }, [partyId, partyType, selectedDocId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyId || !amount || Number(amount) <= 0) {
      toast.error('Select a party and valid payment amount');
      return;
    }
    setSaving(true);
    try {
      const idempotencyKey = `pay_${partyType}_${partyId}_${selectedDocId || 'acct'}_${Math.round(Number(amount) * 100)}_${Math.floor(Date.now() / 5000)}`;
      await api.post('/payments', {
        partyType,
        partyId,
        saleId: partyType === 'customer' ? selectedDocId : undefined,
        purchaseId: partyType === 'supplier' ? selectedDocId : undefined,
        amount: Number(amount),
        paymentMethod,
        upiReference,
        notes,
        idempotencyKey,
      });
      toast.success('Payment recorded and balance updated');
      setModalOpen(false);
      setAmount('');
      setUpiReference('');
      setNotes('');
      setSelectedDocId('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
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
              placeholder="Search TXN ID, Customer, Invoice, UTR..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'customer', 'supplier'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPartyFilter(t)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  partyFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">TXN ID</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Party</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Invoice / Bill</th>
                <th className="py-3 px-4">Method & Ref</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Loading payments...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No payments recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-700">{p.transactionId}</td>
                    <td className="py-3 px-4 text-slate-600">{formatDate(p.paymentDate)}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{p.partyName}</div>
                      <div className="text-slate-500 font-mono">{p.partyCode}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{p.partyType}</td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {p.invoiceNumber || p.purchaseCode || 'On Account'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {p.paymentMethod}
                      {p.upiReference ? <div className="text-[11px] font-mono text-slate-500">{p.upiReference}</div> : null}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(p.amountPaise)}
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
        title="Record Payment"
        subtitle="Automatically updates invoice/purchase remaining balance and ledger"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['customer', 'supplier'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setPartyType(t);
                  setPartyId('');
                  setSelectedDocId('');
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md capitalize ${
                  partyType === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t === 'customer' ? 'Customer Receipt (Udhaar)' : 'Supplier Payout'}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {partyType === 'customer' ? 'Select Customer *' : 'Select Supplier *'}
            </label>
            <select
              required
              value={partyId}
              onChange={(e) => {
                setPartyId(e.target.value);
                setSelectedDocId('');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">Choose...</option>
              {(partyType === 'customer' ? customers : suppliers).map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} (Bal: {formatINR(p.currentBalancePaise)})
                </option>
              ))}
            </select>
          </div>

          {pendingDocs.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Apply Against Unpaid {partyType === 'customer' ? 'Invoice' : 'Purchase'} (Optional)
              </label>
              <select
                value={selectedDocId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDocId(id);
                  const found = pendingDocs.find((d) => d._id === id);
                  if (found) setAmount(String(paiseToRupees(found.remainingAmountPaise)));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">On-Account General Payment</option>
                {pendingDocs.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.invoiceNumber || d.purchaseId} — Pending: {formatINR(d.remainingAmountPaise)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Method *</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>

          {paymentMethod === 'UPI' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UPI Transaction Reference / UTR</label>
              <input
                type="text"
                value={upiReference}
                onChange={(e) => setUpiReference(e.target.value)}
                placeholder="e.g. UTR432109887112"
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

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {saving ? 'Recording...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
