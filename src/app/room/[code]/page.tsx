"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Crown,
  Flame,
  LayoutGrid,
  Loader2,
  Network,
  Play,
  Radio,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { BossFight } from "@/components/games/BossFight";
import { ConceptClash } from "@/components/games/ConceptClash";
import { MythBuster } from "@/components/games/MythBuster";
import { ConceptGraph } from "@/components/graph/ConceptGraph";
import {
  LiveHeatmap,
  type StudentProgressRecord,
} from "@/components/room/LiveHeatmap";
import {
  calculateXpAndRank,
  MASTERY_META,
  scoreToMastery,
  type GameCompletionResult,
} from "@/lib/mastery";
import { getOrCreateTabClientId } from "@/lib/room";
import { SAMPLE_LECTURES } from "@/lib/samples";
import {
  LectureGraphSchema,
  RoomScoreBroadcastSchema,
  type ConceptNode,
  type LectureGraph,
  type MasteryStatus,
  type ReviewScript,
  type RoomScoreBroadcast,
} from "@/lib/schemas";
import { isSfxMuted, setSfxMuted } from "@/lib/sound";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type GameType = "conceptClash" | "mythBuster" | "bossFight";

interface PresenceParticipant {
  clientId: string;
  role: "host" | "student";
  name: string;
}

type LocalChannelEvent =
  | { type: "presence_announce"; participant: PresenceParticipant }
  | { type: "presence_ping"; targetRole?: "host" | "student" }
  | { type: "presence_leave"; clientId: string }
  | { type: "sync_request" }
  | { type: "score_update"; payload: RoomScoreBroadcast };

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
    subtitle: "45s speed-match pairing terms & definitions.",
    duration: "45s",
    icon: Zap,
    accent: "border-indigo-500/50 bg-indigo-950/50 hover:border-indigo-400",
  },
  {
    key: "mythBuster",
    title: "Myth Buster",
    subtitle: "Spot the flaw & pick the accurate fix across 3 rounds.",
    duration: "< 60s",
    icon: ShieldAlert,
    accent: "border-amber-500/50 bg-amber-950/40 hover:border-amber-400",
  },
  {
    key: "bossFight",
    title: "Boss Fight",
    subtitle: "3-stage rapid-fire scenario battle vs Boss HP.",
    duration: "< 60s",
    icon: Swords,
    accent: "border-rose-500/50 bg-rose-950/40 hover:border-rose-400",
  },
];

function getHostProgressKey(roomCode: string): string {
  return `lecturade:host-progress:${roomCode}`;
}

function getStudentRoomKey(roomCode: string): string {
  return `lecturade:student-room:${roomCode}`;
}

function buildFallbackReviewScript(node: ConceptNode): ReviewScript {
  const firstMyth = node.games.mythBuster[0];
  return {
    hook: `Quick pause — a big chunk of the room hit a snag on ${node.title}, especially around "${firstMyth?.flawedSegment ?? "the core rule"}". Let's clear that up in 5 minutes before moving on.`,
    analogy: `${node.summary} Think of it as the gatekeeper step: if this rule misfires, every downstream step inherits the error.`,
    boardSteps: [
      `Write "${node.title}" at the top and contrast the common myth vs. the true rule side-by-side.`,
      `Walk through one concrete input/output example on the board, circling where the trap happens.`,
      `Show how ${node.title} connects directly into the next concept on our dependency map.`,
    ],
    coldCallQuestion:
      node.games.bossFight[0]?.question ??
      `In one sentence, what breaks if you get ${node.title} wrong?`,
    answerKey:
      firstMyth?.explanation ??
      node.summary,
  };
}

