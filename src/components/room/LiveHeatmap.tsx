"use client";

import { motion } from "framer-motion";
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

export function LiveHeatmap({
  nodes,
  connectedStudentIds,
  studentProgress,
}: LiveHeatmapProps) {
  // Denominator includes all currently connected students (and any student who submitted)
  const trackedIds = Array.from(
    new Set([...connectedStudentIds, ...Object.keys(studentProgress)]),
  );
  const totalStudents = trackedIds.length;

  return (
    <div className="space-y-3">
      {nodes.map((node, index) => {
        let greenCount = 0;
        let yellowCount = 0;
        let redCount = 0;

        for (const id of trackedIds) {
          const entry = studentProgress[id]?.nodes[node.id];
          if (!entry) continue;
          if (entry.status === "green") greenCount += 1;
          else if (entry.status === "yellow") yellowCount += 1;
          else if (entry.status === "red") redCount += 1;
        }

        const greenPct =
          totalStudents > 0 ? Math.round((greenCount / totalStudents) * 100) : 0;
        const yellowPct =
          totalStudents > 0
            ? Math.round((yellowCount / totalStudents) * 100)
            : 0;
        const redPct =
          totalStudents > 0 ? Math.round((redCount / totalStudents) * 100) : 0;

        const answeredCount = greenCount + yellowCount + redCount;

        return (
          <div
            key={node.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-800 font-mono text-xs font-bold text-slate-300">
                  {index + 1}
                </span>
                <h3 className="text-sm font-bold text-white sm:text-base">
                  {node.title}
                </h3>
              </div>

              <span className="text-xs font-semibold text-slate-400">
                {answeredCount}/{totalStudents} responded
              </span>
            </div>

            {/* Segmented Mastery Bar */}
            <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-800">
              <motion.div
                initial={false}
                animate={{ width: `${greenPct}%` }}
                transition={{ duration: 0.35 }}
                className="bg-emerald-500"
                title={`Green: ${greenPct}%`}
              />
              <motion.div
                initial={false}
                animate={{ width: `${yellowPct}%` }}
                transition={{ duration: 0.35 }}
                className="bg-amber-400"
                title={`Yellow: ${yellowPct}%`}
              />
              <motion.div
                initial={false}
                animate={{ width: `${redPct}%` }}
                transition={{ duration: 0.35 }}
                className="bg-rose-500"
                title={`Red: ${redPct}%`}
              />
            </div>

            {/* Percentage Pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-md bg-emerald-950/80 border border-emerald-500/40 px-2 py-0.5 text-emerald-300">
                Green {greenPct}% ({greenCount})
              </span>
              <span className="rounded-md bg-amber-950/80 border border-amber-500/40 px-2 py-0.5 text-amber-300">
                Yellow {yellowPct}% ({yellowCount})
              </span>
              <span className="rounded-md bg-rose-950/80 border border-rose-500/40 px-2 py-0.5 text-rose-300">
                Red {redPct}% ({redCount})
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
