import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileDown, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { formatINR, formatDate } from '../utils/format';
import { generateLedgerPDF } from '../utils/pdf';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';

export function LedgerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const { hasRole } = useAuth();

  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState(searchParams.get('customerId') || '');
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [adjOpen, setAdjOpen] = useState(false);
  const [adjType, setAdjType] = useState<'debit' | 'credit'>('credit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDesc, setAdjDesc] = useState('');

  useEffect(() => {
    api
      .get('/customers', { params: { limit: 100 } })
      .then((res) => {
        const list = res.data.data || [];
        setCustomers(list);
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0]._id);
        }
      })
      .catch(() => {});
  }, [selectedId]);

  const loadLedger = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    try {
      const res = await api.get(`/ledgers/customer/${selectedId}`);
      setLedgerData(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const handleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/ledgers/customer/adjustment', {
        customerId: selectedId,
        type: adjType,
        amount: Number(adjAmount),
        description: adjDesc,
      });
      toast.success('Ledger adjustment recorded');
      setAdjOpen(false);
      setAdjAmount('');
      setAdjDesc('');
      loadLedger();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">Customer Account:</label>
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setSearchParams({ customerId: e.target.value });
            }}
            className="flex-1 max-w-md px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            {customers.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} ({c.customerId}) — Bal: {formatINR(c.currentBalancePaise)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {hasRole('owner', 'accountant') && selectedId && (
            <button
              type="button"
              onClick={() => setAdjOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Adjustment
            </button>
          )}
          {ledgerData && (
            <button
              type="button"
              onClick={() => generateLedgerPDF(ledgerData, settings)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download Ledger PDF
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading ledger...</div>
      ) : ledgerData ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Opening Balance</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
                {formatINR(ledgerData.summary.openingBalancePaise)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total Debit (Billed)</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold text-rose-700">
                {formatINR(ledgerData.summary.totalDebitPaise)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total Credit (Paid)</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold text-emerald-700">
                {formatINR(ledgerData.summary.totalCreditPaise)}
              </div>
            </div>
            <div className="bg-[#FEF7E6] border border-amber-200 rounded-xl p-4">
              <div className="text-xs text-amber-800">Outstanding Balance (Debit − Credit)</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
                {formatINR(ledgerData.summary.outstandingBalancePaise)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Entry Type</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-right">Debit (+)</th>
                    <th className="py-3 px-4 text-right">Credit (−)</th>
                    <th className="py-3 px-4 text-right">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {ledgerData.entries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No ledger transactions for this customer yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerData.entries.map((e: any) => (
                      <tr key={e._id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDate(e.entryDate)}</td>
                        <td className="py-3 px-4 capitalize text-slate-700">{e.entryType.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 font-mono text-blue-700">{e.referenceId || '—'}</td>
                        <td className="py-3 px-4 text-slate-800">{e.description}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700">
                          {e.debitPaise > 0 ? formatINR(e.debitPaise) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                          {e.creditPaise > 0 ? formatINR(e.creditPaise) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatINR(e.balanceAfterPaise)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      <Modal open={adjOpen} onClose={() => setAdjOpen(false)} title="Manual Ledger Adjustment">
        <form onSubmit={handleAdjustment} className="space-y-4">
          <div className="flex gap-2">
            {(['credit', 'debit'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAdjType(t)}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg border ${
                  adjType === t ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'
                }`}
              >
                {t === 'credit' ? 'Credit (Reduce Udhaar)' : 'Debit (Increase Udhaar)'}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹) *</label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Description *</label>
            <input
              type="text"
              required
              value={adjDesc}
              onChange={(e) => setAdjDesc(e.target.value)}
              placeholder="e.g. Discount settlement / Round-off"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAdjOpen(false)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
              Save Adjustment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
