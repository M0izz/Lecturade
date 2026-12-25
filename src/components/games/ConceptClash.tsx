"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Flame, Timer, Trophy, XCircle, Zap } from "lucide-react";
import { AiRescuePanel } from "@/components/games/AiRescuePanel";
import {
  MASTERY_META,
  MASTERY_XP,
  scoreToMastery,
  type GameCompletionResult,
} from "@/lib/mastery";
import type { ConceptClashItem } from "@/lib/schemas";
import { playSfx } from "@/lib/sound";

interface CardEntry {
  pairIndex: number;
  text: string;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface ConceptClashProps {
  items: ConceptClashItem[];
  conceptTitle: string;
  conceptSummary?: string;
  onComplete: (result: GameCompletionResult) => void;
  onDoneClick: () => void;
  onReplay?: () => void;
}

const TOTAL_SECONDS = 45;

export function ConceptClash({
  items,
  conceptTitle,
  conceptSummary,
  onComplete,
  onDoneClick,
  onReplay,
}: ConceptClashProps) {
  const [terms] = useState<CardEntry[]>(() =>
    shuffleArray(items.map((item, idx) => ({ pairIndex: idx, text: item.term }))),
  );
  const [definitions] = useState<CardEntry[]>(() =>
    shuffleArray(
      items.map((item, idx) => ({ pairIndex: idx, text: item.definition })),
    ),
  );

  const [selectedTermIdx, setSelectedTermIdx] = useState<number | null>(null);
  const [selectedDefIdx, setSelectedDefIdx] = useState<number | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<number[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [shakeFlag, setShakeFlag] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "good" | "bad";
    text: string;
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);

  const hasReportedRef = useRef(false);
  const totalPairs = items.length;
  const allMatched = matchedPairs.length === totalPairs;
  const isFinished = allMatched || secondsLeft <= 0;

  useEffect(() => {
    if (isFinished) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isFinished]);

  const finalScore = useMemo(() => {
    const base = (matchedPairs.length / Math.max(1, totalPairs)) * 100;
    const penalty = mistakes * 12;
    return Math.max(0, Math.min(100, Math.round(base - penalty)));
  }, [matchedPairs.length, totalPairs, mistakes]);

  useEffect(() => {
    if (isFinished && !hasReportedRef.current) {
      hasReportedRef.current = true;
      playSfx(finalScore >= 50 ? "win" : "error");
      onComplete({
        scorePercent: finalScore,
        correctCount: matchedPairs.length,
        totalCount: totalPairs,
      });
    }
  }, [isFinished, finalScore, matchedPairs.length, totalPairs, onComplete]);

  function evaluatePair(termIdx: number, defIdx: number) {
    if (isFinished) return;
    if (termIdx === defIdx) {
      const nextMatched = [...matchedPairs, termIdx];
      const nextStreak = streak + 1;
      setMatchedPairs(nextMatched);
      setStreak(nextStreak);
      setBestStreak((prev) => Math.max(prev, nextStreak));
      playSfx("match");
      setFeedback({
        type: "good",
        text:
          nextStreak >= 2
            ? `COMBO ${nextStreak}x! Keep the momentum going!`
            : "Matched! Pair cleared.",
      });
      setSelectedTermIdx(null);
      setSelectedDefIdx(null);
    } else {
      setMistakes((prev) => prev + 1);
      setStreak(0);
      setShakeFlag(true);
      playSfx("error");
      setFeedback({
        type: "bad",
        text: "Mismatch! Streak reset — try another pair.",
      });
      window.setTimeout(() => {
        setShakeFlag(false);
        setSelectedTermIdx(null);
        setSelectedDefIdx(null);
      }, 360);
    }
  }

  function handleSelectTerm(pairIndex: number) {
    if (isFinished || matchedPairs.includes(pairIndex)) return;
    playSfx("select");
    if (selectedDefIdx !== null) {
      setSelectedTermIdx(pairIndex);
      evaluatePair(pairIndex, selectedDefIdx);
    } else {
      setSelectedTermIdx((prev) => (prev === pairIndex ? null : pairIndex));
    }
  }

  function handleSelectDef(pairIndex: number) {
    if (isFinished || matchedPairs.includes(pairIndex)) return;
    playSfx("select");
    if (selectedTermIdx !== null) {
      setSelectedDefIdx(pairIndex);
      evaluatePair(selectedTermIdx, pairIndex);
    } else {
      setSelectedDefIdx((prev) => (prev === pairIndex ? null : pairIndex));
    }
  }

  if (isFinished) {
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
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 border border-orange-200"
        >
          <Trophy className="h-7 w-7" />
        </motion.div>

        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
            Concept Clash Complete
          </p>
          <h3 className="font-mono text-4xl font-black text-[#111827]">
            {finalScore}%
          </h3>
          <p className="text-xs text-stone-600 sm:text-sm">
            Matched {matchedPairs.length}/{totalPairs} pairs • Best streak:{" "}
            <span className="font-mono font-bold text-amber-700">
              {bestStreak}x
            </span>{" "}
            • Mistakes: <span className="font-mono">{mistakes}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-xs font-bold sm:text-sm ${meta.pillClass}`}
          >
            New Status: {meta.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 font-mono text-xs font-bold text-orange-700 sm:text-sm">
            +{xpEarned} XP
          </span>
        </div>

        {mastery === "red" && (
          <AiRescuePanel
            conceptTitle={conceptTitle}
            conceptSummary={conceptSummary}
            failedGame="conceptClash"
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

  const timePct = Math.round((secondsLeft / TOTAL_SECONDS) * 100);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-orange-600">
            <Zap className="h-4 w-4" />
            <span>{conceptTitle}</span>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold">
            <motion.span
              key={streak}
              initial={{ scale: 1.2 }}
              animate={{ scale: 1 }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono ${
                streak >= 2
                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                  : "text-amber-700"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              {Math.max(1, streak)}x
            </motion.span>
            <span className="font-mono text-stone-600">
              {matchedPairs.length}/{totalPairs}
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
              secondsLeft <= 10 ? "bg-rose-500" : "bg-[#F97316]"
            }`}
            style={{ width: `${timePct}%` }}
          />
        </div>
      </div>

      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={feedback.text}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              feedback.type === "good"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {feedback.type === "good" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
            )}
            <span>{feedback.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        animate={shakeFlag ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
        transition={{ duration: 0.32 }}
        className="grid gap-3 sm:grid-cols-2"
      >
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            1. Pick a Term
          </p>
          {terms.map((card) => {
            const isMatched = matchedPairs.includes(card.pairIndex);
            const isSelected = selectedTermIdx === card.pairIndex;
            return (
              <motion.button
                key={`term-${card.pairIndex}`}
                whileTap={isMatched ? undefined : { scale: 0.98 }}
                type="button"
                disabled={isMatched}
                onClick={() => handleSelectTerm(card.pairIndex)}
                className={`w-full rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-bold transition sm:text-sm ${
                  isMatched
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-700 opacity-60"
                    : isSelected
                      ? "border-[#F97316] bg-orange-50 text-[#111827] shadow-sm"
                      : "border-stone-200 bg-white text-[#111827] hover:border-orange-300"
                }`}
              >
                {card.text}
              </motion.button>
            );
          })}
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            2. Match Definition
          </p>
          {definitions.map((card) => {
            const isMatched = matchedPairs.includes(card.pairIndex);
            const isSelected = selectedDefIdx === card.pairIndex;
            return (
              <motion.button
                key={`def-${card.pairIndex}`}
                whileTap={isMatched ? undefined : { scale: 0.98 }}
                type="button"
                disabled={isMatched}
                onClick={() => handleSelectDef(card.pairIndex)}
                className={`w-full rounded-xl border-2 px-3.5 py-2.5 text-left text-xs leading-relaxed font-medium transition ${
                  isMatched
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-700 opacity-60"
                    : isSelected
                      ? "border-[#F97316] bg-orange-50 text-[#111827] shadow-sm"
                      : "border-stone-200 bg-white text-stone-700 hover:border-orange-300"
                }`}
              >
                {card.text}
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
