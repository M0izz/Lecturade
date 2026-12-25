"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Flame,
  Loader2,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { BossFight } from "@/components/games/BossFight";
import { ConceptClash } from "@/components/games/ConceptClash";
import { MythBuster } from "@/components/games/MythBuster";
import { ConceptGraph } from "@/components/graph/ConceptGraph";
import {
  calculateXpAndRank,
  getMasteryStorageKey,
  scoreToMastery,
  type GameCompletionResult,
} from "@/lib/mastery";
import { generateRoomCode, getAnonymousHostId } from "@/lib/room";
import { getSampleLecture } from "@/lib/samples";
import {
  LectureGraphSchema,
  MasteryStatusSchema,
  type ConceptNode,
  type LectureGraph,
  type MasteryStatus,
} from "@/lib/schemas";
import { isSfxMuted, setSfxMuted } from "@/lib/sound";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type GameType = "conceptClash" | "mythBuster" | "bossFight";

const GAME_OPTIONS: {
  key: GameType;
  title: string;
  subtitle: string;
  duration: string;
  icon: typeof Zap;
  accent: string;
}[] = [
  {
    key: "conceptClash",
    title: "Concept Clash",
    subtitle: "45-second speed-match pairing terms & definitions with streaks.",
    duration: "45s • 4 pairs",
    icon: Zap,
    accent: "border-indigo-500/50 bg-indigo-950/50 hover:border-indigo-400",
  },
  {
    key: "mythBuster",
    title: "Myth Buster",
    subtitle: "Spot the flawed segment and pick the accurate fix in 3 rounds.",
    duration: "< 60s • 3 myths",
    icon: ShieldAlert,
    accent: "border-amber-500/50 bg-amber-950/40 hover:border-amber-400",
  },
  {
    key: "bossFight",
    title: "Boss Fight",
    subtitle: "3-step applied scenario battle with Boss HP and 3 Player Hearts.",
    duration: "< 60s • 3 stages",
    icon: Swords,
    accent: "border-rose-500/50 bg-rose-950/40 hover:border-rose-400",
  },
];

function applyStoredMastery(
  lectureId: string,
  baseNodes: ConceptNode[],
): ConceptNode[] {
  if (typeof window === "undefined") return baseNodes;
  try {
    const raw = window.localStorage.getItem(getMasteryStorageKey(lectureId));
    if (!raw) return baseNodes;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return baseNodes.map((node) => {
      const check = MasteryStatusSchema.safeParse(parsed[node.id]);
      return check.success ? { ...node, masteryStatus: check.data } : node;
    });
  } catch {
    return baseNodes;
  }
}

function StudioContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const lectureId = params?.id ?? "";

  const [graph, setGraph] = useState<LectureGraph | null>(null);
  const [nodes, setNodes] = useState<ConceptNode[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activeGame, setActiveGame] = useState<GameType | null>(null);
  const [gameAttemptKey, setGameAttemptKey] = useState(0);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [sprintNotice, setSprintNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isSfxMuted());
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadLecture() {
      if (!lectureId) return;
      setIsLoading(true);
      setLoadError(null);

      const sample = getSampleLecture(lectureId);
      if (sample) {
        if (!cancelled) {
          setGraph(sample);
          setNodes(applyStoredMastery(lectureId, sample.nodes));
          setIsLoading(false);
        }
        return;
      }

      if (!isSupabaseConfigured()) {
        if (!cancelled) {
          setLoadError(
            "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local or try a sample lecture.",
          );
          setIsLoading(false);
        }
        return;
      }

      const { data, error } = await supabase
        .from("lectures")
        .select("id, title, graph_json")
        .eq("id", lectureId)
        .single();

      if (cancelled) return;

      if (error || !data) {
        setLoadError(
          error?.message ?? "Lecture not found. It may have been removed.",
        );
        setIsLoading(false);
        return;
      }

      const parsed = LectureGraphSchema.safeParse(data.graph_json);
      if (!parsed.success) {
        setLoadError("Stored lecture graph failed schema validation.");
        setIsLoading(false);
        return;
      }

      setGraph(parsed.data);
      setNodes(applyStoredMastery(lectureId, parsed.data.nodes));
      setIsLoading(false);
    }

    void loadLecture();
    return () => {
      cancelled = true;
    };
  }, [lectureId]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const stats = useMemo(() => {
    const total = nodes.length;
    const green = nodes.filter((n) => n.masteryStatus === "green").length;
    const yellow = nodes.filter((n) => n.masteryStatus === "yellow").length;
    const red = nodes.filter((n) => n.masteryStatus === "red").length;
    const { xp, maxXp, rank, masteryPercent } = calculateXpAndRank(nodes);
    return { total, green, yellow, red, percent: masteryPercent, xp, maxXp, rank };
  }, [nodes]);

  const recommendedNode = useMemo(() => {
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const redBlocker = nodes.find((n) => n.masteryStatus === "red");
    if (redBlocker) return redBlocker;

    const readyNode = nodes.find(
      (n) =>
        n.masteryStatus !== "green" &&
        n.prerequisiteIds.every((pid) => nodeById.get(pid)?.masteryStatus === "green"),
    );
    return readyNode ?? nodes.find((n) => n.masteryStatus !== "green") ?? null;
  }, [nodes]);

  const handleSelectNode = useCallback((concept: ConceptNode) => {
    setSelectedNodeId(concept.id);
    setActiveGame(null);
  }, []);

  function closeModal() {
    setSelectedNodeId(null);
    setActiveGame(null);
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
  }

  function handleResetProgress() {
    if (!graph) return;
    setNodes((prev) =>
      prev.map((node) => ({ ...node, masteryStatus: "unplayed" })),
    );
    if (typeof window !== "undefined" && lectureId) {
      try {
        window.localStorage.removeItem(getMasteryStorageKey(lectureId));
      } catch {
        // Ignore storage error
      }
    }
  }

  const handleGameComplete = useCallback(
    (nodeId: string, result: GameCompletionResult) => {
      const nextStatus: MasteryStatus = scoreToMastery(result.scorePercent);
      setNodes((prev) => {
        const updated = prev.map((node) =>
          node.id === nodeId ? { ...node, masteryStatus: nextStatus } : node,
        );
        if (typeof window !== "undefined" && lectureId) {
          try {
            const masteryMap: Record<string, MasteryStatus> = {};
            for (const n of updated) {
              masteryMap[n.id] = n.masteryStatus;
            }
            window.localStorage.setItem(
              getMasteryStorageKey(lectureId),
              JSON.stringify(masteryMap),
            );
          } catch {
            // Ignore localStorage quota/privacy errors
          }
        }
        return updated;
      });
    },
    [lectureId],
  );

  async function handleHostLiveSprint() {
    if (!graph) return;

    if (!isSupabaseConfigured()) {
      setSprintNotice(
        "Supabase .env.local keys are not set yet — opening local TEST Live Sprint room, or configure Supabase for custom room codes.",
      );
      router.push("/room/TEST?role=host");
      return;
    }

    setIsCreatingRoom(true);
    setSprintNotice(null);

    try {
      let targetLectureId = lectureId;

      if (getSampleLecture(lectureId)) {
        const { data: insertedLecture, error: lectureErr } = await supabase
          .from("lectures")
          .insert({
            title: graph.title,
            graph_json: graph,
          })
          .select("id")
          .single();

        if (lectureErr || !insertedLecture?.id) {
          setSprintNotice(
            `Could not prepare lecture for room: ${lectureErr?.message ?? "Unknown error"}`,
          );
          return;
        }
        targetLectureId = insertedLecture.id;
      }

      const hostId = await getAnonymousHostId();
      let createdCode: string | null = null;

      for (let attempt = 0; attempt < 4; attempt += 1) {
        const candidate = generateRoomCode();
        const { error: roomErr } = await supabase.from("rooms").insert({
          code: candidate,
          lecture_id: targetLectureId,
          host_id: hostId,
          status: "active",
        });

        if (!roomErr) {
          createdCode = candidate;
          break;
        }
      }

      if (!createdCode) {
        setSprintNotice(
          "Could not allocate a unique 4-digit room code. Please try again.",
        );
        return;
      }

      router.push(`/room/${createdCode}?role=host`);
    } catch {
      setSprintNotice("Unexpected error while starting Live Sprint room.");
    } finally {
      setIsCreatingRoom(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-100">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        <p className="text-sm font-medium text-slate-300">
          Loading Concept Dependency Graph...
        </p>
      </div>
    );
  }

  if (loadError || !graph) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-slate-950 px-4 text-center text-slate-100">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-950/60 text-rose-400">
          <AlertCircle className="h-7 w-7" />
        </div>
        <div className="max-w-md space-y-2">
          <h1 className="text-2xl font-bold text-white">
            Unable to Load Studio
          </h1>
          <p className="text-sm text-slate-300">
            {loadError ?? "Lecture data is unavailable."}
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-400"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-50">
      {/* Studio Top Bar */}
      <header className="border-b border-slate-800 bg-slate-950/95 px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3 sm:items-center">
            <Link
              href="/"
              className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-slate-500 hover:text-white sm:mt-0"
              aria-label="Back to home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300 border border-indigo-500/30">
                  {graph.sourceType}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300 border border-amber-500/30">
                  <Trophy className="h-3 w-3" />
                  {stats.rank} • {stats.xp} XP
                </span>
                <h1 className="truncate text-lg font-extrabold text-white sm:text-xl">
                  {graph.title}
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                Tap any concept node to launch a 60-second mastery challenge.
              </p>
            </div>
          </div>

          {/* Mastery Progress + Controls */}
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            <div className="min-w-[220px] flex-1 sm:flex-initial rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2">
              <div className="flex items-center justify-between gap-4 text-xs font-semibold">
                <span className="text-slate-300">Mastery Progress</span>
                <span className="font-mono text-emerald-300">
                  {stats.green}/{stats.total} ({stats.percent}%)
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                  style={{ width: `${stats.percent}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-400">
                <span className="text-emerald-300">Green: {stats.green}</span>
                <span className="text-amber-300">Yellow: {stats.yellow}</span>
                <span className="text-rose-300">Red: {stats.red}</span>
              </div>
            </div>

            {recommendedNode && (
              <button
                type="button"
                onClick={() => handleSelectNode(recommendedNode)}
                className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-500/20 px-3.5 py-3 text-xs font-bold text-indigo-100 transition hover:bg-indigo-500/30"
              >
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
                <span className="truncate">Next: {recommendedNode.title}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? "Unmute arcade sound" : "Mute arcade sound"}
              aria-label={muted ? "Unmute arcade sound" : "Mute arcade sound"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-slate-500 hover:text-white"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-indigo-300" />
              )}
            </button>

            {stats.xp > 0 && (
              <button
                type="button"
                onClick={handleResetProgress}
                title="Reset mastery progress"
                aria-label="Reset mastery progress"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-rose-500/60 hover:text-rose-300"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              disabled={isCreatingRoom}
              onClick={handleHostLiveSprint}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCreatingRoom ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating Room...</span>
                </>
              ) : (
                <>
                  <Radio className="h-4 w-4" />
                  <span>Host Live Sprint</span>
                </>
              )}
            </button>
          </div>
        </div>

        {sprintNotice && (
          <div className="mx-auto mt-3 flex max-w-7xl items-center justify-between rounded-xl border border-indigo-500/40 bg-indigo-950/60 px-4 py-2 text-xs font-medium text-indigo-100">
            <span>{sprintNotice}</span>
            <button
              type="button"
              onClick={() => setSprintNotice(null)}
              className="text-indigo-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}
      </header>

      {/* Main Graph Canvas */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-3 sm:p-6">
        <div className="h-[calc(100vh-190px)] min-h-[440px] sm:h-[calc(100vh-145px)] sm:min-h-[560px] w-full">
          <ConceptGraph
            concepts={nodes}
            edges={graph.edges}
            onSelectNode={handleSelectNode}
          />
        </div>
      </main>

      {/* Node Mini-Game Selector Modal */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={closeModal}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-concept-title"
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Concept Challenge</span>
                  </div>
                  <h2
                    id="modal-concept-title"
                    className="text-2xl font-extrabold text-white"
                  >
                    {selectedNode.title}
                  </h2>
                  <p className="text-sm text-slate-300">
                    {selectedNode.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close modal"
                  className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 transition hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!activeGame ? (
                <div className="mt-6 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Choose a Mini-Game
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {GAME_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      return (
                        <motion.button
                          key={option.key}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.98 }}
                          type="button"
                          onClick={() => setActiveGame(option.key)}
                          className={`flex flex-col items-start justify-between rounded-2xl border p-4 text-left transition ${option.accent}`}
                        >
                          <div className="space-y-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/80 text-white border border-white/10">
                              <Icon className="h-5 w-5" />
                            </div>
                            <h3 className="text-base font-bold text-white">
                              {option.title}
                            </h3>
                            <p className="text-xs leading-relaxed text-slate-300">
                              {option.subtitle}
                            </p>
                          </div>
                          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-slate-200">
                            <Flame className="h-3.5 w-3.5" />
                            {option.duration}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setActiveGame(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>All Mini-Games</span>
                    </button>
                  </div>

                  {activeGame === "conceptClash" && (
                    <ConceptClash
                      key={`cc-${selectedNode.id}-${gameAttemptKey}`}
                      items={selectedNode.games.conceptClash}
                      conceptTitle={selectedNode.title}
                      conceptSummary={selectedNode.summary}
                      onComplete={(res) =>
                        handleGameComplete(selectedNode.id, res)
                      }
                      onDoneClick={closeModal}
                      onReplay={() => setGameAttemptKey((k) => k + 1)}
                    />
                  )}

                  {activeGame === "mythBuster" && (
                    <MythBuster
                      key={`mb-${selectedNode.id}-${gameAttemptKey}`}
                      items={selectedNode.games.mythBuster}
                      conceptTitle={selectedNode.title}
                      conceptSummary={selectedNode.summary}
                      onComplete={(res) =>
                        handleGameComplete(selectedNode.id, res)
                      }
                      onDoneClick={closeModal}
                      onReplay={() => setGameAttemptKey((k) => k + 1)}
                    />
                  )}

                  {activeGame === "bossFight" && (
                    <BossFight
                      key={`bf-${selectedNode.id}-${gameAttemptKey}`}
                      items={selectedNode.games.bossFight}
                      conceptTitle={selectedNode.title}
                      conceptSummary={selectedNode.summary}
                      onComplete={(res) =>
                        handleGameComplete(selectedNode.id, res)
                      }
                      onDoneClick={closeModal}
                      onReplay={() => setGameAttemptKey((k) => k + 1)}
                    />
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-100">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          <p className="text-sm font-medium text-slate-300">
            Loading Concept Dependency Graph...
          </p>
        </div>
      }
    >
      <StudioContent />
    </Suspense>
  );
}
