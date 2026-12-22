import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Hash,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Video,
} from 'lucide-react';
import Badge from '../components/common/Badge.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api, { getErrorMessage } from '../services/api.js';

const CONTENT_TYPES = [
  'Promotional posts',
  'Educational posts',
  'Informational posts',
  'Motivational posts',
  'Product advertisements',
  'Festival and event posts',
  'Reels ideas',
];

const TONES = [
  'Professional',
  'Friendly & Casual',
  'Bold & Energetic',
  'Luxury & Refined',
  'Playful & Witty',
  'Inspirational',
  'Educational & Clear',
];

const LANGUAGES = [
  'English',
  'Spanish',
  'Hindi',
  'French',
  'German',
  'Portuguese',
  'Arabic',
  'Japanese',
];

const TABS = [
  { id: 'captions', label: 'Captions', icon: MessageSquareText },
  { id: 'hashtags', label: 'Hashtags', icon: Hash },
  { id: 'ideas', label: 'Content Ideas', icon: Lightbulb },
  { id: 'instagram', label: 'Instagram Content', icon: Sparkles },
  { id: 'facebook', label: 'Facebook Content', icon: Sparkles },
  { id: 'bulk', label: 'Bulk Generation (1–100)', icon: Layers },
];

function CopyButton({ text, label = 'Copy', className = '' }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy text.');
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`btn-ghost py-1.5 px-2.5 text-xs ${className}`}
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

