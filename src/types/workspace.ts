export type AppId =
  | 'home'
  | 'mail'
  | 'writer'
  | 'sheets'
  | 'slides'
  | 'database'
  | 'drive'
  | 'calendar'
  | 'connect'
  | 'notes'
  | 'forms'
  | 'tasks'
  | 'pdf'
  | 'contacts'
  | 'whiteboard'
  | 'ai'
  | 'admin'
  | 'settings';

export type UserRole = 'Super Administrator' | 'Workspace Administrator' | 'Member' | 'Guest';

export interface SoulUser {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string;
  role: UserRole;
  status: 'active' | 'suspended';
  email_verified: boolean;
  privacy_discoverable: boolean;
  privacy_read_receipts: boolean;
  storage_quota_bytes: number;
  presence_status?: string;
  created_at: string;
}

export interface FavoriteDocRef {
  id: string;
  app: AppId;
  title: string;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  pinnedApps: AppId[];
  appOrder: AppId[];
  recentApps: AppId[];
  favoriteDocs?: FavoriteDocRef[];
  activeWorkspace?: string;
  notificationPrefs: {
    email: boolean;
    tasks: boolean;
    calendar: boolean;
    connect: boolean;
  };
}

export interface StorageSummary {
  driveBytes: number;
  docsBytes: number;
  totalBytes: number;
  quotaBytes: number;
}

export interface SystemConfig {
  workspaceName: string;
  disabledApps: AppId[];
  capabilities: {
    pollinationsEnabled?: boolean;
    geminiConfigured: boolean;
    smtpConfigured: boolean;
    supabaseConfigured: boolean;
    postgresConfigured: boolean;
  };
}

export interface WorkspaceNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  app_id: string;
  is_read: number | boolean;
  created_at: string;
}
