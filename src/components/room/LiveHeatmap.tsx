"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Users,
} from "lucide-react";
import type { ConceptNode, MasteryStatus } from "@/lib/schemas";

export interface StudentProgressRecord {
  studentId: string;
  studentName: string;
  nodes: Record<string, { score: number; status: MasteryStatus }>;
}

interface LiveHeatmapProps {
  nodes: ConceptNode[];
  connectedStudentIds: string[];
  studentProgress: Record<string, StudentProgressRecord>;
}

interface ComputedTile {
  node: ConceptNode;
  index: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  answeredCount: number;
  greenPct: number;
  yellowPct: number;
  redPct: number;
  avgScorePct: number;
  struggleRank: number;
}

export function LiveHeatmap({
  nodes,
  connectedStudentIds,
  studentProgress,
}: LiveHeatmapProps) {
  const [sortByStruggle, setSortByStruggle] = useState(true);

  const trackedIds = useMemo(
    () =>
      Array.from(
        new Set([...connectedStudentIds, ...Object.keys(studentProgress)]),
      ),
    [connectedStudentIds, studentProgress],
  );
  const totalStudents = trackedIds.length;

  const { tiles, classMasteryPct, masteredConcepts, strugglingConcepts } =
    useMemo(() => {
      const computed: ComputedTile[] = nodes.map((node, index) => {
        let greenCount = 0;
        let yellowCount = 0;
        let redCount = 0;
        let scoreSum = 0;

        for (const id of trackedIds) {
          const entry = studentProgress[id]?.nodes[node.id];
          if (!entry) continue;
          scoreSum += entry.score;
          if (entry.status === "green") greenCount += 1;
          else if (entry.status === "yellow") yellowCount += 1;
          else if (entry.status === "red") redCount += 1;
        }

        const answeredCount = greenCount + yellowCount + redCount;
        const greenPct =
          totalStudents > 0 ? Math.round((greenCount / totalStudents) * 100) : 0;
        const yellowPct =
          totalStudents > 0
            ? Math.round((yellowCount / totalStudents) * 100)
            : 0;
        const redPct =
          totalStudents > 0 ? Math.round((redCount / totalStudents) * 100) : 0;
        const avgScorePct =
          answeredCount > 0 ? Math.round(scoreSum / answeredCount) : 0;

        // Higher struggleRank sorts to top when "Most Struggling" is active
        const struggleRank =
          redCount * 1000 + yellowCount * 100 - greenCount * 10;

        return {
          node,
          index,
          greenCount,
          yellowCount,
          redCount,
          answeredCount,
          greenPct,
          yellowPct,
          redPct,
          avgScorePct,
          struggleRank,
        };
      });

      const answeredTiles = computed.filter((t) => t.answeredCount > 0);
      const avgClass =
        answeredTiles.length > 0
          ? Math.round(
              answeredTiles.reduce((s, t) => s + t.avgScorePct, 0) /
                answeredTiles.length,
            )
          : 0;

      const mastered = computed.filter(
        (t) => t.answeredCount > 0 && t.redCount === 0 && t.greenPct >= 70,
      ).length;
      const struggling = computed.filter((t) => t.redCount > 0).length;

      return {
        tiles: computed,
        classMasteryPct: avgClass,
        masteredConcepts: mastered,
        strugglingConcepts: struggling,
      };
    }, [nodes, trackedIds, studentProgress, totalStudents]);

  const displayedTiles = useMemo(() => {
    if (!sortByStruggle) return tiles;
    return [...tiles].sort((a, b) => {
      if (b.struggleRank !== a.struggleRank) {
        return b.struggleRank - a.struggleRank;
      }
      return a.index - b.index;
    });
  }, [tiles, sortByStruggle]);

  const ringColor =
    classMasteryPct >= 75
      ? "#10b981"
      : classMasteryPct >= 45
        ? "#f59e0b"
        : tiles.some((t) => t.answeredCount > 0)
          ? "#ef4444"
          : "#94a3b8";

  const ringDash = `${Math.round(classMasteryPct * 0.628)} 62.8`;

  return (
    <div className="rounded-2xl border border-stone-200/80 bg-white/80 p-4 backdrop-blur-2xl shadow-[0_8px_40px_-12px_rgba(17,24,39,0.08)] sm:p-5 space-y-4">
      {/* Header + Summary Ring + Sort Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/70 pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Inline SVG Circular Mastery Ring */}
          <div className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-[#FAF8F5] px-3 py-1.5">
            <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="10"
                fill="none"
                stroke="#e7e5e4"
                strokeWidth="3"
              />
              <circle
                cx="12"
                cy="12"
                r="10"
                fill="none"
                stroke={ringColor}
                strokeWidth="3"
                strokeDasharray={ringDash}
                strokeLinecap="round"
                transform="rotate(-90 12 12)"
              />
            </svg>
            <div className="leading-tight">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                Class Mastery
              </p>
              <p className="font-mono text-xs font-extrabold text-[#111827]">
                {classMasteryPct}%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <div className="leading-tight">
              <p className="text-[10px] font-semibold text-stone-500">
                Mastered
              </p>
              <p className="font-mono text-xs font-bold text-emerald-700">
                {masteredConcepts}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5">
            <AlertTriangle className="h-4 w-4 text-rose-500" />
            <div className="leading-tight">
              <p className="text-[10px] font-semibold text-stone-500">
                Struggling
              </p>
              <p className="font-mono text-xs font-bold text-rose-700">
                {strugglingConcepts}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5">
            <Users className="h-4 w-4 text-stone-500" />
            <div className="leading-tight">
              <p className="text-[10px] font-semibold text-stone-500">
                Students
              </p>
              <p className="font-mono text-xs font-bold text-[#111827]">
                {totalStudents}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSortByStruggle((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
            sortByStruggle
              ? "border-orange-300 bg-orange-50 text-orange-700"
              : "border-stone-200 bg-white text-stone-600 hover:text-[#111827]"
          }`}
        >
          <ArrowDownUp className="h-3.5 w-3.5" />
          <span>
            {sortByStruggle ? "Sorted: Most Struggling" : "Sorted: Lecture Order"}
          </span>
        </button>
      </div>

      {/* Visual Concept Tile Grid */}
      <div className="grid gap-3 sm:grid-cols-2">
        {displayedTiles.map((tile) => {
          const tileStyle =
            tile.redCount > 0
              ? "border-rose-300 bg-rose-50/75"
              : tile.yellowCount > 0 && tile.greenCount === 0
                ? "border-amber-300 bg-amber-50/70"
                : tile.greenCount > 0
                  ? "border-emerald-300 bg-emerald-50/70"
                  : "border-stone-200/80 bg-[#FAF8F5]/90";

          return (
            <motion.div
              layout
              key={tile.node.id}
              className={`rounded-2xl border p-4 space-y-2.5 transition ${tileStyle}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white border border-stone-200 font-mono text-xs font-bold text-stone-700">
                    {tile.index + 1}
                  </span>
                  <h3 className="truncate text-sm font-bold text-[#111827]">
                    {tile.node.title}
                  </h3>
                </div>

                <span className="shrink-0 font-mono text-xs font-semibold text-stone-600">
                  {tile.answeredCount}/{totalStudents} responded
                </span>
              </div>

              {/* Segmented Mastery Bar */}
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/90 border border-stone-200/70">
                <motion.div
                  initial={false}
                  animate={{ width: `${tile.greenPct}%` }}
                  transition={{ duration: 0.35 }}
                  className="bg-emerald-500"
                  title={`Green: ${tile.greenPct}%`}
                />
                <motion.div
                  initial={false}
                  animate={{ width: `${tile.yellowPct}%` }}
                  transition={{ duration: 0.35 }}
                  className="bg-amber-400"
                  title={`Yellow: ${tile.yellowPct}%`}
                />
                <motion.div
                  initial={false}
                  animate={{ width: `${tile.redPct}%` }}
                  transition={{ duration: 0.35 }}
                  className="bg-rose-500"
                  title={`Red: ${tile.redPct}%`}
                />
              </div>

              {/* Percentage Pills */}
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold">
                <span className="rounded-md bg-white/90 border border-emerald-200 px-2 py-0.5 text-emerald-700">
                  Green {tile.greenPct}% ({tile.greenCount})
                </span>
                <span className="rounded-md bg-white/90 border border-amber-200 px-2 py-0.5 text-amber-800">
                  Yellow {tile.yellowPct}% ({tile.yellowCount})
                </span>
                <span className="rounded-md bg-white/90 border border-rose-200 px-2 py-0.5 text-rose-700">
                  Red {tile.redPct}% ({tile.redCount})
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
