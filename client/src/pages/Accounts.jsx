import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { DateTime } from 'luxon';
import Badge from '../components/common/Badge.jsx';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import api, { getErrorMessage } from '../services/api.js';

export default function Accounts() {
  const toast = useToast();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [accounts, setAccounts] = useState([]);
  const [configStatus, setConfigStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [accRes, cfgRes] = await Promise.all([
        api.get('/accounts'),
        api.get('/settings/status'),
      ]);
      setAccounts(accRes.data.accounts || []);
      setConfigStatus(cfgRes.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const connected = searchParams.get('connected');
    const oauthErr = searchParams.get('error');
    if (connected) {
      toast.success(`Successfully connected ${connected} account(s)!`);
      searchParams.delete('connected');
      setSearchParams(searchParams, { replace: true });
    }
    if (oauthErr) {
      toast.error(`Meta OAuth failed: ${oauthErr}`);
      searchParams.delete('error');
      setSearchParams(searchParams, { replace: true });
    }
    loadData();
  }, []);

  const connectMeta = async (platform) => {
    setConnecting(platform);
    try {
      const res = await api.get(`/accounts/meta/auth-url?platform=${platform}`);
      if (res.data.authUrl) {
        window.location.href = res.data.authUrl;
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Meta OAuth is not configured yet.'));
    } finally {
      setConnecting('');
    }
  };

  const connectDemoAccounts = async () => {
    setConnecting('demo');
    try {
      await api.post('/accounts/demo/connect');
      toast.success('Demo Instagram & Facebook accounts connected (clearly labelled DEMO).');
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setConnecting('');
    }
  };

  const toggleActive = async (account) => {
    try {
      const res = await api.patch(`/accounts/${account.id}`, {
        isActive: !account.isActive,
      });
      setAccounts((prev) => prev.map((a) => (a.id === account.id ? res.data.account : a)));
      toast.success(
        `${account.accountName} ${res.data.account.isActive ? 'set active' : 'paused'}.`
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const disconnect = async (account) => {
    try {
      await api.delete(`/accounts/${account.id}`);
      setAccounts((prev) => prev.filter((a) => a.id !== account.id));
      toast.success(`Disconnected ${account.accountName}.`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading connected accounts..." />;

  const metaConfigured = configStatus?.metaOAuthConfigured;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Social Accounts</h1>
          <p className="page-subtitle">
            Connect Instagram Professional accounts and Facebook Pages via official Meta OAuth.
          </p>
        </div>
        <button onClick={loadData} className="btn-secondary">
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Security Guarantee */}
      <div className="card p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 leading-relaxed">
          SocialPilot AI uses <strong>official Meta OAuth 2.0</strong> only. We never ask for or
          store your Instagram or Facebook password. Access tokens are encrypted with AES-256-GCM
          before being saved to PostgreSQL.
        </p>
      </div>

      {!metaConfigured && (
        <div className="card p-4 border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              Meta OAuth Credentials Not Configured
            </p>
            <p className="text-amber-800 dark:text-amber-300/90 mt-0.5">
              Set <code className="font-mono text-xs">META_APP_ID</code>,{' '}
              <code className="font-mono text-xs">META_APP_SECRET</code>, and{' '}
              <code className="font-mono text-xs">META_REDIRECT_URI</code> in{' '}
              <code className="font-mono text-xs">server/.env</code> from the Meta Developer Portal.
            </p>
          </div>
        </div>
      )}

      {/* Connect Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-white">Instagram</h3>
            <Badge variant="instagram">Graph API</Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Connect an Instagram Business or Creator account linked to a Facebook Page to publish
            images and Reels.
          </p>
          <button
            onClick={() => connectMeta('instagram')}
            disabled={connecting === 'instagram'}
            className="btn-primary w-full text-xs"
          >
            {connecting === 'instagram' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            Connect Instagram
          </button>
        </div>

        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-white">Facebook Pages</h3>
            <Badge variant="facebook">Pages API</Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Authorize eligible Facebook Pages via Meta OAuth and choose which Page receives
            scheduled posts.
          </p>
          <button
            onClick={() => connectMeta('facebook')}
            disabled={connecting === 'facebook'}
            className="btn-primary w-full text-xs"
          >
            {connecting === 'facebook' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            Connect Facebook Page
          </button>
        </div>

        <div className="card p-5 space-y-3 border-dashed border-amber-300 dark:border-amber-800">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-white">Demo Sandbox</h3>
            <Badge variant="demo">DEMO</Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Test scheduling and clearly labelled mock publishing without connecting live Meta
            accounts. {user?.demoMode ? 'Demo Mode is ON.' : 'Enable Demo Mode in Settings first.'}
          </p>
          <button
            onClick={connectDemoAccounts}
            disabled={!user?.demoMode || connecting === 'demo'}
            className="btn-secondary w-full text-xs"
          >
            {connecting === 'demo' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FlaskConical className="w-4 h-4" />
            )}
            Add Demo Accounts
          </button>
        </div>
      </div>

      {/* Connected List */}
      <div className="card p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          Connected Accounts ({accounts.length})
        </h2>

        {accounts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
            No social accounts connected yet. Connect Instagram or Facebook above.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {accounts.map((acc) => {
              const expired =
                acc.tokenExpiresAt && new Date(acc.tokenExpiresAt).getTime() < Date.now();
              return (
                <div
                  key={acc.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {acc.accountName}
                      </p>
                      <Badge variant={acc.platform}>{acc.platform}</Badge>
                      {acc.isDemo && <Badge variant="demo">DEMO</Badge>}
                      {expired && <Badge variant="Failed">Token Expired</Badge>}
                      {acc.isActive && !expired && (
                        <Badge variant="Active">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ID: <code className="font-mono">{acc.accountId}</code>
                      {acc.username ? ` · @${acc.username}` : ''}
                      {acc.tokenExpiresAt
                        ? ` · Expires ${DateTime.fromISO(acc.tokenExpiresAt).toFormat('MMM d, yyyy')}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleActive(acc)}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      {acc.isActive ? 'Set Inactive' : 'Set Active'}
                    </button>
                    <button
                      onClick={() => disconnect(acc)}
                      className="btn-ghost p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Disconnect account"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