export default function Creator() {
  const toast = useToast();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('bulk');
  const [aiStatus, setAiStatus] = useState(null);

  // Quick-tools shared form state
  const [quickForm, setQuickForm] = useState({
    brandName: '',
    industry: '',
    topic: '',
    targetAudience: '',
    contentType: 'Promotional posts',
    tone: 'Friendly & Casual',
    language: 'English',
    platform: 'instagram',
    captionCount: 5,
    hashtagCount: 15,
    ideaCount: 8,
  });

  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [quickRetryable, setQuickRetryable] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState(null);
  const [bulkRetryable, setBulkRetryable] = useState(false);
  const [captionsResult, setCaptionsResult] = useState(null);
  const [hashtagsResult, setHashtagsResult] = useState(null);
  const [ideasResult, setIdeasResult] = useState(null);
  const [instagramResult, setInstagramResult] = useState(null);
  const [facebookResult, setFacebookResult] = useState(null);
  const [savingPost, setSavingPost] = useState(false);

  // Bulk campaign form state (preserved from original)
  const [form, setForm] = useState({
    campaignName: '',
    brandName: '',
    industry: '',
    topic: '',
    targetAudience: '',
    language: 'English',
    contentType: 'Promotional posts',
    count: 5,
    tone: 'Professional',
    platforms: ['instagram', 'facebook'],
    useDemoTemplates: false,
  });
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/ai/status')
      .then((res) => setAiStatus(res.data))
      .catch(() => {});
  }, []);

  const togglePlatform = (platform) => {
    setForm((prev) => {
      const exists = prev.platforms.includes(platform);
      const next = exists
        ? prev.platforms.filter((p) => p !== platform)
        : [...prev.platforms, platform];
      return { ...prev, platforms: next.length ? next : [platform] };
    });
  };

  const runQuickGeneration = async (e, tabOverride) => {
    if (e) e.preventDefault();
    if (quickLoading) return; // Prevent duplicate submissions
    const tab = tabOverride || activeTab;
    setQuickError('');
    setQuickRetryable(false);
    setFallbackNotice(null);

    if (!quickForm.topic.trim()) {
      setQuickError('Please enter a topic or campaign goal.');
      return;
    }

    const checkFallback = (data) => {
      if (data?.fallbackUsed && data?.modelUsed) {
        setFallbackNotice({
          primary: data.primaryModel,
          used: data.modelUsed,
        });
        toast.info(
          `Primary model (${data.primaryModel}) was busy — generated using verified fallback ${data.modelUsed}.`
        );
      }
    };

    setQuickLoading(true);
    try {
      if (tab === 'captions') {
        const res = await api.post('/ai/generate-captions', {
          topic: quickForm.topic.trim(),
          brandName: quickForm.brandName.trim(),
          platform: quickForm.platform,
          tone: quickForm.tone,
          language: quickForm.language,
          count: Number(quickForm.captionCount) || 5,
        });
        checkFallback(res.data);
        setCaptionsResult(res.data.captions || []);
        toast.success(`Generated ${res.data.captions?.length || 0} captions!`);
      } else if (tab === 'hashtags') {
        const res = await api.post('/ai/generate-hashtags', {
          topic: quickForm.topic.trim(),
          industry: quickForm.industry.trim(),
          brandName: quickForm.brandName.trim(),
          platform: quickForm.platform,
          count: Number(quickForm.hashtagCount) || 15,
        });
        checkFallback(res.data);
        setHashtagsResult(res.data.hashtags || null);
        toast.success(`Generated ${res.data.hashtags?.all?.length || 0} hashtags!`);
      } else if (tab === 'ideas') {
        const res = await api.post('/ai/generate-ideas', {
          topic: quickForm.topic.trim(),
          industry: quickForm.industry.trim(),
          targetAudience: quickForm.targetAudience.trim(),
          platform: quickForm.platform,
          language: quickForm.language,
          count: Number(quickForm.ideaCount) || 8,
        });
        checkFallback(res.data);
        setIdeasResult(res.data.ideas || []);
        toast.success(`Generated ${res.data.ideas?.length || 0} content ideas!`);
      } else if (tab === 'instagram') {
        const res = await api.post('/ai/generate-instagram-post', {
          topic: quickForm.topic.trim(),
          brandName: quickForm.brandName.trim(),
          targetAudience: quickForm.targetAudience.trim(),
          contentType: quickForm.contentType,
          tone: quickForm.tone,
          language: quickForm.language,
        });
        checkFallback(res.data);
        setInstagramResult(res.data.post || null);
        toast.success('Instagram post generated!');
      } else if (tab === 'facebook') {
        const res = await api.post('/ai/generate-facebook-post', {
          topic: quickForm.topic.trim(),
          brandName: quickForm.brandName.trim(),
          targetAudience: quickForm.targetAudience.trim(),
          contentType: quickForm.contentType,
          tone: quickForm.tone,
          language: quickForm.language,
        });
        checkFallback(res.data);
        setFacebookResult(res.data.post || null);
        toast.success('Facebook post generated!');
      }
    } catch (err) {
      const status = err?.response?.status;
      const retryable = Boolean(
        err?.response?.data?.retryable || status === 503 || status === 504 || status === 500
      );
      const msg = getErrorMessage(
        err,
        retryable
          ? 'Google Gemini is temporarily busy. Your prompt is saved — please retry.'
          : 'Gemini generation failed.'
      );
      setQuickError(msg);
      setQuickRetryable(retryable);
      toast.error(msg);
    } finally {
      setQuickLoading(false);
    }
  };

  const handleSaveSinglePost = async (post, platform) => {
    setSavingPost(true);
    try {
      await api.post('/ai/save-post', {
        title: post.title || `${platform} post`,
        caption: post.caption,
        description: post.description || '',
        hashtags: post.hashtags || [],
        callToAction: post.callToAction || '',
        imagePrompt: post.imagePrompt || '',
        videoPrompt: post.videoPrompt || '',
        contentType: quickForm.contentType,
        language: quickForm.language,
        tone: quickForm.tone,
        platforms: [platform],
      });
      toast.success(`Saved ${platform} post to Content Library!`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not save post.'));
    } finally {
      setSavingPost(false);
    }
  };

  const handleBulkSubmit = async (e) => {
    if (e) e.preventDefault();
    if (generating) return; // Prevent duplicate campaigns/posts
    setError('');
    setBulkRetryable(false);
    setFallbackNotice(null);
    setResult(null);

    if (form.count < 1 || form.count > 100) {
      setError('Number of posts must be between 1 and 100.');
      return;
    }

    setGenerating(true);
    try {
      const payload = {
        ...form,
        count: Number(form.count),
        campaignName:
          form.campaignName.trim() || `${form.brandName} — ${form.topic.slice(0, 32)}`,
      };
      const res = await api.post('/ai/generate-posts', payload);
      setResult(res.data);
      if (res.data?.fallbackUsed && res.data?.modelUsed) {
        setFallbackNotice({
          primary: res.data.primaryModel,
          used: res.data.modelUsed,
        });
      }
      toast.success(
        `Generated ${res.data.posts?.length || 0} unique posts${res.data.isDemo ? ' (Demo Templates)' : ''}!`
      );
      window.dispatchEvent(new CustomEvent('socialpilot:notifications-updated'));
    } catch (err) {
      const status = err?.response?.status;
      const retryable = Boolean(
        err?.response?.data?.retryable || status === 503 || status === 504 || status === 500
      );
      const msg = getErrorMessage(err, 'Failed to generate posts.');
      setError(msg);
      setBulkRetryable(retryable);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const geminiMissing = aiStatus && !aiStatus.configured;

  const renderPlatformPreview = (post, platform) => {
    const fullText = [post.caption, post.description, (post.hashtags || []).join(' ')]
      .filter(Boolean)
      .join('\n\n');

    return (
      <div className="card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant={platform}>{platform}</Badge>
              <Badge>{aiStatus?.model || 'Gemini'}</Badge>
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-2">
              {post.title}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <CopyButton text={fullText} label="Copy Post" />
            <button
              type="button"
              disabled={quickLoading}
              onClick={() => runQuickGeneration(null, platform)}
              className="btn-secondary py-1.5 px-2.5 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${quickLoading ? 'animate-spin' : ''}`} />
              Regenerate
            </button>
            <button
              type="button"
              disabled={savingPost}
              onClick={() => handleSaveSinglePost(post, platform)}
              className="btn-primary py-1.5 px-3 text-xs"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              {savingPost ? 'Saving...' : 'Save to Library'}
            </button>
          </div>
        </div>

        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl">
          {post.caption}
        </p>

        {post.description && (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong>Description:</strong> {post.description}
          </p>
        )}

        {post.callToAction && (
          <p className="text-xs font-medium text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40 px-3 py-1.5 rounded-lg inline-block">
            CTA: {post.callToAction}
          </p>
        )}

        {post.hashtags?.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Hashtags ({post.hashtags.length})
              </span>
              <CopyButton text={post.hashtags.join(' ')} label="Copy tags" />
            </div>
            <p className="text-xs text-sky-600 dark:text-sky-400 leading-relaxed">
              {post.hashtags.join(' ')}
            </p>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          {post.imagePrompt && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <ImageIcon className="w-3.5 h-3.5" /> Image Prompt
                </span>
                <CopyButton text={post.imagePrompt} label="Copy" />
              </div>
              <p className="text-slate-500 dark:text-slate-400">{post.imagePrompt}</p>
            </div>
          )}
          {post.videoPrompt && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Video className="w-3.5 h-3.5" /> Video Prompt
                </span>
                <CopyButton text={post.videoPrompt} label="Copy" />
              </div>
              <p className="text-slate-500 dark:text-slate-400">{post.videoPrompt}</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="page-title">AI Content Creator</h1>
            {aiStatus?.configured && (
              <Badge variant="Active">
                <CheckCircle2 className="w-3 h-3" />
                Gemini: {aiStatus.model}
              </Badge>
            )}
          </div>
          <p className="page-subtitle">
            Generate captions, hashtags, ideas, tailored Instagram/Facebook posts, or up to 100 bulk campaign posts.
          </p>
        </div>
        <Link to="/library" className="btn-secondary shrink-0">
          View Library
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {geminiMissing && (
        <div className="card p-4 border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              Gemini API Key Not Configured
            </p>
            <p className="text-amber-800 dark:text-amber-300/90 mt-0.5">
              Set <code className="font-mono text-xs bg-amber-100 dark:bg-amber-900/50 px-1.5 py-0.5 rounded">GEMINI_API_KEY</code> in{' '}
              <code className="font-mono text-xs">server/.env</code> and restart the backend to enable live Google Gemini generation (`@google/genai`).
              {user?.demoMode
                ? ' In Bulk Generation, you can also explicitly opt into clearly labelled Demo Templates for testing.'
                : ''}
            </p>
          </div>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setQuickError('');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap border transition-all ${
                active
                  ? 'bg-brand-600 border-brand-600 text-white shadow-sm shadow-brand-600/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-brand-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Quick Gemini Tools Tabs */}
      {activeTab !== 'bulk' && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
          <form onSubmit={runQuickGeneration} className="card p-6 xl:col-span-2 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              {TABS.find((t) => t.id === activeTab)?.label} Prompt
            </h2>

            <div>
              <label className="label" htmlFor="qTopic">
                Topic / Product / Goal *
              </label>
              <textarea
                id="qTopic"
                required
                rows={3}
                className="input resize-none"
                placeholder="Launching our organic cold brew subscription with 20% off the first box"
                value={quickForm.topic}
                onChange={(e) => setQuickForm({ ...quickForm, topic: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="qBrand">
                  Brand Name
                </label>
                <input
                  id="qBrand"
                  className="input"
                  placeholder="Acme Coffee"
                  value={quickForm.brandName}
                  onChange={(e) => setQuickForm({ ...quickForm, brandName: e.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="qIndustry">
                  Industry / Niche
                </label>
                <input
                  id="qIndustry"
                  className="input"
                  placeholder="Specialty Coffee"
                  value={quickForm.industry}
                  onChange={(e) => setQuickForm({ ...quickForm, industry: e.target.value })}
                />
              </div>
            </div>

            {['ideas', 'instagram', 'facebook'].includes(activeTab) && (
              <div>
                <label className="label" htmlFor="qAudience">
                  Target Audience
                </label>
                <input
                  id="qAudience"
                  className="input"
                  placeholder="Remote professionals & coffee enthusiasts"
                  value={quickForm.targetAudience}
                  onChange={(e) => setQuickForm({ ...quickForm, targetAudience: e.target.value })}
                />
              </div>
            )}

            {['captions', 'hashtags', 'ideas'].includes(activeTab) && (
              <div>
                <label className="label" htmlFor="qPlatform">
                  Platform
                </label>
                <select
                  id="qPlatform"
                  className="input"
                  value={quickForm.platform}
                  onChange={(e) => setQuickForm({ ...quickForm, platform: e.target.value })}
                >
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                  <option value="both">Instagram &amp; Facebook</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeTab !== 'hashtags' && activeTab !== 'ideas' && (
                <div>
                  <label className="label" htmlFor="qTone">
                    Tone
                  </label>
                  <select
                    id="qTone"
                    className="input"
                    value={quickForm.tone}
                    onChange={(e) => setQuickForm({ ...quickForm, tone: e.target.value })}
                  >
                    {TONES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeTab !== 'hashtags' && (
                <div>
                  <label className="label" htmlFor="qLang">
                    Language
                  </label>
                  <select
                    id="qLang"
                    className="input"
                    value={quickForm.language}
                    onChange={(e) => setQuickForm({ ...quickForm, language: e.target.value })}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {['instagram', 'facebook'].includes(activeTab) && (
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="qContentType">
                    Content Type
                  </label>
                  <select
                    id="qContentType"
                    className="input"
                    value={quickForm.contentType}
                    onChange={(e) => setQuickForm({ ...quickForm, contentType: e.target.value })}
                  >
                    {CONTENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeTab === 'captions' && (
                <div>
                  <label className="label" htmlFor="qCapCount">
                    Variations (1–15)
                  </label>
                  <input
                    id="qCapCount"
                    type="number"
                    min={1}
                    max={15}
                    className="input"
                    value={quickForm.captionCount}
                    onChange={(e) => setQuickForm({ ...quickForm, captionCount: e.target.value })}
                  />
                </div>
              )}

              {activeTab === 'hashtags' && (
                <div>
                  <label className="label" htmlFor="qHashCount">
                    Hashtags (5–30)
                  </label>
                  <input
                    id="qHashCount"
                    type="number"
                    min={5}
                    max={30}
                    className="input"
                    value={quickForm.hashtagCount}
                    onChange={(e) => setQuickForm({ ...quickForm, hashtagCount: e.target.value })}
                  />
                </div>
              )}

              {activeTab === 'ideas' && (
                <div>
                  <label className="label" htmlFor="qIdeaCount">
                    Ideas (3–20)
                  </label>
                  <input
                    id="qIdeaCount"
                    type="number"
                    min={3}
                    max={20}
                    className="input"
                    value={quickForm.ideaCount}
                    onChange={(e) => setQuickForm({ ...quickForm, ideaCount: e.target.value })}
                  />
                </div>
              )}
            </div>

            {fallbackNotice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs leading-relaxed">
                <strong>Fallback model used:</strong> <code className="font-mono">{fallbackNotice.used}</code> (primary{' '}
                <code className="font-mono">{fallbackNotice.primary}</code> was temporarily unavailable).
              </div>
            )}

            {quickError && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs leading-relaxed space-y-2.5">
                <p>{quickError}</p>
                {quickRetryable && (
                  <button
                    type="button"
                    disabled={quickLoading}
                    onClick={() => runQuickGeneration(null, activeTab)}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry with same prompt
                  </button>
                )}
              </div>
            )}

            <button type="submit" disabled={quickLoading} className="btn-primary w-full py-3">
              {quickLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating with Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate {TABS.find((t) => t.id === activeTab)?.label}
                </>
              )}
            </button>
          </form>

          {/* Quick Tools Output Panel */}
          <div className="xl:col-span-3 space-y-4">
            {quickLoading && (
              <div className="card p-10 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600 dark:text-brand-400 mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Generating live content via Google Gemini...
                </p>
              </div>
            )}

            {!quickLoading && activeTab === 'captions' && (
              captionsResult?.length ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Generated Captions ({captionsResult.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => runQuickGeneration(null, 'captions')}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                    </button>
                  </div>
                  {captionsResult.map((item, idx) => (
                    <div key={idx} className="card p-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                          Option #{idx + 1}{item.hook ? ` · ${item.hook}` : ''}
                        </span>
                        <CopyButton text={item.caption} />
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                        {item.caption}
                      </p>
                      {item.callToAction && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <strong>CTA:</strong> {item.callToAction}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Enter your topic and click <strong>Generate Captions</strong> to create scroll-stopping variations.
                </div>
              )
            )}

            {!quickLoading && activeTab === 'hashtags' && (
              hashtagsResult ? (
                <div className="card p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Hashtag Pack ({hashtagsResult.all?.length || 0})
                    </h3>
                    <div className="flex gap-1.5">
                      <CopyButton text={(hashtagsResult.all || []).join(' ')} label="Copy All" />
                      <button
                        type="button"
                        onClick={() => runQuickGeneration(null, 'hashtags')}
                        className="btn-secondary py-1.5 px-2.5 text-xs"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                      </button>
                    </div>
                  </div>
                  {[
                    { key: 'broad', label: 'Broad / Discovery' },
                    { key: 'niche', label: 'Niche / Community' },
                    { key: 'branded', label: 'Branded / Campaign' },
                  ].map((group) =>
                    hashtagsResult[group.key]?.length ? (
                      <div key={group.key} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {group.label}
                          </span>
                          <CopyButton text={hashtagsResult[group.key].join(' ')} label="Copy" />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {hashtagsResult[group.key].map((tag) => (
                            <span
                              key={tag}
                              className="px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-xs font-medium text-sky-700 dark:text-sky-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null
                  )}
                </div>
              ) : (
                <div className="card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Enter your topic and niche to generate grouped broad, niche, and branded hashtags.
                </div>
              )
            )}

            {!quickLoading && activeTab === 'ideas' && (
              ideasResult?.length ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Content Ideas ({ideasResult.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => runQuickGeneration(null, 'ideas')}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {ideasResult.map((idea, idx) => (
                      <div key={idx} className="card p-4 space-y-2 flex flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <Badge>{idea.format}</Badge>
                          <span className="text-[11px] font-medium text-slate-400">{idea.goal}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {idea.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                          {idea.angle}
                        </p>
                        {idea.hook && (
                          <p className="text-[11px] text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40 px-2.5 py-1.5 rounded-lg">
                            <strong>Hook:</strong> {idea.hook}
                          </p>
                        )}
                        <div className="flex justify-end pt-1">
                          <CopyButton
                            text={`${idea.title}\nFormat: ${idea.format}\nHook: ${idea.hook}\n${idea.angle}`}
                            label="Copy"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Brainstorm ready-to-execute post formats, hooks, and angles tailored to your audience.
                </div>
              )
            )}

            {!quickLoading && activeTab === 'instagram' && (
              instagramResult ? (
                renderPlatformPreview(instagramResult, 'instagram')
              ) : (
                <div className="card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Generate a complete Instagram post with hook, caption, hashtags, CTA, and image/Reel prompts.
                </div>
              )
            )}

            {!quickLoading && activeTab === 'facebook' && (
              facebookResult ? (
                renderPlatformPreview(facebookResult, 'facebook')
              ) : (
                <div className="card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Generate a conversational Facebook Page post with description, hashtags, CTA, and visual prompt.
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Existing Bulk Campaign Generator (1-100 Posts) */}
      {activeTab === 'bulk' && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
          <form onSubmit={handleBulkSubmit} className="card p-6 xl:col-span-2 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              Bulk Campaign Brief
            </h2>

            <div>
              <label className="label" htmlFor="campaignName">
                Campaign Name (optional)
              </label>
              <input
                id="campaignName"
                className="input"
                placeholder="e.g. Weekly Spring Launch"
                value={form.campaignName}
                onChange={(e) => setForm({ ...form, campaignName: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="brandName">
                  Brand / Business Name *
                </label>
                <input
                  id="brandName"
                  required
                  className="input"
                  placeholder="Acme Roasters"
                  value={form.brandName}
                  onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="industry">
                  Industry / Niche *
                </label>
                <input
                  id="industry"
                  required
                  className="input"
                  placeholder="Specialty Coffee"
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="topic">
                Topic / Campaign Goal *
              </label>
              <textarea
                id="topic"
                required
                rows={2}
                className="input resize-none"
                placeholder="Promote our new cold brew subscription with 20% off first month"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
              />
            </div>

            <div>
              <label className="label" htmlFor="targetAudience">
                Target Audience *
              </label>
              <input
                id="targetAudience"
                required
                className="input"
                placeholder="Busy remote workers & coffee lovers aged 22–40"
                value={form.targetAudience}
                onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="contentType">
                  Content Type
                </label>
                <select
                  id="contentType"
                  className="input"
                  value={form.contentType}
                  onChange={(e) => setForm({ ...form, contentType: e.target.value })}
                >
                  {CONTENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="tone">
                  Tone of Voice
                </label>
                <select
                  id="tone"
                  className="input"
                  value={form.tone}
                  onChange={(e) => setForm({ ...form, tone: e.target.value })}
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="language">
                  Language
                </label>
                <select
                  id="language"
                  className="input"
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="count">
                  Number of Posts (1–100)
                </label>
                <input
                  id="count"
                  type="number"
                  min={1}
                  max={100}
                  required
                  className="input"
                  value={form.count}
                  onChange={(e) => setForm({ ...form, count: e.target.value })}
                />
              </div>
            </div>

            <div>
              <span className="label">Target Platforms</span>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'instagram', label: 'Instagram' },
                  { id: 'facebook', label: 'Facebook' },
                ].map((p) => {
                  const active = form.platforms.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlatform(p.id)}
                      className={`py-2.5 px-3 rounded-xl border text-sm font-medium transition-all ${
                        active
                          ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-500 text-brand-700 dark:text-brand-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {user?.demoMode && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.useDemoTemplates}
                  onChange={(e) => setForm({ ...form, useDemoTemplates: e.target.checked })}
                  className="mt-1 rounded border-amber-400 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <strong className="inline-flex items-center gap-1">
                    <FlaskConical className="w-3.5 h-3.5" />
                    Use clearly labelled Demo Templates
                  </strong>
                  <br />
                  Creates placeholder posts tagged <code className="font-mono">DEMO</code> when
                  Gemini API is unavailable.
                </span>
              </label>
            )}

            {fallbackNotice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs leading-relaxed">
                <strong>Fallback model used:</strong> <code className="font-mono">{fallbackNotice.used}</code> (primary{' '}
                <code className="font-mono">{fallbackNotice.primary}</code> was temporarily unavailable).
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs leading-relaxed space-y-2.5">
                <p>{error}</p>
                {bulkRetryable && (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => handleBulkSubmit(null)}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry with same brief
                  </button>
                )}
              </div>
            )}

            <button type="submit" disabled={generating} className="btn-primary w-full py-3">
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating {form.count} unique posts...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate {form.count} Post{Number(form.count) === 1 ? '' : 's'}
                </>
              )}
            </button>
          </form>

          {/* Bulk Results Preview */}
          <div className="xl:col-span-3 space-y-4">
            {!result && !generating && (
              <div className="card p-10 text-center">
                <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Ready to build your campaign
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1.5">
                  Every generated post includes a unique title, caption, description, hashtags,
                  call-to-action, image prompt, and video prompt. Duplicates are automatically
                  filtered out.
                </p>
              </div>
            )}

            {generating && (
              <div className="card p-10 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-600 dark:text-brand-400 mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Creating your campaign in batches...
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Large campaigns (50–100 posts) run in multiple deduplicated AI batches and may take
                  a minute.
                </p>
              </div>
            )}

            {result && (
              <>
                <div className="card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                        Campaign saved: {result.campaign?.campaignName}
                        {result.isDemo && <Badge variant="demo">DEMO</Badge>}
                      </p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                        {result.posts?.length || 0} unique posts added to Pending Approval. Review them
                        in the Content Library before scheduling.
                      </p>
                    </div>
                  </div>
                  <Link to="/library" className="btn-primary text-xs py-2 shrink-0">
                    Review &amp; Approve
                  </Link>
                </div>

                <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                  {(result.posts || []).map((post, idx) => (
                    <div key={post.id || idx} className="card p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Post #{idx + 1}
                          </span>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                            {post.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          <CopyButton text={`${post.caption}\n\n${(post.hashtags || []).join(' ')}`} label="Copy" />
                          {post.isDemo && <Badge variant="demo">DEMO</Badge>}
                          <Badge>{post.status}</Badge>
                        </div>
                      </div>

                      <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {post.caption}
                      </p>

                      {post.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <strong className="text-slate-700 dark:text-slate-300">Description:</strong>{' '}
                          {post.description}
                        </p>
                      )}

                      {post.callToAction && (
                        <p className="text-xs font-medium text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40 px-3 py-1.5 rounded-lg inline-block">
                          CTA: {post.callToAction}
                        </p>
                      )}

                      {post.hashtags?.length > 0 && (
                        <div className="flex items-start gap-1.5 text-xs text-sky-600 dark:text-sky-400">
                          <Hash className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{post.hashtags.join(' ')}</span>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                            <ImageIcon className="w-3.5 h-3.5" /> Image Prompt
                          </span>
                          <p className="text-slate-500 dark:text-slate-400 line-clamp-3">
                            {post.imagePrompt}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                            <Video className="w-3.5 h-3.5" /> Video Prompt
                          </span>
                          <p className="text-slate-500 dark:text-slate-400 line-clamp-3">
                            {post.videoPrompt}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
