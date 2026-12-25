import type { ConceptNode, MasteryStatus } from "@/lib/schemas";

export interface GameCompletionResult {
  scorePercent: number;
  correctCount: number;
  totalCount: number;
}

export function scoreToMastery(scorePercent: number): MasteryStatus {
  if (scorePercent >= 80) return "green";
  if (scorePercent >= 50) return "yellow";
  return "red";
}

export function getMasteryStorageKey(lectureId: string): string {
  return `lecturade:mastery:${lectureId}`;
}

export const MASTERY_XP: Record<MasteryStatus, number> = {
  green: 100,
  yellow: 50,
  red: 15,
  unplayed: 0,
};

export function calculateXpAndRank(nodes: ConceptNode[]): {
  xp: number;
  maxXp: number;
  rank: string;
  masteryPercent: number;
} {
  const total = nodes.length;
  const maxXp = total * MASTERY_XP.green;
  const xp = nodes.reduce((sum, n) => sum + MASTERY_XP[n.masteryStatus], 0);
  const greenCount = nodes.filter((n) => n.masteryStatus === "green").length;
  const masteryPercent = total > 0 ? Math.round((greenCount / total) * 100) : 0;

  let rank = "Novice";
  if (masteryPercent === 100 && total > 0) rank = "Grandmaster";
  else if (masteryPercent >= 80) rank = "Vanguard";
  else if (masteryPercent >= 40) rank = "Architect";
  else if (xp > 0) rank = "Pathfinder";

  return { xp, maxXp, rank, masteryPercent };
}

export const MASTERY_META: Record<
  MasteryStatus,
  { label: string; colorClass: string; pillClass: string }
> = {
  unplayed: {
    label: "Unplayed",
    colorClass: "text-slate-300",
    pillClass: "bg-slate-800 text-slate-200 border-slate-600",
  },
  red: {
    label: "Blocker",
    colorClass: "text-rose-300",
    pillClass: "bg-rose-950 text-rose-200 border-rose-500/70",
  },
  yellow: {
    label: "Shaky",
    colorClass: "text-amber-300",
    pillClass: "bg-amber-950 text-amber-200 border-amber-500/70",
  },
  green: {
    label: "Mastered",
    colorClass: "text-emerald-300",
    pillClass: "bg-emerald-950 text-emerald-200 border-emerald-500/70",
  },
};
