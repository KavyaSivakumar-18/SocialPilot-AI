import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Info, AlertTriangle, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { DateTime } from 'luxon';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { getErrorMessage } from '../services/api.js';

const typeIcons = {
  success: { icon: CheckCircle2, cls: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400' },
  error: { icon: XCircle, cls: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400' },
  warning: { icon: AlertTriangle, cls: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400' },
  info: { icon: Info, cls: 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-400' },
};

export default function Notifications() {
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications?limit=100');
      setNotifications(res.data.notifications || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      window.dispatchEvent(new CustomEvent('socialpilot:notifications-updated'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      toast.success('All notifications marked as read.');
      window.dispatchEvent(new CustomEvent('socialpilot:notifications-updated'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const removeNotif = async (id) => {
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      window.dispatchEvent(new CustomEvent('socialpilot:notifications-updated'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-subtitle">
            Updates on AI generation, publishing outcomes, failures, and API errors.
          </p>
        </div>
        {notifications.some((n) => !n.read) && (
          <button onClick={markAllRead} className="btn-secondary text-xs">
            <CheckCheck className="w-4 h-4" />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading notifications..." />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="Generation completions, scheduled publishing results, and API errors will appear here."
        />
      ) : (
        <div className="card divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {notifications.map((n) => {
            const meta = typeIcons[n.type] || typeIcons.info;
            const Icon = meta.icon;
            return (
              <div
                key={n.id}
                className={`p-4 flex items-start gap-3.5 transition-colors ${
                  n.read ? 'opacity-75' : 'bg-brand-50/35 dark:bg-brand-950/20'
                }`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.cls}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {n.title || 'Update'}
                    </p>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                      {DateTime.fromISO(n.createdAt).toFormat('MMM d, h:mm a')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {n.message}
                  </p>
                  {!n.read && (
                    <button
                      onClick={() => markRead(n.id)}
                      className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline mt-2"
                    >
                      Mark as read
                    </button>
                  )}
                </div>
                <button
                  onClick={() => removeNotif(n.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Delete notification"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
