import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus, ShieldCheck } from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { Modal } from '../components/Modal';
import { formatDateTime } from '../utils/format';

export function SettingsPage() {
  const { hasRole } = useAuth();
  const { refreshSettings } = useSettings();
  const isOwner = hasRole('owner');

  const [tab, setTab] = useState<'shop' | 'whatsapp' | 'team' | 'audit'>('shop');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [shop, setShop] = useState<any>({
    shopName: '',
    tagline: '',
    address: '',
    contactNumber: '',
    email: '',
    gstin: '',
    invoicePrefix: 'MX-INV',
    nextInvoiceNumber: 1005,
    defaultTaxPercent: 18,
    allowNegativeStock: false,
    lowStockDefaultThreshold: 20,
    paymentMethods: ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Credit'],
  });

  const [wa, setWa] = useState<any>({
    enabled: false,
    phoneNumberId: '',
    businessAccountId: '',
    appId: '',
    accessToken: '',
    appSecret: '',
    verifyToken: '',
    templateName: 'payment_reminder_udhaar',
    templateLanguage: 'en',
    autoRemindersEnabled: false,
    firstReminderDaysAfterDue: 1,
    secondReminderDaysAfterFirst: 3,
    thirdReminderDaysAfterSecond: 7,
    hasAccessToken: false,
    configured: false,
  });

  const [users, setUsers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', password: '', role: 'billing_staff' });

  const loadAll = async () => {
    setLoading(true);
    try {
      const sRes = await api.get('/settings');
      const d = sRes.data.data;
      setShop({
        shopName: d.shopName || '',
        tagline: d.tagline || '',
        address: d.address || '',
        contactNumber: d.contactNumber || '',
        email: d.email || '',
        gstin: d.gstin || '',
        invoicePrefix: d.invoicePrefix || 'MX-INV',
        nextInvoiceNumber: d.nextInvoiceNumber || 1005,
        defaultTaxPercent: d.defaultTaxPercent ?? 18,
        allowNegativeStock: Boolean(d.allowNegativeStock),
        lowStockDefaultThreshold: d.lowStockDefaultThreshold ?? 20,
        paymentMethods: d.paymentMethods || ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Credit'],
      });
      if (d.whatsapp) {
        setWa({
          ...d.whatsapp,
          accessToken: '',
          appSecret: '',
        });
      }

      if (isOwner) {
        const [uRes, aRes] = await Promise.all([api.get('/users'), api.get('/settings/audit-logs')]);
        setUsers(uRes.data.data);
        setAuditLogs(aRes.data.data);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isOwner]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/settings', shop);
      await refreshSettings();
      toast.success('Shop & billing settings saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/settings', { whatsapp: wa });
      await refreshSettings();
      toast.success('WhatsApp Cloud API & reminder interval settings saved');
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser);
      toast.success('Staff member created');
      setUserModalOpen(false);
      setNewUser({ name: '', email: '', phone: '', password: '', role: 'billing_staff' });
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const toggleUserActive = async (u: any) => {
    try {
      await api.put(`/users/${u.id}`, { isActive: !u.isActive });
      toast.success(`User ${u.isActive ? 'deactivated' : 'activated'}`);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl w-fit">
        {[
          { id: 'shop', label: 'Shop & Billing' },
          { id: 'whatsapp', label: 'WhatsApp Cloud API' },
          ...(isOwner
            ? [
                { id: 'team', label: 'Team & Roles' },
                { id: 'audit', label: 'Audit Logs' },
              ]
            : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'shop' && (
        <form onSubmit={handleSaveShop} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          {!isOwner && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
              View-only mode. Only the Shop Owner can modify system settings.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shop.shopName}
                onChange={(e) => setShop({ ...shop, shopName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Number</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shop.contactNumber}
                onChange={(e) => setShop({ ...shop, contactNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Email</label>
              <input
                type="email"
                disabled={!isOwner}
                value={shop.email}
                onChange={(e) => setShop({ ...shop, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shop.gstin}
                onChange={(e) => setShop({ ...shop, gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shop.address}
                onChange={(e) => setShop({ ...shop, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shop.invoicePrefix}
                onChange={(e) => setShop({ ...shop, invoicePrefix: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default GST (%)</label>
              <input
                type="number"
                disabled={!isOwner}
                value={shop.defaultTaxPercent}
                onChange={(e) => setShop({ ...shop, defaultTaxPercent: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={shop.allowNegativeStock}
                  onChange={(e) => setShop({ ...shop, allowNegativeStock: e.target.checked })}
                  className="rounded border-slate-300"
                />
                Allow negative inventory override during billing (Owner permission)
              </label>
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {saving ? 'Saving...' : 'Save Shop Settings'}
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'whatsapp' && (
        <form onSubmit={handleSaveWhatsApp} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              Official Meta WhatsApp Business Cloud API Integration
            </div>
            <p className="text-blue-900">
              Access tokens and App Secrets are stored securely on the backend (via environment variables or encrypted server settings) and are never exposed to browser clients. Webhook Callback URL: <code className="font-mono">/api/whatsapp/webhook</code>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Business Phone Number ID</label>
              <input
                type="text"
                disabled={!isOwner}
                value={wa.phoneNumberId}
                onChange={(e) => setWa({ ...wa, phoneNumberId: e.target.value })}
                placeholder="e.g. 109283746510293"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Business Account ID (WABA)</label>
              <input
                type="text"
                disabled={!isOwner}
                value={wa.businessAccountId}
                onChange={(e) => setWa({ ...wa, businessAccountId: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Meta System User Access Token {wa.hasAccessToken ? '(Configured on Server)' : ''}
              </label>
              <input
                type="password"
                disabled={!isOwner}
                value={wa.accessToken}
                onChange={(e) => setWa({ ...wa, accessToken: e.target.value })}
                placeholder={wa.hasAccessToken ? '•••••••••••••••• (Leave blank to keep existing)' : 'Paste Meta Access Token'}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Meta App Secret (for Webhook Signature) {wa.hasAppSecret ? '(Configured)' : ''}
              </label>
              <input
                type="password"
                disabled={!isOwner}
                value={wa.appSecret}
                onChange={(e) => setWa({ ...wa, appSecret: e.target.value })}
                placeholder={wa.hasAppSecret ? '••••••••••••' : 'Paste Meta App Secret'}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Webhook Verify Token</label>
              <input
                type="text"
                disabled={!isOwner}
                value={wa.verifyToken}
                onChange={(e) => setWa({ ...wa, verifyToken: e.target.value })}
                placeholder="materialx_verify_secret"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Approved Template Name</label>
              <input
                type="text"
                disabled={!isOwner}
                value={wa.templateName}
                onChange={(e) => setWa({ ...wa, templateName: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">1st Reminder (Days after Due Date)</label>
              <input
                type="number"
                min="0"
                disabled={!isOwner}
                value={wa.firstReminderDaysAfterDue}
                onChange={(e) => setWa({ ...wa, firstReminderDaysAfterDue: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">2nd Reminder (Days after 1st)</label>
              <input
                type="number"
                min="1"
                disabled={!isOwner}
                value={wa.secondReminderDaysAfterFirst}
                onChange={(e) => setWa({ ...wa, secondReminderDaysAfterFirst: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">3rd Reminder (Days after 2nd)</label>
              <input
                type="number"
                min="1"
                disabled={!isOwner}
                value={wa.thirdReminderDaysAfterSecond}
                onChange={(e) => setWa({ ...wa, thirdReminderDaysAfterSecond: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isOwner}
                  checked={wa.autoRemindersEnabled}
                  onChange={(e) => setWa({ ...wa, autoRemindersEnabled: e.target.checked })}
                  className="rounded border-slate-300"
                />
                Enable Automated Cron Payment Reminders
              </label>
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {saving ? 'Saving...' : 'Save WhatsApp Configuration'}
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'team' && isOwner && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Staff Accounts & RBAC Roles</h3>
              <p className="text-xs text-slate-500">Owner, Manager, Billing Staff, and Accountant permissions are enforced on every API route.</p>
            </div>
            <button
              type="button"
              onClick={() => setUserModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Staff Member
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                  <td className="py-3 px-4 text-slate-600">{u.email}</td>
                  <td className="py-3 px-4 capitalize font-medium text-blue-700">{u.role.replace('_', ' ')}</td>
                  <td className="py-3 px-4">{u.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u)}
                      className="px-2.5 py-1 text-xs border border-slate-200 rounded-md hover:bg-slate-50"
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && isOwner && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Security & Financial Audit Logs</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="py-2.5 px-4 text-slate-800">
                      {log.userEmail || 'System'} ({log.userRole || '—'})
                    </td>
                    <td className="py-2.5 px-4 font-mono text-blue-700">{log.action}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {log.resource} {log.resourceId ? `· ${log.resourceId}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={userModalOpen} onClose={() => setUserModalOpen(false)} title="Create Staff Account">
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
            <input
              type="text"
              required
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="manager">Manager</option>
              <option value="billing_staff">Billing Staff</option>
              <option value="accountant">Accountant</option>
              <option value="owner">Co-Owner</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Initial Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModalOpen(false)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg">
              Create User
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
