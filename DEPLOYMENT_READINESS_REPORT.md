# SocialPilot AI — Deployment Readiness Report

**Prepared:** 2026-12-22  
**Target Stack:** **Vercel** (Frontend — `client/`) + **Render** (Backend — `server/`)  
**Database:** SQLite (`better-sqlite3@13.2.0` / `server/database/socialpilot_ai.db`)  
**Status:** **READY WITH REQUIRED EXTERNAL SETUP** (not deployed yet, per instructions)

---

## 1. Readiness Summary

| Check | Status | Details |
| :--- | :---: | :--- |
| Frontend production build (`client/`) | **PASS** | `vite build` succeeded (`2084` modules, `dist/assets/index-DG41B4jn.js`, `0` errors). |
| Backend production startup (`server/`) | **PASS** | Verified with `NODE_ENV=production`, `PORT=5099`, `SCHEDULER_ENABLED=false`. `GET /api/health` → `200` (`database: "SQLite"`, `dbConnected: true`), `GET /` → `200`. |
| SQLite migration from PostgreSQL | **COMPLETE** | `pg` / `mysql2` / `mongoose` completely absent from `server/package.json` and `server/src`. All 8 tables live in `server/database/socialpilot_ai.db` with WAL mode and `PRAGMA foreign_keys = ON`. |
| Node runtime requirement | **FIXED** | `better-sqlite3@13.2.0` requires **`node >= 22`**. Added `"engines": { "node": ">=22" }` in `server/package.json` and `NODE_VERSION=22` in `render.yaml`. |
| Frontend API URL configuration | **FIXED** | `client/src/services/api.js` reads `VITE_API_URL` (trailing slashes now trimmed safely) and `resolveMediaUrl()` derives Backend origin automatically. No hardcoded `localhost` ports in `client/src`. |
| CORS & Reverse Proxy | **FIXED** | `server/src/app.js` now sets `app.set('trust proxy', 1)`, supports normalized `CLIENT_URL` + comma-separated `CORS_ORIGINS`, disables `localhost` dev origins when `NODE_ENV=production`, and rejects unknown origins cleanly without `500` errors. Verified live. |
| Uploaded media & SQLite persistence | **FIXED (needs Render disk)** | Added `UPLOADS_DIR` support to `server/src/config/env.js` and `server/src/middleware/upload.js` so both SQLite and uploads can live under Render's persistent mount `/var/data`. |
| Vercel SPA routing | **FIXED** | Created `client/vercel.json` with catch-all rewrite to `/index.html` so deep links and refreshes on `/dashboard`, `/library`, `/login`, etc. never 404. |
| Render deployment blueprint | **FIXED** | Created `render.yaml` pointing to `rootDir: server`, `healthCheckPath: /api/health`, Node 22, 1 GB persistent disk (`/var/data`), and `sync: false` for all secrets/URLs. |
| Secrets & `.env` protection | **PASS** | `git check-ignore` confirmed `server/.env`, `server/database/socialpilot_ai.db`, and `server/uploads/*` are ignored. `client/dist/` bundle scan found **zero** `AIza...` keys or leaked secrets. |
| Git sync status | **ACTION NEEDED** | Local SQLite migration, image-generation fix, and new deployment files are **not yet committed/pushed** to `origin/main` (`b409fc2` still reflects PostgreSQL). |

---

## 2. Files Created or Modified for Deployment Preparation

| File | Change |
| :--- | :--- |
| `client/vercel.json` | New Vercel SPA config (`framework: "vite"`, `outputDirectory: "dist"`, rewrite `/(.*)` → `/index.html`). |
| `render.yaml` | New Render Blueprint (`rootDir: server`, `NODE_VERSION=22`, `healthCheckPath: /api/health`, persistent disk `/var/data`, `SQLITE_DB_PATH=/var/data/socialpilot_ai.db`, `UPLOADS_DIR=/var/data/uploads`). |
| `server/package.json` | Added `"engines": { "node": ">=22" }` for `better-sqlite3@13.2.0` compatibility. |
| `server/src/config/env.js` | Added `uploadsDir` (`UPLOADS_DIR`) and `corsOrigins` (normalized `CLIENT_URL` + comma-separated `CORS_ORIGINS`). |
| `server/src/middleware/upload.js` | Switched hardcoded `../../uploads` path to `env.uploadsDir`. |
| `server/src/app.js` | Added `app.set('trust proxy', 1)`, dynamic CORS allowlist (no localhost in production, clean reject without 500s), and dynamic `frontend: env.clientUrl` on `GET /`. |
| `client/src/services/api.js` | Trims trailing slashes on `VITE_API_URL`. |
| `server/.env.example` | Documented `CORS_ORIGINS` and `UPLOADS_DIR`. |
| `client/.env.example` | Documented production Vercel `VITE_API_URL` format. |

---

## 3. Verified Production Smoke Test Results

Executed locally with `NODE_ENV=production`, `PORT=5099`, `SCHEDULER_ENABLED=false`, `CLIENT_URL=https://socialpilot-ai.vercel.app/`, `CORS_ORIGINS=https://preview.example.com`, and temporary `UPLOADS_DIR`:

- `GET /api/health` → `200` (`database: "SQLite"`, `dbConnected: true`)
- `GET /` → `200` (`frontend: "https://socialpilot-ai.vercel.app"`)
- `Origin: https://socialpilot-ai.vercel.app` → `Access-Control-Allow-Origin: https://socialpilot-ai.vercel.app`
- `Origin: https://preview.example.com` → `Access-Control-Allow-Origin: https://preview.example.com`
- `Origin: https://evil-site.example.com` → `null` (blocked cleanly)
- `Origin: http://localhost:5176` (in `production`) → `null` (blocked cleanly)
- `UPLOADS_DIR` auto-creation (`images/`) → `True`
- `server/database/socialpilot_ai.db` integrity → intact (`users=3`, `social_accounts=2`, `campaigns=0`, `posts=1`, `notifications=1`, `publishing_history=2`, `media_assets=1`, `oauth_states=0`)

---

## 4. Required External Decisions & Fixes Before Going Live

1. **Commit & Push Updated Code First**
   - `origin/main` is still on the older PostgreSQL commit (`b409fc2`). Before connecting Vercel/Render to GitHub, review and push the SQLite migration, image-generation fix, and new `client/vercel.json` + `render.yaml` files (without `.env`, `*.db`, or `server/uploads/*`).
2. **Choose Render Hosting Plan for Persistence (Important!)**
   - **Recommended:** Render **Starter** plan with the **1 GB Persistent Disk** (`/var/data`) defined in `render.yaml` so SQLite data, user accounts, scheduled posts, and uploaded images survive restarts and redeploys.
   - **Warning about Render Free tier:** Free Web Services spin down after inactivity (breaking `node-cron` minute ticks while asleep) and use an **ephemeral filesystem** (wiping SQLite and uploaded images on every redeploy/restart).
3. **One-Time Data Migration (If You Want Existing Local Records Live)**
   - Because `socialpilot_ai.db` and `server/uploads/*` are properly gitignored, deploying starts with a fresh empty SQLite database on Render. Existing local records can stay local for dev, or be copied manually to `/var/data/` via Render Shell/SSH after creating the service.
4. **Configure Environment Variables (No Secrets in GitHub)**
   - **Vercel (`client/`):**
     - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - **Render (`server/`):**
     - `CLIENT_URL=https://<your-vercel-app>.vercel.app`
     - `SERVER_PUBLIC_URL=https://<your-render-service>.onrender.com`
     - `GEMINI_API_KEY=<your key>` (Backend only — never put in Vercel!)
     - `JWT_SECRET` & `TOKEN_ENCRYPTION_KEY` (auto-generated by `render.yaml`, or set strong 32+ char secrets)
     - Optional: `CORS_ORIGINS`, `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI=https://<your-render-service>.onrender.com/api/accounts/meta/callback`, `OPENAI_API_KEY`, `RUNWAY_API_KEY`
5. **Known External Limitations (Unchanged)**
   - **AI Image Generation (`gemini-3.1-flash-image`):** Compatible via Google AI Studio `generateContent`, **but returns HTTP `429`** on the free-tier API key until billing is enabled (or switch to `IMAGE_API_PROVIDER=openai` + `OPENAI_API_KEY`). Manual image upload works end-to-end.
   - **Meta OAuth & Live Social Publishing:** Requires Meta App ID/Secret and HTTPS `META_REDIRECT_URI` pointing to the deployed Render URL. Demo Mode remains clearly labelled when enabled.
   - **Password Reset Email:** `forgot-password` generates a hashed reset token in SQLite; production hides the raw token from API responses (as it should). Add an SMTP/email provider (e.g., Resend/SendGrid) before enabling self-service password reset for public users.
   - **AI Video Generation:** Requires `VIDEO_API_PROVIDER` + provider API key (`RUNWAY_API_KEY` or Veo); manual video upload works.
   - **Bundle Size Note:** Vite flags `dist/assets/index-*.js` at `902 kB` (minified, `253 kB` gzipped). Non-blocking; route-level code splitting can be added later as a performance polish.
   - **Existing local `server/.env`:** Uses `NODE_ENV=development` and `CLIENT_URL=http://localhost:5173` (matches local dev; Render overrides both in production).

---

## 5. Recommended Deployment Order (When Ready)

1. Push the clean repository changes to GitHub (`main`).
2. Deploy **Backend** on Render (`render.yaml` Blueprint or manual Web Service with `rootDir: server`, Node 22, Persistent Disk `/var/data`), set `GEMINI_API_KEY` and placeholder `CLIENT_URL`, verify `https://<render-url>/api/health`.
3. Deploy **Frontend** on Vercel (`Root Directory: client`, auto-detected `client/vercel.json`), set `VITE_API_URL=https://<render-url>/api`.
4. Update Render's `CLIENT_URL` (and `META_REDIRECT_URI` if configuring Meta) to the final Vercel URL and redeploy Render if needed.
5. Smoke-test login, Gemini caption generation, manual image upload, persistence across a restart, and deep-link refresh on `/dashboard`.
