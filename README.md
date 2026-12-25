# Lecturade

**Turn any lecture into an interactive Concept Dependency Graph, 60-second arcade mini-games, and live multiplayer classroom heatmaps.**

**Live App:** https://lecturade-4xpv46u9z-moizzs-projects.vercel.app/

---

## Overview

Lecturade transforms passive lecture inputs—**YouTube URLs**, **PDF slide decks**, or **raw notes**—into a structured prerequisite concept graph powered by Gemini (`@google/genai`) and validated strictly with Zod. Students master concepts through three rapid arcade challenges per node, while instructors host 4-digit **Live Sprint** rooms to spot class-wide conceptual bottlenecks in under 500ms using Supabase Realtime.

## Key Features

- **Multi-Source Lecture Ingestion (`/api/generate`)**
  - Extracts transcripts from YouTube (`youtube-transcript`), text from PDFs (`pdf-parse`), or raw lecture notes.
  - Synthesizes 6–8 interconnected concept nodes with prerequisite edges and 3 mini-games per node (`LectureGraphSchema`).
  - Includes two zero-setup instant demos (`sample-1`: *Intro to Neural Networks*, `sample-2`: *HTTP & REST APIs*).
- **Interactive Concept Dependency Graph (`/studio/[id]`)**
  - Topological layered layout powered by `@xyflow/react` so prerequisites flow cleanly without overlap.
  - Mastery status tracking (`Unplayed`, `Blocker` Red, `Shaky` Yellow, `Mastered` Green) persisted in `localStorage`, plus XP & Rank progression (`Novice` → `Grandmaster`).
  - **Upstream Blocker Highlighting**: Red nodes pulse outgoing edges in red and show `"Fix prerequisite: [Node Name] first"` warnings on downstream concepts.
- **3 Arcade Mini-Games (< 60s each)**
  - **Concept Clash**: 45-second speed-match pairing terms and definitions with streak multipliers.
  - **Myth Buster**: 3-round misconception game where players spot the flawed segment and pick the accurate fix.
  - **Boss Fight**: 3-stage applied scenario battle with a Boss HP bar (`100%` → `0%`) and 3 Player Hearts.
  - Built with `framer-motion` animations and optional synthesized Web Audio sound effects.
- **Live Sprint Classroom Mode (`/room/[code]`)**
  - Instructors launch a 4-digit room (`?role=host`) with a giant join code, live connected student count (Realtime Presence), real-time leaderboard, **Class Bottleneck** alert, and a **Live Concept Mastery Heatmap** (`Green` / `Yellow` / `Red` percentages).
  - Students join with a nickname (`?role=student`, zero sign-up), play in Cards or Map view, and broadcast mastery updates live. Includes a local `BroadcastChannel` demo mode on `/room/TEST` when Supabase env vars are absent.

## Tech Stack

- **Framework:** Next.js 16 (App Router, `src/`), TypeScript (strict), Tailwind CSS v4
- **AI & Validation:** `@google/genai` (`gemini-2.5-flash`), `zod`
- **Backend & Realtime:** Supabase (`@supabase/supabase-js` — Postgres, Anonymous Auth, Realtime Broadcast & Presence)
- **Graph & Motion:** `@xyflow/react`, `framer-motion`, `lucide-react`
- **Content Extraction:** `youtube-transcript`, `pdf-parse`

## Getting Started

### 1. Clone & Install

```bash
git clone https://github.com/M0izz/Lecturade.git
cd Lecturade
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
GEMINI_API_KEY=your_gemini_api_key
```

### 3. Initialize Supabase Schema

Run the SQL in [`supabase/schema.sql`](./supabase/schema.sql) inside your Supabase SQL Editor to create the `lectures` and `rooms` tables along with Row Level Security policies.

### 4. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

- Try instant studios directly at `/studio/sample-1` and `/studio/sample-2`.
- Test two-tab Live Sprint locally at `/room/TEST?role=host` and `/room/TEST?role=student`.

## Project Structure

```text
src/
├── app/
│   ├── api/generate/route.ts   # YouTube/PDF/text -> Gemini -> Zod -> Supabase
│   ├── room/[code]/page.tsx    # Host Live Heatmap & Student Sprint views
│   ├── studio/[id]/page.tsx    # Concept Dependency Graph Studio & modal games
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                # Landing page, ingestion tabs, room join & demos
├── components/
│   ├── games/                  # ConceptClash, MythBuster, BossFight
│   ├── graph/ConceptGraph.tsx  # React Flow DAG with topological layout & blockers
│   └── room/LiveHeatmap.tsx    # Live Green/Yellow/Red classroom heatmap
└── lib/
    ├── mastery.ts              # Score-to-mastery & XP/Rank helpers
    ├── room.ts                 # Room codes, tab client IDs, anonymous host ID
    ├── samples.ts              # Instant demo LectureGraph payloads
    ├── schemas.ts              # Strict Zod schemas & inferred TS types
    ├── sound.ts                # Synthesized arcade Web Audio SFX
    └── supabase.ts             # Browser Supabase client
supabase/
└── schema.sql                  # Postgres schema & RLS policies
```

## Verification

```bash
npx tsc --noEmit
npm run build
```
