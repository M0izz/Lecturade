"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  Timer,
  Trophy,
  XCircle,
} from "lucide-react";
import { AiRescuePanel } from "@/components/games/AiRescuePanel";
import {
  MASTERY_META,
  MASTERY_XP,
  scoreToMastery,
  type GameCompletionResult,
} from "@/lib/mastery";
import type { MythBusterItem } from "@/lib/schemas";
import { playSfx } from "@/lib/sound";

interface StatementSegment {
  text: string;
  isFlawed: boolean;
}

function splitStatementSegments(
  statement: string,
  flawedSegment: string,
): StatementSegment[] | null {
  const lowerStatement = statement.toLowerCase();
  const lowerFlawed = flawedSegment.trim().toLowerCase();
  if (!lowerFlawed) return null;

  const idx = lowerStatement.indexOf(lowerFlawed);
  if (idx === -1) return null;

  const before = statement.slice(0, idx).trim();
  const exactFlaw = statement.slice(idx, idx + flawedSegment.trim().length);
  const after = statement.slice(idx + flawedSegment.trim().length).trim();

  const segments: StatementSegment[] = [];
  if (before) segments.push({ text: before, isFlawed: false });
  segments.push({ text: exactFlaw, isFlawed: true });
  if (after) segments.push({ text: after, isFlawed: false });

  return segments.length >= 2 ? segments : null;
}

interface MythBusterProps {
  items: MythBusterItem[];
  conceptTitle: string;
  conceptSummary?: string;
  onComplete: (result: GameCompletionResult) => void;
  onDoneClick: () => void;
  onReplay?: () => void;
}

const TOTAL_SECONDS = 55;

