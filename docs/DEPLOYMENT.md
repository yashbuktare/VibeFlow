# VibeFlow Production Deployment Guide (GitHub + Supabase + Vercel)

## 1. Create & Configure Supabase Project

1. Sign in to [https://supabase.com](https://supabase.com) and create a new PostgreSQL project (choose **Mumbai `ap-south-1`** for lowest latency in India).
2. Open **SQL Editor** in Supabase and run the entire migration file:
   `supabase/migrations/001_initial_schema.sql`
3. Verify all tables (`users`, `artists`, `albums`, `songs`, `genres`, `languages`, `playlists`, `playlist_tracks`, `favorites`, `listening_history`, `party_sessions`, `party_participants`, `shared_queues`, `votes`, `api_usage_logs`, `playback_errors`, `platform_settings`) are created.
4. Enable **Google OAuth** (optional but recommended):
   - Go to **Authentication -> Providers -> Google** in Supabase.
   - Add your Google Cloud OAuth Client ID & Secret.
   - Set Redirect URL in Google Cloud Console to your Supabase callback URL (`https://<your-project>.supabase.co/auth/v1/callback`).
   - Under **Authentication -> URL Configuration**, add your production domain + `/auth/callback` (e.g. `https://vibeflow.vercel.app/auth/callback`) to **Redirect URLs**.
5. Copy from **Project Settings -> API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`

---

## 2. Optional API Keys (Music Providers)

- **iTunes Search API & LRCLIB Lyrics**: Work out-of-the-box with **zero API keys**.
- **YouTube Data API v3** (for official full-length embedded music videos):
  1. Go to [Google Cloud Console](https://console.cloud.google.com/).
  2. Enable **YouTube Data API v3**.
  3. Create an API key and set `YOUTUBE_API_KEY` (server-side only).
- **Spotify Web API** (for catalog enrichment & Spotify links):
  1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
  2. Create an app and copy `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`.

---

## 3. Push Source Code to GitHub

```bash
cd /home/yash/vibeflow
git init
git add .
git commit -m "Initial VibeFlow music streaming and party platform"
git branch -M main
git remote add origin https://github.com/<your-username>/vibeflow.git
git push -u origin main
```

---

## 4. Deploy to Vercel (Public HTTPS URL)

1. Go to [https://vercel.com/new](https://vercel.com/new) and import your `vibeflow` GitHub repository.
2. Add all Environment Variables from `.env.example` into **Vercel -> Project Settings -> Environment Variables** (including `NEXT_PUBLIC_APP_URL=https://<your-domain>.vercel.app`).
3. Deploy! `vercel.json` automatically configures Next.js build and the `bom1` (Mumbai) region.
4. *(Optional)* Connect a custom domain under **Vercel -> Project Settings -> Domains** and update `NEXT_PUBLIC_APP_URL` and Supabase Redirect URLs to match.
