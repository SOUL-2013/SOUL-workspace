import React, { useEffect, useRef, useState } from 'react';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SoulIdAuth } from './components/auth/SoulIdAuth';
import { WorkspaceShell } from './components/layout/WorkspaceShell';
import { AppLauncherModal } from './components/apps/AppLauncherModal';
import { AppLaunchSplash } from './components/common/AppLaunchSplash';
import { DashboardHome } from './components/apps/DashboardHome';
import { SoulWriter } from './components/apps/SoulWriter';
import { SoulSheets } from './components/apps/SoulSheets';
import { SoulSlides } from './components/apps/SoulSlides';
import { SoulMail } from './components/apps/SoulMail';
import { SoulDatabase } from './components/apps/SoulDatabase';
import { SoulDrive } from './components/apps/SoulDrive';
import { SoulCalendar } from './components/apps/SoulCalendar';
import { SoulConnect } from './components/apps/SoulConnect';
import { SoulNotes } from './components/apps/SoulNotes';
import { SoulForms } from './components/apps/SoulForms';
import { SoulTasks } from './components/apps/SoulTasks';
import { SoulPdf } from './components/apps/SoulPdf';
import { SoulContacts } from './components/apps/SoulContacts';
import { SoulWhiteboard } from './components/apps/SoulWhiteboard';
import { SoulAi } from './components/apps/SoulAi';
import { SoulAdmin } from './components/apps/SoulAdmin';
import { SoulAccountSettings } from './components/apps/SoulAccountSettings';
import { PublicFormView } from './components/PublicFormView';
import type { AppId } from './types/workspace';

function WorkspaceAppRouter() {
  const { user, loading, recordAppOpen } = useAuth();
  const [activeApp, setActiveApp] = useState<AppId>('home');
  const [selectedItemId, setSelectedItemId] = useState<string | undefined>(undefined);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [splashApp, setSplashApp] = useState<AppId | null>(null);
  const splashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
    };
  }, []);

  // Check if visiting a public form URL (/forms/:slug)
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const formMatch = /^\/forms\/([a-zA-Z0-9-]+)$/.exec(pathname);
  if (formMatch) {
    return <PublicFormView slug={formMatch[1]} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        Loading SOUL WORKSPACE...
      </div>
    );
  }

  if (!user) {
    return <SoulIdAuth />;
  }

  const handleSelectApp = (app: AppId, itemId?: string) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && app !== activeApp && app !== 'home' && app !== 'settings') {
      if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
      setSplashApp(app);
      splashTimerRef.current = window.setTimeout(() => setSplashApp(null), 260);
    }
    setActiveApp(app);
    setSelectedItemId(itemId);
    recordAppOpen(app);
  };

  const renderWorkspace = () => {
    switch (activeApp) {
      case 'home':
        return <DashboardHome onSelectApp={handleSelectApp} onOpenLauncher={() => setLauncherOpen(true)} />;
      case 'writer':
        return <SoulWriter initialDocId={selectedItemId} />;
      case 'sheets':
        return <SoulSheets initialWorkbookId={selectedItemId} />;
      case 'slides':
        return <SoulSlides initialDeckId={selectedItemId} />;
      case 'mail':
        return <SoulMail />;
      case 'database':
        return <SoulDatabase />;
      case 'drive':
        return <SoulDrive />;
      case 'calendar':
        return <SoulCalendar />;
      case 'connect':
        return <SoulConnect />;
      case 'notes':
        return <SoulNotes />;
      case 'forms':
        return <SoulForms />;
      case 'tasks':
        return <SoulTasks />;
      case 'pdf':
        return <SoulPdf />;
      case 'contacts':
        return <SoulContacts />;
      case 'whiteboard':
        return <SoulWhiteboard />;
      case 'ai':
        return <SoulAi />;
      case 'admin':
        return <SoulAdmin />;
      case 'settings':
        return <SoulAccountSettings />;
      default:
        return <DashboardHome onSelectApp={handleSelectApp} onOpenLauncher={() => setLauncherOpen(true)} />;
    }
  };

  return (
    <WorkspaceShell
      activeApp={activeApp}
      onSelectApp={handleSelectApp}
      onOpenLauncher={() => setLauncherOpen(true)}
    >
      {renderWorkspace()}
      <AppLaunchSplash appId={splashApp} />
      <AppLauncherModal
        open={launcherOpen}
        onClose={() => setLauncherOpen(false)}
        onSelectApp={handleSelectApp}
      />
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <WorkspaceAppRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}