export function MythBuster({
  items,
  conceptTitle,
  conceptSummary,
  onComplete,
  onDoneClick,
  onReplay,
}: MythBusterProps) {
  const [roundIndex, setRoundIndex] = useState(0);
  const [flawSpotted, setFlawSpotted] = useState(false);
  const [flawShake, setFlawShake] = useState(false);
  const [selectedFixIdx, setSelectedFixIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [timedOut, setTimedOut] = useState(false);

  const hasReportedRef = useRef(false);
  const totalRounds = items.length;
  const currentItem = items[roundIndex];
  const isFinished = roundIndex >= totalRounds || timedOut;

  const segments = useMemo(() => {
    if (!currentItem) return null;
    return splitStatementSegments(
      currentItem.statement,
      currentItem.flawedSegment,
    );
  }, [currentItem]);

  const effectiveFlawSpotted = flawSpotted || segments === null;

  useEffect(() => {
    if (isFinished) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimedOut(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isFinished]);

  const finalScore = useMemo(
    () => Math.round((correctCount / Math.max(1, totalRounds)) * 100),
    [correctCount, totalRounds],
  );

  useEffect(() => {
    if (isFinished && !hasReportedRef.current) {
      hasReportedRef.current = true;
      playSfx(finalScore >= 50 ? "win" : "error");
      onComplete({
        scorePercent: finalScore,
        correctCount,
        totalCount: totalRounds,
      });
    }
  }, [isFinished, finalScore, correctCount, totalRounds, onComplete]);

  function handleSegmentClick(isFlawed: boolean) {
    if (effectiveFlawSpotted) return;
    if (isFlawed) {
      playSfx("match");
      setFlawSpotted(true);
    } else {
      playSfx("error");
      setFlawShake(true);
      window.setTimeout(() => setFlawShake(false), 350);
    }
  }

  function handlePickFix(idx: number) {
    if (selectedFixIdx !== null || !currentItem) return;
    setSelectedFixIdx(idx);
    if (idx === currentItem.correctFixIndex) {
      playSfx("match");
      setCorrectCount((prev) => prev + 1);
    } else {
      playSfx("error");
    }
  }

  function handleNextRound() {
    playSfx("select");
    setRoundIndex((prev) => prev + 1);
    setFlawSpotted(false);
    setSelectedFixIdx(null);
  }

  if (isFinished || !currentItem) {
    const mastery = scoreToMastery(finalScore);
    const meta = MASTERY_META[mastery];
    const xpEarned = MASTERY_XP[mastery];

    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm space-y-5"
      >
        <motion.div
          initial={{ scale: 0.5, rotate: -10 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 16 }}
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200"
        >
          <Trophy className="h-7 w-7" />
        </motion.div>

        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
            Myth Buster Complete
          </p>
          <h3 className="font-mono text-4xl font-black text-[#111827]">
            {finalScore}%
          </h3>
          <p className="text-xs text-stone-600 sm:text-sm">
            Busted {correctCount}/{totalRounds} misconceptions cleanly.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-bold sm:text-sm ${meta.pillClass}`}
          >
            New Status: {meta.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-mono text-xs font-bold text-amber-800 sm:text-sm">
            +{xpEarned} XP
          </span>
        </div>

        {mastery === "red" && (
          <AiRescuePanel
            conceptTitle={conceptTitle}
            conceptSummary={conceptSummary}
            failedGame="mythBuster"
            onReplay={onReplay}
          />
        )}

        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={onDoneClick}
          className="w-full rounded-xl bg-[#111827] px-5 py-3 text-sm font-bold text-white transition hover:bg-gray-800"
        >
          Back to Concept Graph
        </motion.button>
      </motion.div>
    );
  }

  const isCorrectFix = selectedFixIdx === currentItem.correctFixIndex;
  const timePct = Math.round((secondsLeft / TOTAL_SECONDS) * 100);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
            <ShieldAlert className="h-4 w-4" />
            <span>{conceptTitle}</span>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="font-mono text-stone-600">
              {roundIndex + 1}/{totalRounds}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-mono ${
                secondsLeft <= 10 ? "text-rose-600" : "text-emerald-700"
              }`}
            >
              <Timer className="h-4 w-4" />
              {secondsLeft}s
            </span>
          </div>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              secondsLeft <= 10 ? "bg-rose-500" : "bg-amber-500"
            }`}
            style={{ width: `${timePct}%` }}
          />
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={roundIndex}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <motion.div
            animate={flawShake ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
            transition={{ duration: 0.3 }}
            className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              {effectiveFlawSpotted
                ? "Flawed segment spotted — pick the accurate correction:"
                : "Step 1: Tap the flawed part of this statement:"}
            </p>

            {segments ? (
              <div className="flex flex-wrap items-center gap-2 leading-relaxed">
                {segments.map((seg, i) => {
                  const highlightFlaw = effectiveFlawSpotted && seg.isFlawed;
                  return (
                    <motion.button
                      key={i}
                      whileTap={effectiveFlawSpotted ? undefined : { scale: 0.97 }}
                      type="button"
                      disabled={effectiveFlawSpotted}
                      onClick={() => handleSegmentClick(seg.isFlawed)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition sm:text-sm ${
                        highlightFlaw
                          ? "border-rose-300 bg-rose-50 text-rose-800 underline decoration-rose-400 decoration-wavy"
                          : effectiveFlawSpotted
                            ? "border-transparent bg-transparent text-stone-600"
                            : "border-stone-200 bg-[#FAF8F5] text-[#111827] hover:border-amber-400"
                      }`}
                    >
                      {seg.text}
                    </motion.button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm font-medium text-[#111827]">
                  {currentItem.statement}
                </p>
                <p className="inline-block rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                  Flawed claim: &ldquo;{currentItem.flawedSegment}&rdquo;
                </p>
              </div>
            )}
          </motion.div>

          {effectiveFlawSpotted && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-2"
            >
              {currentItem.fixOptions.map((opt, idx) => {
                const isChosen = selectedFixIdx === idx;
                const isAnswer = idx === currentItem.correctFixIndex;
                const showResult = selectedFixIdx !== null;

                return (
                  <motion.button
                    key={idx}
                    type="button"
                    disabled={showResult}
                    whileTap={showResult ? undefined : { scale: 0.99 }}
                    onClick={() => handlePickFix(idx)}
                    animate={
                      showResult && isChosen && !isAnswer
                        ? { x: [0, -8, 8, -5, 5, 0] }
                        : { x: 0 }
                    }
                    className={`w-full rounded-xl border-2 px-4 py-3 text-left text-xs font-semibold transition sm:text-sm ${
                      showResult
                        ? isAnswer
                          ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                          : isChosen
                            ? "border-rose-400 bg-rose-50 text-rose-900"
                            : "border-stone-200 bg-stone-50 text-stone-400"
                        : "border-stone-200 bg-white text-[#111827] hover:border-amber-400"
                    }`}
                  >
                    {opt}
                  </motion.button>
                );
              })}
            </motion.div>
          )}

          {selectedFixIdx !== null && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={`rounded-xl border p-4 space-y-3 ${
                isCorrectFix
                  ? "border-emerald-200 bg-emerald-50"
                  : "border-rose-200 bg-rose-50"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {isCorrectFix ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#111827]">
                    {isCorrectFix ? "Myth Busted!" : "Not quite — here is why:"}
                  </p>
                  <p className="text-xs leading-relaxed text-stone-700">
                    {currentItem.explanation}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextRound}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-gray-800"
              >
                <span>
                  {roundIndex + 1 < totalRounds
                    ? "Next Myth"
                    : "See Final Score"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
