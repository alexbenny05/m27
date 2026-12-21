# M27: MISSION 2027 — Recruitment Portal (μLEARN VISAT)

A three-stage, retro-futuristic intelligence agency recruitment portal for **M27 – MISSION 2027** (December 25–31, 2026), organized by **μLEARN VISAT**.

## Architecture
- **Frontend (`public/`)**: `index.html`, `admin.html`, `css/m27.css`, `js/app.js`, `js/three-scenes.js` (Three.js + 2D Canvas fallback), `js/audio.js` (Web Audio API synthesizer).
- **Backend Core (`backend_core.py`)**: Shared API logic supporting **Supabase Postgres** (for Vercel) and **SQLite** (for local development).
- **Vercel Entrypoint (`api/index.py` + `vercel.json`)**: Serverless Python handler for `/api/*` and static routing for `/` and `/admin`.
- **Supabase Schema (`supabase_schema.sql`)**: Locked-down Postgres tables (`m27_settings`, `m27_registrations`) with RLS and atomic `register_m27_agent` RPC.

---

## Local Development (VS Code)
```powershell
python server.py
```
- Public Portal: `http://127.0.0.1:8080/`
- Admin Console: `http://127.0.0.1:8080/admin` (passkey printed in terminal)

---

## Deploying to Vercel + Supabase

### 1. Set Up Supabase
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the entire contents of `supabase_schema.sql`, and click **Run**.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **`service_role` secret key** (`SUPABASE_SERVICE_ROLE_KEY`) — *never use this in frontend code!*

### 2. Deploy to Vercel
1. Push this repository to GitHub (`.gitignore` already excludes local secrets and `.db` files).
2. Import the repository in [vercel.com](https://vercel.com).
3. In **Project Settings → Environment Variables**, add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
   - `M27_ADMIN_KEY` = a strong passkey you choose for `/admin`
   - `M27_SECRET_KEY` = a long random string for signing puzzle tokens
   - `M27_ORGANIZER_EMAIL` = your official μLEARN VISAT email address
4. Deploy!
   - Public URL: `https://your-project.vercel.app/`
   - Admin Portal: `https://your-project.vercel.app/admin`
