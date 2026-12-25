"use client";

import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flame,
  Play,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { BossFight } from "@/components/games/BossFight";
import { ConceptClash } from "@/components/games/ConceptClash";
import { MythBuster } from "@/components/games/MythBuster";
import {
  calculateXpAndRank,
  MASTERY_META,
  type GameCompletionResult,
} from "@/lib/mastery";
import type { ConceptNode } from "@/lib/schemas";

export type GameType = "conceptClash" | "mythBuster" | "bossFight";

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
    duration: "45s • 4 pairs",
    icon: Zap,
    accent: "border-orange-200 bg-orange-50/70 hover:border-orange-400",
  },
  {
    key: "mythBuster",
    title: "Myth Buster",
    subtitle: "Spot the flaw & pick the accurate fix across 3 rounds.",
    duration: "< 60s • 3 myths",
    icon: ShieldAlert,
    accent: "border-amber-200 bg-amber-50/70 hover:border-amber-400",
  },
  {
    key: "bossFight",
    title: "Boss Fight",
    subtitle: "3-stage rapid-fire scenario battle vs Boss HP.",
    duration: "< 60s • 3 stages",
    icon: Swords,
    accent: "border-rose-200 bg-rose-50/70 hover:border-rose-400",
  },
];

interface StudioSidePanelProps {
  nodes: ConceptNode[];
  selectedNode: ConceptNode | null;
  activeGame: GameType | null;
  gameAttemptKey: number;
  recommendedNode: ConceptNode | null;
  onSelectNode: (node: ConceptNode) => void;
  onDeselectNode: () => void;
  onSelectGame: (game: GameType | null) => void;
  onGameComplete: (nodeId: string, result: GameCompletionResult) => void;
  onReplay: () => void;
}

export function StudioSidePanel({
  nodes,
  selectedNode,
  activeGame,
  gameAttemptKey,
  recommendedNode,
  onSelectNode,
  onDeselectNode,
  onSelectGame,
  onGameComplete,
  onReplay,
}: StudioSidePanelProps) {
  const stats = calculateXpAndRank(nodes);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // Empty / Overview State (when no concept is selected)
  if (!selectedNode) {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white/80 backdrop-blur-2xl shadow-[0_8px_40px_-12px_rgba(17,24,39,0.08)]">
        <div className="border-b border-stone-200/70 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Arcade Path
              </p>
              <h2 className="text-base font-bold text-[#111827]">
                Select a Concept Node
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 font-mono text-xs font-bold text-orange-700">
              <Trophy className="h-3.5 w-3.5" />
              {stats.xp} XP
            </span>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Click any node on the graph to inspect its prerequisite chain and
            launch a 60-second challenge.
          </p>
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-4">
          {recommendedNode && (
            <div className="rounded-2xl border border-orange-200 bg-orange-50/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-orange-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Recommended Next
                </span>
                <span className="font-mono text-xs font-bold text-orange-600">
                  +100 XP
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#111827]">
                {recommendedNode.title}
              </h3>
              <p className="text-xs text-stone-600 line-clamp-2">
                {recommendedNode.summary}
              </p>
              <button
                type="button"
                onClick={() => onSelectNode(recommendedNode)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-orange-600"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play {recommendedNode.title}</span>
              </button>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              All Concepts ({nodes.length})
            </p>
            <div className="space-y-2">
              {nodes.map((node, index) => {
                const meta = MASTERY_META[node.masteryStatus];
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => onSelectNode(node)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white/85 px-3.5 py-2.5 text-left transition hover:border-orange-300 hover:bg-white"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-stone-100 font-mono text-[11px] font-bold text-stone-600">
                        {index + 1}
                      </span>
                      <span className="truncate text-xs font-semibold text-[#111827]">
                        {node.title}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.pillClass}`}
                    >
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Selected Concept State
  const meta = MASTERY_META[selectedNode.masteryStatus];
  const prereqNodes = selectedNode.prerequisiteIds
    .map((pid) => nodeById.get(pid))
    .filter((n): n is ConceptNode => Boolean(n));
  const blockedPrereqs = prereqNodes.filter((p) => p.masteryStatus === "red");

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white/85 backdrop-blur-2xl shadow-[0_8px_40px_-12px_rgba(17,24,39,0.08)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-stone-200/70 px-5 py-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${meta.pillClass}`}
            >
              {meta.label}
            </span>
            {selectedNode.masteryStatus === "green" && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mastered
              </span>
            )}
          </div>
          <h2
            id="modal-concept-title"
            className="text-lg font-bold text-[#111827] leading-snug sm:text-xl"
          >
            {selectedNode.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onDeselectNode}
          aria-label="Close panel"
          className="rounded-xl border border-stone-200 bg-white p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-5">
        {!activeGame ? (
          <>
            <p className="text-xs leading-relaxed text-stone-600 sm:text-sm">
              {selectedNode.summary}
            </p>

            {blockedPrereqs.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <span>
                  Fix prerequisite: {blockedPrereqs[0].title} first
                </span>
              </div>
            )}

            {prereqNodes.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Prerequisites
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {prereqNodes.map((prereq) => (
                    <button
                      key={prereq.id}
                      type="button"
                      onClick={() => onSelectNode(prereq)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition hover:opacity-80 ${
                        MASTERY_META[prereq.masteryStatus].pillClass
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor:
                            MASTERY_META[prereq.masteryStatus].dotColor,
                        }}
                      />
                      <span>{prereq.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Choose a 60s Challenge
              </p>
              <div className="grid gap-2.5">
                {GAME_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  return (
                    <motion.button
                      key={option.key}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      type="button"
                      onClick={() => onSelectGame(option.key)}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${option.accent}`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-stone-200 text-[#111827] shadow-sm">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[#111827]">
                            {option.title}
                          </h3>
                          <p className="text-xs text-stone-600 line-clamp-2">
                            {option.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/90 border border-stone-200 px-2.5 py-1 font-mono text-[11px] font-bold text-stone-700">
                        <Flame className="h-3 w-3 text-orange-500" />
                        {option.duration.split(" • ")[0]}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => onSelectGame(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-[#111827]"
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
                onComplete={(res) => onGameComplete(selectedNode.id, res)}
                onDoneClick={() => onSelectGame(null)}
                onReplay={onReplay}
              />
            )}

            {activeGame === "mythBuster" && (
              <MythBuster
                key={`mb-${selectedNode.id}-${gameAttemptKey}`}
                items={selectedNode.games.mythBuster}
                conceptTitle={selectedNode.title}
                conceptSummary={selectedNode.summary}
                onComplete={(res) => onGameComplete(selectedNode.id, res)}
                onDoneClick={() => onSelectGame(null)}
                onReplay={onReplay}
              />
            )}

            {activeGame === "bossFight" && (
              <BossFight
                key={`bf-${selectedNode.id}-${gameAttemptKey}`}
                items={selectedNode.games.bossFight}
                conceptTitle={selectedNode.title}
                conceptSummary={selectedNode.summary}
                onComplete={(res) => onGameComplete(selectedNode.id, res)}
                onDoneClick={() => onSelectGame(null)}
                onReplay={onReplay}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
