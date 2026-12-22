import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DateTime } from 'luxon';
import Badge from '../components/common/Badge.jsx';
import Modal from '../components/common/Modal.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api, { getErrorMessage } from '../services/api.js';

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export default function Scheduler() {
  const toast = useToast();
  const { user } = useAuth();

  const [view, setView] = useState('month'); // 'day' | 'week' | 'month'
  const [cursor, setCursor] = useState(DateTime.now());
  const [scheduledPosts, setScheduledPosts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [autoOpen, setAutoOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    campaignId: '',
    startDate: DateTime.now().plus({ days: 1 }).toFormat('yyyy-LL-dd'),
    endDate: DateTime.now().plus({ days: 7 }).toFormat('yyyy-LL-dd'),
    postsPerDay: 3,
    publishingTimes: ['09:00', '13:00', '18:00'],
    platforms: ['instagram', 'facebook'],
    timezone: user?.defaultTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });
  const [newTime, setNewTime] = useState('20:00');

  const [editingPost, setEditingPost] = useState(null);
  const [editDateTime, setEditDateTime] = useState('');
  const [editTimezone, setEditTimezone] = useState('UTC');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, campRes, approvedRes] = await Promise.all([
        api.get('/schedule/calendar'),
        api.get('/campaigns'),
        api.get('/posts?status=Approved&limit=1'),
      ]);
      setScheduledPosts(calRes.data.posts || []);
      setCampaigns(campRes.data.campaigns || []);
      setApprovedCount(approvedRes.data.total || 0);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addTimeSlot = () => {
    if (!newTime || bulkForm.publishingTimes.includes(newTime)) return;
    setBulkForm((f) => ({
      ...f,
      publishingTimes: [...f.publishingTimes, newTime].sort(),
    }));
  };

  const removeTimeSlot = (t) => {
    setBulkForm((f) => ({
      ...f,
      publishingTimes: f.publishingTimes.filter((x) => x !== t),
    }));
  };

  const togglePlatform = (p) => {
    setBulkForm((f) => {
      const exists = f.platforms.includes(p);
      const next = exists ? f.platforms.filter((x) => x !== p) : [...f.platforms, p];
      return { ...f, platforms: next.length ? next : [p] };
    });
  };

  const handleBulkSchedule = async (e) => {
    e.preventDefault();
    if (!bulkForm.publishingTimes.length) {
      toast.warning('Add at least one publishing time slot.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/schedule/bulk', {
        ...bulkForm,
        postsPerDay: Number(bulkForm.postsPerDay),
        campaignId: bulkForm.campaignId || undefined,
      });
      toast.success(`Scheduled ${res.data.scheduledCount} approved posts across your calendar!`);
      setAutoOpen(false);
      loadData();
      window.dispatchEvent(new CustomEvent('socialpilot:notifications-updated'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCampaignToggle = async (campaign) => {
    const action = campaign.status === 'Paused' ? 'resume' : 'pause';
    try {
      await api.post(`/campaigns/${campaign.id}/${action}`);
      toast.success(`Campaign ${action === 'pause' ? 'paused' : 'resumed'}.`);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRescheduleSave = async () => {
    if (!editingPost) return;
    try {
      await api.patch(`/schedule/${editingPost.id}`, {
        localDateTime: editDateTime,
        timezone: editTimezone,
      });
      toast.success('Post rescheduled.');
      setEditingPost(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCancelScheduled = async (postId) => {
    try {
      await api.delete(`/schedule/${postId}`);
      toast.success('Scheduled post cancelled and returned to Approved.');
      setEditingPost(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openPostEdit = (post) => {
    setEditingPost(post);
    const tz = post.timezone || user?.defaultTimezone || 'UTC';
    setEditTimezone(tz);
    setEditDateTime(
      post.scheduledAt ? DateTime.fromISO(post.scheduledAt).setZone(tz).toFormat("yyyy-LL-dd'T'HH:mm") : ''
    );
  };

  const postsByDate = useMemo(() => {
    const map = {};
    scheduledPosts.forEach((p) => {
      if (!p.scheduledAt) return;
      const key = DateTime.fromISO(p.scheduledAt).toFormat('yyyy-LL-dd');
      if (!map[key]) map[key] = [];
      map[key].push(p);
    });
    return map;
  }, [scheduledPosts]);

  const calendarDays = useMemo(() => {
    if (view === 'day') return [cursor.startOf('day')];
    if (view === 'week') {
      const start = cursor.startOf('week');
      return Array.from({ length: 7 }, (_, i) => start.plus({ days: i }));
    }
    const start = cursor.startOf('month').startOf('week');
    const end = cursor.endOf('month').endOf('week');
    const days = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = d.plus({ days: 1 });
    }
    return days;
  }, [cursor, view]);

  const shiftCursor = (dir) => {
    if (view === 'day') setCursor((c) => c.plus({ days: dir }));
    else if (view === 'week') setCursor((c) => c.plus({ weeks: dir }));
    else setCursor((c) => c.plus({ months: dir }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Smart Scheduler</h1>
          <p className="page-subtitle">
            Distribute approved posts across dates and times with timezone-aware conflict protection.
          </p>
        </div>
        <button onClick={() => setAutoOpen(true)} className="btn-primary">
          <CalendarClock className="w-4 h-4" />
          Auto-Schedule Approved ({approvedCount})
        </button>
      </div>

      {/* Campaigns Control Strip */}
      {campaigns.length > 0 && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Active &amp; Recent Campaigns
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {campaigns.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {c.campaignName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {c.totalPosts} posts · {c.timezone || 'UTC'}
                  </p>
                  <div className="mt-1.5">
                    <Badge>{c.status}</Badge>
                  </div>
                </div>
                {['Active', 'Scheduled', 'Paused'].includes(c.status) && (
                  <button
                    onClick={() => handleCampaignToggle(c)}
                    className="btn-secondary py-1.5 px-2.5 text-xs shrink-0"
                    title={c.status === 'Paused' ? 'Resume campaign' : 'Pause campaign'}
                  >
                    {c.status === 'Paused' ? (
                      <>
                        <Play className="w-3.5 h-3.5" /> Resume
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" /> Pause
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Calendar Controls */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button onClick={() => shiftCursor(-1)} className="btn-secondary p-2">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setCursor(DateTime.now())} className="btn-secondary py-1.5 px-3 text-xs">
              Today
            </button>
            <button onClick={() => shiftCursor(1)} className="btn-secondary p-2">
              <ChevronRight className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white ml-2">
              {view === 'day'
                ? cursor.toFormat('cccc, MMM d, yyyy')
                : view === 'week'
                ? `${cursor.startOf('week').toFormat('MMM d')} – ${cursor.endOf('week').toFormat('MMM d, yyyy')}`
                : cursor.toFormat('LLLL yyyy')}
            </h2>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {['day', 'week', 'month'].map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-all ${
                  view === v
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading schedule calendar..." />
        ) : view === 'day' ? (
          <div className="p-5 space-y-3">
            {(postsByDate[cursor.toFormat('yyyy-LL-dd')] || []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-10">
                No posts scheduled for {cursor.toFormat('MMM d, yyyy')}.
              </p>
            ) : (
              (postsByDate[cursor.toFormat('yyyy-LL-dd')] || [])
                .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
                .map((post) => (
                  <button
                    key={post.id}
                    onClick={() => openPostEdit(post)}
                    className="w-full text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-brand-400 dark:hover:border-brand-600 transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                        {DateTime.fromISO(post.scheduledAt).toFormat('h:mm a')}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                        {post.title || post.caption?.slice(0, 60)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {post.caption}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(post.platforms || []).map((p) => (
                        <Badge key={p} variant={p}>
                          {p}
                        </Badge>
                      ))}
                      <Badge>{post.status}</Badge>
                    </div>
                  </button>
                ))
            )}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="px-2 py-2.5 text-center">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 auto-rows-fr">
              {calendarDays.map((day) => {
                const key = day.toFormat('yyyy-LL-dd');
                const items = (postsByDate[key] || []).sort(
                  (a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)
                );
                const isToday = day.hasSame(DateTime.now(), 'day');
                const inMonth = view === 'week' || day.month === cursor.month;
                return (
                  <div
                    key={key}
                    className={`min-h-[110px] p-1.5 border-b border-r border-slate-100 dark:border-slate-800/80 ${
                      !inMonth ? 'opacity-45 bg-slate-50/50 dark:bg-slate-950/30' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1 px-1">
                      <span
                        className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                          isToday
                            ? 'bg-brand-600 text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {day.day}
                      </span>
                      {items.length > 0 && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          {items.length}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {items.slice(0, view === 'week' ? 8 : 3).map((post) => (
                        <button
                          key={post.id}
                          onClick={() => openPostEdit(post)}
                          className={`w-full text-left px-1.5 py-1 rounded-md text-[10px] font-medium truncate block transition-colors ${
                            post.status === 'Published'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : post.status === 'Failed'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                              : 'bg-brand-100 text-brand-800 dark:bg-brand-950/70 dark:text-brand-300 hover:bg-brand-200 dark:hover:bg-brand-900'
                          }`}
                          title={`${DateTime.fromISO(post.scheduledAt).toFormat('h:mm a')} — ${post.title || post.caption}`}
                        >
                          {DateTime.fromISO(post.scheduledAt).toFormat('HH:mm')}{' '}
                          {post.title || post.caption?.slice(0, 18)}
                        </button>
                      ))}
                      {items.length > (view === 'week' ? 8 : 3) && (
                        <button
                          onClick={() => {
                            setCursor(day);
                            setView('day');
                          }}
                          className="text-[10px] font-semibold text-brand-600 dark:text-brand-400 px-1.5"
                        >
                          +{items.length - (view === 'week' ? 8 : 3)} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Auto-Schedule Modal */}
      <Modal
        open={autoOpen}
        onClose={() => setAutoOpen(false)}
        title="Auto-Schedule Approved Posts"
        subtitle="Automatically distribute approved posts across your chosen dates and time slots without overlaps."
        size="lg"
        footer={
          <>
            <button onClick={() => setAutoOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              onClick={handleBulkSchedule}
              disabled={submitting}
              className="btn-primary"
            >
              {submitting ? 'Distributing...' : 'Schedule Approved Posts'}
            </button>
          </>
        }
      >
        <form onSubmit={handleBulkSchedule} className="space-y-4">
          <div>
            <label className="label">Campaign (optional — leave empty for all approved)</label>
            <select
              className="input"
              value={bulkForm.campaignId}
              onChange={(e) => setBulkForm({ ...bulkForm, campaignId: e.target.value })}
            >
              <option value="">All approved unscheduled posts ({approvedCount})</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.campaignName} ({c.totalPosts} posts)
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Start Date</label>
              <input
                type="date"
                className="input"
                value={bulkForm.startDate}
                onChange={(e) => setBulkForm({ ...bulkForm, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="label">End Date</label>
              <input
                type="date"
                className="input"
                value={bulkForm.endDate}
                onChange={(e) => setBulkForm({ ...bulkForm, endDate: e.target.value })}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Max Posts Per Day</label>
              <input
                type="number"
                min={1}
                max={24}
                className="input"
                value={bulkForm.postsPerDay}
                onChange={(e) => setBulkForm({ ...bulkForm, postsPerDay: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Timezone</label>
              <select
                className="input"
                value={bulkForm.timezone}
                onChange={(e) => setBulkForm({ ...bulkForm, timezone: e.target.value })}
              >
                {Array.from(new Set([bulkForm.timezone, ...COMMON_TIMEZONES])).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Publishing Time Slots</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {bulkForm.publishingTimes.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-xs font-semibold text-brand-700 dark:text-brand-300"
                >
                  {t}
                  <button type="button" onClick={() => removeTimeSlot(t)}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="time"
                className="input max-w-[160px]"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
              />
              <button type="button" onClick={addTimeSlot} className="btn-secondary text-xs">
                <Plus className="w-4 h-4" /> Add Time
              </button>
            </div>
          </div>

          <div>
            <span className="label">Platforms</span>
            <div className="grid grid-cols-2 gap-2.5">
              {['instagram', 'facebook'].map((p) => {
                const active = bulkForm.platforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`py-2.5 rounded-xl border text-sm font-medium capitalize transition-all ${
                      active
                        ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-500 text-brand-700 dark:text-brand-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Scheduled Post Modal */}
      <Modal
        open={Boolean(editingPost)}
        onClose={() => setEditingPost(null)}
        title="Manage Scheduled Post"
        subtitle={editingPost?.title || 'Edit date, time, or cancel publishing.'}
        size="md"
        footer={
          editingPost && (
            <>
              <button
                onClick={() => handleCancelScheduled(editingPost.id)}
                className="btn-danger mr-auto text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Cancel Schedule
              </button>
              <button onClick={() => setEditingPost(null)} className="btn-secondary">
                Close
              </button>
              {editingPost.status !== 'Published' && (
                <button onClick={handleRescheduleSave} className="btn-primary">
                  Save Time
                </button>
              )}
            </>
          )
        }
      >
        {editingPost && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge>{editingPost.status}</Badge>
              {(editingPost.platforms || []).map((p) => (
                <Badge key={p} variant={p}>
                  {p}
                </Badge>
              ))}
              {editingPost.isDemo && <Badge variant="demo">DEMO</Badge>}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
              {editingPost.caption}
            </p>
            {editingPost.status !== 'Published' && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Scheduled Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    className="input"
                    value={editDateTime}
                    onChange={(e) => setEditDateTime(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Timezone</label>
                  <select
                    className="input"
                    value={editTimezone}
                    onChange={(e) => setEditTimezone(e.target.value)}
                  >
                    {Array.from(new Set([editTimezone, ...COMMON_TIMEZONES])).map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
