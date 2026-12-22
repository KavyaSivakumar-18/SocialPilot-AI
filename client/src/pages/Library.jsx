import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  CheckCheck,
  Edit3,
  Hash,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { DateTime } from 'luxon';
import Badge from '../components/common/Badge.jsx';
import Modal from '../components/common/Modal.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { getErrorMessage, resolveMediaUrl } from '../services/api.js';

const STATUSES = [
  'All',
  'Draft',
  'Generated',
  'Pending Approval',
  'Approved',
  'Scheduled',
  'Publishing',
  'Published',
  'Failed',
  'Cancelled',
];

const CONTENT_TYPES = [
  'All',
  'Promotional posts',
  'Educational posts',
  'Informational posts',
  'Motivational posts',
  'Product advertisements',
  'Festival and event posts',
  'Reels ideas',
];

export default function Library() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    status: searchParams.get('status') || 'All',
    platform: 'All',
    contentType: 'All',
    search: '',
  });
  const [selectedIds, setSelectedIds] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const [editPost, setEditPost] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  const [schedulePost, setSchedulePost] = useState(null);
  const [scheduleAt, setScheduleAt] = useState('');
  const [scheduleTz, setScheduleTz] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [scheduling, setScheduling] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    caption: '',
    description: '',
    hashtags: '',
    callToAction: '',
    contentType: 'Promotional posts',
    platforms: ['instagram', 'facebook'],
  });

  const handleCreatePost = async (status) => {
    if (!createForm.caption.trim()) {
      toast.warning('Caption is required.');
      return;
    }
    setCreating(true);
    try {
      const payload = {
        ...createForm,
        caption: createForm.caption.trim(),
        hashtags: createForm.hashtags
          .split(/[\s,]+/)
          .filter(Boolean)
          .map((t) => (t.startsWith('#') ? t : `#${t}`)),
        status,
      };
      const res = await api.post('/posts', payload);
      setPosts((prev) => [res.data.post, ...prev]);
      toast.success(status === 'Draft' ? 'Post saved as draft!' : 'Post submitted for approval!');
      setCreateOpen(false);
      setCreateForm({
        title: '',
        caption: '',
        description: '',
        hashtags: '',
        callToAction: '',
        contentType: 'Promotional posts',
        platforms: ['instagram', 'facebook'],
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 150 };
      if (filters.status !== 'All') params.status = filters.status;
      if (filters.platform !== 'All') params.platform = filters.platform;
      if (filters.contentType !== 'All') params.contentType = filters.contentType;
      if (filters.search.trim()) params.search = filters.search.trim();
      const res = await api.get('/posts', { params });
      setPosts(res.data.posts || []);
      setSelectedIds([]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  useEffect(() => {
    const urlStatus = searchParams.get('status');
    if (urlStatus && urlStatus !== filters.status) {
      setFilters((f) => ({ ...f, status: urlStatus }));
    }
  }, [searchParams]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    if (key === 'status') {
      if (value === 'All') {
        searchParams.delete('status');
        setSearchParams(searchParams, { replace: true });
      } else {
        setSearchParams({ status: value }, { replace: true });
      }
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === posts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(posts.map((p) => p.id));
    }
  };

  const handleStatusAction = async (post, action) => {
    setBusyId(post.id);
    try {
      const res = await api.post(`/posts/${post.id}/${action}`);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.data.post : p)));
      toast.success(`Post ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'regenerated'}.`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkStatus = async (status) => {
    if (!selectedIds.length) return;
    try {
      await api.post('/posts/bulk-status', { postIds: selectedIds, status });
      toast.success(`Updated ${selectedIds.length} posts to ${status}.`);
      fetchPosts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handlePublishNow = async (post) => {
    setBusyId(post.id);
    try {
      const res = await api.post(`/schedule/${post.id}/publish-now`);
      const updated = res.data.post;
      setPosts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
      if (updated.status === 'Published') {
        toast.success(
          updated.isDemo
            ? 'Post published in DEMO MODE (simulated).'
            : 'Post published to connected platform(s)!'
        );
      } else {
        toast.error(updated.errorMessage || `Publish status: ${updated.status}`);
      }
      window.dispatchEvent(new CustomEvent('socialpilot:notifications-updated'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (post) => {
    setEditPost(post);
    setEditForm({
      title: post.title || '',
      caption: post.caption || '',
      description: post.description || '',
      hashtags: (post.hashtags || []).join(' '),
      callToAction: post.callToAction || '',
      platforms: post.platforms || ['instagram'],
      contentType: post.contentType || 'Promotional posts',
      mediaUrl: post.mediaUrl || '',
      mediaType: post.mediaType || 'none',
    });
  };

  const saveEdit = async () => {
    if (!editPost) return;
    setSaving(true);
    try {
      const payload = {
        ...editForm,
        hashtags: editForm.hashtags
          .split(/[\s,]+/)
          .filter(Boolean)
          .map((t) => (t.startsWith('#') ? t : `#${t}`)),
      };
      const res = await api.put(`/posts/${editPost.id}`, payload);
      setPosts((prev) => prev.map((p) => (p.id === editPost.id ? res.data.post : p)));
      toast.success('Post updated!');
      setEditPost(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openSchedule = (post) => {
    setSchedulePost(post);
    const defaultDt = post.scheduledAt
      ? DateTime.fromISO(post.scheduledAt).toFormat("yyyy-LL-dd'T'HH:mm")
      : DateTime.now().plus({ hours: 2 }).toFormat("yyyy-LL-dd'T'HH:mm");
    setScheduleAt(defaultDt);
    setScheduleTz(post.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  };

  const confirmSchedule = async () => {
    if (!schedulePost || !scheduleAt) return;
    setScheduling(true);
    try {
      const res = await api.post('/schedule/single', {
        postId: schedulePost.id,
        localDateTime: scheduleAt,
        timezone: scheduleTz,
      });
      setPosts((prev) => prev.map((p) => (p.id === schedulePost.id ? res.data.post : p)));
      toast.success('Post scheduled!');
      setSchedulePost(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setScheduling(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/posts/${deleteTarget.id}`);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      toast.success('Post deleted.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Content Library</h1>
          <p className="page-subtitle">
            Review, edit, approve, reject, regenerate, and schedule every generated post.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setCreateOpen(true)} className="btn-secondary">
            <Plus className="w-4 h-4" />
            New Post / Draft
          </button>
          <Link to="/creator" className="btn-primary">
            <Sparkles className="w-4 h-4" />
            Generate More
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="input pl-9"
            placeholder="Search title or caption..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />
        </div>
        <select
          className="input"
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={filters.platform}
          onChange={(e) => updateFilter('platform', e.target.value)}
        >
          <option value="All">Platform: All</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
        </select>
        <select
          className="input"
          value={filters.contentType}
          onChange={(e) => updateFilter('contentType', e.target.value)}
        >
          {CONTENT_TYPES.map((t) => (
            <option key={t} value={t}>
              Type: {t}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Toolbar */}
      {posts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedIds.length === posts.length && posts.length > 0}
              onChange={toggleSelectAll}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            {selectedIds.length > 0
              ? `${selectedIds.length} selected`
              : `Select all (${posts.length})`}
          </label>
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleBulkStatus('Approved')}
                className="btn-primary py-1.5 px-3 text-xs"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Approve Selected
              </button>
              <button
                onClick={() => handleBulkStatus('Cancelled')}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                <X className="w-3.5 h-3.5" />
                Reject / Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* Grid */}
      {loading ? (
        <LoadingSpinner label="Loading content library..." />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No posts match your filters"
          description="Generate a new batch of AI content or adjust your filters to see existing posts."
          action={
            <Link to="/creator" className="btn-primary">
              Open AI Content Creator
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {posts.map((post) => {
            const mediaSrc = resolveMediaUrl(post.mediaUrl);
            const selected = selectedIds.includes(post.id);
            const isBusy = busyId === post.id;
            const canApprove = ['Draft', 'Generated', 'Pending Approval', 'Cancelled', 'Failed'].includes(post.status);
            const canSchedule = ['Approved', 'Scheduled', 'Failed'].includes(post.status);

            return (
              <div
                key={post.id}
                className={`card overflow-hidden flex flex-col transition-all ${
                  selected ? 'ring-2 ring-brand-500 border-brand-500' : ''
                }`}
              >
                {/* Media Header */}
                <div className="relative h-44 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  {mediaSrc && post.mediaType === 'video' ? (
                    <video src={mediaSrc} className="w-full h-full object-cover" muted controls />
                  ) : mediaSrc ? (
                    <img src={mediaSrc} alt={post.title || 'Post media'} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-600 p-4 text-center">
                      {post.contentType === 'Reels ideas' ? (
                        <Video className="w-8 h-8 mb-1.5" />
                      ) : (
                        <ImageIcon className="w-8 h-8 mb-1.5" />
                      )}
                      <span className="text-xs font-medium">No media attached</span>
                      <span className="text-[11px] opacity-80 mt-0.5 line-clamp-2">
                        {post.imagePrompt || 'Attach from Image or Video Studio'}
                      </span>
                    </div>
                  )}

                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSelect(post.id)}
                      className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 bg-white shadow"
                    />
                    {post.isDemo && <Badge variant="demo">DEMO</Badge>}
                  </div>
                  <div className="absolute top-3 right-3">
                    <Badge>{post.status}</Badge>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 flex flex-col space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                      {post.title || 'Untitled post'}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                    {post.caption}
                  </p>
                  {post.hashtags?.length > 0 && (
                    <p className="text-[11px] text-sky-600 dark:text-sky-400 line-clamp-1">
                      {post.hashtags.join(' ')}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(post.platforms || []).map((pl) => (
                      <Badge key={pl} variant={pl}>
                        {pl}
                      </Badge>
                    ))}
                    <Badge variant="Draft">{post.contentType || 'General'}</Badge>
                  </div>

                  {post.scheduledAt && (
                    <p className="text-[11px] text-sky-700 dark:text-sky-300 font-medium flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {DateTime.fromISO(post.scheduledAt).toFormat('MMM d, yyyy · h:mm a')}
                    </p>
                  )}

                  {post.errorMessage && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 rounded-lg line-clamp-2">
                      {post.errorMessage}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="pt-3 mt-auto border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                    {canApprove && (
                      <button
                        disabled={isBusy}
                        onClick={() => handleStatusAction(post, 'approve')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    )}
                    {canSchedule && (
                      <>
                        <button
                          onClick={() => openSchedule(post)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-xs font-medium"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          Schedule
                        </button>
                        {post.approvedAt && (
                          <button
                            disabled={isBusy}
                            onClick={() => handlePublishNow(post)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/50 dark:hover:bg-brand-900/50 text-brand-700 dark:text-brand-300 text-xs font-medium"
                            title="Publish approved post immediately"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Publish
                          </button>
                        )}
                      </>
                    )}
                    {post.status !== 'Published' && post.status !== 'Cancelled' && (
                      <button
                        disabled={isBusy}
                        onClick={() => handleStatusAction(post, 'reject')}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-medium"
                        title="Reject post"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => openEdit(post)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      title="Edit post"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      disabled={isBusy}
                      onClick={() => handleStatusAction(post, 'regenerate')}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      title="Regenerate caption with AI"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => setDeleteTarget(post)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 ml-auto"
                      title="Delete post"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      <Modal
        open={Boolean(editPost)}
        onClose={() => setEditPost(null)}
        title="Edit Post"
        size="lg"
        footer={
          <>
            <button onClick={() => setEditPost(null)} className="btn-secondary">
              Cancel
            </button>
            <button onClick={saveEdit} disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Title</label>
            <input
              className="input"
              value={editForm.title || ''}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Caption</label>
            <textarea
              rows={4}
              className="input resize-none"
              value={editForm.caption || ''}
              onChange={(e) => setEditForm({ ...editForm, caption: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              rows={2}
              className="input resize-none"
              value={editForm.description || ''}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Hashtags (space separated)</label>
            <input
              className="input"
              value={editForm.hashtags || ''}
              onChange={(e) => setEditForm({ ...editForm, hashtags: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Call to Action</label>
            <input
              className="input"
              value={editForm.callToAction || ''}
              onChange={(e) => setEditForm({ ...editForm, callToAction: e.target.value })}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Media URL</label>
              <input
                className="input"
                placeholder="https://... or /uploads/..."
                value={editForm.mediaUrl || ''}
                onChange={(e) => setEditForm({ ...editForm, mediaUrl: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Media Type</label>
              <select
                className="input"
                value={editForm.mediaType || 'none'}
                onChange={(e) => setEditForm({ ...editForm, mediaType: e.target.value })}
              >
                <option value="none">None</option>
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </div>
          </div>
        </div>
      </Modal>

      {/* Schedule Individual Post Modal */}
      <Modal
        open={Boolean(schedulePost)}
        onClose={() => setSchedulePost(null)}
        title="Schedule Post"
        subtitle="Only approved posts are published automatically at the scheduled time."
        size="sm"
        footer={
          <>
            <button onClick={() => setSchedulePost(null)} className="btn-secondary">
              Cancel
            </button>
            <button onClick={confirmSchedule} disabled={scheduling} className="btn-primary">
              {scheduling ? 'Scheduling...' : 'Confirm Schedule'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Date &amp; Time</label>
            <input
              type="datetime-local"
              className="input"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Timezone (IANA)</label>
            <input
              className="input"
              value={scheduleTz}
              onChange={(e) => setScheduleTz(e.target.value)}
              placeholder="e.g. Asia/Kolkata, America/New_York, UTC"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Manual Post"
        subtitle="Save as a Draft or submit directly to Pending Approval."
        size="lg"
        footer={
          <>
            <button onClick={() => setCreateOpen(false)} className="btn-secondary" disabled={creating}>
              Cancel
            </button>
            <button
              onClick={() => handleCreatePost('Draft')}
              className="btn-secondary"
              disabled={creating}
            >
              {creating ? 'Saving...' : 'Save as Draft'}
            </button>
            <button
              onClick={() => handleCreatePost('Pending Approval')}
              className="btn-primary"
              disabled={creating}
            >
              Submit for Approval
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Title</label>
            <input
              className="input"
              placeholder="Post title"
              value={createForm.title}
              onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Caption *</label>
            <textarea
              rows={4}
              className="input resize-none"
              placeholder="Write your caption..."
              value={createForm.caption}
              onChange={(e) => setCreateForm({ ...createForm, caption: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Description (optional)</label>
            <textarea
              rows={2}
              className="input resize-none"
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Hashtags (space separated)</label>
              <input
                className="input"
                placeholder="#brand #launch"
                value={createForm.hashtags}
                onChange={(e) => setCreateForm({ ...createForm, hashtags: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Call to Action</label>
              <input
                className="input"
                placeholder="Shop now via link in bio"
                value={createForm.callToAction}
                onChange={(e) => setCreateForm({ ...createForm, callToAction: e.target.value })}
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Content Type</label>
              <select
                className="input"
                value={createForm.contentType}
                onChange={(e) => setCreateForm({ ...createForm, contentType: e.target.value })}
              >
                {CONTENT_TYPES.filter((t) => t !== 'All').map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="label">Platforms</span>
              <div className="grid grid-cols-2 gap-2">
                {['instagram', 'facebook'].map((p) => {
                  const active = createForm.platforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? createForm.platforms.filter((x) => x !== p)
                          : [...createForm.platforms, p];
                        setCreateForm({ ...createForm, platforms: next.length ? next : [p] });
                      }}
                      className={`py-2 rounded-xl border text-xs font-medium capitalize ${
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
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete post?"
        message="This will permanently delete the post from your Content Library. Scheduled publishing for it will be stopped."
        confirmLabel="Delete"
        danger
        loading={deleting}
      />
    </div>
  );
}
