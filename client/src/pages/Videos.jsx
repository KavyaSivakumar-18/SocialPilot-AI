import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Film,
  Link2,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import Modal from '../components/common/Modal.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { getErrorMessage, resolveMediaUrl } from '../services/api.js';

export default function Videos() {
  const toast = useToast();
  const [configStatus, setConfigStatus] = useState(null);
  const [assets, setAssets] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [prompt, setPrompt] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(5);
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const [conceptTopic, setConceptTopic] = useState('');
  const [conceptLoading, setConceptLoading] = useState(false);
  const [concepts, setConcepts] = useState(null);

  const [assignAsset, setAssignAsset] = useState(null);
  const [selectedPostId, setSelectedPostId] = useState('');
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [statusRes, mediaRes, postsRes] = await Promise.all([
          api.get('/settings/status'),
          api.get('/media?type=video'),
          api.get('/posts?limit=100'),
        ]);
        setConfigStatus(statusRes.data);
        setAssets(mediaRes.data.assets || []);
        setPosts(postsRes.data.posts || []);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleGenerateVideo = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('Enter a video generation prompt.');
      return;
    }
    setError('');
    setGenerating(true);
    try {
      const res = await api.post('/ai/generate-video', {
        prompt: prompt.trim(),
        durationSeconds: Number(durationSeconds),
        aspectRatio,
      });
      if (res.data.asset) {
        setAssets((prev) => [res.data.asset, ...prev]);
        toast.success('Video generated and saved!');
      } else {
        toast.info(res.data.message || 'Video generation job submitted.');
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Video generation unavailable.');
      setError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateConcepts = async (e) => {
    e.preventDefault();
    if (!conceptTopic.trim()) return;
    setConceptLoading(true);
    setConcepts(null);
    try {
      const res = await api.post('/ai/video-concepts', {
        topic: conceptTopic.trim(),
        aspectRatio,
      });
      setConcepts(res.data.concepts || []);
      toast.success('Reels concepts generated!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not generate video concepts.'));
    } finally {
      setConceptLoading(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'video');
      formData.append('aspectRatio', aspectRatio);
      const res = await api.post('/media/upload', formData);
      setAssets((prev) => [res.data.asset, ...prev]);
      toast.success('Video uploaded to your library.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Video upload failed.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/media/${id}`);
      setAssets((prev) => prev.filter((a) => a.id !== id));
      toast.success('Video deleted.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAssign = async () => {
    if (!assignAsset || !selectedPostId) return;
    setAssigning(true);
    try {
      await api.post(`/media/${assignAsset.id}/assign`, { postId: selectedPostId });
      toast.success('Video attached to post!');
      setAssignAsset(null);
      setSelectedPostId('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading video studio..." />;

  const videoApiMissing = configStatus && !configStatus.videoApiConfigured;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">AI Video Studio</h1>
          <p className="page-subtitle">
            Generate short promotional videos &amp; Reels concepts, or upload your own MP4 videos.
          </p>
        </div>
        <label className="btn-primary cursor-pointer">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? 'Uploading...' : 'Upload Video (MP4/MOV)'}
          <input
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={handleUpload}
          />
        </label>
      </div>

      {videoApiMissing && (
        <div className="card p-4 border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              Video Generation API Not Configured
            </p>
            <p className="text-amber-800 dark:text-amber-300/90 mt-0.5">
              Set <code className="font-mono text-xs">VIDEO_API_PROVIDER</code> (
              <code className="font-mono text-xs">runway</code> or{' '}
              <code className="font-mono text-xs">veo</code>) and the corresponding API key in{' '}
              <code className="font-mono text-xs">server/.env</code> to enable automated AI video
              rendering. Until configured, you can upload your own videos above and attach them to
              scheduled posts or Reels.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Video Generation Form */}
        <form onSubmit={handleGenerateVideo} className="card p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Video className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            Text-to-Video Generation
          </h2>

          <div>
            <label className="label" htmlFor="videoPrompt">
              Video Prompt
            </label>
            <textarea
              id="videoPrompt"
              rows={3}
              className="input resize-none"
              placeholder="Slow-motion pour of iced latte over crystal ice cubes in a sunlit cafe, smooth dolly zoom, upbeat lifestyle commercial feel"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="videoRatio">
                Format
              </label>
              <select
                id="videoRatio"
                className="input"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
              >
                <option value="9:16">Vertical 9:16 (Reels)</option>
                <option value="16:9">Landscape 16:9 (Feed)</option>
                <option value="1:1">Square 1:1</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="videoDur">
                Duration
              </label>
              <select
                id="videoDur"
                className="input"
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
              >
                <option value={5}>5 seconds</option>
                <option value={8}>8 seconds</option>
                <option value={10}>10 seconds</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
              {error}
            </div>
          )}

          <button type="submit" disabled={generating} className="btn-primary w-full">
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Rendering video...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Video
              </>
            )}
          </button>
        </form>

        {/* Reels Concept Generator */}
        <div className="card p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-pink-600 dark:text-pink-400" />
            Reels &amp; Promo Concept Ideas
          </h2>
          <form onSubmit={handleGenerateConcepts} className="flex gap-2">
            <input
              className="input flex-1"
              placeholder="Topic for Reels ideas (e.g. Summer skincare routine)"
              value={conceptTopic}
              onChange={(e) => setConceptTopic(e.target.value)}
            />
            <button type="submit" disabled={conceptLoading} className="btn-secondary shrink-0">
              {conceptLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Brainstorm'}
            </button>
          </form>

          {concepts && concepts.length > 0 ? (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {concepts.map((c, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.title}</p>
                    <button
                      onClick={() => setPrompt(c.visualPrompt || c.script || c.title)}
                      className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline shrink-0"
                    >
                      Use prompt
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{c.hook}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{c.script}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              Requires <code className="font-mono">GEMINI_API_KEY</code>. Generate ready-to-shoot
              hooks, scripts, and visual prompts for Reels.
            </p>
          )}
        </div>
      </div>

      {/* Video Library */}
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
          Video Library ({assets.length})
        </h2>

        {assets.length === 0 ? (
          <EmptyState
            icon={Video}
            title="No videos uploaded or generated yet"
            description="Upload an MP4/MOV video or configure a video generation provider to build your Reels library."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assets.map((asset) => {
              const src = resolveMediaUrl(asset.url);
              return (
                <div key={asset.id} className="card overflow-hidden flex flex-col">
                  <div className="aspect-video bg-slate-950 relative">
                    <video src={src} controls className="w-full h-full object-contain" />
                  </div>
                  <div className="p-4 space-y-2.5 flex-1 flex flex-col">
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 flex-1">
                      {asset.prompt || asset.filename}
                    </p>
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => {
                          setAssignAsset(asset);
                          setSelectedPostId(posts[0]?.id || '');
                        }}
                        className="btn-secondary flex-1 py-1.5 text-xs"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Use in post
                      </button>
                      <a
                        href={src}
                        download={asset.filename || 'socialpilot-video.mp4'}
                        className="btn-ghost p-1.5"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => handleDelete(asset.id)}
                        className="btn-ghost p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(assignAsset)}
        onClose={() => setAssignAsset(null)}
        title="Attach Video to Post"
        size="md"
        footer={
          <>
            <button onClick={() => setAssignAsset(null)} className="btn-secondary">
              Cancel
            </button>
            <button
              onClick={handleAssign}
              disabled={!selectedPostId || assigning}
              className="btn-primary"
            >
              {assigning ? 'Attaching...' : 'Attach Video'}
            </button>
          </>
        }
      >
        {posts.length === 0 ? (
          <p className="text-sm text-slate-500">No posts available yet.</p>
        ) : (
          <select
            className="input"
            value={selectedPostId}
            onChange={(e) => setSelectedPostId(e.target.value)}
          >
            {posts.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.status}] {(p.title || p.caption || 'Untitled').slice(0, 65)}
              </option>
            ))}
          </select>
        )}
      </Modal>
    </div>
  );
}
