"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Play,
  Radio,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ConceptGraph } from "@/components/graph/ConceptGraph";
import {
  StudioSidePanel,
  type GameType,
} from "@/components/studio/StudioSidePanel";
import { AmbientOrbs } from "@/components/ui/AmbientOrbs";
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
    const { xp, maxXp, rank, masteryPercent } = calculateXpAndRank(nodes);
    return { total, green, percent: masteryPercent, xp, maxXp, rank };
  }, [nodes]);

  const recommendedNode = useMemo(() => {
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const redBlocker = nodes.find((n) => n.masteryStatus === "red");
    if (redBlocker) return redBlocker;

    const readyNode = nodes.find(
      (n) =>
        n.masteryStatus !== "green" &&
        n.prerequisiteIds.every(
          (pid) => nodeById.get(pid)?.masteryStatus === "green",
        ),
    );
    return readyNode ?? nodes.find((n) => n.masteryStatus !== "green") ?? null;
  }, [nodes]);

  const handleSelectNode = useCallback(
    (concept: ConceptNode) => {
      if (selectedNodeId === concept.id && !activeGame) {
        setSelectedNodeId(null);
      } else {
        setSelectedNodeId(concept.id);
        setActiveGame(null);
      }
    },
    [selectedNodeId, activeGame],
  );

  function closePanel() {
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
        "Supabase keys missing — opening local TEST Live Sprint room.",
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
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-3 text-[#111827]">
        <AmbientOrbs />
        <div className="relative z-10 flex flex-col items-center gap-2">
          <p className="font-[family-name:var(--font-instrument-serif)] text-4xl text-stone-400 animate-pulse">
            Lecturade
          </p>
          <p className="text-xs font-medium text-stone-500">
            Loading Concept Dependency Graph...
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !graph) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-5 px-4 text-center text-[#111827]">
        <AmbientOrbs />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-500">
            <AlertCircle className="h-7 w-7" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h1 className="text-2xl font-bold text-[#111827]">
              Unable to Load Studio
            </h1>
            <p className="text-sm text-stone-600">
              {loadError ?? "Lecture data is unavailable."}
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[#F97316] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen flex-col overflow-hidden text-[#111827]">
      <AmbientOrbs />

      {/* Compact h-14 Glass Studio Bar */}
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-stone-200/80 bg-white/80 px-4 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 transition hover:border-stone-300 hover:text-[#111827]"
            aria-label="Back to home"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <Link
            href="/"
            className="hidden sm:inline-block font-[family-name:var(--font-instrument-serif)] text-2xl tracking-tight text-[#111827]"
          >
            Lecturade
          </Link>
          <span className="hidden sm:inline-block text-stone-300">/</span>

          <div className="flex items-center gap-2 min-w-0">
            <h1 className="truncate text-sm font-bold text-[#111827] sm:text-base">
              {graph.title}
            </h1>
            <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-orange-700">
              <Trophy className="h-3 w-3" />
              {stats.rank} • {stats.xp} XP
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-stone-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {stats.green}/{stats.total} ({stats.percent}%)
          </span>

          {recommendedNode && (
            <button
              type="button"
              onClick={() => handleSelectNode(recommendedNode)}
              className="hidden lg:inline-flex max-w-[200px] items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700 transition hover:bg-orange-100"
            >
              <Play className="h-3 w-3 shrink-0 fill-current" />
              <span className="truncate">Next: {recommendedNode.title}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? "Unmute arcade sound" : "Mute arcade sound"}
            aria-label={muted ? "Unmute arcade sound" : "Mute arcade sound"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 transition hover:text-[#111827]"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-stone-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-orange-500" />
            )}
          </button>

          {stats.xp > 0 && (
            <button
              type="button"
              onClick={handleResetProgress}
              title="Reset mastery progress"
              aria-label="Reset mastery progress"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 transition hover:border-rose-300 hover:text-rose-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={isCreatingRoom}
            onClick={handleHostLiveSprint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-orange-500/20 transition hover:bg-orange-600 disabled:opacity-60 sm:text-sm"
          >
            {isCreatingRoom ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Starting...</span>
              </>
            ) : (
              <>
                <Radio className="h-3.5 w-3.5" />
                <span>Host Live Sprint</span>
              </>
            )}
          </button>
        </div>
      </header>

      {sprintNotice && (
        <div className="relative z-10 mx-4 mt-2 flex items-center justify-between rounded-xl border border-orange-200 bg-orange-50 px-4 py-2 text-xs font-medium text-orange-900 sm:mx-6">
          <span>{sprintNotice}</span>
          <button
            type="button"
            onClick={() => setSprintNotice(null)}
            className="font-bold text-orange-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Split-Pane Main Workspace */}
      <main className="relative z-10 flex flex-1 gap-4 overflow-hidden p-3 sm:p-4">
        {/* Left: Concept Graph (flex-[3]) */}
        <div className="relative flex-[3] h-full min-w-0">
          <ConceptGraph
            concepts={nodes}
            edges={graph.edges}
            selectedNodeId={selectedNodeId}
            onSelectNode={handleSelectNode}
          />

          {/* Mobile quick-jump pill when no node is selected */}
          {recommendedNode && !selectedNode && (
            <button
              type="button"
              onClick={() => handleSelectNode(recommendedNode)}
              className="lg:hidden absolute top-3 left-1/2 -translate-x-1/2 z-10 inline-flex max-w-[calc(100%-24px)] items-center gap-1.5 rounded-full border border-orange-200 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-orange-700 shadow-sm backdrop-blur-md"
            >
              <Play className="h-3 w-3 shrink-0 fill-current" />
              <span className="truncate">Next: {recommendedNode.title}</span>
            </button>
          )}
        </div>

        {/* Right: Persistent Desktop SidePanel (flex-[2]) */}
        <aside className="hidden lg:block flex-[2] h-full min-w-[350px] max-w-[460px]">
          <StudioSidePanel
            nodes={nodes}
            selectedNode={selectedNode}
            activeGame={activeGame}
            gameAttemptKey={gameAttemptKey}
            recommendedNode={recommendedNode}
            onSelectNode={handleSelectNode}
            onDeselectNode={closePanel}
            onSelectGame={setActiveGame}
            onGameComplete={handleGameComplete}
            onReplay={() => setGameAttemptKey((k) => k + 1)}
          />
        </aside>
      </main>

      {/* Mobile Bottom Drawer (only on < lg screens when a node is selected) */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closePanel();
              }
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/35 backdrop-blur-xs lg:hidden"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-concept-title"
              className="h-[85vh] w-full overflow-hidden rounded-t-3xl shadow-2xl"
            >
              <StudioSidePanel
                nodes={nodes}
                selectedNode={selectedNode}
                activeGame={activeGame}
                gameAttemptKey={gameAttemptKey}
                recommendedNode={recommendedNode}
                onSelectNode={handleSelectNode}
                onDeselectNode={closePanel}
                onSelectGame={setActiveGame}
                onGameComplete={handleGameComplete}
                onReplay={() => setGameAttemptKey((k) => k + 1)}
              />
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
        <div className="relative flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF8F5] text-[#111827]">
          <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
          <p className="text-xs font-medium text-stone-500">
            Loading Concept Dependency Graph...
          </p>
        </div>
      }
    >
      <StudioContent />
    </Suspense>
  );
}
