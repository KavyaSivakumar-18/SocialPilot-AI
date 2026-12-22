import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import Modal from '../components/common/Modal.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { getErrorMessage, resolveMediaUrl } from '../services/api.js';

const ASPECT_RATIOS = [
  { id: '1:1', label: 'Square (1:1)', desc: 'Instagram Feed' },
  { id: '4:5', label: 'Portrait (4:5)', desc: 'Instagram Portrait' },
  { id: '9:16', label: 'Vertical (9:16)', desc: 'Reels / Stories' },
  { id: '16:9', label: 'Landscape (16:9)', desc: 'Facebook Wide' },
];

export default function Images() {
  const toast = useToast();
  const [configStatus, setConfigStatus] = useState(null);
  const [assets, setAssets] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [errorRetryable, setErrorRetryable] = useState(false);

  const [previewAsset, setPreviewAsset] = useState(null);
  const [assignAsset, setAssignAsset] = useState(null);
  const [selectedPostId, setSelectedPostId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadData = async () => {
    try {
      const [statusRes, mediaRes, postsRes] = await Promise.all([
        api.get('/settings/status'),
        api.get('/media?type=image'),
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
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGenerate = async (e, overridePrompt, overrideRatio) => {
    if (e) e.preventDefault();
    if (generating) return; // Prevent duplicate image records
    const targetPrompt = (overridePrompt ?? prompt).trim();
    const targetRatio = overrideRatio ?? aspectRatio;
    if (!targetPrompt) {
      setError('Please describe the image you want to generate.');
      return;
    }
    setError('');
    setErrorRetryable(false);
    setGenerating(true);
    try {
      const res = await api.post('/ai/generate-image', {
        prompt: targetPrompt,
        aspectRatio: targetRatio,
      });
      setAssets((prev) => [res.data.asset, ...prev]);
      toast.success('Image generated and saved to gallery!');
    } catch (err) {
      const status = err?.response?.status;
      const retryable = Boolean(
        err?.response?.data?.retryable || status === 503 || status === 504 || status === 500
      );
      const msg = getErrorMessage(err, 'Image generation failed.');
      setError(msg);
      setErrorRetryable(retryable);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'image');
      formData.append('aspectRatio', aspectRatio);
      const res = await api.post('/media/upload', formData);
      setAssets((prev) => [res.data.asset, ...prev]);
      toast.success('Image uploaded to your gallery.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Image upload failed.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/media/${id}`);
      setAssets((prev) => prev.filter((a) => a.id !== id));
      toast.success('Image deleted.');
      if (previewAsset?.id === id) setPreviewAsset(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAssign = async () => {
    if (!assignAsset || !selectedPostId) return;
    setAssigning(true);
    try {
      await api.post(`/media/${assignAsset.id}/assign`, { postId: selectedPostId });
      toast.success('Image attached to post!');
      setAssignAsset(null);
      setSelectedPostId('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading image studio..." />;

  const imageApiMissing = configStatus && !configStatus.imageApiConfigured;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">AI Image Studio</h1>
          <p className="page-subtitle">
            Generate square, portrait, or landscape marketing visuals or upload your own.
          </p>
        </div>
        <label className="btn-secondary cursor-pointer">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? 'Uploading...' : 'Upload Image'}
          <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
        </label>
      </div>

      {configStatus && configStatus.imageApiConfigured && configStatus.imageProvider === 'gemini' && (
        <div className="card p-4 border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              {configStatus.imageVertexOnlyWarning
                ? `Configured model "${configStatus.imageModel}" requires Vertex AI`
                : 'Google AI Studio Image Quota Notice'}
            </p>
            <p className="text-amber-800 dark:text-amber-300/90 leading-relaxed">
              {configStatus.imageVertexOnlyWarning ? (
                <>
                  <code className="font-mono text-xs">{configStatus.imageModel}</code> uses{' '}
                  <code className="font-mono text-xs">generateImages</code>, which is only supported on Vertex AI / Gemini Enterprise Agent Platform — not Google AI Studio API keys.{' '}
                </>
              ) : null}
              AI image models on Google AI Studio (<code className="font-mono text-xs">gemini-2.5-flash-image</code>,{' '}
              <code className="font-mono text-xs">gemini-3.1-flash-lite-image</code>) also require billing/image quota (free-tier keys return HTTP <code className="font-mono text-xs">429</code>). Manual <strong>Upload Image</strong> above is fully working and can be attached directly to any post.
            </p>
          </div>
        </div>
      )}

      {imageApiMissing && (
        <div className="card p-4 border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              Image Generation API Not Configured
            </p>
            <p className="text-amber-800 dark:text-amber-300/90 mt-0.5">
              To generate real AI images, configure{' '}
              <code className="font-mono text-xs">IMAGE_API_PROVIDER</code> (<code className="font-mono text-xs">gemini</code> or{' '}
              <code className="font-mono text-xs">openai</code>) and the matching key (
              <code className="font-mono text-xs">GEMINI_API_KEY</code> or{' '}
              <code className="font-mono text-xs">OPENAI_API_KEY</code>) in{' '}
              <code className="font-mono text-xs">server/.env</code>. SocialPilot AI never fakes
              generated images. You can still upload your own images above.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleGenerate} className="card p-6 space-y-4">
        <div>
          <label className="label" htmlFor="imgPrompt">
            Image Prompt
          </label>
          <textarea
            id="imgPrompt"
            rows={3}
            className="input resize-none"
            placeholder="Minimalist product shot of iced cold brew coffee bottle on warm travertine stone, morning sunlight shadows, editorial commercial photography"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </div>

        <div>
          <span className="label">Aspect Ratio</span>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {ASPECT_RATIOS.map((ratio) => (
              <button
                key={ratio.id}
                type="button"
                onClick={() => setAspectRatio(ratio.id)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  aspectRatio === ratio.id
                    ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-500 text-brand-700 dark:text-brand-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <p className="text-sm font-semibold">{ratio.label}</p>
                <p className="text-[11px] opacity-80">{ratio.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs space-y-2.5">
            <p>{error}</p>
            {errorRetryable && (
              <button
                type="button"
                disabled={generating}
                onClick={() => handleGenerate(null, prompt, aspectRatio)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry with same prompt
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={generating} className="btn-primary">
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating image...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Image
              </>
            )}
          </button>
        </div>
      </form>

      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
          Image Gallery ({assets.length})
        </h2>

        {assets.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title="No images in your gallery yet"
            description="Generate a visual using a configured AI image API or upload your own product photography."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {assets.map((asset) => {
              const src = resolveMediaUrl(asset.url);
              return (
                <div key={asset.id} className="card card-hover overflow-hidden flex flex-col">
                  <div className="aspect-square bg-slate-100 dark:bg-slate-800 relative group overflow-hidden">
                    <img
                      src={src}
                      alt={asset.prompt || asset.filename}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        onClick={() => setPreviewAsset(asset)}
                        className="p-2 rounded-xl bg-white/90 text-slate-900 hover:bg-white"
                        title="Preview"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <a
                        href={src}
                        download={asset.filename || 'socialpilot-image.png'}
                        className="p-2 rounded-xl bg-white/90 text-slate-900 hover:bg-white"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col">
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 flex-1">
                      {asset.prompt || asset.filename}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{asset.aspectRatio || 'auto'}</span>
                      <span className="uppercase">{asset.source === 'ai-generated' ? asset.provider || 'AI' : 'Uploaded'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => {
                          setAssignAsset(asset);
                          setSelectedPostId(posts[0]?.id || '');
                        }}
                        className="btn-secondary flex-1 py-1.5 px-2 text-xs"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Use in post
                      </button>
                      {asset.prompt && (
                        <>
                          <button
                            onClick={() => {
                              setPrompt(asset.prompt);
                              setAspectRatio(asset.aspectRatio || '1:1');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                              toast.info('Prompt loaded above — edit and regenerate.');
                            }}
                            className="btn-ghost p-1.5 text-xs"
                            title="Edit prompt"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleGenerate(null, asset.prompt, asset.aspectRatio)}
                            className="btn-ghost p-1.5"
                            title="Regenerate"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDelete(asset.id)}
                        className="btn-ghost p-1.5 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Delete"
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
      </div>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewAsset)}
        onClose={() => setPreviewAsset(null)}
        title="Image Preview"
        size="lg"
        footer={
          previewAsset && (
            <>
              <a
                href={resolveMediaUrl(previewAsset.url)}
                download={previewAsset.filename || 'socialpilot-image.png'}
                className="btn-secondary"
              >
                <Download className="w-4 h-4" />
                Download
              </a>
              <button
                onClick={() => {
                  setAssignAsset(previewAsset);
                  setSelectedPostId(posts[0]?.id || '');
                  setPreviewAsset(null);
                }}
                className="btn-primary"
              >
                <Link2 className="w-4 h-4" />
                Assign to Post
              </button>
            </>
          )
        }
      >
        {previewAsset && (
          <div className="space-y-3">
            <img
              src={resolveMediaUrl(previewAsset.url)}
              alt={previewAsset.prompt || previewAsset.filename}
              className="w-full max-h-[60vh] object-contain rounded-xl bg-slate-100 dark:bg-slate-950"
            />
            {previewAsset.prompt && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <strong>Prompt:</strong> {previewAsset.prompt}
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Assign to Post Modal */}
      <Modal
        open={Boolean(assignAsset)}
        onClose={() => setAssignAsset(null)}
        title="Attach Image to Post"
        subtitle="Select a post from your Content Library."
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
              {assigning ? 'Attaching...' : 'Attach Image'}
            </button>
          </>
        }
      >
        {posts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No posts found. Create posts in the AI Content Creator first.
          </p>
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
