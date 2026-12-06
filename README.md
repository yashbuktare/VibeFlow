# VibeFlow — Music Streaming & Live Party Platform (1990–2026)

VibeFlow is a full-stack music discovery and collaborative Party Mode web platform inspired by the No-Aux virtual DJ experience, built with **Next.js (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **Supabase (PostgreSQL, Auth, Google OAuth, Realtime)**.

---

## Key Features

- **1990–2026 Live Music Catalog**: Queries legitimate music metadata & playback APIs (Apple/iTunes Search & Lookup API, Spotify Web API, YouTube Data API v3, and LRCLIB Open Lyrics) with zero fake songs.
- **Multi-Dimensional Discovery**:
  - **Decades**: `1990–1999`, `2000–2009`, `2010–2019`, `2020–2026`
  - **Languages**: Hindi, Punjabi, English, Tamil, Telugu, Malayalam, Kannada, Bengali, International
  - **Genres**: Bollywood, Pop, Hip-Hop, Rap, Rock, EDM, House, Punjabi Beats, R&B, Indie, Classical, Retro, Party Anthems, Romantic, Sad Songs
- **Party Mode (No-Aux Collaborative Rooms)**:
  - 10 curated party moods + natural-language room atmosphere generator
  - Hook / Drop playback mode toggle
  - Unique 6-character room code, shareable invite URL, and live QR code modal
  - Real-time friend check-ins, shared queue additions, upvoting/downvoting, and DJ skip/mood controls
- **Persistent Global Player & Visualizer**:
  - Bottom mini-player + Full-screen expanded player across all routes
  - Shuffle, Repeat (`off` / `all` / `one`), Seek, Volume, Queue Drawer, LocalStorage Queue Persistence
  - Live HTML5 Canvas audio visualizer + LRCLIB lyrics viewer + optional Official YouTube Video Embed
- **User Accounts & Personal Library**:
  - Email/Password registration & login + Google OAuth (via Supabase Auth)
  - Custom playlists, Smart Playlist Generator, Favorite Songs, Saved Albums, Listening History, and taste preferences
- **Admin Dashboard (`/admin`)**:
  - Role-protected telemetry console: user directory, active party rooms, API usage logs, playback error monitor, and platform settings
- **Installable PWA**: Includes `manifest.json` and `sw.js`.

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment variables:
   ```bash
   cp .env.example .env.local
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

> **Note on Local Mode vs. Supabase Mode:**
> Without Supabase credentials in `.env.local`, VibeFlow automatically runs with a local file-backed database (`.vibeflow-data/store.json`) and signed HttpOnly JWT cookies so you can test every feature immediately (including seeded demo accounts on `/auth`). Once you configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`, VibeFlow switches seamlessly to Supabase PostgreSQL, Supabase Auth (including Google OAuth), and Supabase Realtime.

---

## Environment Variables

See `.env.example` for full details:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Production | Public HTTPS URL of your deployment |
| `AUTH_JWT_SECRET` | Local fallback | 32+ char secret for local session signing |
| `ADMIN_EMAILS` | Optional | Comma-separated admin emails (default `admin@vibeflow.party`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | Supabase anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | Server-only Supabase service role key |
| `YOUTUBE_API_KEY` | Optional | Server-only YouTube Data API v3 key for official full-length embedded videos |
| `SPOTIFY_CLIENT_ID` | Optional | Server-only Spotify Web API Client ID |
| `SPOTIFY_CLIENT_SECRET` | Optional | Server-only Spotify Web API Client Secret |

---

## Database Schema

The complete PostgreSQL schema, indexes, RLS policies, auth trigger, and Realtime publication are in:
[`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)

## Production Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for step-by-step GitHub, Supabase, Google OAuth, and Vercel deployment instructions.
