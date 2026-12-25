"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Gamepad2,
  Loader2,
  Network,
  Radio,
  Sparkles,
  Trophy,
  Upload,
  Video,
  Zap,
} from "lucide-react";
import { SAMPLE_LECTURES } from "@/lib/samples";
import type { LectureSourceType } from "@/lib/schemas";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

const DEMO_CARDS = [
  {
    id: "sample-1",
    graph: SAMPLE_LECTURES["sample-1"],
    badge: "AI & ML",
    accent: "from-indigo-500/25 via-indigo-500/10 to-cyan-500/10 border-indigo-400/40 hover:border-indigo-300",
  },
  {
    id: "sample-2",
    graph: SAMPLE_LECTURES["sample-2"],
    badge: "Web Systems",
    accent: "from-emerald-500/25 via-emerald-500/10 to-teal-500/10 border-emerald-400/40 hover:border-emerald-300",
  },
];

const SAMPLE_NOTES_SNIPPET = `Vector Databases & Retrieval-Augmented Generation (RAG):
1. Embeddings convert text chunks into dense high-dimensional vectors capturing semantic meaning.
2. Chunking splits long documents into overlapping windows so context is preserved without exceeding model limits.
3. Vector Indexing (like HNSW) enables fast approximate nearest-neighbor similarity search using cosine similarity or dot product.
4. Retrieval fetches top-k relevant chunks for a user query at inference time.
5. Grounded Prompting injects retrieved context into the LLM prompt to reduce hallucinations.
6. Evaluation measures faithfulness, answer relevance, and retrieval recall across test queries.`;

const GENERATION_STEPS = [
  "Extracting source material",
  "Mapping prerequisite DAG",
  "Forging 3 arcade games per concept",
  "Opening Studio",
];

