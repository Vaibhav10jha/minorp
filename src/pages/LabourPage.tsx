import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  Wallet,
  ClipboardList,
  Edit2,
  Hammer,
  CheckCircle2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR, formatDate, paiseToRupees } from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { Modal } from '../components/Modal';

type TabKey = 'labourers' | 'work_logs' | 'payouts' | 'rates';

export function LabourPage() {
  const { hasRole } = useAuth();
  const { settings } = useSettings();

  const [tab, setTab] = useState<TabKey>('labourers');
  const [loading, setLoading] = useState(true);

  // Core data
  const [labourers, setLabourers] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalLabourers: 0,
    activeCount: 0,
    totalJobsCount: 0,
    totalEarnedPaise: 0,
    totalPaidPaise: 0,
    totalPendingPayablePaise: 0,
  });
  const [workLogs, setWorkLogs] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [filterLabourerId, setFilterLabourerId] = useState('all');

  // Product rate editor state
  const [editingRates, setEditingRates] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Add / Edit Labourer modal
  const [labourModalOpen, setLabourModalOpen] = useState(false);
  const [editingLabourer, setEditingLabourer] = useState<any>(null);
  const [labForm, setLabForm] = useState({
    name: '',
    phone: '',
    role: 'Loader / Hamal',
    dailyWage: '550',
    notes: '',
    isActive: true,
  });
  const [savingLabour, setSavingLabour] = useState(false);

  // Pay Labourer modal
  const [payModalWorker, setPayModalWorker] = useState<any>(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentMethod: 'Cash',
    upiReference: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: '',
    recordAsShopExpense: true,
  });
  const [submittingPay, setSubmittingPay] = useState(false);

  // Log Manual Work modal
  const [manualWorkOpen, setManualWorkOpen] = useState(false);
  const [manualWorkForm, setManualWorkForm] = useState({
    labourerId: '',
    amount: '',
    description: '',
    itemsSummary: '',
    workDate: new Date().toISOString().slice(0, 10),
  });
  const [submittingManualWork, setSubmittingManualWork] = useState(false);

  // Worker Ledger Detail modal
  const [ledgerWorker, setLedgerWorker] = useState<any>(null);
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [labRes, logsRes, prodRes, repRes] = await Promise.all([
        api.get('/labour/labourers', { params: { search: debouncedSearch } }),
        api.get('/labour/work-logs', {
          params: {
            labourerId: filterLabourerId,
            entryType: tab === 'payouts' ? 'payout' : tab === 'work_logs' ? 'work_earned' : 'all',
            search: debouncedSearch,
            limit: 100,
          },
        }),
        api.get('/products', { params: { limit: 200 } }),
        api.get('/reports/comprehensive'),
      ]);

      setLabourers(labRes.data.data?.labourers || []);
      if (labRes.data.data?.summary) setSummary(labRes.data.data.summary);
      setWorkLogs(logsRes.data.data || []);

      const prods = prodRes.data.data || [];
      setProducts(prods);
      setReport(repRes.data.data);

      const map: Record<string, string> = {};
      for (const p of prods) {
        map[p._id] = String(paiseToRupees(p.labourRatePaise));
      }
      setEditingRates(map);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, filterLabourerId, tab]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateLabourer = () => {
    setEditingLabourer(null);
    setLabForm({
      name: '',
      phone: '',
      role: 'Loader / Hamal',
      dailyWage: '550',
      notes: '',
      isActive: true,
    });
    setLabourModalOpen(true);
  };

  const openEditLabourer = (lab: any) => {
    setEditingLabourer(lab);
    setLabForm({
      name: lab.name || '',
      phone: lab.phone || '',
      role: lab.role || 'Loader / Hamal',
      dailyWage: String(paiseToRupees(lab.dailyWagePaise || 0)),
      notes: lab.notes || '',
      isActive: Boolean(lab.isActive),
    });
    setLabourModalOpen(true);
  };

  const handleSaveLabourer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLabour(true);
    try {
      const payload = {
        name: labForm.name,
        phone: labForm.phone,
        role: labForm.role,
        dailyWage: Number(labForm.dailyWage || 0),
        notes: labForm.notes,
        isActive: labForm.isActive,
      };
      if (editingLabourer) {
        await api.put(`/labour/labourers/${editingLabourer._id}`, payload);
        toast.success('Labourer updated');
      } else {
        await api.post('/labour/labourers', payload);
        toast.success('New labourer added');
      }
      setLabourModalOpen(false);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingLabour(false);
    }
  };

  const openPayModal = (lab: any) => {
    setPayModalWorker(lab);
    setPayForm({
      amount: lab.pendingPayablePaise > 0 ? paiseToRupees(lab.pendingPayablePaise).toFixed(2) : '',
      paymentMethod: 'Cash',
      upiReference: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      notes: '',
      recordAsShopExpense: true,
    });
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalWorker) return;
    setSubmittingPay(true);
    try {
      await api.post('/labour/payouts', {
        labourerId: payModalWorker._id,
        amount: Number(payForm.amount),
        paymentMethod: payForm.paymentMethod,
        upiReference: payForm.upiReference,
        paymentDate: payForm.paymentDate,
        notes: payForm.notes,
        recordAsShopExpense: payForm.recordAsShopExpense,
      });
      toast.success(`Wage payment recorded for ${payModalWorker.name}`);
      setPayModalWorker(null);
      loadAll();
      if (ledgerWorker && ledgerWorker._id === payModalWorker._id) {
        openWorkerLedger(payModalWorker);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleRecordManualWork = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingManualWork(true);
    try {
      await api.post('/labour/work-logs', {
        labourerId: manualWorkForm.labourerId,
        amount: Number(manualWorkForm.amount),
        description: manualWorkForm.description,
        itemsSummary: manualWorkForm.itemsSummary,
        workDate: manualWorkForm.workDate,
      });
      toast.success('Shifting/yard work recorded');
      setManualWorkOpen(false);
      setManualWorkForm({
        labourerId: '',
        amount: '',
        description: '',
        itemsSummary: '',
        workDate: new Date().toISOString().slice(0, 10),
      });
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmittingManualWork(false);
    }
  };

  const openWorkerLedger = async (lab: any) => {
    setLedgerWorker(lab);
    setLedgerLoading(true);
    try {
      const res = await api.get(`/labour/labourers/${lab._id}/ledger`);
      setLedgerWorker(res.data.data.labourer);
      setLedgerEntries(res.data.data.entries || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLedgerLoading(false);
    }
  };

  const saveRate = async (productId: string) => {
    setSavingId(productId);
    try {
      await api.put(`/products/${productId}`, {
        labourRate: Number(editingRates[productId] || 0),
      });
      toast.success('Product labour rate updated');
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  const labourSummary = report?.labour || {
    labourCollectedFromCustomersPaise: 0,
    actualLabourExpensesPaidPaise: 0,
    netLabourMarginPaise: 0,
    productWiseLabour: [],
  };

  const payAmountNum = Number(payForm.amount || 0);
  const workerPendingRupees = payModalWorker ? paiseToRupees(payModalWorker.pendingPayablePaise) : 0;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FDF2F8] border border-rose-200 rounded-xl p-4">
          <div className="text-xs font-medium text-rose-800">Owner Owes Labourers (Pending)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary.totalPendingPayablePaise)}
          </div>
          <div className="mt-1 text-[11px] text-rose-700">
            Across {summary.activeCount} active worker(s)
          </div>
        </div>

        <div className="bg-[#EFF6FF] border border-blue-200 rounded-xl p-4">
          <div className="text-xs font-medium text-blue-800">Total Shifting Work Earned</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary.totalEarnedPaise)}
          </div>
          <div className="mt-1 text-[11px] text-blue-700">
            {summary.totalJobsCount} total shifting jobs logged
          </div>
        </div>

        <div className="bg-[#ECFDF5] border border-emerald-200 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-800">Total Paid to Labourers</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(summary.totalPaidPaise)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">
            Synced with shop Labour Expenses
          </div>
        </div>

        <div className="bg-[#FEF7E6] border border-amber-200 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-800">Invoice Labour Billed vs Wages</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900">
            {formatINR(labourSummary.labourCollectedFromCustomersPaise)}
          </div>
          <div className="mt-1 text-[11px] text-amber-800">
            Net margin: {formatINR(labourSummary.netLabourMarginPaise)}
          </div>
        </div>
      </div>

      {/* Navigation Tabs + Actions Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'labourers' as TabKey, label: 'Labourers & Owner Payouts' },
            { id: 'work_logs' as TabKey, label: 'All Shifting Work Log' },
            { id: 'payouts' as TabKey, label: 'Payout History' },
            { id: 'rates' as TabKey, label: 'Product Loading Rates' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                tab === item.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== 'rates' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search labourer, invoice..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg w-48 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          {(tab === 'work_logs' || tab === 'payouts') && (
            <select
              value={filterLabourerId}
              onChange={(e) => setFilterLabourerId(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All Labourers</option>
              {labourers.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name} ({l.labourerId})
                </option>
              ))}
            </select>
          )}

          {hasRole('owner', 'manager') && (
            <>
              <button
                type="button"
                onClick={() => {
                  setManualWorkForm((prev) => ({
                    ...prev,
                    labourerId: labourers[0]?._id || '',
                  }));
                  setManualWorkOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Hammer className="w-3.5 h-3.5" />
                Log Yard Work
              </button>
              <button
                type="button"
                onClick={openCreateLabourer}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Labourer
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: Labourers & Pending Owner Payouts */}
      {tab === 'labourers' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Shop Labourers & Wage Balances</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Each shifting job selected during billing adds to that worker's earned total. Pay workers and inspect full job history anytime.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Labourer Name</th>
                  <th className="py-3 px-4">Specialty / Role</th>
                  <th className="py-3 px-4 text-right">Jobs Worked</th>
                  <th className="py-3 px-4 text-right">Total Earned</th>
                  <th className="py-3 px-4 text-right">Paid by Owner</th>
                  <th className="py-3 px-4 text-right">Pending Payable</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Loading labourers...
                    </td>
                  </tr>
                ) : labourers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      No labourers found. Click "Add Labourer" to register your loading/shifting workers.
                    </td>
                  </tr>
                ) : (
                  labourers.map((lab) => {
                    const pending = lab.pendingPayablePaise || 0;
                    return (
                      <tr key={lab._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-blue-700 whitespace-nowrap">
                          {lab.labourerId}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{lab.name}</div>
                          <div className="text-[11px] text-slate-500">{lab.phone || 'No phone'}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{lab.role}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                          {lab.totalJobsCount || 0}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {formatINR(lab.totalEarnedPaise || 0)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                          {formatINR(lab.totalPaidPaise || 0)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                          {pending > 0 ? (
                            <span className="text-rose-700">{formatINR(pending)}</span>
                          ) : pending < 0 ? (
                            <span className="text-amber-700">Advance {formatINR(Math.abs(pending))}</span>
                          ) : (
                            <span className="text-emerald-700 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Settled
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {lab.isActive ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <UserCheck className="w-3.5 h-3.5" /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <UserX className="w-3.5 h-3.5" /> Inactive
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {hasRole('owner', 'accountant') && (
                              <button
                                type="button"
                                onClick={() => openPayModal(lab)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                Pay
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openWorkerLedger(lab)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                            >
                              <ClipboardList className="w-3.5 h-3.5" />
                              Work Log
                            </button>
                            {hasRole('owner', 'manager') && (
                              <button
                                type="button"
                                onClick={() => openEditLabourer(lab)}
                                title="Edit Labourer"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: All Shifting Work Log */}
      {tab === 'work_logs' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">All Shifting & Loading Work Logs</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete record of every invoice and yard task worked by each labourer.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Log ID</th>
                  <th className="py-3 px-4">Labourer</th>
                  <th className="py-3 px-4">Invoice / Task</th>
                  <th className="py-3 px-4">Materials Shifted</th>
                  <th className="py-3 px-4 text-right">Wage Earned</th>
                  <th className="py-3 px-4 text-right">Worker Bal. After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No shifting work logs found for this filter.
                    </td>
                  </tr>
                ) : (
                  workLogs.map((log) => (
                    <tr key={log._id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatDate(log.entryDate)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {log.entryId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{log.labourerName}</div>
                        <div className="text-[11px] font-mono text-slate-400">{log.labourerCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-blue-700">
                          {log.invoiceNumber || 'Manual Yard Task'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {log.customerName
                            ? `${log.customerName}${log.siteName ? ` · ${log.siteName}` : ''}`
                            : log.description}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                        {log.itemsSummary || log.description}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-700">
                        {formatINR(log.earnedPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(log.balanceAfterPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Payout History */}
      {tab === 'payouts' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Owner Wage Payout History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              All salary, daily hamali, and advance payouts given by the owner to workers.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Payout ID</th>
                  <th className="py-3 px-4">Labourer</th>
                  <th className="py-3 px-4">Method & Ref</th>
                  <th className="py-3 px-4">Expense Ref</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Paid Amount</th>
                  <th className="py-3 px-4 text-right">Pending After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      No payouts recorded yet.
                    </td>
                  </tr>
                ) : (
                  workLogs.map((pay) => (
                    <tr key={pay._id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatDate(pay.entryDate)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                        {pay.entryId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{pay.labourerName}</div>
                        <div className="text-[11px] font-mono text-slate-400">{pay.labourerCode}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div>{pay.paymentMethod || 'Cash'}</div>
                        {pay.upiReference && (
                          <div className="text-[11px] font-mono text-slate-400">{pay.upiReference}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {pay.expenseId || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{pay.description}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {formatINR(pay.paidPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(pay.balanceAfterPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Product-Wise Loading Labour Rates */}
      {tab === 'rates' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Product-Wise Loading Labour Rates</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically calculated during billing as Quantity × Fixed Labour Rate per Unit.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Product ID</th>
                  <th className="py-3 px-4">Material Name</th>
                  <th className="py-3 px-4">Unit</th>
                  <th className="py-3 px-4 text-right">Current Rate (₹ / unit)</th>
                  <th className="py-3 px-4 text-right">Billed Labour Revenue</th>
                  {hasRole('owner', 'manager') && <th className="py-3 px-4 text-right">Update Rate</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const billed = labourSummary.productWiseLabour.find(
                    (x: any) => x.productCode === p.productId
                  );
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono font-semibold text-blue-700">{p.productId}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                      <td className="py-3 px-4 text-slate-600">{p.unit}</td>
                      <td className="py-3 px-4 text-right">
                        {hasRole('owner', 'manager') ? (
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={editingRates[p._id] ?? ''}
                            onChange={(e) =>
                              setEditingRates({ ...editingRates, [p._id]: e.target.value })
                            }
                            className="w-24 px-2.5 py-1 text-right font-mono border border-slate-200 rounded-md"
                          />
                        ) : (
                          <span className="font-mono tabular-nums">{formatINR(p.labourRatePaise)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {formatINR(billed?.labourPaise || 0)}
                      </td>
                      {hasRole('owner', 'manager') && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={savingId === p._id}
                            onClick={() => saveRate(p._id)}
                            className="px-3 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50"
                          >
                            {savingId === p._id ? 'Saving...' : 'Save'}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Labourer */}
      <Modal
        open={labourModalOpen}
        onClose={() => setLabourModalOpen(false)}
        title={editingLabourer ? `Edit Labourer (${editingLabourer.labourerId})` : 'Add New Labourer'}
        subtitle="Register shop loaders / hamals so they can be assigned during billing."
      >
        <form onSubmit={handleSaveLabourer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                required
                type="text"
                value={labForm.name}
                onChange={(e) => setLabForm({ ...labForm, name: e.target.value })}
                placeholder="e.g., Raju Yadav"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={labForm.phone}
                onChange={(e) => setLabForm({ ...labForm, phone: e.target.value })}
                placeholder="+91 98..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Role / Specialty</label>
              <input
                type="text"
                value={labForm.role}
                onChange={(e) => setLabForm({ ...labForm, role: e.target.value })}
                placeholder="e.g., Cement & Bricks Loader"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reference Daily Wage (₹)
              </label>
              <input
                type="number"
                min="0"
                step="10"
                value={labForm.dailyWage}
                onChange={(e) => setLabForm({ ...labForm, dailyWage: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={labForm.notes}
              onChange={(e) => setLabForm({ ...labForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {editingLabourer && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={labForm.isActive}
                onChange={(e) => setLabForm({ ...labForm, isActive: e.target.checked })}
                className="rounded border-slate-300 text-blue-600"
              />
              Active (available for selection during billing)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setLabourModalOpen(false)}
              className="px-4 py-2 text-xs text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingLabour}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {savingLabour ? 'Saving...' : editingLabourer ? 'Update Labourer' : 'Add Labourer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Pay Labourer */}
      <Modal
        open={Boolean(payModalWorker)}
        onClose={() => setPayModalWorker(null)}
        title={`Pay Labourer: ${payModalWorker?.name || ''}`}
        subtitle={`${payModalWorker?.labourerId || ''} · Pending Payable: ${formatINR(
          payModalWorker?.pendingPayablePaise || 0
        )}`}
      >
        {payModalWorker && (
          <form onSubmit={handleRecordPayout} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Total Earned</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {formatINR(payModalWorker.totalEarnedPaise)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Paid So Far</div>
                <div className="font-mono font-semibold text-emerald-700 mt-0.5">
                  {formatINR(payModalWorker.totalPaidPaise)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Owner Owes</div>
                <div className="font-mono font-bold text-rose-700 mt-0.5">
                  {formatINR(payModalWorker.pendingPayablePaise)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Pay Amount (₹) *</label>
                  {workerPendingRupees > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayForm({ ...payForm, amount: workerPendingRupees.toFixed(2) })}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      Pay Full ₹{workerPendingRupees.toFixed(2)}
                    </button>
                  )}
                </div>
                <input
                  required
                  type="number"
                  min="1"
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {(settings?.paymentMethods || ['Cash', 'UPI', 'Bank Transfer', 'Cheque'])
                    .filter((m) => m !== 'Credit')
                    .map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              {payForm.paymentMethod === 'UPI' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">UPI / UTR Reference</label>
                  <input
                    type="text"
                    value={payForm.upiReference}
                    onChange={(e) => setPayForm({ ...payForm, upiReference: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                placeholder="e.g., Weekly settlement / advance paid"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={payForm.recordAsShopExpense}
                onChange={(e) => setPayForm({ ...payForm, recordAsShopExpense: e.target.checked })}
                className="rounded border-slate-300 text-blue-600"
              />
              Also record in Shop Expenses (Category: Labour) for Profit & Loss reports
            </label>

            {payAmountNum > workerPendingRupees && workerPendingRupees >= 0 && (
              <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Note: This payment exceeds current pending balance by ₹
                {(payAmountNum - workerPendingRupees).toFixed(2)} and will be tracked as an advance.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPayModalWorker(null)}
                className="px-4 py-2 text-xs text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPay}
                className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
              >
                {submittingPay ? 'Recording Payment...' : 'Confirm & Pay Labourer'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Log Manual Shifting / Yard Work */}
      <Modal
        open={manualWorkOpen}
        onClose={() => setManualWorkOpen(false)}
        title="Log Manual Shifting / Yard Work"
        subtitle="Record loading/unloading work outside customer billing (e.g. supplier truck unloading, yard stacking)."
      >
        <form onSubmit={handleRecordManualWork} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Select Labourer *</label>
              <select
                required
                value={manualWorkForm.labourerId}
                onChange={(e) => setManualWorkForm({ ...manualWorkForm, labourerId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Choose labourer...</option>
                {labourers.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name} ({l.labourerId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Wage Earned (₹) *</label>
              <input
                required
                type="number"
                min="1"
                step="1"
                value={manualWorkForm.amount}
                onChange={(e) => setManualWorkForm({ ...manualWorkForm, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Description *</label>
              <input
                required
                type="text"
                value={manualWorkForm.description}
                onChange={(e) => setManualWorkForm({ ...manualWorkForm, description: e.target.value })}
                placeholder="e.g., Unloaded supplier cement truck"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Work Date</label>
              <input
                type="date"
                value={manualWorkForm.workDate}
                onChange={(e) => setManualWorkForm({ ...manualWorkForm, workDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Materials Handled</label>
            <input
              type="text"
              value={manualWorkForm.itemsSummary}
              onChange={(e) => setManualWorkForm({ ...manualWorkForm, itemsSummary: e.target.value })}
              placeholder="e.g., 300 Bags UltraTech Cement"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setManualWorkOpen(false)}
              className="px-4 py-2 text-xs text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingManualWork}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              {submittingManualWork ? 'Saving...' : 'Record Work'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Individual Labourer Work & Payout Ledger */}
      <Modal
        open={Boolean(ledgerWorker)}
        onClose={() => setLedgerWorker(null)}
        title={`Work & Payment Ledger: ${ledgerWorker?.name || ''}`}
        subtitle={`${ledgerWorker?.labourerId || ''} · ${ledgerWorker?.role || ''}`}
        maxWidthClass="max-w-4xl"
      >
        {ledgerWorker && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="text-slate-500">Jobs Worked</div>
                <div className="font-mono font-bold text-base text-slate-900 mt-0.5">
                  {ledgerWorker.totalJobsCount}
                </div>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                <div className="text-blue-700">Total Earned</div>
                <div className="font-mono font-bold text-base text-slate-900 mt-0.5">
                  {formatINR(ledgerWorker.totalEarnedPaise)}
                </div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                <div className="text-emerald-700">Paid by Owner</div>
                <div className="font-mono font-bold text-base text-slate-900 mt-0.5">
                  {formatINR(ledgerWorker.totalPaidPaise)}
                </div>
              </div>
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                <div className="text-rose-700">Pending Payable</div>
                <div className="font-mono font-bold text-base text-rose-700 mt-0.5">
                  {formatINR(ledgerWorker.pendingPayablePaise)}
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Ref</th>
                    <th className="py-2.5 px-3">Work / Payment Details</th>
                    <th className="py-2.5 px-3 text-right">Earned (+)</th>
                    <th className="py-2.5 px-3 text-right">Paid (-)</th>
                    <th className="py-2.5 px-3 text-right">Balance Owed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerLoading ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Loading ledger...
                      </td>
                    </tr>
                  ) : ledgerEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No work or payment entries yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerEntries.map((ent) => (
                      <tr key={ent._id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {formatDate(ent.entryDate)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {ent.invoiceNumber || ent.entryId}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">{ent.description}</div>
                          {ent.itemsSummary && (
                            <div className="text-[11px] text-slate-500">{ent.itemsSummary}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-blue-700">
                          {ent.earnedPaise > 0 ? formatINR(ent.earnedPaise) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                          {ent.paidPaise > 0 ? formatINR(ent.paidPaise) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                          {formatINR(ent.balanceAfterPaise)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {hasRole('owner', 'accountant') && ledgerWorker.pendingPayablePaise > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => openPayModal(ledgerWorker)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  Pay Pending Balance ({formatINR(ledgerWorker.pendingPayablePaise)})
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
