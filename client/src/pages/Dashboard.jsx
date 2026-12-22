import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Image,
  Plus,
  Share2,
  Sparkles,
  Video,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { DateTime } from 'luxon';
import StatCard from '../components/common/StatCard.jsx';
import Badge from '../components/common/Badge.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import api, { getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await api.get('/dashboard/stats');
        if (mounted) setData(res.data);
      } catch (err) {
        if (mounted) setError(getErrorMessage(err));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading dashboard overview..." />;

  if (error) {
    return (
      <div className="card p-6 border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-rose-800 dark:text-rose-200">
              Could not load dashboard
            </h3>
            <p className="text-sm text-rose-700 dark:text-rose-300 mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  const stats = data?.stats || {};
  const weeklyOverview = data?.weeklyOverview || [];
  const upcomingPosts = data?.upcomingPosts || [];
  const recentActivity = data?.recentActivity || [];

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="page-title">
            Good to see you, {user?.name?.split(' ')[0] || 'Creator'}
          </h1>
          <p className="page-subtitle">
            Monitor your AI campaigns, approval queue, and automated publishing schedule.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/creator" className="btn-primary">
            <Sparkles className="w-4 h-4" />
            AI Content Creator
          </Link>
          <Link to="/scheduler" className="btn-secondary">
            <CalendarClock className="w-4 h-4" />
            Schedule Posts
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard
          title="Total Generated Posts"
          value={stats.totalGenerated ?? 0}
          icon={FileText}
          color="indigo"
          hint="All AI & draft posts in library"
          onClick={() => navigate('/library')}
        />
        <StatCard
          title="Scheduled Posts"
          value={stats.scheduled ?? 0}
          icon={CalendarClock}
          color="sky"
          hint="Queued for automatic publishing"
          onClick={() => navigate('/scheduler')}
        />
        <StatCard
          title="Published Posts"
          value={stats.published ?? 0}
          icon={CheckCircle2}
          color="emerald"
          hint="Successfully posted to platforms"
          onClick={() => navigate('/analytics')}
        />
        <StatCard
          title="Pending Approval"
          value={stats.pendingApproval ?? 0}
          icon={Clock}
          color="amber"
          hint="Review before scheduling"
          onClick={() => navigate('/library?status=Pending+Approval')}
        />
        <StatCard
          title="Failed Posts"
          value={stats.failed ?? 0}
          icon={AlertCircle}
          color="rose"
          hint="Need attention or retry"
          onClick={() => navigate('/library?status=Failed')}
        />
        <StatCard
          title="Connected Accounts"
          value={stats.connectedAccounts ?? 0}
          icon={Share2}
          color="violet"
          hint="Instagram & Facebook Pages"
          onClick={() => navigate('/accounts')}
        />
      </div>

      {/* Quick Action Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { to: '/creator', label: 'Bulk Generate (1–100)', icon: Sparkles, color: 'text-brand-600 bg-brand-50 dark:bg-indigo-950/70 dark:text-indigo-300' },
          { to: '/images', label: 'Generate AI Images', icon: Image, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-400' },
          { to: '/videos', label: 'Create / Upload Video', icon: Video, color: 'text-pink-600 bg-pink-50 dark:bg-pink-950/60 dark:text-pink-400' },
          { to: '/accounts', label: 'Connect Meta Account', icon: Plus, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-400' },
        ].map(({ to, label, icon: Icon, color }) => (
          <Link
            key={to}
            to={to}
            className="card card-hover p-4 flex items-center gap-3 group"
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
              <Icon className="w-4 h-4" />
            </div>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
              {label}
            </span>
          </Link>
        ))}
      </div>

      {/* Chart + Upcoming Posts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="card p-6 xl:col-span-2">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Weekly Publishing Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Scheduled vs. published posts across the next and current 7-day window
              </p>
            </div>
            <Link
              to="/analytics"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
            >
              Full analytics
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyOverview} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="scheduled" name="Scheduled" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="published" name="Published" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Scheduled
            </h2>
            <Link
              to="/scheduler"
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Calendar
            </Link>
          </div>

          {upcomingPosts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <CalendarClock className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-2" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                No upcoming posts scheduled
              </p>
              <Link to="/library" className="text-xs text-brand-600 dark:text-brand-400 hover:underline mt-1">
                Approve posts to schedule them
              </Link>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-72 pr-1">
              {upcomingPosts.map((post) => (
                <div
                  key={post.id}
                  className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-1">
                      {post.title || post.caption?.slice(0, 48)}
                    </p>
                    <Badge>{post.status}</Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {post.caption}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-2.5">
                    <div className="flex gap-1">
                      {(post.platforms || []).map((p) => (
                        <Badge key={p} variant={p}>
                          {p}
                        </Badge>
                      ))}
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {post.scheduledAt
                        ? DateTime.fromISO(post.scheduledAt).toFormat('MMM d, h:mm a')
                        : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Recent Activity
          </h2>
          <Link
            to="/notifications"
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            All notifications
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
            No recent activity yet. Generate your first AI campaign to get started!
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentActivity.map((item) => (
              <div key={item.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {item.title || 'Activity'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {item.message}
                  </p>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                  {DateTime.fromISO(item.createdAt).toRelative()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
