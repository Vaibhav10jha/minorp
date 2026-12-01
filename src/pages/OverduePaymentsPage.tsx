import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, RefreshCw, AlertTriangle, BookOpen, Eye, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { formatINR, formatDate, formatDateTime } from '../utils/format';
import { StatusText } from '../components/StatusText';
import { useAuth } from '../context/AuthContext';

export function OverduePaymentsPage() {
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overdue' | 'upcoming' | 'history' | 'webhooks'>('overdue');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [runningCron, setRunningCron] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/reminders');
      setData(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSendReminder = async (saleId: string) => {
    setSendingId(saleId);
    try {
      const res = await api.post('/whatsapp/send', { saleId });
      const { reminder, configured } = res.data.data;
      if (!configured || reminder.deliveryStatus === 'failed') {
        toast.warning(res.data.message);
      } else {
        toast.success(res.data.message);
      }
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSendingId(null);
    }
  };

  const handleRunScheduler = async () => {
    setRunningCron(true);
    try {
      const res = await api.post('/reminders/run');
      const s = res.data.data;
      toast.info(
        `Scheduler checked invoices: ${s.overdueCount} overdue, ${s.dispatched} dispatched, ${s.failed} failed, ${s.skipped} skipped.`
      );
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setRunningCron(false);
    }
  };

  if (loading || !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading overdue payments & WhatsApp status...</div>;
  }

  const { whatsappStatus, invoices, reminders, webhookEvents } = data;
  const overdueList = invoices.filter((i: any) => i.isOverdue);
  const upcomingList = invoices.filter((i: any) => !i.isOverdue);

  return (
    <div className="space-y-5">
      {/* Meta WhatsApp Configuration Notice */}
      {!whatsappStatus.configured && (
        <div className="bg-[#FEF7E6] border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-amber-950">
                Meta WhatsApp Business Cloud API Credentials Not Configured
              </div>
              <p className="text-xs text-amber-900 mt-0.5">
                Automated and manual WhatsApp reminders require a Meta Access Token, Phone Number ID, and approved template name (<span className="font-mono">{whatsappStatus.templateName}</span>). Reminders will not be marked as sent without live Meta API confirmation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="px-3.5 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-50 rounded-lg whitespace-nowrap"
          >
            Configure in Settings
          </button>
        </div>
      )}

      {/* Top Controls & Schedule Info */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'overdue', label: `Overdue (${overdueList.length})` },
            { id: 'upcoming', label: `Upcoming Credit (${upcomingList.length})` },
            { id: 'history', label: `Reminder History (${reminders.length})` },
            { id: 'webhooks', label: `Webhook Events (${webhookEvents.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-500 hidden sm:inline">
            Auto-Scheduler: <strong className="text-slate-800">{whatsappStatus.autoRemindersEnabled ? 'Enabled' : 'Disabled'}</strong> · Cadence: {whatsappStatus.firstReminderDaysAfterDue}d / +{whatsappStatus.secondReminderDaysAfterFirst}d / +{whatsappStatus.thirdReminderDaysAfterSecond}d
          </span>
          {hasRole('owner', 'manager', 'accountant') && (
            <button
              type="button"
              disabled={runningCron}
              onClick={handleRunScheduler}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningCron ? 'animate-spin' : ''}`} />
              Run Overdue Check Now
            </button>
          )}
        </div>
      </div>

      {/* Overdue / Upcoming Table */}
      {(tab === 'overdue' || tab === 'upcoming') && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Customer & WhatsApp</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4 text-right">Original</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4">Due Date / Days</th>
                  <th className="py-3 px-4">Last Reminder</th>
                  <th className="py-3 px-4">WA Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(tab === 'overdue' ? overdueList : upcomingList).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No {tab} invoices found.
                    </td>
                  </tr>
                ) : (
                  (tab === 'overdue' ? overdueList : upcomingList).map((inv: any) => (
                    <tr key={inv._id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{inv.customerName}</div>
                        <div className="text-slate-500 font-mono">
                          {inv.customerCode} · {inv.customerWhatsapp}
                        </div>
                        {(!inv.whatsappConsent || inv.whatsappOptOut) && (
                          <div className="text-[11px] text-rose-600 mt-0.5">Opted out of WhatsApp</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-blue-700">{inv.invoiceNumber}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatINR(inv.grandTotalPaise)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
                        {formatINR(inv.remainingAmountPaise)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-slate-800">{formatDate(inv.dueDate)}</div>
                        <div className={`font-mono text-[11px] ${inv.isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                          {inv.isOverdue ? `${inv.overdueDays} days overdue` : 'Upcoming'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {inv.lastReminderDate ? formatDateTime(inv.lastReminderDate) : 'Never'}
                      </td>
                      <td className="py-3 px-4">
                        {inv.lastDeliveryStatus ? (
                          <div>
                            <StatusText status={inv.lastDeliveryStatus} />
                            {inv.lastFailureReason && (
                              <div className="text-[10px] text-rose-600 max-w-[160px] truncate" title={inv.lastFailureReason}>
                                {inv.lastFailureReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/customers/${inv.customerId}`)}
                            title="Customer Profile"
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/ledger?customerId=${inv.customerId}`)}
                            title="Customer Ledger"
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                          >
                            <BookOpen className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/payments?customerId=${inv.customerId}&saleId=${inv._id}`)}
                            title="Record Payment"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                          >
                            <CreditCard className="w-3 h-3" />
                            Pay
                          </button>
                          {hasRole('owner', 'manager', 'accountant') && (
                            <button
                              type="button"
                              disabled={sendingId === inv._id || !inv.whatsappConsent || inv.whatsappOptOut}
                              onClick={() => handleSendReminder(inv._id)}
                              title="Send WhatsApp Reminder"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-md"
                            >
                              <Send className="w-3 h-3" />
                              {inv.lastReminderDate ? 'Resend' : 'Remind'}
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
      )}

      {/* Reminder History */}
      {tab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4 text-right">Balance Sent</th>
                  <th className="py-3 px-4">Delivery Status</th>
                  <th className="py-3 px-4">Details / Failure Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reminders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No WhatsApp reminders attempted yet.
                    </td>
                  </tr>
                ) : (
                  reminders.map((r: any) => (
                    <tr key={r._id}>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {r.customerName} <span className="font-mono text-slate-400">({r.whatsappNumber})</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-blue-700">{r.invoiceNumber}</td>
                      <td className="py-2.5 px-4 capitalize">{r.stage}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(r.remainingAmountPaise)}</td>
                      <td className="py-2.5 px-4">
                        <StatusText status={r.deliveryStatus} />
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {r.failureReason ? (
                          <span className="text-rose-600">{r.failureReason}</span>
                        ) : (
                          <span className="font-mono text-[11px]">ID: {r.messageId || '—'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Webhook Events */}
      {tab === 'webhooks' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Event Time</th>
                  <th className="py-3 px-4">Message ID</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Signature Verified</th>
                  <th className="py-3 px-4">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {webhookEvents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No Meta webhook delivery events received yet. Webhook endpoint: <code className="font-mono">/api/whatsapp/webhook</code>
                    </td>
                  </tr>
                ) : (
                  webhookEvents.map((ev: any) => (
                    <tr key={ev._id}>
                      <td className="py-2.5 px-4 text-slate-600">{formatDateTime(ev.eventTimestamp)}</td>
                      <td className="py-2.5 px-4 font-mono">{ev.messageId || '—'}</td>
                      <td className="py-2.5 px-4 font-mono">{ev.whatsappNumber || '—'}</td>
                      <td className="py-2.5 px-4">
                        <StatusText status={ev.deliveryStatus} />
                      </td>
                      <td className="py-2.5 px-4">{ev.signatureVerified ? 'Verified' : 'Unverified'}</td>
                      <td className="py-2.5 px-4 text-rose-600">{ev.failureReason || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
