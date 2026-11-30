-- SOUL WORKSPACE — Initial PostgreSQL & Supabase Schema
-- Run in Supabase SQL Editor or via `supabase db push`

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. SOUL ID Profiles & Roles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'Member' CHECK (role IN ('Super Administrator', 'Workspace Administrator', 'Member', 'Guest')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  privacy_discoverable BOOLEAN NOT NULL DEFAULT TRUE,
  privacy_read_receipts BOOLEAN NOT NULL DEFAULT TRUE,
  storage_quota_bytes BIGINT NOT NULL DEFAULT 1073741824,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User App Preferences (Pinned Apps, Order, Theme, Notification Prefs)
CREATE TABLE IF NOT EXISTS public.user_app_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('light', 'dark')),
  pinned_apps JSONB NOT NULL DEFAULT '["mail","writer","sheets","slides","drive","calendar","tasks","ai"]'::jsonb,
  app_order JSONB NOT NULL DEFAULT '["mail","writer","sheets","slides","database","drive","calendar","connect","notes","forms","tasks","pdf","contacts","whiteboard","ai"]'::jsonb,
  recent_apps JSONB NOT NULL DEFAULT '[]'::jsonb,
  notification_prefs JSONB NOT NULL DEFAULT '{"email":true,"tasks":true,"calendar":true,"connect":true}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. SOUL Writer Documents
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  header_text TEXT NOT NULL DEFAULT '',
  footer_text TEXT NOT NULL DEFAULT '',
  page_size TEXT NOT NULL DEFAULT 'letter',
  word_count INTEGER NOT NULL DEFAULT 0,
  starred BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. SOUL Sheets Workbooks
CREATE TABLE IF NOT EXISTS public.spreadsheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sheets_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. SOUL Slides Presentations
CREATE TABLE IF NOT EXISTS public.presentations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT 'cobalt',
  slides_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. SOUL Drive Items
CREATE TABLE IF NOT EXISTS public.drive_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.drive_items(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('folder', 'file')),
  mime_type TEXT,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  storage_path TEXT,
  starred BOOLEAN NOT NULL DEFAULT FALSE,
  trashed BOOLEAN NOT NULL DEFAULT FALSE,
  share_token TEXT,
  share_permission TEXT NOT NULL DEFAULT 'private' CHECK (share_permission IN ('private', 'view', 'edit')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. SOUL Mail Accounts & Messages
CREATE TABLE IF NOT EXISTS public.mail_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  account_type TEXT NOT NULL CHECK (account_type IN ('external_smtp_imap', 'soul_domain_reserved')),
  email_address TEXT NOT NULL,
  display_name TEXT NOT NULL,
  smtp_host TEXT,
  smtp_port INTEGER DEFAULT 587,
  imap_host TEXT,
  imap_port INTEGER DEFAULT 993,
  signature_html TEXT DEFAULT '',
  configured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mail_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES public.mail_accounts(id) ON DELETE SET NULL,
  thread_id TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'inbox',
  from_address TEXT NOT NULL,
  to_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  cc_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  bcc_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  subject TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_starred BOOLEAN NOT NULL DEFAULT FALSE,
  is_important BOOLEAN NOT NULL DEFAULT FALSE,
  delivery_status TEXT NOT NULL DEFAULT 'local_draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. SOUL Calendar Events
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  start_iso TIMESTAMPTZ NOT NULL,
  end_iso TIMESTAMPTZ NOT NULL,
  color TEXT NOT NULL DEFAULT '#2563eb',
  recurrence TEXT NOT NULL DEFAULT 'none',
  reminder_minutes INTEGER DEFAULT 15,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
  shared_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. SOUL Connect Channels & Messages
CREATE TABLE IF NOT EXISTS public.connect_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  workspace_name TEXT NOT NULL DEFAULT 'SOUL Core',
  name TEXT NOT NULL,
  channel_type TEXT NOT NULL DEFAULT 'channel' CHECK (channel_type IN ('channel', 'dm')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.connect_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES public.connect_channels(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  attachment_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. SOUL Notes
CREATE TABLE IF NOT EXISTS public.notes_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notebook TEXT NOT NULL,
  section TEXT NOT NULL,
  title TEXT NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  favorite BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. SOUL Forms & Responses
CREATE TABLE IF NOT EXISTS public.forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.form_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. SOUL Tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project TEXT NOT NULL DEFAULT 'General',
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date DATE,
  checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. SOUL Contacts
CREATE TABLE IF NOT EXISTS public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  company TEXT DEFAULT '',
  role_title TEXT DEFAULT '',
  group_name TEXT NOT NULL DEFAULT 'General',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. SOUL Whiteboards
CREATE TABLE IF NOT EXISTS public.whiteboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  elements_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. SOUL Database Catalog
CREATE TABLE IF NOT EXISTS public.user_databases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  schema_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Notifications & Audit Logs
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  app_id TEXT NOT NULL DEFAULT 'workspace',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security across all user tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_app_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spreadsheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presentations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whiteboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_databases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Example RLS Ownership Policies (apply per table for Supabase Auth `auth.uid()`)
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users manage own preferences" ON public.user_app_preferences FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own documents" ON public.documents FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own spreadsheets" ON public.spreadsheets FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own presentations" ON public.presentations FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own drive items" ON public.drive_items FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own mail accounts" ON public.mail_accounts FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own mail messages" ON public.mail_messages FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own calendar events" ON public.calendar_events FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own notes" ON public.notes_pages FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own forms" ON public.forms FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Public can submit published forms" ON public.form_responses FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_id AND f.published = TRUE)
);
CREATE POLICY "Users manage own tasks" ON public.tasks FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own contacts" ON public.contacts FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own whiteboards" ON public.whiteboards FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own databases" ON public.user_databases FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id);
