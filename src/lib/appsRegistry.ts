import {
  Home,
  Mail,
  FileText,
  Table2,
  Presentation,
  Database,
  HardDrive,
  Calendar,
  MessageSquare,
  NotebookPen,
  ClipboardList,
  CheckSquare,
  FileSearch,
  Users,
  PenTool,
  Cpu,
  Shield,
  type LucideIcon,
} from 'lucide-react';
import type { AppId } from '../types/workspace';

export interface SoulAppMeta {
  id: AppId;
  name: string;
  shortName: string;
  description: string;
  category: 'Productivity' | 'Communication' | 'Data & Cloud' | 'Intelligence' | 'System';
  icon: LucideIcon;
  accentClass: string;
  badgeClass: string;
  softBgClass: string;
  shortcut: string;
}

export const SOUL_APPS: SoulAppMeta[] = [
  {
    id: 'home',
    name: 'SOUL Home',
    shortName: 'Home',
    description: 'Unified workspace dashboard, templates, and recent activity.',
    category: 'System',
    icon: Home,
    accentClass: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-blue-600 text-white',
    softBgClass: 'bg-blue-50 dark:bg-blue-950/50',
    shortcut: 'G H',
  },
  {
    id: 'mail',
    name: 'SOUL Mail',
    shortName: 'Mail',
    description: 'Outlook-inspired inbox, folders, labels, drafts, and SMTP/IMAP adapter.',
    category: 'Communication',
    icon: Mail,
    accentClass: 'text-sky-600 dark:text-sky-400',
    badgeClass: 'bg-[#0078D4] text-white',
    softBgClass: 'bg-sky-50 dark:bg-sky-950/50',
    shortcut: 'G M',
  },
  {
    id: 'writer',
    name: 'SOUL Writer',
    shortName: 'Writer',
    description: 'Word-class rich text processor with ribbon, tables, and DOCX/PDF export.',
    category: 'Productivity',
    icon: FileText,
    accentClass: 'text-blue-700 dark:text-blue-400',
    badgeClass: 'bg-[#185ABD] text-white',
    softBgClass: 'bg-blue-50 dark:bg-blue-950/50',
    shortcut: 'G W',
  },
  {
    id: 'sheets',
    name: 'SOUL Sheets',
    shortName: 'Sheets',
    description: 'Excel-style formula grid with conditional rules, charts, and XLSX/CSV.',
    category: 'Productivity',
    icon: Table2,
    accentClass: 'text-emerald-700 dark:text-emerald-400',
    badgeClass: 'bg-[#107C41] text-white',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-950/50',
    shortcut: 'G S',
  },
  {
    id: 'slides',
    name: 'SOUL Slides',
    shortName: 'Slides',
    description: 'PowerPoint-style deck studio with drag canvas, themes, and presenter mode.',
    category: 'Productivity',
    icon: Presentation,
    accentClass: 'text-orange-600 dark:text-orange-400',
    badgeClass: 'bg-[#C43E1C] text-white',
    softBgClass: 'bg-orange-50 dark:bg-orange-950/50',
    shortcut: 'G P',
  },
  {
    id: 'database',
    name: 'SOUL Database',
    shortName: 'Database',
    description: 'Access-style table designer, data forms, summary reports, and SQL studio.',
    category: 'Data & Cloud',
    icon: Database,
    accentClass: 'text-rose-700 dark:text-rose-400',
    badgeClass: 'bg-[#A4373A] text-white',
    softBgClass: 'bg-rose-50 dark:bg-rose-950/50',
    shortcut: 'G D',
  },
  {
    id: 'drive',
    name: 'SOUL Drive',
    shortName: 'Drive',
    description: 'OneDrive-style cloud file vault with folders, previews, and share links.',
    category: 'Data & Cloud',
    icon: HardDrive,
    accentClass: 'text-blue-600 dark:text-sky-400',
    badgeClass: 'bg-[#0364B8] text-white',
    softBgClass: 'bg-sky-50 dark:bg-sky-950/50',
    shortcut: 'G F',
  },
  {
    id: 'calendar',
    name: 'SOUL Calendar',
    shortName: 'Calendar',
    description: 'Hourly day, week, and month scheduling with timezones and recurrence.',
    category: 'Communication',
    icon: Calendar,
    accentClass: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-[#0078D4] text-white',
    softBgClass: 'bg-blue-50 dark:bg-blue-950/50',
    shortcut: 'G C',
  },
  {
    id: 'connect',
    name: 'SOUL Connect',
    shortName: 'Connect',
    description: 'Teams-style channels, direct messages, reactions, and Drive file sharing.',
    category: 'Communication',
    icon: MessageSquare,
    accentClass: 'text-indigo-600 dark:text-indigo-400',
    badgeClass: 'bg-[#4B53BC] text-white',
    softBgClass: 'bg-indigo-50 dark:bg-indigo-950/50',
    shortcut: 'G T',
  },
  {
    id: 'notes',
    name: 'SOUL Notes',
    shortName: 'Notes',
    description: 'OneNote-style notebooks, sections, rich pages, tags, and checklists.',
    category: 'Productivity',
    icon: NotebookPen,
    accentClass: 'text-purple-700 dark:text-purple-400',
    badgeClass: 'bg-[#7719AA] text-white',
    softBgClass: 'bg-purple-50 dark:bg-purple-950/50',
    shortcut: 'G N',
  },
  {
    id: 'forms',
    name: 'SOUL Forms',
    shortName: 'Forms',
    description: 'Survey builder with live preview, public URLs, and response analytics.',
    category: 'Data & Cloud',
    icon: ClipboardList,
    accentClass: 'text-teal-700 dark:text-teal-400',
    badgeClass: 'bg-[#03787C] text-white',
    softBgClass: 'bg-teal-50 dark:bg-teal-950/50',
    shortcut: 'G R',
  },
  {
    id: 'tasks',
    name: 'SOUL Tasks',
    shortName: 'Tasks',
    description: 'Planner Kanban boards, task inspector, subtasks, and smart filters.',
    category: 'Productivity',
    icon: CheckSquare,
    accentClass: 'text-emerald-700 dark:text-emerald-400',
    badgeClass: 'bg-[#008272] text-white',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-950/50',
    shortcut: 'G K',
  },
  {
    id: 'pdf',
    name: 'SOUL PDF',
    shortName: 'PDF',
    description: 'PDF reader with page thumbnails, text extraction, rotation, and search.',
    category: 'Productivity',
    icon: FileSearch,
    accentClass: 'text-red-600 dark:text-rose-400',
    badgeClass: 'bg-[#D83B01] text-white',
    softBgClass: 'bg-rose-50 dark:bg-rose-950/50',
    shortcut: 'G V',
  },
  {
    id: 'contacts',
    name: 'SOUL Contacts',
    shortName: 'Contacts',
    description: 'People directory with profile cards, groups, editing, and CSV import/export.',
    category: 'Communication',
    icon: Users,
    accentClass: 'text-sky-600 dark:text-sky-400',
    badgeClass: 'bg-[#0284C7] text-white',
    softBgClass: 'bg-sky-50 dark:bg-sky-950/50',
    shortcut: 'G U',
  },
  {
    id: 'whiteboard',
    name: 'SOUL Whiteboard',
    shortName: 'Whiteboard',
    description: 'Infinite dot-grid canvas with drag shapes, sticky notes, and SVG/PNG export.',
    category: 'Productivity',
    icon: PenTool,
    accentClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-[#CA5010] text-white',
    softBgClass: 'bg-amber-50 dark:bg-amber-950/50',
    shortcut: 'G B',
  },
  {
    id: 'ai',
    name: 'SOUL AI',
    shortName: 'AI',
    description: 'Copilot workspace intelligence for docs, formulas, decks, and email.',
    category: 'Intelligence',
    icon: Cpu,
    accentClass: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white',
    softBgClass: 'bg-blue-50 dark:bg-blue-950/50',
    shortcut: 'G A',
  },
];

export const ADMIN_APP_META: SoulAppMeta = {
  id: 'admin',
  name: 'SOUL Admin',
  shortName: 'Admin',
  description: 'RBAC governance, audit logs, module controls, and Vercel/Supabase status.',
  category: 'System',
  icon: Shield,
  accentClass: 'text-slate-700 dark:text-slate-200',
  badgeClass: 'bg-slate-800 dark:bg-slate-700 text-white',
  softBgClass: 'bg-slate-100 dark:bg-slate-800',
  shortcut: 'G X',
};

export function getAppMeta(id: AppId): SoulAppMeta {
  if (id === 'admin') return ADMIN_APP_META;
  return SOUL_APPS.find((a) => a.id === id) || SOUL_APPS[0];
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
