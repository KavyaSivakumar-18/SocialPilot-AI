import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  Image,
  Video,
  Library,
  CalendarClock,
  Share2,
  BarChart3,
  Bell,
  Settings,
  X,
  Zap,
} from 'lucide-react';

const navGroups = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Create',
    items: [
      { to: '/creator', label: 'AI Creator', icon: Sparkles },
      { to: '/images', label: 'Image Studio', icon: Image },
      { to: '/videos', label: 'Video Studio', icon: Video },
    ],
  },
  {
    label: 'Manage & Publish',
    items: [
      { to: '/library', label: 'Content Library', icon: Library },
      { to: '/scheduler', label: 'Smart Scheduler', icon: CalendarClock },
      { to: '/accounts', label: 'Social Accounts', icon: Share2 },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export default function Sidebar({ open, onClose, unreadCount = 0 }) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transform transition-transform duration-200 ease-out lg:translate-x-0 lg:static lg:z-auto ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <NavLink to="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 flex items-center justify-center shadow-md shadow-brand-500/25">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                SocialPilot
              </span>
              <span className="ml-1 text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                AI
              </span>
            </div>
          </NavLink>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                        isActive
                          ? 'bg-brand-50 dark:bg-indigo-950/70 text-brand-700 dark:text-indigo-300 shadow-sm shadow-brand-500/5'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {label}
                    </span>
                    {to === '/notifications' && unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500 text-white min-w-[20px] text-center">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800">
          <div className="rounded-xl bg-gradient-to-br from-brand-50 to-violet-50 dark:from-indigo-950/60 dark:to-violet-950/50 border border-brand-100 dark:border-indigo-900/60 p-3.5">
            <p className="text-xs font-semibold text-brand-800 dark:text-brand-300">
              Bulk Campaign Ready
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Generate up to 100 unique posts and distribute them across your calendar.
            </p>
            <NavLink
              to="/creator"
              onClick={onClose}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              <Sparkles className="w-3.5 h-3.5" />
              New AI campaign
            </NavLink>
          </div>
        </div>
      </aside>
    </>
  );
}
