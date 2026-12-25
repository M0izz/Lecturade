"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Heart,
  Skull,
  Swords,
  Timer,
  Trophy,
} from "lucide-react";
import { AiRescuePanel } from "@/components/games/AiRescuePanel";
import {
  MASTERY_META,
  MASTERY_XP,
  scoreToMastery,
  type GameCompletionResult,
} from "@/lib/mastery";
import type { BossFightItem } from "@/lib/schemas";
import { playSfx } from "@/lib/sound";

interface BossFightProps {
  items: BossFightItem[];
  conceptTitle: string;
  conceptSummary?: string;
  onComplete: (result: GameCompletionResult) => void;
  onDoneClick: () => void;
  onReplay?: () => void;
}

const TOTAL_SECONDS = 55;
const MAX_HEARTS = 3;

export function BossFight({
  items,
  conceptTitle,
  conceptSummary,
  onComplete,
  onDoneClick,
  onReplay,
}: BossFightProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [bossHp, setBossHp] = useState(100);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [timedOut, setTimedOut] = useState(false);

  const hasReportedRef = useRef(false);
  const totalSteps = items.length;
  const currentItem = items[stepIndex];
  const isFinished = stepIndex >= totalSteps || hearts <= 0 || timedOut;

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
    () => Math.round((correctCount / Math.max(1, totalSteps)) * 100),
    [correctCount, totalSteps],
  );

  useEffect(() => {
    if (isFinished && !hasReportedRef.current) {
      hasReportedRef.current = true;
      playSfx(finalScore >= 50 ? "win" : "error");
      onComplete({
        scorePercent: finalScore,
        correctCount,
        totalCount: totalSteps,
      });
    }
  }, [isFinished, finalScore, correctCount, totalSteps, onComplete]);

  function handleAnswer(optionIdx: number) {
    if (selectedOption !== null || !currentItem) return;
    setSelectedOption(optionIdx);

    if (optionIdx === currentItem.correctIndex) {
      playSfx("match");
      const nextCorrect = correctCount + 1;
      setCorrectCount(nextCorrect);
      const damagePerHit = Math.ceil(100 / Math.max(1, totalSteps));
      setBossHp((prev) => Math.max(0, prev - damagePerHit));
    } else {
      playSfx("error");
      setHearts((prev) => Math.max(0, prev - 1));
    }
  }

  function handleNextStep() {
    playSfx("select");
    setStepIndex((prev) => prev + 1);
    setSelectedOption(null);
  }

  if (isFinished || !currentItem) {
    const won = bossHp <= 0 || correctCount >= 2;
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
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${
            won
              ? "bg-emerald-50 text-emerald-600 border-emerald-200"
              : "bg-rose-50 text-rose-600 border-rose-200"
          }`}
        >
          {won ? <Trophy className="h-7 w-7" /> : <Skull className="h-7 w-7" />}
        </motion.div>

        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
            {bossHp <= 0 ? "Boss Defeated!" : "Boss Fight Complete"}
          </p>
          <h3 className="font-mono text-4xl font-black text-[#111827]">
            {finalScore}%
          </h3>
          <p className="text-xs text-stone-600 sm:text-sm">
            Landed {correctCount}/{totalSteps} critical hits • Hearts:{" "}
            <span className="font-mono">
              {hearts}/{MAX_HEARTS}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-bold sm:text-sm ${meta.pillClass}`}
          >
            New Status: {meta.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-mono text-xs font-bold text-rose-700 sm:text-sm">
            +{xpEarned} XP
          </span>
        </div>

        {mastery === "red" && (
          <AiRescuePanel
            conceptTitle={conceptTitle}
            conceptSummary={conceptSummary}
            failedGame="bossFight"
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

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-1.5 text-rose-600">
            <Swords className="h-4 w-4" />
            <span>Boss: {conceptTitle}</span>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-1"
              aria-label={`Player hearts: ${hearts} of ${MAX_HEARTS}`}
            >
              {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
                <motion.div
                  key={idx}
                  animate={idx < hearts ? { scale: 1 } : { scale: 0.8, opacity: 0.35 }}
                >
                  <Heart
                    className={`h-4 w-4 ${
                      idx < hearts
                        ? "fill-rose-500 text-rose-500"
                        : "text-stone-300"
                    }`}
                  />
                </motion.div>
              ))}
            </div>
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

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase tracking-wider text-stone-500">
            <span>Boss HP</span>
            <span className="font-mono text-rose-600">{bossHp}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
            <motion.div
              animate={{ width: `${bossHp}%` }}
              transition={{ duration: 0.35 }}
              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-[#F97316]"
            />
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={stepIndex}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2 }}
          className="space-y-3.5"
        >
          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
              Stage {stepIndex + 1} of {totalSteps}
            </p>
            <p className="text-xs leading-relaxed text-stone-600">
              {currentItem.scenario}
            </p>
            <h3 className="text-sm font-bold text-[#111827] sm:text-base">
              {currentItem.question}
            </h3>
          </div>

          <div className="grid gap-2">
            {currentItem.options.map((opt, idx) => {
              const showResult = selectedOption !== null;
              const isChosen = selectedOption === idx;
              const isCorrect = idx === currentItem.correctIndex;

              return (
                <motion.button
                  key={idx}
                  type="button"
                  disabled={showResult}
                  whileTap={showResult ? undefined : { scale: 0.99 }}
                  onClick={() => handleAnswer(idx)}
                  animate={
                    showResult && isChosen && !isCorrect
                      ? { x: [0, -8, 8, -5, 5, 0] }
                      : { x: 0 }
                  }
                  className={`w-full rounded-xl border-2 px-4 py-2.5 text-left text-xs font-semibold transition sm:text-sm ${
                    showResult
                      ? isCorrect
                        ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                        : isChosen
                          ? "border-rose-400 bg-rose-50 text-rose-900"
                          : "border-stone-200 bg-stone-50 text-stone-400"
                      : "border-stone-200 bg-white text-[#111827] hover:border-orange-400"
                  }`}
                >
                  {opt}
                </motion.button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-gray-800"
            >
              <span>
                {stepIndex + 1 < totalSteps && hearts > 0
                  ? "Next Stage"
                  : "Finish Battle"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