function RoomContent() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();

  const roomCode = (params?.code ?? "").trim().toUpperCase();
  const role: "host" | "student" =
    searchParams.get("role") === "host" ? "host" : "student";

  const [clientId] = useState<string>(() => getOrCreateTabClientId());
  const [graph, setGraph] = useState<LectureGraph | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [transportMode, setTransportMode] = useState<"supabase" | "local">(
    "local",
  );
  const [connectedStudents, setConnectedStudents] = useState<
    PresenceParticipant[]
  >([]);
  const [studentProgress, setStudentProgress] = useState<
    Record<string, StudentProgressRecord>
  >({});

  // Host UI state
  const [copiedLink, setCopiedLink] = useState(false);
  const [reviewScript, setReviewScript] = useState<{
    conceptTitle: string;
    script: ReviewScript;
  } | null>(null);
  const [isGeneratingReview, setIsGeneratingReview] = useState(false);
  const [copiedReview, setCopiedReview] = useState(false);

  // Student UI state
  const [nicknameInput, setNicknameInput] = useState("");
  const [joinedName, setJoinedName] = useState<string | null>(null);
  const [studentNodes, setStudentNodes] = useState<ConceptNode[]>([]);
  const [studentViewMode, setStudentViewMode] = useState<"cards" | "graph">(
    "cards",
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [activeGame, setActiveGame] = useState<GameType | null>(null);
  const [gameAttemptKey, setGameAttemptKey] = useState(0);
  const [broadcastNotice, setBroadcastNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const supabaseChannelRef = useRef<RealtimeChannel | null>(null);
  const localChannelRef = useRef<BroadcastChannel | null>(null);
  const studentScoresRef = useRef<
    Record<string, { score: number; status: MasteryStatus }>
  >({});

  useEffect(() => {
    setMuted(isSfxMuted());
  }, []);

  // Restore Host cached progress on refresh
  useEffect(() => {
    if (role !== "host" || !roomCode || typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(getHostProgressKey(roomCode));
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, StudentProgressRecord>;
      if (parsed && typeof parsed === "object") {
        setStudentProgress(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, [role, roomCode]);

  // Persist Host progress across refreshes
  useEffect(() => {
    if (role !== "host" || !roomCode || typeof window === "undefined") return;
    if (Object.keys(studentProgress).length === 0) return;
    try {
      window.sessionStorage.setItem(
        getHostProgressKey(roomCode),
        JSON.stringify(studentProgress),
      );
    } catch {
      // Ignore storage errors
    }
  }, [role, roomCode, studentProgress]);

  // 1. Load room & lecture graph
  useEffect(() => {
    let cancelled = false;

    async function loadRoomLecture() {
      if (!roomCode) return;
      setIsLoading(true);
      setLoadError(null);

      let loadedGraph: LectureGraph | null = null;
      const useSupabase = isSupabaseConfigured();

      if (!useSupabase) {
        if (roomCode === "TEST") {
          loadedGraph = SAMPLE_LECTURES["sample-1"];
          if (!cancelled) setTransportMode("local");
        } else {
          if (!cancelled) {
            setLoadError(
              "Supabase is not configured in .env.local. Use /room/TEST for instant local multiplayer testing or add your Supabase keys.",
            );
            setIsLoading(false);
          }
          return;
        }
      } else {
        if (!cancelled) setTransportMode("supabase");

        const { data: roomRow, error: roomErr } = await supabase
          .from("rooms")
          .select("code, lecture_id, status")
          .eq("code", roomCode)
          .maybeSingle();

        if (cancelled) return;

        if (roomErr || !roomRow) {
          if (roomCode === "TEST") {
            loadedGraph = SAMPLE_LECTURES["sample-1"];
          } else {
            setLoadError(
              roomErr?.message ??
                `Room "${roomCode}" was not found. Check the 4-digit code and try again.`,
            );
            setIsLoading(false);
            return;
          }
        } else {
          const { data: lectureRow, error: lectureErr } = await supabase
            .from("lectures")
            .select("id, title, graph_json")
            .eq("id", roomRow.lecture_id)
            .single();

          if (cancelled) return;

          if (lectureErr || !lectureRow) {
            setLoadError(
              lectureErr?.message ??
                "Lecture associated with this room was not found.",
            );
            setIsLoading(false);
            return;
          }

          const parsed = LectureGraphSchema.safeParse(lectureRow.graph_json);
          if (!parsed.success) {
            setLoadError("Stored lecture graph failed schema validation.");
            setIsLoading(false);
            return;
          }
          loadedGraph = parsed.data;
        }
      }

      if (cancelled || !loadedGraph) return;

      // Hydrate student nickname & scores if this student tab refreshed
      if (role === "student" && typeof window !== "undefined") {
        try {
          const raw = window.sessionStorage.getItem(getStudentRoomKey(roomCode));
          if (raw) {
            const saved = JSON.parse(raw) as {
              joinedName?: string;
              scores?: Record<string, { score: number; status: MasteryStatus }>;
            };
            if (saved.joinedName) {
              setJoinedName(saved.joinedName);
            }
            if (saved.scores) {
              studentScoresRef.current = saved.scores;
              setStudentNodes(
                loadedGraph.nodes.map((node) =>
                  saved.scores?.[node.id]
                    ? { ...node, masteryStatus: saved.scores[node.id].status }
                    : node,
                ),
              );
              setGraph(loadedGraph);
              setIsLoading(false);
              return;
            }
          }
        } catch {
          // Ignore storage errors
        }
      }

      setGraph(loadedGraph);
      setStudentNodes(loadedGraph.nodes);
      setIsLoading(false);
    }

    void loadRoomLecture();
    return () => {
      cancelled = true;
    };
  }, [roomCode, role]);

  const applyScoreBroadcast = useCallback((payload: RoomScoreBroadcast) => {
    setStudentProgress((prev) => {
      const existing = prev[payload.studentId] ?? {
        studentId: payload.studentId,
        studentName: payload.studentName,
        nodes: {},
      };
      return {
        ...prev,
        [payload.studentId]: {
          studentId: payload.studentId,
          studentName: payload.studentName,
          nodes: {
            ...existing.nodes,
            [payload.nodeId]: {
              score: payload.score,
              status: payload.status,
            },
          },
        },
      };
    });
  }, []);

  const broadcastAllStudentScores = useCallback(
    async (
      mode: "supabase" | "local",
      name: string,
      sbChannel: RealtimeChannel | null,
      bcChannel: BroadcastChannel | null,
    ) => {
      const entries = Object.entries(studentScoresRef.current);
      for (const [nodeId, info] of entries) {
        const payload = RoomScoreBroadcastSchema.parse({
          studentId: clientId,
          studentName: name,
          nodeId,
          score: info.score,
          status: info.status,
          timestamp: Date.now(),
        });
        if (mode === "supabase" && sbChannel) {
          await sbChannel.send({
            type: "broadcast",
            event: "score_update",
            payload,
          });
        } else if (bcChannel) {
          bcChannel.postMessage({
            type: "score_update",
            payload,
          } satisfies LocalChannelEvent);
        }
      }
    },
    [clientId],
  );

  // 2. Connect to Realtime Presence & Broadcast (with Host Refresh Sync)
  useEffect(() => {
    if (!graph || !roomCode) return;
    if (role === "student" && !joinedName) return;

    const myParticipant: PresenceParticipant = {
      clientId,
      role,
      name: role === "host" ? "Instructor" : (joinedName ?? "Student"),
    };

    if (transportMode === "supabase" && isSupabaseConfigured()) {
      const channel = supabase.channel(`room:${roomCode}`, {
        config: {
          presence: { key: clientId },
          broadcast: { self: false },
        },
      });

      channel
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<PresenceParticipant>();
          const students: PresenceParticipant[] = [];
          for (const entries of Object.values(state)) {
            for (const item of entries) {
              if (item.role === "student") {
                students.push(item);
              }
            }
          }
          setConnectedStudents(students);
        })
        .on("broadcast", { event: "score_update" }, ({ payload }) => {
          const parsed = RoomScoreBroadcastSchema.safeParse(payload);
          if (parsed.success) {
            applyScoreBroadcast(parsed.data);
          }
        })
        .on("broadcast", { event: "sync_request" }, () => {
          if (role === "student" && joinedName) {
            void broadcastAllStudentScores(
              "supabase",
              joinedName,
              channel,
              null,
            );
          }
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            await channel.track(myParticipant);
            if (role === "host") {
              await channel.send({
                type: "broadcast",
                event: "sync_request",
                payload: { timestamp: Date.now() },
              });
            } else if (role === "student" && joinedName) {
              await broadcastAllStudentScores(
                "supabase",
                joinedName,
                channel,
                null,
              );
            }
          }
        });

      supabaseChannelRef.current = channel;

      return () => {
        supabaseChannelRef.current = null;
        void supabase.removeChannel(channel);
      };
    }

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const bc = new BroadcastChannel(`lecturade:room:${roomCode}`);
      localChannelRef.current = bc;

      bc.onmessage = (event: MessageEvent<LocalChannelEvent>) => {
        const msg = event.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "presence_announce") {
          if (msg.participant.role === "student") {
            setConnectedStudents((prev) => {
              const filtered = prev.filter(
                (p) => p.clientId !== msg.participant.clientId,
              );
              return [...filtered, msg.participant];
            });
          }
        } else if (msg.type === "presence_ping") {
          if (role === "student") {
            bc.postMessage({
              type: "presence_announce",
              participant: myParticipant,
            } satisfies LocalChannelEvent);
          }
        } else if (msg.type === "presence_leave") {
          setConnectedStudents((prev) =>
            prev.filter((p) => p.clientId !== msg.clientId),
          );
        } else if (msg.type === "sync_request") {
          if (role === "student" && joinedName) {
            void broadcastAllStudentScores("local", joinedName, null, bc);
          }
        } else if (msg.type === "score_update") {
          const parsed = RoomScoreBroadcastSchema.safeParse(msg.payload);
          if (parsed.success) {
            applyScoreBroadcast(parsed.data);
          }
        }
      };

      bc.postMessage({
        type: "presence_announce",
        participant: myParticipant,
      } satisfies LocalChannelEvent);

      if (role === "host") {
        bc.postMessage({
          type: "presence_ping",
          targetRole: "student",
        } satisfies LocalChannelEvent);
        bc.postMessage({
          type: "sync_request",
        } satisfies LocalChannelEvent);
      } else if (role === "student" && joinedName) {
        void broadcastAllStudentScores("local", joinedName, null, bc);
      }

      return () => {
        bc.postMessage({
          type: "presence_leave",
          clientId,
        } satisfies LocalChannelEvent);
        bc.close();
        localChannelRef.current = null;
      };
    }
  }, [
    graph,
    roomCode,
    role,
    joinedName,
    clientId,
    transportMode,
    applyScoreBroadcast,
    broadcastAllStudentScores,
  ]);

  const sendScoreBroadcast = useCallback(
    async (nodeId: string, result: GameCompletionResult) => {
      if (!joinedName) return;
      const status: MasteryStatus = scoreToMastery(result.scorePercent);
      const payload: RoomScoreBroadcast = RoomScoreBroadcastSchema.parse({
        studentId: clientId,
        studentName: joinedName,
        nodeId,
        score: result.scorePercent,
        status,
        timestamp: Date.now(),
      });

      studentScoresRef.current = {
        ...studentScoresRef.current,
        [nodeId]: { score: result.scorePercent, status },
      };

      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem(
            getStudentRoomKey(roomCode),
            JSON.stringify({
              joinedName,
              scores: studentScoresRef.current,
            }),
          );
        } catch {
          // Ignore storage error
        }
      }

      setStudentNodes((prev) =>
        prev.map((n) => (n.id === nodeId ? { ...n, masteryStatus: status } : n)),
      );

      if (transportMode === "supabase" && supabaseChannelRef.current) {
        await supabaseChannelRef.current.send({
          type: "broadcast",
          event: "score_update",
          payload,
        });
      } else if (localChannelRef.current) {
        localChannelRef.current.postMessage({
          type: "score_update",
          payload,
        } satisfies LocalChannelEvent);
      }

      setBroadcastNotice(
        `Sent ${result.scorePercent}% (${MASTERY_META[status].label}) to Host!`,
      );
    },
    [joinedName, clientId, roomCode, transportMode],
  );

  const leaderboard = useMemo(() => {
    const merged = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        greenCount: number;
        totalScore: number;
        playedCount: number;
      }
    >();

    for (const student of connectedStudents) {
      merged.set(student.clientId, {
        studentId: student.clientId,
        studentName: student.name,
        greenCount: 0,
        totalScore: 0,
        playedCount: 0,
      });
    }

    for (const record of Object.values(studentProgress)) {
      const nodeEntries = Object.values(record.nodes);
      const greenCount = nodeEntries.filter((n) => n.status === "green").length;
      const totalScore = nodeEntries.reduce((sum, n) => sum + n.score, 0);
      merged.set(record.studentId, {
        studentId: record.studentId,
        studentName: record.studentName,
        greenCount,
        totalScore,
        playedCount: nodeEntries.length,
      });
    }

    return Array.from(merged.values()).sort((a, b) => {
      if (b.greenCount !== a.greenCount) return b.greenCount - a.greenCount;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.studentName.localeCompare(b.studentName);
    });
  }, [connectedStudents, studentProgress]);

  const classBottleneck = useMemo(() => {
    if (!graph) return null;
    let worstNode: ConceptNode | null = null;
    let worstRed = 0;
    let worstYellow = 0;
    for (const node of graph.nodes) {
      let redCount = 0;
      let yellowCount = 0;
      for (const rec of Object.values(studentProgress)) {
        const st = rec.nodes[node.id]?.status;
        if (st === "red") redCount += 1;
        else if (st === "yellow") yellowCount += 1;
      }
      if (redCount > worstRed) {
        worstRed = redCount;
        worstYellow = yellowCount;
        worstNode = node;
      }
    }
    return worstNode
      ? {
          node: worstNode,
          redCount: worstRed,
          yellowCount: worstYellow,
        }
      : null;
  }, [graph, studentProgress]);

  const selectedNode = useMemo(
    () => studentNodes.find((n) => n.id === selectedNodeId) ?? null,
    [studentNodes, selectedNodeId],
  );

  const studentStats = useMemo(
    () => calculateXpAndRank(studentNodes),
    [studentNodes],
  );

  const handleSelectStudentNode = useCallback((concept: ConceptNode) => {
    setSelectedNodeId(concept.id);
    setActiveGame(null);
  }, []);

  async function handleGenerateTeacherReview() {
    if (!graph || !classBottleneck) return;
    setIsGeneratingReview(true);

    const { node, redCount, yellowCount } = classBottleneck;
    const totalStudents = Math.max(
      connectedStudents.length,
      Object.keys(studentProgress).length,
    );

    try {
      const res = await fetch("/api/review-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lectureTitle: graph.title,
          conceptTitle: node.title,
          conceptSummary: node.summary,
          mythExamples: node.games.mythBuster.map((m) => m.statement),
          redCount,
          yellowCount,
          totalStudents,
        }),
      });

      const data = (await res.json()) as { script?: ReviewScript };
      if (res.ok && data.script) {
        setReviewScript({ conceptTitle: node.title, script: data.script });
      } else {
        setReviewScript({
          conceptTitle: node.title,
          script: buildFallbackReviewScript(node),
        });
      }
    } catch {
      setReviewScript({
        conceptTitle: node.title,
        script: buildFallbackReviewScript(node),
      });
    } finally {
      setIsGeneratingReview(false);
    }
  }

  function handleCopyReviewScript() {
    if (!reviewScript || typeof window === "undefined") return;
    const { conceptTitle, script } = reviewScript;
    const formatted = [
      `5-Minute Board Review: ${conceptTitle}`,
      `0:00-0:45 Hook: ${script.hook}`,
      `0:45-1:45 Analogy: ${script.analogy}`,
      `1:45-3:45 Board Steps:\n1. ${script.boardSteps[0]}\n2. ${script.boardSteps[1]}\n3. ${script.boardSteps[2]}`,
      `3:45-5:00 Cold-Call Check: ${script.coldCallQuestion}`,
      `Target Answer: ${script.answerKey}`,
    ].join("\n\n");

    void navigator.clipboard?.writeText(formatted).then(() => {
      setCopiedReview(true);
      window.setTimeout(() => setCopiedReview(false), 1800);
    });
  }

  function handleCopyStudentLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/room/${roomCode}?role=student`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  }

  function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = nicknameInput.trim();
    if (!cleaned) return;
    setJoinedName(cleaned);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(
          getStudentRoomKey(roomCode),
          JSON.stringify({
            joinedName: cleaned,
            scores: studentScoresRef.current,
          }),
        );
      } catch {
        // Ignore storage errors
      }
    }
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-100">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
        <p className="text-sm font-medium text-slate-300">
          Connecting to Room {roomCode}...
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
          <h1 className="text-2xl font-bold text-white">Room Unavailable</h1>
          <p className="text-sm text-slate-300">
            {loadError ?? "Could not load this live room."}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
          <Link
            href="/room/TEST?role=host"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-5 py-2.5 text-sm font-bold text-emerald-200 hover:bg-emerald-900/60"
          >
            <span>Open Demo Room TEST</span>
          </Link>
        </div>
      </div>
    );
  }

  // HOST VIEW
  if (role === "host") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-50">
        <header className="border-b border-slate-800 bg-slate-950/95 px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:text-white"
                aria-label="Back to home"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <Radio className="h-3.5 w-3.5 animate-pulse" />
                    Host Live Sprint
                  </span>
                  <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                    {transportMode === "supabase"
                      ? "Supabase Realtime"
                      : "Local BroadcastChannel Demo"}
                  </span>
                </div>
                <h1 className="mt-1 truncate text-xl font-extrabold text-white sm:text-2xl">
                  {graph.title}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border-2 border-emerald-500/60 bg-slate-900 px-5 py-2.5 text-center shadow-lg shadow-emerald-500/10">
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                  Room Code
                </p>
                <p
                  data-testid="host-room-code"
                  className="font-mono text-3xl font-black tracking-[0.25em] text-white sm:text-4xl"
                >
                  {roomCode}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyStudentLink}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-bold text-slate-100 transition hover:border-indigo-400"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span>Copied Join URL</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-indigo-400" />
                    <span>Copy Student Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
          {/* Live Connected Student Strip + Bottleneck Banner with 1-Click Teacher Review Script */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Connected Students
                </p>
                <p
                  data-testid="connected-student-count"
                  className="text-2xl font-extrabold text-white"
                >
                  {connectedStudents.length}
                </p>
              </div>
            </div>

            {classBottleneck && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/50 bg-rose-950/70 px-3.5 py-2.5 text-xs font-bold text-rose-100">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>
                    Class Bottleneck: {classBottleneck.node.title} (
                    {classBottleneck.redCount} blocked)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isGeneratingReview}
                  onClick={handleGenerateTeacherReview}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-slate-200 disabled:opacity-60"
                >
                  {isGeneratingReview ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Drafting Script...</span>
                    </>
                  ) : (
                    <>
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>5-Min Board Review Script</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {connectedStudents.length === 0 ? (
                <span className="text-sm text-slate-400">
                  Waiting for students to join `/room/{roomCode}?role=student`...
                </span>
              ) : (
                connectedStudents.map((student) => (
                  <span
                    key={student.clientId}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-200"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    {student.name}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* 5-Minute Teacher Board Review Script Panel */}
          <AnimatePresence>
            {reviewScript && (
              <motion.section
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-2xl border-2 border-indigo-500/50 bg-slate-900 p-5 shadow-2xl space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                      <Sparkles className="h-3 w-3" />
                      5-Minute Board-Review Script
                    </span>
                    <h2 className="mt-1 text-lg font-extrabold text-white">
                      Unblocking: {reviewScript.conceptTitle}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyReviewScript}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-100 hover:border-indigo-400"
                    >
                      {copiedReview ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-indigo-400" />
                          <span>Copy Script</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewScript(null)}
                      aria-label="Close script"
                      className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
                      0:00 – 0:45 • Opening Hook
                    </p>
                    <p className="text-sm leading-relaxed text-slate-200">
                      {reviewScript.script.hook}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-1.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                      0:45 – 1:45 • Plain-English Analogy
                    </p>
                    <p className="text-sm leading-relaxed text-slate-200">
                      {reviewScript.script.analogy}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-300">
                    1:45 – 3:45 • Whiteboard Steps
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-200">
                    {reviewScript.script.boardSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 space-y-1.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                    3:45 – 5:00 • Cold-Call Verification
                  </p>
                  <p className="text-sm font-bold text-white">
                    Ask the room: &ldquo;{reviewScript.script.coldCallQuestion}
                    &rdquo;
                  </p>
                  <p className="text-xs text-emerald-200">
                    <strong>Listen for:</strong> {reviewScript.script.answerKey}
                  </p>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Heatmap */}
            <section className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-white">
                  Live Concept Mastery Heatmap
                </h2>
                <span className="text-xs font-medium text-slate-400">
                  Updates live via Realtime Broadcast
                </span>
              </div>
              <LiveHeatmap
                nodes={graph.nodes}
                connectedStudentIds={connectedStudents.map((s) => s.clientId)}
                studentProgress={studentProgress}
              />
            </section>

            {/* Leaderboard */}
            <aside className="lg:col-span-4 space-y-3">
              <h2 className="text-lg font-extrabold text-white">
                Live Leaderboard
              </h2>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
                {leaderboard.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">
                    Students will appear here as soon as they join or submit a
                    score.
                  </p>
                ) : (
                  leaderboard.map((entry, idx) => (
                    <motion.div
                      layout
                      key={entry.studentId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                            idx === 0
                              ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {idx === 0 ? <Crown className="h-4 w-4" /> : idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {entry.studentName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {entry.greenCount}/{graph.nodes.length} mastered
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-emerald-300">
                        {entry.totalScore} pts
                      </span>
                    </motion.div>
                  ))
                )}
              </div>
            </aside>
          </div>
        </main>
      </div>
    );
  }

  // STUDENT VIEW — Nickname Prompt
  if (!joinedName) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-slate-50">
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleJoinSubmit}
          className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-5 sm:p-8"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Room {roomCode}
            </span>
            <Link
              href="/"
              className="text-xs font-semibold text-slate-400 hover:text-white"
            >
              Exit
            </Link>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold text-white">
              {graph.title}
            </h1>
            <p className="text-sm text-slate-300">
              Pick a nickname to join the live sprint and send your mastery
              scores to your instructor.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="student-nickname"
              className="block text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Your Nickname
            </label>
            <input
              id="student-nickname"
              type="text"
              required
              maxLength={24}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full rounded-xl border-2 border-slate-700 bg-slate-950 px-4 py-3.5 text-base font-semibold text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="submit"
            className="w-full rounded-xl bg-emerald-500 px-5 py-3.5 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            Join Live Sprint
          </motion.button>
        </motion.form>
      </div>
    );
  }

  // STUDENT VIEW — Active Sprint Board
  const studentById = new Map(studentNodes.map((n) => [n.id, n]));
  const studentMasteredCount = studentNodes.filter(
    (n) => n.masteryStatus === "green",
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <header className="border-b border-slate-800 bg-slate-950/95 px-4 py-3.5 sm:px-6 sticky top-0 z-20 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                ROOM {roomCode}
              </span>
              <span className="text-xs font-semibold text-slate-300">
                Playing as <strong className="text-white">{joinedName}</strong>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                <Trophy className="h-3 w-3" />
                {studentStats.rank} • {studentStats.xp} XP
              </span>
            </div>
            <h1 className="mt-1 truncate text-lg font-extrabold text-white">
              {graph.title}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setStudentViewMode("cards")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                  studentViewMode === "cards"
                    ? "bg-indigo-500 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setStudentViewMode("graph")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                  studentViewMode === "graph"
                    ? "bg-indigo-500 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                <span>Map</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? "Unmute arcade sound" : "Mute arcade sound"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:text-white"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-indigo-300" />
              )}
            </button>

            <div className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-bold">
              <span className="text-slate-400">Mastery: </span>
              <span className="font-mono text-emerald-300">
                {studentMasteredCount}/{studentNodes.length}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-5">
        {broadcastNotice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-2.5 text-sm font-semibold text-emerald-100"
          >
            <span>{broadcastNotice}</span>
            <button
              type="button"
              onClick={() => setBroadcastNotice(null)}
              className="text-xs text-emerald-300 hover:text-white"
            >
              Dismiss
            </button>
          </motion.div>
        )}

        {studentViewMode === "graph" ? (
          <div className="h-[460px] sm:h-[560px] w-full">
            <ConceptGraph
              concepts={studentNodes}
              edges={graph.edges}
              onSelectNode={handleSelectStudentNode}
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {studentNodes.map((node, index) => {
              const meta = MASTERY_META[node.masteryStatus];
              const blockedParents = node.prerequisiteIds
                .map((pid) => studentById.get(pid))
                .filter(
                  (p): p is ConceptNode =>
                    Boolean(p) && p?.masteryStatus === "red",
                );

              return (
                <motion.div
                  key={node.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.04 }}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 transition hover:border-slate-700"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-400">
                        Concept {index + 1}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${meta.pillClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-white">
                      {node.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {node.summary}
                    </p>

                    {blockedParents.length > 0 && (
                      <div className="flex items-start gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/70 px-2.5 py-2 text-[11px] font-semibold text-rose-100">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                        <span>
                          Fix prerequisite: {blockedParents[0].title} first
                        </span>
                      </div>
                    )}
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => {
                      setSelectedNodeId(node.id);
                      setActiveGame(null);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-400"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play Challenge</span>
                  </motion.button>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Student Mini-Game Modal */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => {
              setSelectedNodeId(null);
              setActiveGame(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Live Sprint Challenge</span>
                  </div>
                  <h2 className="text-xl font-extrabold text-white sm:text-2xl">
                    {selectedNode.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNodeId(null);
                    setActiveGame(null);
                  }}
                  aria-label="Close modal"
                  className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!activeGame ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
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
                        <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-slate-200">
                          <Flame className="h-3.5 w-3.5" />
                          {option.duration}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <button
                    type="button"
                    onClick={() => setActiveGame(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>All Mini-Games</span>
                  </button>

                  {activeGame === "conceptClash" && (
                    <ConceptClash
                      key={`cc-${selectedNode.id}-${gameAttemptKey}`}
                      items={selectedNode.games.conceptClash}
                      conceptTitle={selectedNode.title}
                      conceptSummary={selectedNode.summary}
                      onComplete={(res) => {
                        void sendScoreBroadcast(selectedNode.id, res);
                      }}
                      onDoneClick={() => {
                        setSelectedNodeId(null);
                        setActiveGame(null);
                      }}
                      onReplay={() => setGameAttemptKey((k) => k + 1)}
                    />
                  )}

                  {activeGame === "mythBuster" && (
                    <MythBuster
                      key={`mb-${selectedNode.id}-${gameAttemptKey}`}
                      items={selectedNode.games.mythBuster}
                      conceptTitle={selectedNode.title}
                      conceptSummary={selectedNode.summary}
                      onComplete={(res) => {
                        void sendScoreBroadcast(selectedNode.id, res);
                      }}
                      onDoneClick={() => {
                        setSelectedNodeId(null);
                        setActiveGame(null);
                      }}
                      onReplay={() => setGameAttemptKey((k) => k + 1)}
                    />
                  )}

                  {activeGame === "bossFight" && (
                    <BossFight
                      key={`bf-${selectedNode.id}-${gameAttemptKey}`}
                      items={selectedNode.games.bossFight}
                      conceptTitle={selectedNode.title}
                      conceptSummary={selectedNode.summary}
                      onComplete={(res) => {
                        void sendScoreBroadcast(selectedNode.id, res);
                      }}
                      onDoneClick={() => {
                        setSelectedNodeId(null);
                        setActiveGame(null);
                      }}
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

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-100">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="text-sm font-medium text-slate-300">
            Loading Live Room...
          </p>
        </div>
      }
    >
      <RoomContent />
    </Suspense>
  );
}
