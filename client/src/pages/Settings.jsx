import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  Moon,
  Save,
  Sun,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import api, { getErrorMessage } from '../services/api.js';

const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export default function Settings() {
  const { user, updateUserLocal } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();

  const [form, setForm] = useState({
    name: user?.name || '',
    defaultTimezone: user?.defaultTimezone || 'UTC',
    demoMode: Boolean(user?.demoMode),
  });
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/settings/status')
      .then((res) => setStatus(res.data))
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch('/settings/profile', form);
      updateUserLocal(res.data.user);
      toast.success('Settings saved!');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const integrations = [
    {
      label: 'PostgreSQL Database',
      configured: status?.dbConnected,
      detail: `Database: ${status?.dbName || 'socialpilot_ai'} (DB_HOST, DB_USER, DB_PASSWORD in server/.env)`,
    },
    {
      label: 'Gemini API (Text & Captions)',
      configured: status?.geminiConfigured,
      detail: 'GEMINI_API_KEY in server/.env',
    },
    {
      label: 'Image Generation API',
      configured: status?.imageApiConfigured,
      detail: `Provider: ${status?.imageProvider || 'gemini'} (GEMINI_API_KEY or OPENAI_API_KEY)`,
    },
    {
      label: 'Video Generation API',
      configured: status?.videoApiConfigured,
      detail: `Provider: ${status?.videoProvider || 'not set'} (VIDEO_API_PROVIDER + key)`,
    },
    {
      label: 'Meta OAuth (Instagram & Facebook)',
      configured: status?.metaOAuthConfigured,
      detail: 'META_APP_ID, META_APP_SECRET, META_REDIRECT_URI',
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">
          Manage your profile, timezone, appearance, Demo Mode, and integration health.
        </p>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Profile &amp; Preferences</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="name">
              Full Name
            </label>
            <input
              id="name"
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="email">
              Email (read-only)
            </label>
            <input id="email" className="input opacity-70" value={user?.email || ''} disabled />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="tz">
              Default Timezone
            </label>
            <select
              id="tz"
              className="input"
              value={form.defaultTimezone}
              onChange={(e) => setForm({ ...form, defaultTimezone: e.target.value })}
            >
              {Array.from(new Set([form.defaultTimezone, ...TIMEZONES])).map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Theme</label>
            <button type="button" onClick={toggleTheme} className="btn-secondary w-full justify-start">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
            </button>
          </div>
        </div>

        <label className="flex items-start gap-3 p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 cursor-pointer">
          <input
            type="checkbox"
            checked={form.demoMode}
            onChange={(e) => setForm({ ...form, demoMode: e.target.checked })}
            className="mt-1 rounded border-amber-400 text-brand-600 focus:ring-brand-500"
          />
          <div>
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4" />
              Enable Demo Mode (Sandbox Testing)
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1 leading-relaxed">
              Allows adding clearly labelled demo Instagram &amp; Facebook accounts and running mock
              publishing so you can test the entire scheduling engine without live Meta credentials.
              Real accounts never use mock publishing.
            </p>
          </div>
        </label>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Changes
          </button>
        </div>
      </form>

      {/* Read-only API status */}
      <div className="card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            API Configuration Status
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Read-only check of environment variables on the Backend. Secret keys are never sent to
            the Frontend.
          </p>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {integrations.map((item) => (
            <div key={item.label} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">{item.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.detail}</p>
              </div>
              {item.configured ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  <XCircle className="w-4 h-4" /> Not set
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
