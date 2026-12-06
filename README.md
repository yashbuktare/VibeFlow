# VibeFlow — Music Streaming & Live Party Platform (1930s–2026)

![Next.js](https://img.shields.io/badge/Next.js-16.5-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_Realtime-3ecf8e?logo=supabase)

**VibeFlow** is a full-stack music discovery, full-length streaming, and collaborative **Party Mode** platform inspired by the No-Aux virtual DJ experience. Built from scratch with **Next.js (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **Supabase**.

---

## Key Features

### Multi-Era & Multi-Language Music Discovery (`1930s–2026`)
- **All Cinema & Music Eras:** `1930–1959` (Golden Dawn of Cinema), `1960–1969`, `1970–1979`, `1980–1989`, `1990–1999`, `2000–2009`, `2010–2019`, `2020–2026`.
- **22 Indian State & Regional Languages:** Hindi, Punjabi, Tamil, Telugu, Malayalam, Kannada, Bengali, Marathi, Gujarati, Bhojpuri, Haryanvi, Rajasthani, Odia, Assamese, Kashmiri, Konkani, Manipuri, Nepali, Urdu, Tulu, Maithili, Sanskrit.
- **11 Global Regions:** English, Spanish/Latin, Korean (K-Pop), Japanese (J-Pop/Anime), Arabic, French, Portuguese, Turkish, Afrobeats, German, World Mix.
- **15 Genres & Moods:** Bollywood, Pop, Hip-Hop, Rap, Rock, EDM, House, Punjabi Beats, R&B, Indie, Classical, Retro, Party Anthems, Romantic, Sad Songs.
- **Live Catalog APIs (Zero Fake Songs):** Queries Apple/iTunes Search & Lookup API, Audius Open Protocol, YouTube Data API v3, Spotify Web API, and LRCLIB Open Lyrics with paginated **Load More Songs** discovery.

### Party Mode (No-Aux Collaborative Rooms)
- **Instant Queue Generation:** Choose from 10 curated party moods (*House Party, Late-Night Drive, College Party, Birthday Celebration, Bollywood Night, Punjabi Night, Chill Evening, Romantic Evening, Workout Session, Retro Night*) or describe your room's vibe in plain text.
- **Hook / Drop DJ Mode:** Automatically seeks to the high-energy chorus drop (`hookStartSec`).
- **Real-Time Collaboration:** Shareable 6-character room codes, invite links, live **QR Code** modal, friend check-ins, live song additions, crowd upvoting/downvoting, host skip/mood switching, and **Auto-Follow DJ** sync via Supabase Realtime + polling fallback.

### Persistent Global Player & Synced Lyrics
- **Full-Length Playback:** Plays full-length official tracks via the **YouTube IFrame Player API** (with persistent DB video ID caching to conserve API quota) and full-length open streams via **Audius**, plus licensed 30-second previews fallback.
- **Audio-First Design:** Clean album artwork & HTML5 Canvas visualizer across the bottom mini-player and full-screen player, with an optional **Show Video** toggle.
- **Synced Karaoke Lyrics:** Parses timestamped `.lrc` lyrics from LRCLIB with active-line highlighting, auto-scroll, and click-to-seek.
- **Controls & Shortcuts:** Play/Pause, Next/Prev, Seek, Volume/Mute, Shuffle, Repeat (`off`/`all`/`one`), `localStorage` queue persistence, **MediaSession API** (lock screen & Bluetooth headphone controls), and keyboard shortcuts (`Space`, `←`/`→`, `N`, `P`, `M`).

### User Accounts, Library & Admin Console
- **Auth:** Email/Password registration & login + Google OAuth (via Supabase Auth), with an automatic local file-backed fallback mode for instant offline/local development.
- **Personal Library (`/library`):** Custom playlists, Smart Playlist Generator, Favorite Songs, Saved Albums, Listening History, and taste preferences (`/profile`).
- **Admin Dashboard (`/admin`):** Role-guarded operations console for user management, active Party Rooms, provider health, API usage logs, playback errors, and platform settings.
- **Installable PWA:** Includes `manifest.json` and `sw.js`.

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide Icons
- **Backend & Auth:** Next.js Route Handlers, Zod validation, Rate Limiting, Supabase PostgreSQL, Supabase Auth (Email + Google OAuth), Supabase Realtime
- **Music & Lyrics Integrations:** YouTube Data API v3 + IFrame Player API, Apple/iTunes Search & Lookup API, Audius Public API, Spotify Web API, LRCLIB API

---

## Local Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yashbuktare/VibeFlow.git
   cd VibeFlow
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Add `YOUTUBE_API_KEY` (for full-length official track playback) and optionally your Supabase & Spotify keys.
4. **Run locally:**
   ```bash
   npm run dev
   # or production build:
   npm run build && npm run start
   ```
   Open [http://localhost:3000](http://localhost:3000).

> **Local Mode vs. Supabase Production Mode:**  
> Without Supabase keys in `.env.local`, VibeFlow runs out of the box using a local store (`.vibeflow-data/store.json`) and signed HttpOnly JWT cookies. Adding `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` switches seamlessly to Supabase PostgreSQL, Auth, and Realtime.

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Production | Public HTTPS URL of your Vercel deployment |
| `AUTH_JWT_SECRET` | Local fallback | 32+ character secret for local session cookies |
| `ADMIN_EMAILS` | Optional | Comma-separated admin emails (default `admin@vibeflow.party`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | Server-only Supabase service role key |
| `YOUTUBE_API_KEY` | Recommended | Server-only YouTube Data API v3 key for full-length playback |
| `SPOTIFY_CLIENT_ID` | Optional | Server-only Spotify Web API Client ID |
| `SPOTIFY_CLIENT_SECRET` | Optional | Server-only Spotify Web API Client Secret |

---

## Database & Deployment

- **PostgreSQL Schema & RLS Policies:** [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)
- **Production Deployment Guide (Supabase + Vercel):** [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
