# Lecturade

**Turn any lecture into an interactive Concept Dependency Graph, 60-second arcade mini-games, and live QR classroom heatmaps.**

**Live App:** [lecturade.vercel.app](https://lecturade.vercel.app/)

---

## Launch Video

[![Watch the Lecturade 24s Launch Video](./media/brag.jpg)](https://github.com/M0izz/Lecturade/raw/main/media/brag.mp4)

> **[▶ Watch / Stream `brag.mp4`](https://github.com/M0izz/Lecturade/raw/main/media/brag.mp4)** — 24-second product launch commercial showcasing YouTube ingestion, the split-pane Concept Dependency Graph, 60-second arcade mini-games, and real-time QR classroom sprints.

---

## Overview

Lecturade transforms passive lecture inputs—**YouTube URLs**, **PDF slide decks** (up to 5 MB), or **raw notes**—into a structured prerequisite concept graph powered by Gemini (`@google/genai`) and validated strictly with Zod (`LectureGraphSchema`). Students repair root misunderstandings through three rapid arcade challenges per concept plus **30-Second AI Rescue**, while instructors host 4-digit **Live Sprint** rooms with instant **QR Join** and **5-Minute Board Review Scripts** powered by Supabase Realtime.

## Key Features

- **Multi-Source Lecture Ingestion (`/api/generate`)**
  - Extracts transcripts from YouTube (`youtube-transcript` with Gemini native `fileData` fallback), text from PDFs (`pdf-parse` with Gemini native `inlineData` fallback), or raw lecture notes.
  - Synthesizes 6–8 interconnected concept nodes with prerequisite edges and 3 mini-games per node, guarded by Zod validation, input size caps, and IP rate limiting (`5` requests per 10 minutes).
  - Includes two zero-setup instant demos (`sample-1`: *Intro to Neural Networks*, `sample-2`: *HTTP & REST APIs*).
- **Split-Pane Concept Dependency Studio (`/studio/[id]`)**
  - Automatic topological layered layout powered by `@xyflow/react` paired with a persistent desktop `StudioSidePanel` (and mobile bottom drawer).
  - Mastery status tracking (`Unplayed`, `Blocker` Red, `Shaky` Yellow, `Mastered` Green) persisted in `localStorage`, plus XP & Rank progression (`Novice` → `Pathfinder` → `Architect` → `Vanguard` → `Grandmaster`).
  - **Upstream Blocker Highlighting:** Red nodes pulse outgoing edges in red and show `"Fix prerequisite: [Node Name] first"` warnings on downstream concepts.
- **3 Arcade Mini-Games (< 60s each) + 30-Second AI Rescue**
  - **Concept Clash:** 45-second speed-match pairing 4 terms and definitions with streak multipliers.
  - **Myth Buster:** 3-round misconception game where players spot the flawed segment and pick the accurate fix.
  - **Boss Fight:** 3-stage applied scenario battle with a Boss HP bar (`100%` → `0%`) and 3 Player Hearts.
  - **30-Second AI Rescue (`/api/rescue`):** When a student hits Red, generates a plain-English analogy and quick verification question before replay.
  - Built with `framer-motion` animations and optional synthesized Web Audio sound effects.
- **Live Sprint Classroom Mode & QR Join (`/room/[code]`)**
  - Instructors launch a 4-digit room (`?role=host`) featuring a compact glass command bar, **QR Join** modal (`qrcode.react`) + empty-state waiting QR card, live connected student count (Realtime Presence), real-time leaderboard, and **Live Heatmap** sortable by *Most Struggling*.
  - **Class Bottleneck + 5-Min Review Script (`/api/review-script`):** Generates a structured whiteboard review script (opening hook, analogy, 3 board steps, and cold-call check) for the hardest concept, with `sessionStorage` + `sync_request` refresh resilience.
  - Students scan the QR code or enter a 4-digit code (`?role=student`, zero sign-up), play in Cards or Map view, and broadcast mastery live. Includes local `BroadcastChannel` mode on `/room/TEST`.

## Tech Stack

- **Framework:** Next.js 16 (App Router, `src/`), TypeScript (strict), Tailwind CSS v4
- **AI & Validation:** `@google/genai` (`gemini-2.5-flash` with `gemini-2.5-flash-lite` fallback), `zod`
- **Backend & Realtime:** Supabase (`@supabase/supabase-js` — Postgres, Anonymous Auth, Realtime Broadcast & Presence)
- **Graph, QR & Motion:** `@xyflow/react`, `framer-motion`, `lucide-react`, `qrcode.react`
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
media/
├── brag.mp4                    # 24-second product launch commercial
└── brag.jpg                    # Video poster thumbnail
src/
├── app/
│   ├── api/
│   │   ├── generate/route.ts   # YouTube/PDF/text -> Gemini -> Zod -> Supabase
│   │   ├── rescue/route.ts     # 30-Second AI Rescue analogy & check question
│   │   └── review-script/route.ts # 5-Minute Whiteboard Review Script generator
│   ├── room/[code]/page.tsx    # Host Live Heatmap, QR Join & Student Sprint
│   ├── studio/[id]/page.tsx    # Split-pane Concept Graph Studio & SidePanel
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                # Warm editorial landing page, room join & demos
├── components/
│   ├── games/                  # ConceptClash, MythBuster, BossFight, AiRescuePanel
│   ├── graph/ConceptGraph.tsx  # React Flow DAG with topological layout & blockers
│   ├── room/LiveHeatmap.tsx    # Live Mastery Ring & Green/Yellow/Red heatmap
│   ├── studio/StudioSidePanel.tsx # Persistent split-pane node & game drawer
│   └── ui/AmbientOrbs.tsx      # Soft editorial glass orbs background
└── lib/
    ├── gemini.ts               # Gemini client + fallback + thinkingBudget: 0
    ├── mastery.ts              # Score-to-mastery & XP/Rank helpers
    ├── rate-limit.ts           # Sliding-window IP rate limiter
    ├── room.ts                 # Room codes, tab client IDs, anonymous host ID
    ├── samples.ts              # Instant demo LectureGraph payloads
    ├── schemas.ts              # Strict Zod schemas & inferred TS types
    ├── sound.ts                # Synthesized arcade Web Audio SFX + useSfxMuted
    └── supabase.ts             # Browser Supabase client
supabase/
└── schema.sql                  # Postgres schema & RLS policies
```

## Verification

```bash
npm run lint
npx tsc --noEmit
npm run build
```
