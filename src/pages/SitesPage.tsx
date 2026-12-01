import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, MapPin, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR } from '../utils/format';
import { Modal } from '../components/Modal';

export function SitesPage() {
  const navigate = useNavigate();
  const [sites, setSites] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    siteName: '',
    customerId: '',
    address: '',
    contactPerson: '',
    phone: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes] = await Promise.all([
        api.get('/sites', { params: { search: debounced } }),
        api.get('/customers', { params: { limit: 100 } }),
      ]);
      setSites(sRes.data.data);
      setCustomers(cRes.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/sites', form);
      toast.success('Construction site created');
      setModalOpen(false);
      setForm({ siteName: '', customerId: '', address: '', contactPerson: '', phone: '', notes: '' });
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Group sites by Customer for consolidated vs site-wise overview
  const groupedByCustomer = customers
    .map((cust) => ({
      customer: cust,
      sites: sites.filter((s) => String(s.customerId) === String(cust._id)),
    }))
    .filter((g) => g.sites.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search site name, ID, or builder..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Construction Site
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-400">Loading construction sites...</div>
      ) : groupedByCustomer.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No construction sites found.
        </div>
      ) : (
        groupedByCustomer.map(({ customer, sites: custSites }) => (
          <div key={customer._id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <button
                  type="button"
                  onClick={() => navigate(`/customers/${customer._id}`)}
                  className="text-sm font-semibold text-slate-900 hover:text-blue-600"
                >
                  {customer.name}
                </button>
                <div className="text-xs text-slate-500 font-mono">{customer.customerId} · {custSites.length} Active Site(s)</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Customer Consolidated Outstanding</div>
                <div className="font-mono tabular-nums text-sm font-bold text-rose-700">
                  {formatINR(customer.currentBalancePaise)}
                </div>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {custSites.map((site: any) => (
                <div key={site._id} className="p-4 border border-slate-200 rounded-xl bg-white">
                  <div className="text-xs font-mono font-semibold text-blue-700">{site.siteId}</div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{site.siteName}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 line-clamp-2">{site.address}</div>
                  {site.contactPerson && (
                    <div className="text-[11px] text-slate-500 mt-1.5">
                      Site Contact: {site.contactPerson} ({site.phone})
                    </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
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
                      <span className="text-slate-500 block">Site Due</span>
                      <span className="font-mono tabular-nums font-semibold text-rose-700">
                        {formatINR(site.outstandingBalancePaise)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Construction Site">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer / Builder *</label>
            <select
              required
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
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
            <label className="block text-xs font-medium text-slate-700 mb-1">Site Name *</label>
            <input
              type="text"
              required
              value={form.siteName}
              onChange={(e) => setForm({ ...form, siteName: e.target.value })}
              placeholder="e.g. Site C – Kharadi Heights"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Site Address *</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Site Engineer / Contact</label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg"
            >
              {saving ? 'Saving...' : 'Save Site'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
