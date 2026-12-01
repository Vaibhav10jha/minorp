import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { ArrowRight, AlertTriangle, ClockAlert, Package, Truck, MessageSquareWarning } from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api';
import { formatINR, formatCompactINR, formatDate } from '../utils/format';
import { StatusText } from '../components/StatusText';
import { toast } from 'sonner';

const PIE_COLORS = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#6366F1'];

export function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    api
      .get('/reports/dashboard')
      .then((res) => {
        if (active) setData(res.data.data);
      })
      .catch((err) => {
        toast.error(getApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!data) return null;

  const { kpis, charts, alerts } = data;

  const seriesData =
    timeframe === 'daily'
      ? charts.dailySeries
      : timeframe === 'weekly'
      ? [
          {
            date: 'Week 1',
            sales: charts.dailySeries.slice(0, 7).reduce((s: number, x: any) => s + x.sales, 0),
            purchases: charts.dailySeries.slice(0, 7).reduce((s: number, x: any) => s + x.purchases, 0),
            expenses: charts.dailySeries.slice(0, 7).reduce((s: number, x: any) => s + x.expenses, 0),
          },
          {
            date: 'Week 2',
            sales: charts.dailySeries.slice(7).reduce((s: number, x: any) => s + x.sales, 0),
            purchases: charts.dailySeries.slice(7).reduce((s: number, x: any) => s + x.purchases, 0),
            expenses: charts.dailySeries.slice(7).reduce((s: number, x: any) => s + x.expenses, 0),
          },
        ]
      : [
          {
            date: 'Current Month',
            sales: kpis.totalRevenuePaise / 100,
            purchases: charts.dailySeries.reduce((s: number, x: any) => s + x.purchases, 0),
            expenses: kpis.totalExpensesPaise / 100,
          },
        ];

  const primaryCards = [
    { label: "Today's Sales", value: formatINR(kpis.todaysSalesPaise), tint: 'bg-[#EFF6FF] border-blue-200', route: '/sales' },
    { label: "Today's Purchases", value: formatINR(kpis.todaysPurchasesPaise), tint: 'bg-[#ECFDF5] border-emerald-200', route: '/purchases' },
    { label: 'Total Revenue', value: formatCompactINR(kpis.totalRevenuePaise), tint: 'bg-white border-slate-200', route: '/reports' },
    { label: 'Total Expenses', value: formatCompactINR(kpis.totalExpensesPaise), tint: 'bg-white border-slate-200', route: '/expenses' },
    { label: 'Gross Profit', value: formatCompactINR(kpis.grossProfitPaise), tint: 'bg-[#ECFDF5] border-emerald-200', route: '/reports' },
    { label: 'Net Profit', value: formatCompactINR(kpis.netProfitPaise), tint: 'bg-white border-slate-200', route: '/reports' },
    { label: 'Outstanding Udhaar', value: formatCompactINR(kpis.totalOutstandingUdhaarPaise), tint: 'bg-[#FEF7E6] border-amber-200', route: '/ledger' },
    { label: 'Overdue Payments', value: formatCompactINR(kpis.totalOverduePaise), tint: 'bg-[#FDF2F8] border-rose-200', route: '/overdue' },
  ];

  const secondaryStrip = [
    { label: 'Total Customers', value: kpis.totalCustomers, route: '/customers' },
    { label: 'Active Products', value: kpis.totalProducts, route: '/products' },
    { label: 'Stock Valuation', value: formatCompactINR(kpis.totalStockValuationPaise), route: '/inventory' },
    { label: 'Low-Stock Alerts', value: kpis.lowStockCount, route: '/inventory' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid (Primary Financials) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => navigate(card.route)}
            className={`text-left p-4 rounded-xl border transition-shadow hover:shadow-sm ${card.tint}`}
          >
            <div className="text-xs font-medium text-slate-600">{card.label}</div>
            <div className="mt-2 font-mono tabular-nums text-xl font-bold text-slate-900">
              {card.value}
            </div>
          </button>
        ))}
      </section>

      {/* Secondary Operational Strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl p-4">
        {secondaryStrip.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => navigate(item.route)}
            className="text-left px-2 py-1 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <div className="text-xs text-slate-500">{item.label}</div>
            <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
              {item.value}
            </div>
          </button>
        ))}
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Sales, Purchases & Expenses</h2>
              <p className="text-xs text-slate-500">Live MongoDB transaction trends (INR)</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['daily', 'weekly', 'monthly'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTimeframe(t)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    timeframe === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seriesData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(v: any) => `₹${Number(v).toLocaleString('en-IN')}`} />
                <Area type="monotone" dataKey="sales" name="Sales" stroke="#2563EB" fill="#DBEAFE" strokeWidth={2} />
                <Area type="monotone" dataKey="purchases" name="Purchases" stroke="#10B981" fill="#D1FAE5" strokeWidth={2} />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#F59E0B" fill="#FEF3C7" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900">Payment Method Mix</h2>
          <p className="text-xs text-slate-500 mb-3">Customer collections breakdown</p>
          {charts.paymentMethods.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              No payments recorded yet
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.paymentMethods}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={46}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {charts.paymentMethods.map((_: any, idx: number) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => `₹${Number(v).toLocaleString('en-IN')}`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 space-y-1.5 text-xs">
            {charts.paymentMethods.map((m: any, idx: number) => (
              <div key={m.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {m.name}
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  ₹{Number(m.value).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Category Sales & Top Products / Customers */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Category Sales</h2>
          <p className="text-xs text-slate-500 mb-4">Revenue by building material category</p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.categorySales} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v: any) => `₹${Number(v).toLocaleString('en-IN')}`} />
                <Bar dataKey="value" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Top-Selling Products</h2>
          <div className="divide-y divide-slate-100">
            {charts.topProducts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No sales data available</p>
            ) : (
              charts.topProducts.map((p: any) => (
                <div key={p.name} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">Qty: {p.qty}</div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    ₹{Number(p.revenue).toLocaleString('en-IN')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Top Customers</h2>
          <div className="divide-y divide-slate-100">
            {charts.topCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No customers yet</p>
            ) : (
              charts.topCustomers.map((c: any) => (
                <div key={c.name} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{c.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Udhaar: {formatINR(c.balancePaise)}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-blue-700 shrink-0">
                    {formatINR(c.totalPaise)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Operational Alerts Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Overdue Payments */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ClockAlert className="w-4 h-4 text-rose-600" />
              Overdue Payments
            </h3>
            <button
              type="button"
              onClick={() => navigate('/overdue')}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.overdueInvoices.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Zero overdue invoices</p>
            ) : (
              alerts.overdueInvoices.map((inv: any) => (
                <div key={inv._id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{inv.customerName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {inv.invoiceNumber} · Due {formatDate(inv.dueDate)}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-rose-700 shrink-0">
                    {formatINR(inv.remainingAmountPaise)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Low Stock Products */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Low-Stock Alerts
            </h3>
            <button
              type="button"
              onClick={() => navigate('/inventory')}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              Restock <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.lowStockProducts.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">All stock levels healthy</p>
            ) : (
              alerts.lowStockProducts.map((p: any) => (
                <div key={p._id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {p.productId} · Min: {p.minStockThreshold} {p.unit}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-amber-700 shrink-0">
                    {p.currentStock} {p.unit}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pending Deliveries */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              Pending Deliveries
            </h3>
            <button
              type="button"
              onClick={() => navigate('/deliveries')}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              Manage <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.pendingDeliveries.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No pending dispatches</p>
            ) : (
              alerts.pendingDeliveries.map((d: any) => (
                <div key={d._id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{d.customerName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {d.challanNumber} · {d.vehicleNumber || 'No vehicle'}
                    </div>
                  </div>
                  <StatusText status={d.status} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <Package className="w-4 h-4 text-slate-600" />
            Upcoming Payment Deadlines
          </h3>
          <div className="divide-y divide-slate-100">
            {alerts.upcomingDeadlines.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No upcoming credit dues</p>
            ) : (
              alerts.upcomingDeadlines.map((s: any) => (
                <div key={s._id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{s.customerName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {s.invoiceNumber} · Due {formatDate(s.dueDate)}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-medium text-slate-900 shrink-0">
                    {formatINR(s.remainingAmountPaise)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Failed WhatsApp Reminders */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-rose-600" />
              Failed WhatsApp Reminders
            </h3>
            <button
              type="button"
              onClick={() => navigate('/overdue')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Inspect
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.failedReminders.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No failed reminders logged</p>
            ) : (
              alerts.failedReminders.map((r: any) => (
                <div key={r._id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900 truncate">{r.customerName}</span>
                    <span className="text-[11px] font-mono text-slate-500">{r.invoiceNumber}</span>
                  </div>
                  <div className="text-[11px] text-rose-600 truncate mt-0.5">{r.failureReason}</div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => navigate('/payments')}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {alerts.recentTransactions.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No payments recorded yet</p>
            ) : (
              alerts.recentTransactions.slice(0, 5).map((tx: any) => (
                <div key={tx._id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">{tx.partyName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {tx.transactionId} · {tx.paymentMethod}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
                    {formatINR(tx.amountPaise)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
