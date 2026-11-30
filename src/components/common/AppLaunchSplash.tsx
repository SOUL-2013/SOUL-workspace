import React from 'react';
import { SoulAppLogo } from './SoulAppLogo';
import { getAppMeta } from '../../lib/appsRegistry';
import type { AppId } from '../../types/workspace';

interface AppLaunchSplashProps {
  appId: AppId | null;
}

export function AppLaunchSplash({ appId }: AppLaunchSplashProps) {
  if (!appId) return null;
  const meta = getAppMeta(appId);

  return (
    <div
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between py-12 bg-white dark:bg-[#141414] text-slate-900 dark:text-slate-100 animate-in fade-in duration-150 pointer-events-none"
    >
      <div />
      <div className="flex flex-col items-center gap-4">
        <div className="p-4 rounded-3xl bg-slate-50 dark:bg-[#1F1F1F] border border-slate-200/80 dark:border-slate-800 shadow-lg">
          <SoulAppLogo id={appId} size={64} />
        </div>
        <div className="text-center">
          <div className="font-display text-base font-semibold tracking-tight">{meta.name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Opening workspace module...</div>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs font-medium text-slate-400 dark:text-slate-500">
        <SoulAppLogo id="soul" size={18} />
        <span className="tracking-wide">SOUL WORKSPACE</span>
      </div>
    </div>
  );
}
