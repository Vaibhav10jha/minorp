import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { formatINR, formatDate } from '../utils/format';
import { StatusText } from '../components/StatusText';
import { generateLedgerPDF } from '../utils/pdf';
import { useSettings } from '../context/SettingsContext';

export function CustomerProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ledger' | 'invoices' | 'payments' | 'sites'>('ledger');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .get(`/customers/${id}`)
      .then((res) => setProfile(res.data.data))
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading customer profile...</div>;
  }

  if (!profile) return null;

  const { customer, stats, sales, payments, ledger, sites } = profile;

  const handleDownloadLedger = () => {
    const totalDebitPaise = ledger.reduce((s: number, e: any) => s + e.debitPaise, 0);
    const totalCreditPaise = ledger.reduce((s: number, e: any) => s + e.creditPaise, 0);
    generateLedgerPDF(
      {
        customer,
        summary: {
          openingBalancePaise: customer.openingBalancePaise,
          totalDebitPaise,
          totalCreditPaise,
          outstandingBalancePaise: customer.currentBalancePaise,
        },
        entries: ledger,
      },
      settings
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/customers')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Customers
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadLedger}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Ledger PDF
          </button>
          <button
            type="button"
            onClick={() => navigate(`/payments?customerId=${customer._id}`)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            Record Payment
          </button>
        </div>
      </div>

      {/* Customer Summary Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono text-blue-700 font-semibold">{customer.customerId}</div>
            <h2 className="text-xl font-display font-bold text-slate-900 mt-0.5">{customer.name}</h2>
            <div className="mt-1.5 text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>Phone: {customer.phone}</span>
              <span>·</span>
              <span>WhatsApp: {customer.whatsappNumber}</span>
              {customer.gstin && (
                <>
                  <span>·</span>
                  <span className="font-mono">GSTIN: {customer.gstin}</span>
                </>
              )}
              {customer.address && (
                <>
                  <span>·</span>
                  <span>{customer.address}</span>
                </>
              )}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Payment Behaviour</div>
            <div className="mt-1">
              <StatusText status={stats.paymentBehaviour} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-5">
          <div>
            <div className="text-xs text-slate-500">Total Purchases</div>
            <div className="mt-1 font-mono tabular-nums text-base font-bold text-slate-900">
              {formatINR(stats.totalPurchasesPaise)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Payments</div>
            <div className="mt-1 font-mono tabular-nums text-base font-bold text-emerald-700">
              {formatINR(stats.totalPaymentsPaise)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Outstanding Balance</div>
            <div className="mt-1 font-mono tabular-nums text-base font-bold text-rose-700">
              {formatINR(stats.outstandingAmountPaise)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Overdue Amount ({stats.overdueCount})</div>
            <div className="mt-1 font-mono tabular-nums text-base font-bold text-amber-700">
              {formatINR(stats.overdueAmountPaise)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Credit Limit</div>
            <div className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-800">
              {customer.creditLimitPaise > 0 ? formatINR(customer.creditLimitPaise) : 'Unlimited'}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-1 bg-slate-50/50">
          {[
            { id: 'ledger', label: `Udhaar Ledger (${ledger.length})` },
            { id: 'invoices', label: `Invoices (${sales.length})` },
            { id: 'payments', label: `Payments (${payments.length})` },
            { id: 'sites', label: `Construction Sites (${sites.length})` },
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

        {tab === 'ledger' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Debit</th>
                  <th className="py-3 px-4 text-right">Credit</th>
                  <th className="py-3 px-4 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No ledger entries yet
                    </td>
                  </tr>
                ) : (
                  ledger.map((e: any) => (
                    <tr key={e._id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">{formatDate(e.entryDate)}</td>
                      <td className="py-2.5 px-4 font-mono text-blue-700">{e.referenceId || '—'}</td>
                      <td className="py-2.5 px-4 text-slate-800">{e.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700">
                        {e.debitPaise > 0 ? formatINR(e.debitPaise) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {e.creditPaise > 0 ? formatINR(e.creditPaise) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(e.balanceAfterPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'invoices' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Site</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sales.map((s: any) => (
                  <tr key={s._id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-mono font-semibold text-blue-700">{s.invoiceNumber}</td>
                    <td className="py-2.5 px-4 text-slate-600">{formatDate(s.invoiceDate)}</td>
                    <td className="py-2.5 px-4 text-slate-600">{s.siteName || '—'}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(s.grandTotalPaise)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(s.paidAmountPaise)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                      {formatINR(s.remainingAmountPaise)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={s.paymentStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'payments' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">TXN ID</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Method / Ref</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {payments.map((p: any) => (
                  <tr key={p._id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{p.transactionId}</td>
                    <td className="py-2.5 px-4 text-slate-600">{formatDate(p.paymentDate)}</td>
                    <td className="py-2.5 px-4 font-mono text-blue-700">{p.invoiceNumber || 'On Account'}</td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {p.paymentMethod} {p.upiReference ? `· ${p.upiReference}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(p.amountPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'sites' && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {sites.length === 0 ? (
              <p className="text-xs text-slate-400">No construction sites linked to this customer yet.</p>
            ) : (
              sites.map((site: any) => (
                <div key={site._id} className="p-4 border border-slate-200 rounded-xl bg-slate-50/40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-blue-700">{site.siteId}</div>
                      <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {site.siteName}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{site.address}</div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 block">Purchases</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(site.totalPurchasesPaise)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Paid</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-700">
                        {formatINR(site.totalPaidPaise)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Site Balance</span>
                      <span className="font-mono tabular-nums font-semibold text-rose-700">
                        {formatINR(site.outstandingBalancePaise)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
