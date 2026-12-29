"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import type { ShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal-meta";
import { saveArsenalSrsCard } from "@/components/shenlun/arsenal/arsenal-helpers";
import {
  advanceSessionQueue,
  computeNextSrsEntry,
  evaluatePhraseRecall,
  getArsenalCardStabilityDays,
  isFlashcardBackDuplicateOfInsert,
  previewArsenalSrsIntervals,
  type ArsenalSrsEntry,
  type ArsenalSrsQuality,
} from "@/lib/shenlun-arsenal-srs";
import { cn } from "@/lib/cn";

export function HomeDailyMicroRecall({
  cards,
  totalDue,
  initialSrsMap,
  examDate = null,
  onClose,
  onRated,
}: {
  cards: readonly ShenlunArsenalCard[];
  totalDue: number;
  initialSrsMap: Readonly<Record<string, ArsenalSrsEntry>>;
  examDate?: string | null;
  onClose: () => void;
  onRated: (cardId: string, entry: ArsenalSrsEntry, mastered: boolean) => void;
}) {
  const [queue, setQueue] = useState<string[]>(() => cards.map((c) => c.id));
  const [srsMap, setSrsMap] = useState<Record<string, ArsenalSrsEntry>>(() => ({
    ...initialSrsMap,
  }));
  const [reviewedCount, setReviewedCount] = useState(0);
  const [clearedCount, setClearedCount] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [recallInput, setRecallInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [nowTs] = useState(() => Date.now());

  const cardById = useMemo(
    () => new Map(cards.map((c) => [c.id, c])),
    [cards],
  );
  const activeCard = queue.length > 0 ? (cardById.get(queue[0]!) ?? null) : null;

  const isActivePhraseRecall = Boolean(
    activeCard &&
      (activeCard.category === "phrase-convert" ||
        activeCard.category === "paragraph-compress") &&
      activeCard.srsEligible === true &&
      !activeCard.id.startsWith("mistake-"),
  );
  const activeTargetMaxChars = activeCard?.targetMaxChars ?? null;
  const recallInputChars = recallInput.replace(/\s+/gu, "").length;

  const recallEvaluation = useMemo(() => {
    if (!activeCard || !isActivePhraseRecall || !recallInput.trim()) {
      return null;
    }
    return evaluatePhraseRecall(recallInput, activeCard.insertText);
  }, [activeCard, isActivePhraseRecall, recallInput]);

  const ratingPreviews = useMemo(
    () =>
      activeCard
        ? previewArsenalSrsIntervals(srsMap[activeCard.id], nowTs, { examDate })
        : null,
    [activeCard, examDate, nowTs, srsMap],
  );

  const handleRate = useCallback(
    (quality: ArsenalSrsQuality) => {
      if (!activeCard || saving) return;
      const ts = Date.now();
      const nextEntry = computeNextSrsEntry(
        srsMap[activeCard.id],
        quality,
        ts,
        { examDate },
      );
      const isMastered = quality === "good" || quality === "easy";
      setSrsMap((prev) => ({ ...prev, [activeCard.id]: nextEntry }));
      setReviewedCount((n) => n + 1);
      if (quality !== "again") {
        setClearedCount((n) => n + 1);
      }
      setQueue((prev) => advanceSessionQueue(prev, activeCard.id, quality, false));
      setFlipped(false);
      setRecallInput("");
      setSaving(true);
      onRated(activeCard.id, nextEntry, isMastered);
      void saveArsenalSrsCard(activeCard.id, nextEntry, isMastered).finally(
        () => {
          setSaving(false);
        },
      );
    },
    [activeCard, examDate, onRated, saving, srsMap],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (!activeCard) return;
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          target.type !== "checkbox" &&
          target.type !== "radio" &&
          target.type !== "button" &&
          target.type !== "submit") ||
        Boolean(target?.isContentEditable);
      if (isTextInput) return;

      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && e.key === "1") {
        e.preventDefault();
        handleRate("again");
      } else if (flipped && e.key === "2") {
        e.preventDefault();
        handleRate("hard");
      } else if (flipped && e.key === "3") {
        e.preventDefault();
        handleRate("good");
      } else if (flipped && e.key === "4") {
        e.preventDefault();
        handleRate("easy");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCard, flipped, handleRate, onClose]);

  const stabilityDays = activeCard
    ? getArsenalCardStabilityDays(srsMap[activeCard.id], nowTs)
    : null;
  const isDuplicateInsert = activeCard
    ? isFlashcardBackDuplicateOfInsert(
        activeCard.flashcardBack,
        activeCard.insertText,
      )
    : true;
  const progressTotal = Math.max(1, cards.length);
  const progressPct = Math.min(100, Math.round((clearedCount / progressTotal) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-micro-recall-title"
      data-daily-micro-recall-dialog
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="riso-card flex max-h-[calc(100vh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden bg-surface">
        {/* 顶栏 */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-line-strong bg-surface-2 px-4 py-3 sm:px-5">
          <div className="min-w-0 space-y-0.5">
            <h2
              id="daily-micro-recall-title"
              className="font-display text-sm font-bold text-ink sm:text-base"
            >
              今日 10 卡微默写（约 3 分钟）
            </h2>
            <p className="num text-2xs text-subtle">
              本轮进度 {clearedCount} / {cards.length} 张 · 累计翻评{" "}
              {reviewedCount} 次 · 全库到期 {totalDue} 张
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭每日微默写弹窗"
            className="riso-tool tap-control inline-flex size-9 shrink-0 items-center justify-center text-ink hover:bg-surface"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* 进度条 */}
        <div className="h-1.5 w-full bg-surface-2">
          <div
            className="h-full bg-riso-mint transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 主体 */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {activeCard ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-2xs">
                <span className="rounded-full border border-line-strong/40 bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                  {activeCard.subCategory}
                </span>
                <span className="text-subtle">{activeCard.domain}</span>
                {stabilityDays !== null ? (
                  <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-subtle">
                    稳定度 {stabilityDays} 天
                  </span>
                ) : null}
                <span className="ml-auto hidden font-mono text-2xs text-subtle sm:inline">
                  Space 翻面 · 1–4 评分 · Esc 关闭
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-2xs font-semibold text-mark">
                  {isActivePhraseRecall
                    ? "主动产出转化（先打字再翻面核对）"
                    : "先闭眼回想（考场主动提取）"}
                </p>
                <h3 className="whitespace-pre-line font-display text-base font-bold leading-relaxed text-ink sm:text-lg">
                  {activeCard.flashcardFront}
                </h3>

                {isActivePhraseRecall && !flipped ? (
                  <div className="space-y-1.5">
                    {activeTargetMaxChars ? (
                      <textarea
                        rows={3}
                        value={recallInput}
                        onChange={(e) => setRecallInput(e.target.value)}
                        placeholder={`压缩至 ${activeTargetMaxChars} 字以内（留硬事实、删口语铺垫）…`}
                        className="w-full rounded-control border border-line-strong bg-surface p-2.5 text-xs leading-6 text-ink placeholder:text-subtle"
                      />
                    ) : (
                      <input
                        type="text"
                        value={recallInput}
                        onChange={(e) => setRecallInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            setFlipped(true);
                          }
                        }}
                        placeholder="写下你的规范采分表达（回车翻面核对）…"
                        className="w-full rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                      />
                    )}
                    {activeTargetMaxChars ? (
                      <p
                        className={cn(
                          "num text-right font-mono text-2xs",
                          recallInputChars > activeTargetMaxChars
                            ? "font-bold text-negative"
                            : "text-positive",
                        )}
                      >
                        当前 {recallInputChars} / 红线 {activeTargetMaxChars} 字
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {flipped ? (
                <div className="space-y-3 border-t border-line pt-4">
                  {recallEvaluation ? (
                    <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          你的作答：{recallInput}
                        </span>
                        <span
                          className={cn(
                            "num rounded-full px-2 py-0.5 text-2xs font-bold",
                            recallEvaluation.ratio >= 0.6
                              ? "bg-positive/15 text-positive"
                              : recallEvaluation.ratio > 0
                                ? "bg-warning/15 text-warning"
                                : "bg-negative/15 text-negative",
                          )}
                        >
                          命中 {recallEvaluation.matchedTokens.length}/
                          {recallEvaluation.totalTokens}
                        </span>
                      </div>
                      {recallEvaluation.missingTokens.length > 0 ? (
                        <p className="text-2xs text-muted">
                          可补充：
                          <span className="font-semibold text-mark">
                            {recallEvaluation.missingTokens.join(" · ")}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="rounded-control border border-mark/30 bg-surface-2/80 p-3.5">
                    <p className="text-2xs font-bold text-mark">核心答案</p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">
                      {activeCard.flashcardBack}
                    </p>
                    {activeCard.usageTip &&
                    !activeCard.beforeAfterContrast &&
                    isDuplicateInsert ? (
                      <p className="mt-2 border-t border-line/70 pt-2 text-2xs text-muted">
                        {activeCard.usageTip}
                      </p>
                    ) : null}
                  </div>

                  {activeCard.beforeAfterContrast ||
                  activeCard.examSentenceDemo ? (
                    <div className="space-y-2 rounded-control border border-line bg-surface p-3 text-xs leading-6">
                      <p className="text-2xs font-bold text-accent">
                        真题短句嵌入示范 / 病句压缩对比
                      </p>
                      {activeCard.beforeAfterContrast ? (
                        <div className="space-y-1 rounded-control bg-surface-2/60 p-2.5 text-2xs leading-5">
                          <p className="text-muted">
                            <span className="mr-1.5 rounded bg-negative/12 px-1.5 py-0.5 font-semibold text-negative">
                              冗长原句
                            </span>
                            <span className="line-through">
                              {activeCard.beforeAfterContrast.bloated}
                            </span>
                          </p>
                          <p className="text-ink">
                            <span className="mr-1.5 rounded bg-positive/15 px-1.5 py-0.5 font-semibold text-positive">
                              压字高分
                            </span>
                            <strong>
                              {activeCard.beforeAfterContrast.compact}
                            </strong>
                          </p>
                        </div>
                      ) : null}
                      {activeCard.examSentenceDemo ? (
                        <p className="text-ink">
                          <span className="mr-1.5 font-semibold text-mark">
                            考场句嵌：
                          </span>
                          {activeCard.examSentenceDemo}
                        </p>
                      ) : null}
                    </div>
                  ) : !isDuplicateInsert ? (
                    <div className="rounded-control border border-line bg-surface p-3 text-xs leading-6 text-ink">
                      <p className="text-2xs font-semibold text-muted">
                        考场直接落地示范：
                      </p>
                      <p className="mt-1 whitespace-pre-line">
                        {activeCard.insertText}
                      </p>
                    </div>
                  ) : null}

                  <div className="grid gap-2 pt-1 sm:grid-cols-4">
                    <button
                      type="button"
                      data-micro-rate-btn="again"
                      disabled={saving}
                      onClick={() => handleRate("again")}
                      className="riso-tool tap-control inline-flex min-h-11 items-center justify-center gap-1 border-negative/40 px-2.5 py-2 text-xs font-semibold text-negative hover:bg-negative/10 disabled:opacity-60"
                    >
                      <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">[1] 生疏</span>
                    </button>
                    <button
                      type="button"
                      data-micro-rate-btn="hard"
                      disabled={saving}
                      onClick={() => handleRate("hard")}
                      className="riso-tool tap-control inline-flex min-h-11 items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold text-warning hover:bg-warning/10 disabled:opacity-60"
                    >
                      <Clock3 className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">
                        [2] 模糊 · {ratingPreviews?.hard.intervalDays ?? 2}d
                      </span>
                    </button>
                    <button
                      type="button"
                      data-micro-rate-btn="good"
                      disabled={saving}
                      onClick={() => handleRate("good")}
                      className="riso-pill tap-control inline-flex min-h-11 items-center justify-center gap-1 bg-riso-mint px-2.5 py-2 text-xs font-bold text-riso-ink disabled:opacity-60"
                    >
                      <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">
                        [3] 记牢 · {ratingPreviews?.good.intervalDays ?? 3}d
                      </span>
                    </button>
                    <button
                      type="button"
                      data-micro-rate-btn="easy"
                      disabled={saving}
                      onClick={() => handleRate("easy")}
                      className="riso-pill tap-control inline-flex min-h-11 items-center justify-center gap-1 bg-riso-butter px-2.5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-60"
                    >
                      <Sparkles className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">
                        [4] 秒背 · {ratingPreviews?.easy.intervalDays ?? 8}d
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    data-micro-flip-btn
                    onClick={() => setFlipped(true)}
                    className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-riso-butter px-6 py-2.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                  >
                    <Sparkles className="size-4" aria-hidden />
                    翻看答案与真题对比（Space）
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 py-6 text-center">
              <CheckCircle2 className="mx-auto size-10 text-positive" aria-hidden />
              <div className="space-y-1">
                <p className="font-display text-base font-bold text-ink">
                  {reviewedCount > 0
                    ? `今日微默写已完成（过关 ${clearedCount} 张 · 共翻评 ${reviewedCount} 次）`
                    : "当前没有待默写的到期卡片"}
                </p>
                <p className="text-xs text-muted">
                  已按 FSRS 记忆曲线自动排期写入本机档案。想继续冲刺可前往完整闪卡库。
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="riso-tool tap-control min-h-10 px-4 py-2 text-xs font-medium text-ink"
                >
                  返回申论工坊首页
                </button>
                <Link
                  href="/shenlun/arsenal?mode=flashcard"
                  onClick={onClose}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                >
                  打开完整闪卡库
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
