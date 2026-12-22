import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { DateTime } from 'luxon';
import Badge from '../components/common/Badge.jsx';
import StatCard from '../components/common/StatCard.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { getErrorMessage } from '../services/api.js';

const PLATFORM_COLORS = ['#ec4899', '#3b82f6', '#6366f1'];

export default function Analytics() {
  const toast = useToast();
  const [period, setPeriod] = useState('weekly');
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const loadAnalytics = async (selectedPeriod = period) => {
    setLoading(true);
    try {
      const [res, histRes] = await Promise.all([
        api.get(`/analytics?period=${selectedPeriod}`),
        api.get('/analytics/history?limit=50'),
      ]);
      setData(res.data);
      setHistory(histRes.data.history || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(period);
  }, [period]);

  const handleSyncInsights = async () => {
    setSyncing(true);
    try {
      const res = await api.post('/analytics/refresh-insights');
      toast.info(res.data.message || 'Checked platform APIs for live insights.');
      loadAnalytics(period);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSyncing(false);
    }
  };

  if (loading && !data) return <LoadingSpinner label="Loading analytics..." />;

  const summary = data?.summary || {};
  const platformStats = data?.platformStats || [];
  const reportSeries = data?.reportSeries || [];
  const engagement = data?.engagement || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-subtitle">
            Real publishing statistics from your PostgreSQL Database and official connected platform APIs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {['weekly', 'monthly'].map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  period === p
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button onClick={handleSyncInsights} disabled={syncing} className="btn-secondary text-xs">
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            Sync Meta Insights
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Published"
          value={summary.published ?? 0}
          icon={CheckCircle2}
          color="emerald"
          hint={`${summary.demoPublished ?? 0} published in Demo Mode`}
        />
        <StatCard
          title="Scheduled"
          value={summary.scheduled ?? 0}
          icon={CalendarClock}
          color="sky"
          hint="Pending automatic publish"
        />
        <StatCard
          title="Failed"
          value={summary.failed ?? 0}
          icon={AlertCircle}
          color="rose"
          hint="Errors logged in PostgreSQL Database"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-6 xl:col-span-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            {period === 'weekly' ? 'Weekly' : 'Monthly'} Publishing Report
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Exact counts of published, scheduled, and failed posts by {period === 'weekly' ? 'day' : 'week'}.
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportSeries} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #334155',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="published" name="Published" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="scheduled" name="Scheduled" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Platform Breakdown
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Posts targeted across Instagram and Facebook
          </p>
          {platformStats.every((p) => p.total === 0) ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-400">
              <BarChart3 className="w-8 h-8 mb-2 opacity-50" />
              <p className="text-xs">No platform publishing data yet.</p>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={platformStats}
                    dataKey="total"
                    nameKey="platform"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {platformStats.map((entry, idx) => (
                      <Cell key={entry.platform} fill={PLATFORM_COLORS[idx % PLATFORM_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Live Meta Engagement Section (honest — never faked) */}
      <div className="card p-6">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
          <div className="space-y-2 flex-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Platform Engagement Insights
            </h2>
            {engagement && engagement.syncedPostsCount > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Impressions</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {engagement.impressions}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Reach</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {engagement.reach}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Likes</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {engagement.likes}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Comments</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {engagement.comments}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                No live engagement metrics have been returned by Meta Graph API yet. SocialPilot AI
                never fabricates likes, reach, or impressions. Once you publish posts via a live
                Instagram or Facebook Page account and click <strong>Sync Meta Insights</strong>,
                actual API metrics will appear here.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Real Publishing History Table */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Publishing History ({history.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Every live Meta API publish attempt, failure, and clearly labelled Demo Mode simulation recorded in PostgreSQL.
          </p>
        </div>
        {history.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
            No publishing attempts recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3">Post ID</th>
                  <th className="px-5 py-3">Platform</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Platform Post ID</th>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Details / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-mono text-xs">#{row.postId}</td>
                    <td className="px-5 py-3">
                      <Badge variant={row.platform}>{row.platform}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          row.status === 'success'
                            ? 'Published'
                            : row.status === 'demo'
                            ? 'demo'
                            : 'Failed'
                        }
                      >
                        {row.status.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {row.platformPostId || '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {row.createdAt
                        ? DateTime.fromISO(row.createdAt).toFormat('MMM d, yyyy · h:mm a')
                        : '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {row.error || row.response?.note || 'Confirmed'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
