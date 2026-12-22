import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', fullScreen = false, size = 'md' }) {
  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  if (fullScreen) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950">
        <Loader2 className={`${iconSize} animate-spin text-brand-600 dark:text-brand-400`} />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-slate-500 dark:text-slate-400">
      <Loader2 className={`${iconSize} animate-spin text-brand-600 dark:text-brand-400`} />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  );
}
