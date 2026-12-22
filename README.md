# SocialPilot AI

**AI-Powered Social Media Content Creation and Automated Publishing Platform**

SocialPilot AI is a full-stack SaaS web application built with React, Vite, Tailwind CSS, Node.js, Express, and PostgreSQL (`pg`). It helps brands generate up to 100 unique social media posts in a single campaign, create or upload images and short videos, review and approve drafts, schedule posts across a timezone-aware calendar, and automatically publish approved content to **Instagram** and **Facebook Pages** using official Meta APIs.

---

## Features

- **Modern SaaS Dashboard** — Responsive sidebar layout, top bar with notification dropdown, light/dark mode, and clean Inter typography.
- **Authentication & Security** — JWT authentication, bcryptjs password hashing, protected routes, forgot/reset password flow, AES-256-GCM encrypted Meta OAuth tokens, Helmet, CORS, Zod request validation, and rate limiting.
- **AI Content Creator** — Bulk generation of 1–100 unique posts per campaign via Gemini API (`GEMINI_API_KEY`) with automatic duplicate and near-duplicate caption filtering. Generates titles, captions, descriptions, hashtags, CTAs, image prompts, and video prompts.
- **AI Image Studio** — Connects to Gemini Imagen or OpenAI Images (`IMAGE_API_PROVIDER`) for 1:1, 4:5, 9:16, and 16:9 visuals, plus gallery preview, regenerate, download, attach to post, and manual uploads. Never fakes images when unconfigured.
- **AI Video Studio** — Connects to Runway or Gemini Veo (`VIDEO_API_PROVIDER`), includes a Gemini-powered Reels concept generator, and supports uploading your own MP4/MOV/WEBM videos when no video API is configured.
- **Content Library** — Grid view with filters (status, platform, content type, search), bulk approve/reject, edit modal, AI regenerate, delete, and individual scheduling.
- **Smart Scheduling System** — Distribute up to 100 approved posts across start/end dates, custom publishing times, max posts/day, and IANA timezones. Includes Daily, Weekly, and Monthly calendar views, overlap protection, campaign pause/resume, and reschedule/cancel.
- **Official Meta OAuth & Publishing** — CSRF-protected Meta OAuth 2.0 flow for Facebook Pages Graph API and Instagram Professional Accounts Graph API. Never requests user passwords.
- **Automated Publishing Engine** — PostgreSQL-backed atomic `UPDATE ... RETURNING` job runner (`node-cron`) that only publishes approved posts, handles stale lock recovery, retries temporary failures with exponential backoff, logs every attempt in `publishing_history`, and sends notifications.
- **Real Analytics** — Displays exact PostgreSQL Database publishing statistics and weekly/monthly charts. Engagement metrics (impressions, reach, likes, comments) are only displayed when returned by Meta Graph API — never fabricated.
- **Clearly Labelled Demo Mode** — Optional per-user sandbox toggle for testing bulk templates, demo accounts, and clearly labelled mock publishing (`DEMO`) without connecting live Meta accounts.

---

## Project Structure

```
├── package.json
├── README.md
├── client/                 # Frontend: React + Vite + Tailwind CSS
│   ├── src/components/     # Reusable UI & layout components
│   ├── src/context/        # Auth, Theme, Toast contexts
│   ├── src/pages/          # Auth, Dashboard, Creator, Images, Videos, Library, Scheduler, Accounts, Analytics, Notifications, Settings
│   └── src/services/       # Axios API service (Frontend → Backend)
└── server/                 # Backend: Node.js + Express + PostgreSQL Database (pg)
    ├── .env.example
    ├── database/
    │   └── schema.sql      # Creates all 8 PostgreSQL tables, indexes, and triggers
    ├── uploads/            # Stored images and videos (gitignored)
    └── src/
        ├── config/         # Env config & reusable pg.Pool connection
        ├── database/       # Standalone DB + schema initializer (initDb.js)
        ├── middleware/     # JWT auth, rate limiting, Multer uploads, Zod validation, errors
        ├── models/         # PostgreSQL data access modules ($1, $2 parameterized queries)
        ├── routes/         # REST API routes
        ├── services/       # Gemini text, Image API, Video API, Meta OAuth, Meta Publish, Publishing Engine
        └── utils/          # AES-256-GCM crypto, deduplication, timezone scheduler, timestamp/JSON helpers
```

