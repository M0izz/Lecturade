"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  LifeBuoy,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { RescuePayload } from "@/lib/schemas";
import { playSfx } from "@/lib/sound";

interface AiRescuePanelProps {
  conceptTitle: string;
  conceptSummary?: string;
  failedGame: "conceptClash" | "mythBuster" | "bossFight";
  onReplay?: () => void;
}

function buildFallbackRescue(
  conceptTitle: string,
  conceptSummary?: string,
): RescuePayload {
  const cleanSummary =
    conceptSummary?.trim() ||
    `${conceptTitle} is a core building block that downstream topics depend on.`;
  return {
    analogy: `Think of ${conceptTitle} like the foundation step before assembling the rest of a machine: ${cleanSummary} Once this single rule clicks, every follow-up step becomes predictable.`,
    checkQuestion: `Why is fixing "${conceptTitle}" before moving forward so important?`,
    options: [
      `Because downstream concepts rely directly on ${conceptTitle}`,
      `Because it deletes earlier prerequisite notes`,
      `Because skipping foundations improves accuracy`,
    ],
    correctIndex: 0,
    takeaway: `${conceptTitle} unlocks the rest of the dependency chain once mastered.`,
  };
}

export function AiRescuePanel({
  conceptTitle,
  conceptSummary,
  failedGame,
  onReplay,
}: AiRescuePanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [rescue, setRescue] = useState<RescuePayload | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);

  async function handleStartRescue() {
    setIsOpen(true);
    if (rescue) return;
    setIsLoading(true);
    setUsedFallback(false);

    try {
      const res = await fetch("/api/rescue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conceptTitle,
          conceptSummary: conceptSummary ?? "",
          failedGame,
        }),
      });
      const data = (await res.json()) as { rescue?: RescuePayload };
      if (res.ok && data.rescue) {
        setRescue(data.rescue);
      } else {
        setRescue(buildFallbackRescue(conceptTitle, conceptSummary));
        setUsedFallback(true);
      }
    } catch {
      setRescue(buildFallbackRescue(conceptTitle, conceptSummary));
      setUsedFallback(true);
    } finally {
      setIsLoading(false);
    }
  }

  function handleAnswer(idx: number) {
    if (!rescue || selectedIdx !== null) return;
    setSelectedIdx(idx);
    playSfx(idx === rescue.correctIndex ? "match" : "error");
  }

  if (!isOpen) {
    return (
      <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-4 text-left space-y-2.5">
        <div className="flex items-start gap-2.5">
          <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="text-sm font-bold text-white">
              Blocked on {conceptTitle}?
            </p>
            <p className="text-xs text-rose-100/80">
              Get a 2-sentence plain-English analogy and 1 quick check before
              replaying.
            </p>
          </div>
        </div>
        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={handleStartRescue}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:from-rose-400 hover:to-amber-400"
        >
          <Sparkles className="h-4 w-4" />
          <span>30-Second AI Rescue</span>
        </motion.button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-amber-400/40 bg-slate-900/95 p-4 text-left space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
          <LifeBuoy className="h-4 w-4" />
          30-Second AI Rescue
        </span>
        {usedFallback && (
          <span className="text-[10px] font-semibold text-slate-400">
            Quick Offline Guide
          </span>
        )}
      </div>

      {isLoading || !rescue ? (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          <span>Building plain-English analogy...</span>
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3.5 text-xs leading-relaxed text-slate-100 sm:text-sm">
            {rescue.analogy}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-indigo-200">
              Quick Check: {rescue.checkQuestion}
            </p>
            <div className="space-y-2">
              {rescue.options.map((opt, idx) => {
                const answered = selectedIdx !== null;
                const isChosen = selectedIdx === idx;
                const isCorrect = idx === rescue.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => handleAnswer(idx)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition sm:text-sm ${
                      answered
                        ? isCorrect
                          ? "border-emerald-400 bg-emerald-950/60 text-emerald-100"
                          : isChosen
                            ? "border-rose-500 bg-rose-950/60 text-rose-100"
                            : "border-slate-800 bg-slate-950 text-slate-500"
                        : "border-slate-700 bg-slate-950 text-slate-100 hover:border-amber-400"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedIdx !== null && (
            <div className="space-y-3">
              <div
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                  selectedIdx === rescue.correctIndex
                    ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-100"
                    : "border-amber-500/40 bg-amber-950/50 text-amber-100"
                }`}
              >
                {selectedIdx === rescue.correctIndex ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <span>{rescue.takeaway}</span>
              </div>

              {onReplay && (
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Replay Challenge Now</span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
