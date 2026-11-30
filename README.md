# SOUL WORKSPACE

**Where ideas meet advanced ecosystem.**  
Built by **SOUL — Soumadip Orbit Universal Labs**.

SOUL WORKSPACE is a multi-application Microsoft-365-grade productivity platform with unified SOUL ID authentication, crisp Light (White) & Dark themes, rich Writer documents, Excel-style formula Sheets, drag-and-drop Slides, SQL Database Studio, Drive file vault with public share links, Calendar, Outlook-style Mail, Teams-style Connect, OneNote-style Notes, Forms, Planner Tasks, PDF Inspector, People Contacts, Whiteboard, Gemini-powered SOUL AI, and RBAC Admin Center.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, Tiptap (`@tiptap/react`), SheetJS (`xlsx`), jsPDF, and `pdfjs-dist`.
- **Shared Express App (`server/app.ts`)**:
  - **Local / Node (`server.ts`)**: Serves Vite middlewares in dev (`npm run dev` on port `3000`) and static `dist/` in production (`npm start`).
  - **Vercel Serverless (`/api/index.ts` + `vercel.json`)**: Routes `/api/(.*)` to the serverless Express handler and SPA routes to `dist/index.html`.
- **Database Schema & RLS**: Production PostgreSQL migration and Row Level Security policies in `supabase/migrations/001_initial_schema.sql`.

## Environment Variables

Copy `.env.example` to `.env` and configure:

- `GEMINI_API_KEY`: Server-side API key for SOUL AI (`@google/genai` using `gemini-4-hydrogen`).
- `APP_URL`: Public URL of the running app (e.g., `http://localhost:3000` or your Vercel domain).
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`: Optional Supabase project credentials for cloud Postgres/Auth/Storage.
- `DATABASE_URL`: PostgreSQL connection string (recommended for production Vercel persistence).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for real external email delivery in SOUL Mail.
- `SOUL_STORAGE_QUOTA_BYTES`: Per-user storage quota in bytes (defaults to `1073741824` = 1 GiB).

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. On first launch, use the **Workspace Setup** tab to claim the initial Super Administrator SOUL ID account, or register a standard SOUL ID account.

## Configuring Supabase

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run `supabase/migrations/001_initial_schema.sql`.
3. Create a private storage bucket named `soul-drive` in **Storage**.
4. Copy your Project URL, `anon` key, `service_role` key, and Postgres `DATABASE_URL` into `.env` (or Vercel Environment Variables).

## Publishing to Vercel

`vercel.json` is pre-configured with `/api/(.*)` -> `/api/index.ts` and `npm run build` -> `dist/`:

```bash
git init
git add .
git commit -m "SOUL WORKSPACE release"
git branch -M main
git remote add origin <your-github-repo-url>
git push -u origin main
```

1. Export or push the repository to **GitHub**, then import it in **Vercel** (`Build Command: npm run build`, `Output Directory: dist`, Node `22.x` via `package.json`).
2. Add Environment Variables in Vercel: `SESSION_SECRET` (any long random string), `APP_URL` (your Vercel URL), and optional `GEMINI_API_KEY` and `SMTP_*` credentials.
3. **Vercel Persistence Note**: Without an external database backend wired into `server/db.ts`, serverless functions store the SQLite database and Drive uploads under `/tmp/soul_workspace_data`, which is ephemeral across cold starts and function scaling.
4. Click **Deploy**.

## Honest Integration Status

- **SOUL AI**: Live via `@google/genai` on the server whenever `GEMINI_API_KEY` is configured. Returns an explicit setup notice when unconfigured.
- **SOUL Mail**: Supports real external delivery via `nodemailer` when `SMTP_*` environment variables or user SMTP settings are configured. Without an SMTP/IMAP server, outbound messages remain unsent drafts and the UI clearly explains that custom `@soul` mailboxes require separate DNS/MX/MTA infrastructure.
- **SOUL Drive**: Stores real uploaded files, generates `/api/drive/shared/<token>` public view links, and computes exact disk/database quota usage.
- **SOUL Database**: Executes parameterized safe SQL queries (`SELECT`/`INSERT`/`UPDATE`/`DELETE`) against isolated user-owned tables without exposing system authentication tables.
