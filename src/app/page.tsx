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
  Radio,
  Sparkles,
  Trophy,
  Upload,
  Video,
  Zap,
} from "lucide-react";
import { AmbientOrbs } from "@/components/ui/AmbientOrbs";
import { SAMPLE_LECTURES } from "@/lib/samples";
import type { LectureSourceType } from "@/lib/schemas";

type LandingMode = "generate" | "join" | "demos";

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
    accent: "border-orange-200/90 bg-orange-50/70 hover:border-orange-400",
  },
  {
    id: "sample-2",
    graph: SAMPLE_LECTURES["sample-2"],
    badge: "Web Systems",
    accent: "border-emerald-200/90 bg-emerald-50/70 hover:border-emerald-400",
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
  const [landingMode, setLandingMode] = useState<LandingMode>("generate");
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

      const raw = await res.text();
      let data: { id?: string; error?: string } = {};
      try {
        data = JSON.parse(raw) as { id?: string; error?: string };
      } catch {
        // Non-JSON response (e.g., gateway timeout or server HTML)
      }
      if (!res.ok || !data.id) {
        setGenerateError(
          data.error ??
            `Server returned HTTP ${res.status}. Please try again.`,
        );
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
    <div className="relative min-h-screen flex flex-col overflow-hidden text-[#111827]">
      <AmbientOrbs />

      {/* Minimal Top Bar */}
      <header className="relative z-10 flex h-14 items-center justify-between px-4 sm:px-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/80 bg-white/75 px-3 py-1 text-xs font-medium text-stone-600 backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-orange-500" />
          Concept Dependency Arcade
        </span>

        <Link
          href="/room/TEST?role=host"
          className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/80 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-gray-800 shadow-sm backdrop-blur-md transition hover:border-orange-300 hover:text-orange-600"
        >
          <Radio className="h-3.5 w-3.5 text-orange-500" />
          <span>Host Demo Room</span>
        </Link>
      </header>

      {/* Centered Editorial Hero + Single Sleek Glass Card */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="mb-7 text-center space-y-2.5"
        >
          <h1
            className="font-[family-name:var(--font-instrument-serif)] text-6xl sm:text-7xl text-[#111827] tracking-tight"
            style={{ letterSpacing: "-0.03em" }}
          >
            Lecturade
          </h1>
          <p className="mx-auto max-w-2xl text-sm sm:text-base font-light text-stone-600">
            Interactive concept dependency graphs &amp; live classroom arcades.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: "easeOut" }}
          className="w-full max-w-xl rounded-3xl border border-stone-200/80 bg-white/75 p-5 shadow-[0_12px_48px_-12px_rgba(17,24,39,0.08)] backdrop-blur-2xl sm:p-7 space-y-6"
        >
          {/* Top Pill-Segmented Navigation */}
          <div
            role="tablist"
            aria-label="Lecturade quick actions"
            className="grid grid-cols-3 gap-1 rounded-full bg-stone-100/90 p-1 border border-stone-200/60"
          >
            {[
              { id: "generate" as const, label: "Generate Studio" },
              { id: "join" as const, label: "Join Live Room" },
              { id: "demos" as const, label: "Instant Demos" },
            ].map(({ id, label }) => {
              const active = landingMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLandingMode(id)}
                  className={`relative rounded-full px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "text-[#111827]"
                      : "text-stone-500 hover:text-gray-800"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="landingModePill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-white shadow-sm border border-stone-200/70"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Mode Panels */}
          <AnimatePresence mode="wait">
            {landingMode === "generate" && (
              <motion.form
                key="mode-generate"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleGenerateSubmit}
                className="space-y-5"
              >
                {/* Nested Source Type Pills */}
                <div
                  role="tablist"
                  aria-label="Lecture input type"
                  className="grid grid-cols-3 gap-1.5 rounded-2xl bg-stone-100/70 p-1 border border-stone-200/60"
                >
                  {[
                    { id: "youtube" as const, label: "YouTube", icon: Video },
                    { id: "pdf" as const, label: "PDF", icon: Upload },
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
                        className={`relative flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition sm:text-sm ${
                          selected
                            ? "text-white"
                            : "text-stone-600 hover:text-gray-900"
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="sourceTabPill"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 30,
                            }}
                            className="absolute inset-0 rounded-xl bg-[#111827] shadow-sm"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                        <span className="relative z-10">{label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Source Inputs */}
                {activeTab === "youtube" && (
                  <div className="space-y-2">
                    <label
                      htmlFor="youtube-url"
                      className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
                    >
                      YouTube Lecture Link
                    </label>
                    <input
                      id="youtube-url"
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full rounded-xl border border-stone-200 bg-white/90 px-4 py-3 text-sm text-[#111827] placeholder:text-stone-400 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                    <p className="text-xs text-stone-500">
                      Requires captions/transcript enabled on the video.
                    </p>
                  </div>
                )}

                {activeTab === "pdf" && (
                  <div className="space-y-2">
                    <label
                      htmlFor="pdf-upload"
                      className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
                    >
                      Lecture Slides or Notes (.pdf)
                    </label>
                    <label
                      htmlFor="pdf-upload"
                      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300/90 bg-white/60 px-4 py-7 text-center transition hover:border-orange-400 hover:bg-orange-50/40"
                    >
                      <Upload className="h-6 w-6 text-orange-500" />
                      <span className="text-sm font-semibold text-[#111827]">
                        {pdfFileName || "Click to choose a PDF file"}
                      </span>
                      <span className="text-xs text-stone-500">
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
                  </div>
                )}

                {activeTab === "text" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="raw-notes"
                        className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
                      >
                        Lecture Notes or Transcript
                      </label>
                      <button
                        type="button"
                        onClick={() => setRawNotes(SAMPLE_NOTES_SNIPPET)}
                        className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 transition hover:bg-orange-100"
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
                      className="w-full rounded-xl border border-stone-200 bg-white/90 px-4 py-3 text-sm text-[#111827] placeholder:text-stone-400 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                    <div className="flex justify-between text-[11px] text-stone-500">
                      <span>Minimum 30 characters</span>
                      <span className="font-mono">
                        {rawNotes.length.toLocaleString()} / 25,000
                      </span>
                    </div>
                  </div>
                )}

                {generateError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <span>{generateError}</span>
                  </div>
                )}

                {isGenerating && (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 space-y-2">
                    {GENERATION_STEPS.map((label, idx) => {
                      const done = idx < genStepIdx;
                      const active = idx === genStepIdx;
                      return (
                        <div
                          key={label}
                          className={`flex items-center gap-2 text-xs font-semibold ${
                            done
                              ? "text-emerald-700"
                              : active
                                ? "text-orange-700"
                                : "text-stone-400"
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : active ? (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orange-500" />
                          ) : (
                            <span className="mx-0.5 h-2 w-2 shrink-0 rounded-full bg-stone-300" />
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
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Building Concept Arcade...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4" />
                      <span>Generate Concept Arcade</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </motion.button>
              </motion.form>
            )}

            {landingMode === "join" && (
              <motion.form
                key="mode-join"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleJoinRoom}
                className="space-y-5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-[#111827]">
                      Join a Live Classroom Sprint
                    </h2>
                    <p className="text-xs text-stone-500">
                      Enter the 4-character room code from your instructor&apos;s
                      screen (or try{" "}
                      <code className="font-mono font-semibold text-orange-600">
                        TEST
                      </code>
                      ).
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    No sign-up
                  </span>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="room-code"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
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
                    className="w-full rounded-2xl border border-stone-200 bg-white/90 px-4 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.45em] text-[#111827] placeholder:text-stone-300 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>

                {roomError && (
                  <p role="alert" className="text-xs font-semibold text-rose-600">
                    {roomError}
                  </p>
                )}

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-gray-800 sm:text-base"
                >
                  <span>Join Live Room</span>
                  <ArrowRight className="h-4 w-4" />
                </motion.button>
              </motion.form>
            )}

            {landingMode === "demos" && (
              <motion.div
                key="mode-demos"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Pre-Built Studios (Zero Setup)
                  </p>
                  <span className="text-xs text-stone-500">
                    18 challenges each
                  </span>
                </div>

                <div className="grid gap-3">
                  {DEMO_CARDS.map(({ id, graph, badge, accent }) => (
                    <Link
                      key={id}
                      href={`/studio/${id}`}
                      className={`group flex items-center justify-between gap-4 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-md ${accent}`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-white/90 border border-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                            {badge}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/80 border border-amber-200 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800">
                            <Trophy className="h-3 w-3" />+{graph.nodes.length * 100} XP
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#111827] group-hover:text-orange-600 transition">
                          {graph.title}
                        </h3>
                        <p className="text-xs text-stone-600">
                          {graph.nodes.length} interconnected concept nodes •{" "}
                          {graph.nodes.length * 3} mini-games
                        </p>
                      </div>

                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-stone-200 text-[#111827] shadow-sm transition group-hover:bg-[#F97316] group-hover:text-white group-hover:border-orange-500">
                        <Gamepad2 className="h-5 w-5" />
                      </div>
                    </Link>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Subtle 1-line Quick Switch Footer */}
        <p className="mt-6 text-center text-xs text-stone-500">
          Want to preview right now?{" "}
          <Link
            href="/studio/sample-1"
            className="font-semibold text-orange-600 hover:underline"
          >
            Launch Intro to Neural Networks
          </Link>{" "}
          or{" "}
          <Link
            href="/studio/sample-2"
            className="font-semibold text-orange-600 hover:underline"
          >
            HTTP &amp; REST APIs
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
