"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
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
  LayoutGrid,
  Loader2,
  Network,
  Play,
  QrCode,
  Radio,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ConceptGraph } from "@/components/graph/ConceptGraph";
import {
  LiveHeatmap,
  type StudentProgressRecord,
} from "@/components/room/LiveHeatmap";
import {
  StudioSidePanel,
  type GameType,
} from "@/components/studio/StudioSidePanel";
import { AmbientOrbs } from "@/components/ui/AmbientOrbs";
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
import { setSfxMuted, useSfxMuted } from "@/lib/sound";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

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

function getHostProgressKey(roomCode: string): string {
  return `lecturade:host-progress:${roomCode}`;
}

function getStudentRoomKey(roomCode: string): string {
  return `lecturade:student-room:${roomCode}`;
}

function QrScanFrame({
  url,
  size,
  paddingClass = "p-4",
}: {
  url: string;
  size: number;
  paddingClass?: string;
}) {
  return (
    <div
      className={`inline-flex items-center justify-center rounded-2xl border border-stone-200/90 bg-[#FFFFFF] shadow-sm ${paddingClass}`}
    >
      {url ? (
        <QRCodeSVG
          value={url}
          size={size}
          bgColor="#FFFFFF"
          fgColor="#111827"
          level="M"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="animate-pulse rounded-xl bg-stone-100"
        />
      )}
    </div>
  );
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
    answerKey: firstMyth?.explanation ?? node.summary,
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
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const origin = useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => "",
  );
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
  const muted = useSfxMuted();

  const supabaseChannelRef = useRef<RealtimeChannel | null>(null);
  const localChannelRef = useRef<BroadcastChannel | null>(null);
  const studentScoresRef = useRef<
    Record<string, { score: number; status: MasteryStatus }>
  >({});

  useEffect(() => {
    if (!isQrModalOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsQrModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isQrModalOpen]);

  const studentJoinUrl = useMemo(() => {
    if (!roomCode || !origin) return "";
    return `${origin}/room/${roomCode}?role=student`;
  }, [origin, roomCode]);

  // Restore Host cached progress on refresh
  useEffect(() => {
    if (role !== "host" || !roomCode || typeof window === "undefined") return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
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
    });
    return () => {
      active = false;
    };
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

  const studentRecommendedNode = useMemo(() => {
    const nodeById = new Map(studentNodes.map((n) => [n.id, n]));
    const redBlocker = studentNodes.find((n) => n.masteryStatus === "red");
    if (redBlocker) return redBlocker;
    const ready = studentNodes.find(
      (n) =>
        n.masteryStatus !== "green" &&
        n.prerequisiteIds.every(
          (pid) => nodeById.get(pid)?.masteryStatus === "green",
        ),
    );
    return ready ?? studentNodes.find((n) => n.masteryStatus !== "green") ?? null;
  }, [studentNodes]);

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

  function handleCopyRoomCode() {
    if (typeof window === "undefined") return;
    void navigator.clipboard?.writeText(roomCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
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
    setSfxMuted(!muted);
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
            Connecting to Room {roomCode}...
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
              Room Unavailable
            </h1>
            <p className="text-sm text-stone-600">
              {loadError ?? "Could not load this live room."}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F97316] px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-600"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </Link>
            <Link
              href="/room/TEST?role=host"
              className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-sm font-bold text-[#111827] hover:border-orange-300"
            >
              <span>Open Demo Room TEST</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // HOST VIEW — Prereq-Inspired Compact Command Bar + Visual Heatmap + InterventionPanel
  if (role === "host") {
    return (
      <div className="relative min-h-screen text-[#111827]">
        <AmbientOrbs />

        {/* Compact h-14 Glass Command Bar */}
        <header className="relative z-20 sticky top-0 flex h-14 items-center justify-between gap-3 border-b border-stone-200/80 bg-white/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-[#111827]"
              aria-label="Back to home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <Link
              href="/"
              className="font-[family-name:var(--font-instrument-serif)] text-2xl tracking-tight text-[#111827]"
            >
              Lecturade
            </Link>

            <span className="hidden md:inline-block text-sm font-light text-stone-400 truncate max-w-[240px]">
              {graph.title}
            </span>

            {/* Pulsing Live Pill */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Live
              </span>
            </div>

            {/* Click-to-copy 4-digit room code pill */}
            <button
              type="button"
              onClick={handleCopyRoomCode}
              data-testid="host-room-code"
              title="Click to copy room code"
              className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 font-mono text-xs font-extrabold tracking-widest text-orange-700 transition hover:bg-orange-100"
            >
              <span>{copiedCode ? "COPIED!" : roomCode}</span>
            </button>

            {/* QR Join pill button */}
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              data-testid="qr-join-btn"
              title="Show scannable QR code for students"
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-0.5 text-xs font-bold text-[#111827] shadow-xs transition hover:border-orange-300 hover:bg-orange-50/70 hover:text-orange-700"
            >
              <QrCode className="h-3.5 w-3.5 text-[#F97316]" />
              <span>QR Join</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-semibold text-stone-700">
              <Users className="h-3.5 w-3.5 text-stone-500" />
              <span
                data-testid="connected-student-count"
                className="font-mono font-bold text-[#111827]"
              >
                {connectedStudents.length}
              </span>
              <span className="hidden sm:inline text-stone-500">connected</span>
            </div>

            <button
              type="button"
              onClick={handleCopyStudentLink}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-gray-800"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied URL</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy Student Link</span>
                  <span className="sm:hidden">Share</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
          {/* Auto-Highlighted InterventionPanel */}
          <section
            className={`rounded-2xl border bg-white/80 p-4 backdrop-blur-2xl transition-all duration-500 sm:p-5 ${
              classBottleneck
                ? "border-orange-300 shadow-[0_0_28px_rgba(249,115,22,0.16)]"
                : "border-stone-200/80 shadow-sm"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                    classBottleneck
                      ? "border-rose-200 bg-rose-50 text-rose-500"
                      : "border-stone-200 bg-[#FAF8F5] text-stone-500"
                  }`}
                >
                  {classBottleneck ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-orange-500" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#111827]">
                      {classBottleneck
                        ? `Class Bottleneck: ${classBottleneck.node.title} (${classBottleneck.redCount} blocked)`
                        : "Live Teaching Intervention Panel"}
                    </h2>
                    <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                      {transportMode === "supabase"
                        ? "Supabase Realtime"
                        : "Local BroadcastChannel"}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500">
                    {classBottleneck
                      ? "Generate a targeted 5-minute whiteboard reset before advancing to downstream nodes."
                      : "Automatically highlights when any student hits a Red concept blocker."}
                  </p>
                </div>
              </div>

              {classBottleneck && (
                <button
                  type="button"
                  disabled={isGeneratingReview}
                  onClick={handleGenerateTeacherReview}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition hover:bg-orange-600 disabled:opacity-60"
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
              )}
            </div>

            <AnimatePresence>
              {reviewScript && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mt-4 border-t border-stone-200/80 pt-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#111827]">
                      Unblocking: {reviewScript.conceptTitle}
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyReviewScript}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-[#111827] hover:border-orange-300"
                      >
                        {copiedReview ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-orange-500" />
                            <span>Copy Script</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewScript(null)}
                        aria-label="Close script"
                        className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500 hover:text-[#111827]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3.5 space-y-1">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-600">
                        0:00 – 0:45 • Opening Hook
                      </p>
                      <p className="text-xs leading-relaxed text-stone-700 sm:text-sm">
                        {reviewScript.script.hook}
                      </p>
                    </div>
                    <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3.5 space-y-1">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700">
                        0:45 – 1:45 • Plain-English Analogy
                      </p>
                      <p className="text-xs leading-relaxed text-stone-700 sm:text-sm">
                        {reviewScript.script.analogy}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3.5 space-y-1.5">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-orange-600">
                      1:45 – 3:45 • Whiteboard Steps
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-xs text-stone-700 sm:text-sm">
                      {reviewScript.script.boardSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      3:45 – 5:00 • Cold-Call Verification
                    </p>
                    <p className="text-xs font-bold text-[#111827] sm:text-sm">
                      Ask the room: &ldquo;{reviewScript.script.coldCallQuestion}
                      &rdquo;
                    </p>
                    <p className="text-xs text-emerald-800">
                      <strong>Listen for:</strong> {reviewScript.script.answerKey}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Visual Heatmap */}
            <section className="lg:col-span-8">
              <LiveHeatmap
                nodes={graph.nodes}
                connectedStudentIds={connectedStudents.map((s) => s.clientId)}
                studentProgress={studentProgress}
              />
            </section>

            {/* Live Leaderboard + Connected Students */}
            <aside className="lg:col-span-4 space-y-4">
              {connectedStudents.length === 0 && (
                <div
                  data-testid="host-waiting-qr-card"
                  className="rounded-2xl border border-stone-200/80 bg-white/80 p-5 backdrop-blur-2xl shadow-[0_8px_40px_-12px_rgba(17,24,39,0.08)] flex flex-col items-center text-center gap-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                      Instant Phone Join
                    </p>
                    <p className="text-sm font-bold text-[#111827]">
                      Scan to join Room{" "}
                      <span className="font-mono tracking-widest text-orange-600">
                        {roomCode}
                      </span>
                    </p>
                  </div>

                  <QrScanFrame
                    url={studentJoinUrl}
                    size={136}
                    paddingClass="p-3"
                  />

                  <p className="text-[11px] text-stone-500">
                    Students can point their phone camera here — no typing required.
                  </p>

                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Expand Projector QR</span>
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-stone-200/80 bg-white/80 p-4 backdrop-blur-2xl shadow-[0_8px_40px_-12px_rgba(17,24,39,0.08)] space-y-3">
                <div className="flex items-center justify-between border-b border-stone-200/70 pb-3">
                  <h2 className="text-sm font-bold text-[#111827]">
                    Live Leaderboard
                  </h2>
                  <span className="font-mono text-xs text-stone-500">
                    {leaderboard.length} active
                  </span>
                </div>

                {leaderboard.length === 0 ? (
                  <p className="py-8 text-center text-xs text-stone-500">
                    Waiting for students to join{" "}
                    <code className="font-mono text-orange-600">
                      /room/{roomCode}?role=student
                    </code>
                    ...
                  </p>
                ) : (
                  <div className="space-y-2">
                    {leaderboard.map((entry, idx) => (
                      <motion.div
                        layout
                        key={entry.studentId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white/90 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                              idx === 0
                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                : "bg-stone-100 text-stone-600"
                            }`}
                          >
                            {idx === 0 ? (
                              <Crown className="h-3.5 w-3.5" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#111827]">
                              {entry.studentName}
                            </p>
                            <p className="font-mono text-[11px] text-stone-500">
                              {entry.greenCount}/{graph.nodes.length} mastered
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-sm font-extrabold text-orange-600">
                          {entry.totalScore} pts
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}

                {connectedStudents.length > 0 && (
                  <div className="border-t border-stone-200/70 pt-3">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      Connected Now
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {connectedStudents.map((s) => (
                        <span
                          key={s.clientId}
                          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {s.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </main>

        {/* Projector-friendly QR Join Modal */}
        <AnimatePresence>
          {isQrModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setIsQrModalOpen(false);
                }
              }}
              data-testid="qr-modal-backdrop"
              className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-sm"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ duration: 0.18 }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="qr-modal-title"
                className="relative w-full max-w-md rounded-3xl border border-stone-200/90 bg-[#FAF8F5]/95 p-6 backdrop-blur-2xl shadow-[0_24px_70px_-16px_rgba(17,24,39,0.28)] sm:p-8"
              >
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(false)}
                  aria-label="Close QR modal"
                  className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 transition hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="flex flex-col items-center text-center gap-5">
                  <div className="space-y-1">
                    <p className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-orange-700">
                      <QrCode className="h-3 w-3" />
                      <span>Scan to Join Live Sprint</span>
                    </p>
                    <h2
                      id="qr-modal-title"
                      className="font-[family-name:var(--font-instrument-serif)] text-3xl tracking-tight text-[#111827]"
                    >
                      {graph.title}
                    </h2>
                  </div>

                  <QrScanFrame
                    url={studentJoinUrl}
                    size={220}
                    paddingClass="p-5"
                  />

                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Room Code
                    </p>
                    <p
                      data-testid="qr-modal-room-code"
                      className="font-mono text-4xl font-extrabold tracking-widest text-[#111827]"
                    >
                      {roomCode}
                    </p>
                  </div>

                  <div className="w-full space-y-2.5">
                    <button
                      type="button"
                      onClick={handleCopyStudentLink}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 py-3 text-sm font-bold text-white shadow-md shadow-orange-500/20 transition hover:bg-orange-600"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Student Link Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copy Student Join Link</span>
                        </>
                      )}
                    </button>

                    {studentJoinUrl && (
                      <p className="truncate rounded-lg border border-stone-200/80 bg-white/80 px-3 py-1.5 font-mono text-[11px] text-stone-500">
                        {studentJoinUrl}
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // STUDENT VIEW — Nickname Prompt
  if (!joinedName) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center px-4 text-[#111827]">
        <AmbientOrbs />
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleJoinSubmit}
          className="relative z-10 w-full max-w-md rounded-3xl border border-stone-200/80 bg-white/80 p-6 backdrop-blur-2xl shadow-[0_12px_48px_-12px_rgba(17,24,39,0.08)] space-y-5 sm:p-8"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-orange-700">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Room {roomCode}
            </span>
            <Link
              href="/"
              className="text-xs font-semibold text-stone-500 hover:text-[#111827]"
            >
              Exit
            </Link>
          </div>

          <div className="space-y-1">
            <p className="font-[family-name:var(--font-instrument-serif)] text-4xl text-[#111827] tracking-tight">
              Lecturade
            </p>
            <h1 className="text-lg font-bold text-[#111827]">{graph.title}</h1>
            <p className="text-xs text-stone-500 sm:text-sm">
              Pick a nickname to join the live sprint and send your mastery
              scores to your instructor.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="student-nickname"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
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
              className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3.5 text-base font-semibold text-[#111827] placeholder:text-stone-400 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="submit"
            className="w-full rounded-xl bg-[#F97316] px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-600"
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
    <div className="relative flex min-h-screen flex-col text-[#111827]">
      <AmbientOrbs />

      <header className="relative z-20 sticky top-0 flex h-14 items-center justify-between gap-2 border-b border-stone-200/80 bg-white/80 px-4 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 font-mono text-xs font-bold text-orange-700">
            ROOM {roomCode}
          </span>
          <span className="hidden sm:inline text-xs font-medium text-stone-600 truncate">
            Playing as <strong className="text-[#111827]">{joinedName}</strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-800">
            <Trophy className="h-3 w-3" />
            {studentStats.rank} • {studentStats.xp} XP
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-full border border-stone-200 bg-stone-100/90 p-0.5">
            <button
              type="button"
              onClick={() => setStudentViewMode("cards")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                studentViewMode === "cards"
                  ? "bg-white text-[#111827] shadow-sm"
                  : "text-stone-500 hover:text-[#111827]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setStudentViewMode("graph")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                studentViewMode === "graph"
                  ? "bg-white text-[#111827] shadow-sm"
                  : "text-stone-500 hover:text-[#111827]"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-[#111827]"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-stone-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-orange-500" />
            )}
          </button>

          <div className="rounded-full border border-stone-200 bg-white px-3 py-1 font-mono text-xs font-bold text-stone-700">
            {studentMasteredCount}/{studentNodes.length}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 space-y-4">
        {broadcastNotice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 sm:text-sm"
          >
            <span>{broadcastNotice}</span>
            <button
              type="button"
              onClick={() => setBroadcastNotice(null)}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </motion.div>
        )}

        {studentViewMode === "graph" ? (
          <div className="flex h-[calc(100vh-140px)] min-h-[480px] gap-4">
            <div className="flex-[3] h-full min-w-0">
              <ConceptGraph
                concepts={studentNodes}
                edges={graph.edges}
                selectedNodeId={selectedNodeId}
                onSelectNode={handleSelectStudentNode}
              />
            </div>
            <aside className="hidden lg:block flex-[2] h-full min-w-[350px] max-w-[460px]">
              <StudioSidePanel
                nodes={studentNodes}
                selectedNode={selectedNode}
                activeGame={activeGame}
                gameAttemptKey={gameAttemptKey}
                recommendedNode={studentRecommendedNode}
                onSelectNode={handleSelectStudentNode}
                onDeselectNode={() => {
                  setSelectedNodeId(null);
                  setActiveGame(null);
                }}
                onSelectGame={setActiveGame}
                onGameComplete={(nodeId, res) => {
                  void sendScoreBroadcast(nodeId, res);
                }}
                onReplay={() => setGameAttemptKey((k) => k + 1)}
              />
            </aside>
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
                  className="flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white/80 p-5 backdrop-blur-xl shadow-sm space-y-4 transition hover:border-orange-300"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-stone-400">
                        Concept {index + 1}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${meta.pillClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-[#111827]">
                      {node.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-stone-600">
                      {node.summary}
                    </p>

                    {blockedParents.length > 0 && (
                      <div className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-800">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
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
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-600"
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

      {/* Student Modal / Drawer (used in Cards view or < lg Map view) */}
      <AnimatePresence>
        {selectedNode && (studentViewMode === "cards" || true) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedNodeId(null);
                setActiveGame(null);
              }
            }}
            className={`fixed inset-0 z-50 flex items-end justify-center bg-stone-900/35 backdrop-blur-xs sm:items-center sm:p-4 ${
              studentViewMode === "graph" ? "lg:hidden" : ""
            }`}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="h-[85vh] w-full max-w-2xl overflow-hidden rounded-t-3xl shadow-2xl sm:h-auto sm:max-h-[88vh] sm:rounded-3xl"
            >
              <StudioSidePanel
                nodes={studentNodes}
                selectedNode={selectedNode}
                activeGame={activeGame}
                gameAttemptKey={gameAttemptKey}
                recommendedNode={studentRecommendedNode}
                onSelectNode={handleSelectStudentNode}
                onDeselectNode={() => {
                  setSelectedNodeId(null);
                  setActiveGame(null);
                }}
                onSelectGame={setActiveGame}
                onGameComplete={(nodeId, res) => {
                  void sendScoreBroadcast(nodeId, res);
                }}
                onReplay={() => setGameAttemptKey((k) => k + 1)}
              />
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
        <div className="relative flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF8F5] text-[#111827]">
          <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
          <p className="text-xs font-medium text-stone-500">
            Loading Live Room...
          </p>
        </div>
      }
    >
      <RoomContent />
    </Suspense>
  );
}
