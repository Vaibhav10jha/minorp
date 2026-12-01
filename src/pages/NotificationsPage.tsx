import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, Check } from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../services/api';
import { formatDateTime } from '../utils/format';
import { useSettings } from '../context/SettingsContext';

export function NotificationsPage() {
  const { refreshNotificationCount } = useSettings();
  const navigate = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications', { params: { type: filter } });
      setItems(res.data.data.items);
      refreshNotificationCount();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter, refreshNotificationCount]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    load();
  };

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    toast.success('All notifications marked as read');
    load();
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">All Notification Categories</option>
          <option value="overdue_payment">Overdue Payments</option>
          <option value="low_inventory">Low Inventory</option>
          <option value="new_sale">New Sales</option>
          <option value="new_purchase">New Purchases</option>
          <option value="pending_delivery">Pending Deliveries</option>
          <option value="whatsapp_failed">WhatsApp Failures</option>
          <option value="whatsapp_sent">WhatsApp Reminders Sent</option>
        </select>

        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
        >
          <CheckCheck className="w-4 h-4" />
          Mark All as Read
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">No notifications in this category.</div>
        ) : (
          items.map((n) => (
            <div
              key={n._id}
              className={`p-4 flex items-start justify-between gap-4 ${n.isRead ? 'bg-white' : 'bg-blue-50/40'}`}
            >
              <div
                className="cursor-pointer flex-1"
                onClick={() => {
                  if (!n.isRead) markRead(n._id);
                  if (n.link) navigate(n.link);
                }}
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900">{n.title}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500 capitalize">{n.type.replace(/_/g, ' ')}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-400">{formatDateTime(n.createdAt)}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.message}</p>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markRead(n._id)}
                  title="Mark as read"
                  className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-md shrink-0"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