export default function HomePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<LectureSourceType>("youtube");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [pdfBase64, setPdfBase64] = useState("");
  const [pdfFileName, setPdfFileName] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genStepIdx, setGenStepIdx] = useState(0);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [roomCode, setRoomCode] = useState("");
  const [roomError, setRoomError] = useState<string | null>(null);

  useEffect(() => {
    if (!isGenerating) {
      setGenStepIdx(0);
      return;
    }
    const interval = window.setInterval(() => {
      setGenStepIdx((prev) => Math.min(GENERATION_STEPS.length - 2, prev + 1));
    }, 2400);
    return () => window.clearInterval(interval);
  }, [isGenerating]);

  async function handlePdfChange(e: ChangeEvent<HTMLInputElement>) {
    setGenerateError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setPdfBase64("");
      setPdfFileName("");
      return;
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setGenerateError("Please select a valid .pdf file.");
      setPdfBase64("");
      setPdfFileName("");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setGenerateError("PDF file must be under 5 MB.");
      setPdfBase64("");
      setPdfFileName("");
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      setPdfBase64(arrayBufferToBase64(buffer));
      setPdfFileName(file.name);
    } catch {
      setGenerateError("Failed to read PDF file. Please try another file.");
    }
  }

  async function handleGenerateSubmit(e: FormEvent) {
    e.preventDefault();
    setGenerateError(null);

    const content =
      activeTab === "youtube"
        ? youtubeUrl.trim()
        : activeTab === "pdf"
          ? pdfBase64
          : rawNotes.trim();

    if (!content) {
      setGenerateError(
        activeTab === "youtube"
          ? "Enter a YouTube URL to extract its lecture transcript."
          : activeTab === "pdf"
            ? "Upload a PDF slide deck or notes file first."
            : "Paste lecture notes or transcript text first.",
      );
      return;
    }

    setIsGenerating(true);
    setGenStepIdx(0);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: activeTab, content }),
      });

      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setGenerateError(data.error ?? "Failed to generate lecture graph.");
        return;
      }

      setGenStepIdx(GENERATION_STEPS.length - 1);
      router.push(`/studio/${data.id}`);
    } catch {
      setGenerateError("Network error while contacting /api/generate.");
    } finally {
      setIsGenerating(false);
    }
  }

  function handleJoinRoom(e: FormEvent) {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (cleaned.length !== 4 || !/^[A-Z0-9]{4}$/.test(cleaned)) {
      setRoomError("Enter a valid 4-character room code (e.g., 4821 or TEST).");
      return;
    }
    setRoomError(null);
    router.push(`/room/${cleaned}?role=student`);
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-50">
      {/* Subtle Arcade Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 h-96 bg-gradient-to-b from-indigo-500/15 via-emerald-500/5 to-transparent blur-3xl"
      />

      <header className="relative border-b border-slate-800/90 bg-slate-950/90 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/25">
              <Network className="h-5 w-5" />
            </div>
            <span className="text-xl font-black tracking-tight text-white">
              Lecturade
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/room/TEST?role=host"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Radio className="h-3.5 w-3.5" />
              <span>Live Classroom Demo</span>
            </Link>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-200">
              Interactive Mastery Arcade
            </span>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 space-y-12">
        <section className="grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Hero + Generator */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-bold text-indigo-200">
                <Sparkles className="h-3.5 w-3.5" />
                Powered by Gemini Concept Graphs
              </div>
              <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
                Turn any lecture into a playable{" "}
                <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-400 bg-clip-text text-transparent">
                  mastery map
                </span>
                .
              </h1>
              <p className="max-w-2xl text-base text-slate-300 sm:text-lg">
                Drop a YouTube link, PDF deck, or raw notes. Lecturade maps
                prerequisite concepts, builds 3 fast arcade mini-games per node,
                and tracks classroom mastery in real time.
              </p>
            </div>

            <form
              onSubmit={handleGenerateSubmit}
              className="rounded-2xl border border-slate-800 bg-slate-900/95 p-5 shadow-2xl sm:p-6 space-y-5"
            >
              {/* Animated Source Tabs */}
              <div
                role="tablist"
                aria-label="Lecture input type"
                className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950 p-1.5 border border-slate-800"
              >
                {[
                  { id: "youtube" as const, label: "YouTube URL", icon: Video },
                  { id: "pdf" as const, label: "PDF Upload", icon: Upload },
                  { id: "text" as const, label: "Raw Notes", icon: FileText },
                ].map(({ id, label, icon: Icon }) => {
                  const selected = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setActiveTab(id);
                        setGenerateError(null);
                      }}
                      className={`relative flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                        selected
                          ? "text-white"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="sourceTabPill"
                          transition={{ type: "spring", stiffness: 360, damping: 28 }}
                          className="absolute inset-0 rounded-lg bg-indigo-500 shadow"
                        />
                      )}
                      <Icon className="relative z-10 h-4 w-4 shrink-0" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Input */}
              <AnimatePresence mode="wait">
                {activeTab === "youtube" && (
                  <motion.div
                    key="youtube"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-2"
                  >
                    <label
                      htmlFor="youtube-url"
                      className="block text-sm font-semibold text-slate-200"
                    >
                      YouTube Lecture Link
                    </label>
                    <input
                      id="youtube-url"
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                    <p className="text-xs text-slate-400">
                      Requires captions/transcript enabled on the YouTube video.
                    </p>
                  </motion.div>
                )}

                {activeTab === "pdf" && (
                  <motion.div
                    key="pdf"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-2"
                  >
                    <label
                      htmlFor="pdf-upload"
                      className="block text-sm font-semibold text-slate-200"
                    >
                      Lecture Slides or Notes (.pdf)
                    </label>
                    <label
                      htmlFor="pdf-upload"
                      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950 px-4 py-8 text-center transition hover:border-indigo-400 hover:bg-slate-950/70"
                    >
                      <Upload className="h-7 w-7 text-indigo-400" />
                      <span className="text-sm font-semibold text-white">
                        {pdfFileName || "Click to choose a PDF file"}
                      </span>
                      <span className="text-xs text-slate-400">
                        Up to 5 MB • Text-based PDFs work best
                      </span>
                      <input
                        id="pdf-upload"
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handlePdfChange}
                        className="sr-only"
                      />
                    </label>
                  </motion.div>
                )}

                {activeTab === "text" && (
                  <motion.div
                    key="text"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="raw-notes"
                        className="block text-sm font-semibold text-slate-200"
                      >
                        Paste Lecture Notes or Transcript
                      </label>
                      <button
                        type="button"
                        onClick={() => setRawNotes(SAMPLE_NOTES_SNIPPET)}
                        className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/25"
                      >
                        Fill Sample Notes
                      </button>
                    </div>
                    <textarea
                      id="raw-notes"
                      rows={5}
                      maxLength={25000}
                      value={rawNotes}
                      onChange={(e) => setRawNotes(e.target.value)}
                      placeholder="Paste your lecture summary, textbook excerpt, or transcript here..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Minimum 30 characters</span>
                      <span className="font-mono">
                        {rawNotes.length.toLocaleString()} / 25,000
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {generateError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-3 text-sm text-rose-100"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{generateError}</span>
                </div>
              )}

              {isGenerating && (
                <div className="rounded-xl border border-indigo-500/30 bg-slate-950 p-3.5 space-y-2">
                  {GENERATION_STEPS.map((label, idx) => {
                    const done = idx < genStepIdx;
                    const active = idx === genStepIdx;
                    return (
                      <div
                        key={label}
                        className={`flex items-center gap-2 text-xs font-semibold ${
                          done
                            ? "text-emerald-300"
                            : active
                              ? "text-indigo-200"
                              : "text-slate-500"
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : active ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-400" />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-slate-700 mx-0.5 shrink-0" />
                        )}
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <motion.button
                whileHover={isGenerating ? undefined : { scale: 1.01 }}
                whileTap={isGenerating ? undefined : { scale: 0.99 }}
                type="submit"
                disabled={isGenerating}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Building Concept Graph & Mini-Games...</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-5 w-5" />
                    <span>Generate Concept Arcade</span>
                    <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </motion.button>
            </form>
          </motion.div>

          {/* Right: Join Live Room */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08 }}
            className="lg:col-span-5 space-y-6"
          >
            <form
              onSubmit={handleJoinRoom}
              className="rounded-2xl border-2 border-emerald-500/40 bg-slate-900 p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300 border border-emerald-500/30">
                  <Radio className="h-3.5 w-3.5 animate-pulse" />
                  Student Live Sprint
                </div>
                <span className="text-xs font-medium text-slate-400">
                  Zero sign-up
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold text-white">
                  Join Live Room
                </h2>
                <p className="text-sm text-slate-300">
                  Enter the 4-digit room code displayed on your instructor&apos;s
                  screen (or try <code className="font-mono text-emerald-300">TEST</code>).
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="room-code"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  4-Digit Room Code
                </label>
                <input
                  id="room-code"
                  type="text"
                  inputMode="text"
                  maxLength={4}
                  value={roomCode}
                  onChange={(e) => {
                    setRoomCode(e.target.value.toUpperCase());
                    setRoomError(null);
                  }}
                  placeholder="4821"
                  className="w-full rounded-xl border-2 border-slate-700 bg-slate-950 px-4 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.45em] text-white placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              {roomError && (
                <p role="alert" className="text-sm font-medium text-rose-300">
                  {roomError}
                </p>
              )}

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
              >
                <span>Join Room</span>
                <ArrowRight className="h-5 w-5" />
              </motion.button>
            </form>

            {/* Quick Feature Highlights */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Why Students & Teachers Love It
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2 w-2 rounded-full bg-rose-400 shrink-0" />
                  <span>
                    <strong className="text-white">Blocker Detection:</strong>{" "}
                    Red nodes automatically pulse downstream dependencies so you
                    fix root gaps first.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2 w-2 rounded-full bg-amber-400 shrink-0" />
                  <span>
                    <strong className="text-white">60s Arcade Drills:</strong>{" "}
                    Concept Clash, Myth Buster, and Boss Fight with XP & streaks.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                  <span>
                    <strong className="text-white">Live Heatmap:</strong>{" "}
                    Instructors spot class bottlenecks in under 500ms.
                  </span>
                </li>
              </ul>
            </div>
          </motion.div>
        </section>

        {/* Try Instant Demo Section */}
        <section className="space-y-5 border-t border-slate-800/80 pt-10">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white">
                Try Instant Demo
              </h2>
              <p className="text-sm text-slate-300">
                Jump straight into a pre-built interactive concept graph with no
                API key or upload required.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {DEMO_CARDS.map(({ id, graph, badge, accent }) => (
              <Link
                key={id}
                href={`/studio/${id}`}
                className={`group rounded-2xl border bg-gradient-to-br ${accent} p-6 transition hover:-translate-y-0.5 hover:shadow-2xl`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-block rounded-full border border-white/15 bg-slate-950/70 px-3 py-0.5 text-xs font-semibold text-slate-100">
                        {badge}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                        <Trophy className="h-3 w-3" />
                        +{graph.nodes.length * 100} XP
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-white group-hover:text-indigo-200 transition">
                      {graph.title}
                    </h3>
                    <p className="text-sm text-slate-200">
                      {graph.nodes.length} interconnected concept nodes •{" "}
                      {graph.nodes.length * 3} arcade mini-games ready
                    </p>
                  </div>
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-950/80 text-white border border-white/15 group-hover:bg-indigo-500 transition">
                    <Gamepad2 className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-white">
                  <span>Open Studio</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
