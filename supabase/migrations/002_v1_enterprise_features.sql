-- SOUL WORKSPACE V1 — Enterprise Features Migration
-- Apply after 001_initial_schema.sql in Supabase SQL Editor or via `supabase db push`

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS presence_status TEXT NOT NULL DEFAULT 'online';
ALTER TABLE public.user_app_preferences ADD COLUMN IF NOT EXISTS favorite_docs JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.user_app_preferences ADD COLUMN IF NOT EXISTS active_workspace TEXT NOT NULL DEFAULT 'SOUL Core';

ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS orientation TEXT NOT NULL DEFAULT 'portrait';
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS columns_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS page_border BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS comments_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS suggestions_json JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.spreadsheets ADD COLUMN IF NOT EXISTS named_ranges_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.spreadsheets ADD COLUMN IF NOT EXISTS protected_sheets_json JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.presentations ADD COLUMN IF NOT EXISTS master_json JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.drive_items ADD COLUMN IF NOT EXISTS share_expires_at TIMESTAMPTZ;
ALTER TABLE public.drive_items ADD COLUMN IF NOT EXISTS shared_with_json JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.mail_messages ADD COLUMN IF NOT EXISTS attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.mail_messages ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

ALTER TABLE public.calendar_events ADD COLUMN IF NOT EXISTS calendar_name TEXT NOT NULL DEFAULT 'Primary';
ALTER TABLE public.calendar_events ADD COLUMN IF NOT EXISTS rsvp_status TEXT NOT NULL DEFAULT 'accepted';

ALTER TABLE public.connect_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
ALTER TABLE public.connect_messages ADD COLUMN IF NOT EXISTS deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.connect_messages ADD COLUMN IF NOT EXISTS reactions_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.connect_messages ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.connect_messages ADD COLUMN IF NOT EXISTS reply_to_id TEXT DEFAULT '';
ALTER TABLE public.connect_messages ADD COLUMN IF NOT EXISTS meeting_url TEXT DEFAULT '';

ALTER TABLE public.notes_pages ADD COLUMN IF NOT EXISTS tags_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.notes_pages ADD COLUMN IF NOT EXISTS parent_id TEXT DEFAULT '';
ALTER TABLE public.notes_pages ADD COLUMN IF NOT EXISTS attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS theme_color TEXT NOT NULL DEFAULT '#03787C';
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS max_responses INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'General';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence TEXT NOT NULL DEFAULT 'none';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS reminder_at TIMESTAMPTZ;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS assignee TEXT DEFAULT '';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS secondary_email TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS secondary_phone TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS favorite BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.user_databases ADD COLUMN IF NOT EXISTS saved_queries_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.user_databases ADD COLUMN IF NOT EXISTS relationships_json JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content_html TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.drive_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_item_id UUID NOT NULL REFERENCES public.drive_items(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mail_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mail_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own doc versions" ON public.document_versions FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own drive versions" ON public.drive_versions FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own mail folders" ON public.mail_folders FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users manage own mail templates" ON public.mail_templates FOR ALL USING (auth.uid() = owner_id);
