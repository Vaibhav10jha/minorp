import { useEffect, useState, useCallback } from 'react';
import { FileDown, Download } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { formatINR, downloadCSV, paiseToRupees } from '../utils/format';
import { generateFinancialReportPDF } from '../utils/pdf';
import { useSettings } from '../context/SettingsContext';

export function ReportsPage() {
  const { settings } = useSettings();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'financial' | 'sales' | 'purchases' | 'labour'>('financial');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/comprehensive', { params: { fromDate, toDate } });
      setReport(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCSV = () => {
    if (!report) return;
    if (tab === 'sales') {
      downloadCSV(
        'MaterialX_Sales_By_Product.csv',
        ['Product Code', 'Product Name', 'Qty Sold', 'Revenue (INR)', 'Labour Billed (INR)'],
        report.salesByProduct.map((p: any) => [
          p.productCode,
          p.productName,
          p.qty,
          paiseToRupees(p.revenuePaise),
          paiseToRupees(p.labourPaise),
        ])
      );
    } else if (tab === 'purchases') {
      downloadCSV(
        'MaterialX_Purchases_By_Supplier.csv',
        ['Supplier ID', 'Supplier Name', 'Orders', 'Total Purchased (INR)', 'Payable (INR)'],
        report.purchasesBySupplier.map((s: any) => [
          s.supplierId,
          s.name,
          s.purchaseCount,
          paiseToRupees(s.totalPaise),
          paiseToRupees(s.payablePaise),
        ])
      );
    } else {
      const f = report.financial;
      downloadCSV(
        'MaterialX_Financial_Summary.csv',
        ['Metric', 'Amount (INR)'],
        [
          ['Total Billed Revenue', paiseToRupees(f.totalRevenuePaise)],
          ['Cash Collected on Sales', paiseToRupees(f.totalCollectedOnSalesPaise)],
          ['Credit Receivable (Uncollected)', paiseToRupees(f.creditReceivableFromSalesPaise)],
          ['COGS', paiseToRupees(f.cogsPaise)],
          ['Gross Profit', paiseToRupees(f.grossProfitPaise)],
          ['Operating Expenses', paiseToRupees(f.totalOperatingExpensesPaise)],
          ['Net Profit', paiseToRupees(f.netProfitPaise)],
          ['Customer Outstanding Udhaar', paiseToRupees(f.customerOutstandingPaise)],
          ['Supplier Payable', paiseToRupees(f.supplierOutstandingPaise)],
          ['Stock Valuation', paiseToRupees(f.stockValuationPaise)],
        ]
      );
    }
    toast.success('CSV exported');
  };

  if (loading || !report) {
    return <div className="p-8 text-center text-sm text-slate-500">Generating reports...</div>;
  }

  const f = report.financial;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'financial', label: 'Financial P&L' },
            { id: 'sales', label: 'Sales Reports' },
            { id: 'purchases', label: 'Purchase & Suppliers' },
            { id: 'labour', label: 'Labour & Deliveries' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
          />
          <button
            type="button"
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => generateFinancialReportPDF(report, settings)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF Report
          </button>
        </div>
      </div>

      {tab === 'financial' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#EFF6FF] border border-blue-200 rounded-xl p-4">
              <div className="text-xs text-blue-800">Total Billed Revenue</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold">{formatINR(f.totalRevenuePaise)}</div>
              <div className="text-[11px] text-slate-600 mt-1">
                Collected: {formatINR(f.totalCollectedOnSalesPaise)} · Credit: {formatINR(f.creditReceivableFromSalesPaise)}
              </div>
            </div>
            <div className="bg-[#ECFDF5] border border-emerald-200 rounded-xl p-4">
              <div className="text-xs text-emerald-800">Gross Profit (Rev − COGS)</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold">{formatINR(f.grossProfitPaise)}</div>
              <div className="text-[11px] text-slate-600 mt-1">COGS: {formatINR(f.cogsPaise)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Operating Expenses</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold text-rose-700">
                {formatINR(f.totalOperatingExpensesPaise)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Net Profit</div>
              <div
                className={`mt-1 font-mono tabular-nums text-lg font-bold ${
                  f.netProfitPaise >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatINR(f.netProfitPaise)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Balance Sheet & Receivables</h3>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-600">Customer Outstanding Udhaar (Receivable)</span>
                  <span className="font-mono tabular-nums font-semibold text-rose-700">
                    {formatINR(f.customerOutstandingPaise)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-600">Supplier Outstanding Payable</span>
                  <span className="font-mono tabular-nums font-semibold text-amber-700">
                    {formatINR(f.supplierOutstandingPaise)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-600">Inventory Stock Valuation (Cost)</span>
                  <span className="font-mono tabular-nums font-semibold text-blue-700">
                    {formatINR(f.stockValuationPaise)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Payment Methods Breakdown</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {report.paymentMethods.map((pm: any) => (
                  <div key={pm.method} className="py-2.5 flex justify-between">
                    <span className="text-slate-700">
                      {pm.method} ({pm.count} txns)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(pm.totalPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'sales' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
              Product-Wise Sales
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.salesByProduct.map((p: any) => (
                  <tr key={p.productCode}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{p.productName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.qty}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatINR(p.revenuePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
              Customer-Wise Sales & Udhaar
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4 text-right">Invoices</th>
                  <th className="py-2.5 px-4 text-right">Billed</th>
                  <th className="py-2.5 px-4 text-right">Udhaar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.salesByCustomer.map((c: any) => (
                  <tr key={c.customerId}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{c.name}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{c.invoiceCount}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(c.totalPaise)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                      {formatINR(c.outstandingPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
            Supplier-Wise Purchases & Payables
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-4">Supplier ID</th>
                <th className="py-2.5 px-4">Supplier</th>
                <th className="py-2.5 px-4 text-right">Orders</th>
                <th className="py-2.5 px-4 text-right">Total Purchased</th>
                <th className="py-2.5 px-4 text-right">Payable Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.purchasesBySupplier.map((s: any) => (
                <tr key={s.supplierId}>
                  <td className="py-2.5 px-4 font-mono text-blue-700">{s.supplierId}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{s.name}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{s.purchaseCount}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(s.totalPaise)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                    {formatINR(s.payablePaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'labour' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900">Labour Costing & Worker Payout Summary</h3>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Labour Collected on Invoices</span>
              <span className="font-mono font-semibold">{formatINR(report.labour.labourCollectedFromCustomersPaise)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Shifting Wages Earned by Workers</span>
              <span className="font-mono font-semibold text-blue-700">
                {formatINR(report.labour.totalWorkerWagesEarnedPaise || 0)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Actual Worker Wages Paid (Expenses)</span>
              <span className="font-mono font-semibold text-emerald-700">
                {formatINR(report.labour.actualLabourExpensesPaidPaise)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Pending Payable by Owner to Labourers</span>
              <span className="font-mono font-bold text-rose-700">
                {formatINR(report.labour.labourPayableToWorkersPaise || 0)}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="font-semibold text-slate-900">Net Labour Margin</span>
              <span className="font-mono font-bold text-emerald-700">{formatINR(report.labour.netLabourMarginPaise)}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900">Delivery Operations Summary</h3>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Delivery Orders</span>
              <span className="font-mono font-semibold">{report.deliveryStats.total}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Delivered</span>
              <span className="font-mono font-semibold text-emerald-700">{report.deliveryStats.delivered}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Partially Delivered</span>
              <span className="font-mono font-semibold text-amber-700">{report.deliveryStats.partial}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-600">Pending / Dispatched</span>
              <span className="font-mono font-semibold text-blue-700">{report.deliveryStats.pending}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