---

## Quick Start

### 1. Install dependencies

From the project root:

```bash
npm run install:all
```

Or separately:

```bash
cd server && npm install
cd ../client && npm install
```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env` and configure:

- `DB_HOST=127.0.0.1`, `DB_PORT=5432`, `DB_USER=postgres`, `DB_PASSWORD`, `DB_NAME=socialpilot_ai` — PostgreSQL Database credentials.
- `JWT_SECRET` — Long random string (32+ chars).
- `TOKEN_ENCRYPTION_KEY` — Strong secret key used for AES-256-GCM token encryption.
- `GEMINI_API_KEY` — Required for AI captions, hashtags, Reels concepts, and Gemini Imagen.
- `IMAGE_API_PROVIDER` — `gemini` (uses `GEMINI_API_KEY`) or `openai` (uses `OPENAI_API_KEY`).
- `VIDEO_API_PROVIDER` — Optional: `runway` (`RUNWAY_API_KEY`) or `veo` (`GEMINI_API_KEY`).
- `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI` — Required for live Instagram & Facebook OAuth publishing.

Optionally copy `client/.env.example` to `client/.env` if your API runs on a custom host.

### 3. Create the PostgreSQL database & tables (pgAdmin 4 or CLI)

Option A — Run the initializer script (automatically creates `socialpilot_ai` and applies all 8 tables):

```bash
npm --prefix server run db:init
```

Option B — Using **pgAdmin 4**:
1. Connect to your local PostgreSQL Database (`127.0.0.1:5432`).
2. Right-click **Databases** → **Create** → **Database…** → name it `socialpilot_ai` → **Save**.
3. Select `socialpilot_ai` → open **Tools → Query Tool**.
4. Open and execute `server/database/schema.sql`.

Option C — Using `psql`:

```bash
createdb -h 127.0.0.1 -p 5432 -U postgres socialpilot_ai
psql -h 127.0.0.1 -p 5432 -U postgres -d socialpilot_ai -f server/database/schema.sql
```

### 4. Run the application

Open two terminals:

```bash
# Terminal 1 — Backend API + Scheduler (http://localhost:5000)
npm run dev:server

# Terminal 2 — Frontend Dashboard (http://localhost:5173)
npm run dev:client
```

### 4. Meta Developer Setup (for live Instagram & Facebook publishing)

1. Create a Meta App at https://developers.facebook.com/.
2. Add **Facebook Login** and configure Valid OAuth Redirect URI to match `META_REDIRECT_URI` (default: `http://localhost:5000/api/accounts/meta/callback`).
3. Ensure your Instagram account is a **Professional (Business or Creator)** account linked to a Facebook Page.
4. Note: Instagram Graph API downloads media from `SERVER_PUBLIC_URL`, so in production set `SERVER_PUBLIC_URL` to a publicly reachable HTTPS domain (not `localhost`).

---

## Testing Without External APIs (Demo Mode)

1. Register a new account (Demo Mode is enabled by default when `ALLOW_DEMO_MODE=true`).
2. Visit **AI Creator**, check **Use clearly labelled Demo Templates**, and generate e.g. 20 or 100 posts.
3. Visit **Content Library**, select all, and click **Approve Selected**.
4. Visit **Social Accounts** and click **Add Demo Accounts**.
5. Visit **Smart Scheduler** and click **Auto-Schedule Approved** to distribute posts across dates/times.
6. The publishing engine processes due approved posts every minute and marks demo results clearly as `DEMO`.

---

## Windows PowerShell Note

If PowerShell blocks `npm` scripts (`npm.ps1 cannot be loaded`), run commands with `npm.cmd` (for example `npm.cmd run dev:server`).
