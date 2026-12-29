"use client";

import { useEffect, useMemo } from "react";
import {
  CheckCircle2,
  Clock3,
  EyeOff,
  RotateCcw,
  Sparkles,
  Star,
} from "lucide-react";
import type {
  ArsenalCategory,
  ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal-meta";
import {
  buildClozeText,
  evaluatePhraseRecall,
  getArsenalCardDaysUntilDue,
  getArsenalCardStabilityDays,
  isFlashcardBackDuplicateOfInsert,
  previewArsenalSrsIntervals,
  type ArsenalSrsEntry,
  type ArsenalSrsQuality,
} from "@/lib/shenlun-arsenal-srs";
import { cn } from "@/lib/cn";

export function ArsenalFlashcardDeck({
  tab,
  effectiveQueueLength,
  sessionReviewedCount,
  activeFlashcard,
  srsMap,
  starredSet,
  nowTs,
  daysUntilExam,
  examDate,
  onlyHighRoiSrs,
  onlyDueOrUnmastered,
  clozeMode,
  flipped,
  recallInput,
  onToggleOnlyHighRoi,
  onToggleOnlyDue,
  onToggleCloze,
  onSetFlipped,
  onChangeRecallInput,
  onToggleStar,
  onRate,
  onBrowseAll,
  onBackToBrowse,
}: {
  tab: ArsenalCategory | "all" | "mine";
  effectiveQueueLength: number;
  sessionReviewedCount: number;
  activeFlashcard: ShenlunArsenalCard | null;
  srsMap: Readonly<Record<string, ArsenalSrsEntry>>;
  starredSet: ReadonlySet<string>;
  nowTs: number;
  daysUntilExam: number | null;
  examDate: string | null;
  onlyHighRoiSrs: boolean;
  onlyDueOrUnmastered: boolean;
  clozeMode: boolean;
  flipped: boolean;
  recallInput: string;
  onToggleOnlyHighRoi: (checked: boolean) => void;
  onToggleOnlyDue: (checked: boolean) => void;
  onToggleCloze: (checked: boolean) => void;
  onSetFlipped: (next: boolean | ((prev: boolean) => boolean)) => void;
  onChangeRecallInput: (val: string) => void;
  onToggleStar: (id: string) => void;
  onRate: (quality: ArsenalSrsQuality) => void;
  onBrowseAll: () => void;
  onBackToBrowse: () => void;
}) {
  const isActivePhraseRecall = Boolean(
    activeFlashcard &&
      (activeFlashcard.category === "phrase-convert" ||
        activeFlashcard.category === "paragraph-compress") &&
      activeFlashcard.srsEligible === true &&
      !activeFlashcard.id.startsWith("mistake-"),
  );
  const recallInputChars = recallInput.replace(/\s+/gu, "").length;
  const activeTargetMaxChars = activeFlashcard?.targetMaxChars ?? null;

  const recallEvaluation = useMemo(() => {
    if (!activeFlashcard || !isActivePhraseRecall || !recallInput.trim()) {
      return null;
    }
    return evaluatePhraseRecall(recallInput, activeFlashcard.insertText);
  }, [activeFlashcard, isActivePhraseRecall, recallInput]);

  const ratingPreviews = useMemo(
    () =>
      activeFlashcard
        ? previewArsenalSrsIntervals(srsMap[activeFlashcard.id], nowTs, {
            examDate,
          })
        : null,
    [activeFlashcard, examDate, nowTs, srsMap],
  );

  // 键盘快捷键：Space 翻面，1=生疏 2=模糊 3=记牢 4=秒背（仅在文本输入控件中放行，复选框绝不劫持 Space）
  useEffect(() => {
    if (!activeFlashcard) return;
    const onKeyDown = (e: KeyboardEvent) => {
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
        onSetFlipped((v) => !v);
      } else if (flipped && e.key === "1") {
        e.preventDefault();
        onRate("again");
      } else if (flipped && e.key === "2") {
        e.preventDefault();
        onRate("hard");
      } else if (flipped && e.key === "3") {
        e.preventDefault();
        onRate("good");
      } else if (flipped && e.key === "4") {
        e.preventDefault();
        onRate("easy");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeFlashcard, flipped, onRate, onSetFlipped]);

  const activeEntry = activeFlashcard ? srsMap[activeFlashcard.id] : undefined;
  const stabilityDays = getArsenalCardStabilityDays(activeEntry, nowTs);
  const daysUntilDue = getArsenalCardDaysUntilDue(activeEntry, nowTs);

  return (
    <section className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="num font-mono">
          {effectiveQueueLength > 0
            ? `本轮剩余 ${effectiveQueueLength} 张 · 已完成 ${sessionReviewedCount} 次（Space 翻面 · 1生疏 / 2模糊 / 3记牢 / 4秒背）`
            : sessionReviewedCount > 0
              ? `本轮待复习已全部清零（共复习 ${sessionReviewedCount} 次）`
              : "当前筛选下暂无待复习记忆卡"}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={onlyHighRoiSrs}
              onChange={(e) => {
                onToggleOnlyHighRoi(e.target.checked);
                e.currentTarget.blur();
              }}
            />
            只背高 ROI 记忆卡
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={onlyDueOrUnmastered}
              onChange={(e) => {
                onToggleOnlyDue(e.target.checked);
                e.currentTarget.blur();
              }}
            />
            只背到期卡
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={clozeMode}
              onChange={(e) => {
                onToggleCloze(e.target.checked);
                e.currentTarget.blur();
              }}
            />
            <EyeOff className="size-3.5 text-mark" aria-hidden />
            挖空自测
          </label>
        </div>
      </div>

      {onlyHighRoiSrs ? (
        <p className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-2xs text-muted">
          高 ROI 队列仅含：<strong>个人真题漏点 &amp; 星标好句</strong>、
          <strong>56 组大白话→规范词</strong>、
          <strong>8 组段落极限压字</strong>、
          <strong>34 组鲜活政策案例（含政治民生）</strong>与你手动星标的卡片；方法口诀与结构参考已自动排除（不占背诵精力）。
        </p>
      ) : null}

      {activeFlashcard ? (
        <article className="riso-card space-y-5 p-6">
          <div className="flex items-center justify-between gap-2 text-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                {activeFlashcard.subCategory}
              </span>
              <span className="text-subtle">{activeFlashcard.domain}</span>
              {stabilityDays !== null ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-subtle num">
                  记忆稳定度 {stabilityDays} 天
                </span>
              ) : null}
              {activeEntry ? (
                daysUntilDue === 0 ? (
                  <span className="rounded-full bg-negative/15 px-2 py-0.5 font-semibold text-negative">
                    {activeEntry.level === 0 ? "生疏重测" : "今日到期"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-subtle num">
                    <Clock3 className="size-3" aria-hidden />
                    预计 {daysUntilDue} 天后复习
                  </span>
                )
              ) : null}
              {daysUntilExam !== null &&
              daysUntilExam >= 1 &&
              daysUntilExam <= 30 ? (
                <span className="rounded-full border border-warning/40 bg-warning-soft px-2 py-0.5 font-semibold text-warning num">
                  考前 {daysUntilExam} 天冲刺收紧
                </span>
              ) : null}
            </div>
            {!activeFlashcard.id.startsWith("personal-") &&
            !activeFlashcard.id.startsWith("mistake-") &&
            !activeFlashcard.id.startsWith("anno-") ? (
              <button
                type="button"
                onClick={() => onToggleStar(activeFlashcard.id)}
                aria-label="星标收藏"
                className={cn(
                  "tap-expand inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs",
                  starredSet.has(activeFlashcard.id)
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "text-subtle hover:text-ink",
                )}
              >
                <Star className="size-3.5" aria-hidden />
                {starredSet.has(activeFlashcard.id) ? "已星标" : "星标"}
              </button>
            ) : null}
          </div>

          <div className="space-y-3 py-2">
            <p className="text-2xs font-semibold uppercase tracking-wider text-mark">
              {isActivePhraseRecall
                ? "主动产出转化（先打字再翻面核对）"
                : "先闭眼回想（考场主动提取）"}
            </p>
            <h3 className="whitespace-pre-line font-display text-lg font-bold leading-relaxed text-ink">
              {activeFlashcard.flashcardFront}
            </h3>

            {isActivePhraseRecall && !flipped ? (
              <div className="space-y-1.5">
                {activeTargetMaxChars ? (
                  <textarea
                    rows={3}
                    value={recallInput}
                    onChange={(e) => onChangeRecallInput(e.target.value)}
                    placeholder={`请将上文极限压缩至 ${activeTargetMaxChars} 字以内（留硬事实、删口语铺垫）…`}
                    className="w-full rounded-control border border-line-strong bg-surface p-2.5 text-xs leading-6 text-ink placeholder:text-subtle"
                  />
                ) : (
                  <input
                    type="text"
                    value={recallInput}
                    onChange={(e) => onChangeRecallInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onSetFlipped(true);
                      }
                    }}
                    placeholder="试着把上面的材料口语写成 15–25 字规范采分表达（回车翻面核对）…"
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

            {clozeMode && !flipped ? (
              <div className="rounded-control border border-dashed border-mark/40 bg-surface-2/60 p-3.5 text-xs leading-6 text-ink">
                <p className="mb-1 text-2xs font-semibold text-mark">
                  落地句挖空提示（试着补全空格内容）：
                </p>
                <p className="whitespace-pre-line">
                  {buildClozeText(activeFlashcard.insertText)}
                </p>
              </div>
            ) : null}
          </div>

          {flipped ? (
            <div className="space-y-3 border-t border-line pt-4">
              {recallEvaluation ? (
                <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      你的规范转化：{recallInput}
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
                      核心词命中 {recallEvaluation.matchedTokens.length}/
                      {recallEvaluation.totalTokens}
                    </span>
                  </div>
                  {recallEvaluation.missingTokens.length > 0 ? (
                    <p className="text-2xs text-muted">
                      可补充采分实词：
                      <span className="font-semibold text-mark">
                        {recallEvaluation.missingTokens.join(" · ")}
                      </span>
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="rounded-control border border-mark/30 bg-surface-2/80 p-4">
                <p className="text-2xs font-bold text-mark">核心答案</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">
                  {activeFlashcard.flashcardBack}
                </p>
                {activeFlashcard.usageTip &&
                !activeFlashcard.beforeAfterContrast &&
                isFlashcardBackDuplicateOfInsert(
                  activeFlashcard.flashcardBack,
                  activeFlashcard.insertText,
                ) ? (
                  <p className="mt-2 border-t border-line/70 pt-2 text-2xs text-muted">
                    {activeFlashcard.usageTip}
                  </p>
                ) : null}
              </div>
              {activeFlashcard.beforeAfterContrast ||
              activeFlashcard.examSentenceDemo ? (
                <div
                  data-arsenal-phrase-context
                  className="space-y-2.5 rounded-control border border-line bg-surface p-3.5 text-xs leading-6"
                >
                  <p className="text-2xs font-bold text-accent">
                    真题短句嵌入示范 / 病句压缩对比
                  </p>
                  {activeFlashcard.beforeAfterContrast ? (
                    <div className="space-y-1.5 rounded-control bg-surface-2/60 p-2.5 text-2xs leading-5">
                      <p className="text-muted">
                        <span className="mr-1.5 rounded bg-negative/12 px-1.5 py-0.5 font-semibold text-negative">
                          冗长原句
                        </span>
                        <span className="line-through">
                          {activeFlashcard.beforeAfterContrast.bloated}
                        </span>
                      </p>
                      <p className="text-ink">
                        <span className="mr-1.5 rounded bg-positive/15 px-1.5 py-0.5 font-semibold text-positive">
                          压字高分
                        </span>
                        <strong className="font-semibold">
                          {activeFlashcard.beforeAfterContrast.compact}
                        </strong>
                        <span className="num ml-1.5 font-mono text-positive">
                          （省{" "}
                          {Math.max(
                            1,
                            activeFlashcard.beforeAfterContrast.bloated.replace(/\s+/gu, "").length -
                              activeFlashcard.beforeAfterContrast.compact.replace(/\s+/gu, "").length,
                          )}{" "}
                          字）
                        </span>
                      </p>
                    </div>
                  ) : null}
                  {activeFlashcard.examSentenceDemo ? (
                    <p className="text-ink">
                      <span className="mr-1.5 font-semibold text-mark">
                        考场句嵌：
                      </span>
                      {activeFlashcard.examSentenceDemo}
                    </p>
                  ) : null}
                </div>
              ) : !isFlashcardBackDuplicateOfInsert(
                  activeFlashcard.flashcardBack,
                  activeFlashcard.insertText,
                ) ? (
                <div className="rounded-control border border-line bg-surface p-3.5 text-xs leading-6 text-muted">
                  <p className="font-semibold text-ink">考场直接落地示范：</p>
                  <p className="mt-1 whitespace-pre-line text-ink">
                    {activeFlashcard.insertText}
                  </p>
                </div>
              ) : null}
              <div className="grid gap-2 pt-2 sm:grid-cols-4">
                <button
                  type="button"
                  data-arsenal-rate-btn="again"
                  onClick={() => onRate("again")}
                  className="riso-tool tap-control inline-flex min-h-11 items-center justify-center gap-1 border-negative/40 px-2.5 py-2 text-xs font-semibold text-negative hover:bg-negative/10"
                >
                  <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                  <span className="num">[1] 生疏 · 2 张后</span>
                </button>
                <button
                  type="button"
                  data-arsenal-rate-btn="hard"
                  onClick={() => onRate("hard")}
                  className="riso-tool tap-control inline-flex min-h-11 items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold text-warning hover:bg-warning/10"
                >
                  <Clock3 className="size-3.5 shrink-0" aria-hidden />
                  <span className="num">
                    [2] 模糊 · {ratingPreviews?.hard.intervalDays ?? 2} 天后
                  </span>
                </button>
                <button
                  type="button"
                  data-arsenal-rate-btn="good"
                  onClick={() => onRate("good")}
                  className="riso-pill tap-control inline-flex min-h-11 items-center justify-center gap-1 bg-riso-mint px-3 py-2 text-xs font-bold text-riso-ink"
                >
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                  <span className="num">
                    [3] 记牢 · {ratingPreviews?.good.intervalDays ?? 3} 天后
                  </span>
                </button>
                <button
                  type="button"
                  data-arsenal-rate-btn="easy"
                  onClick={() => onRate("easy")}
                  className="riso-pill tap-control inline-flex min-h-11 items-center justify-center gap-1 bg-riso-butter px-3 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                >
                  <Sparkles className="size-3.5 shrink-0" aria-hidden />
                  <span className="num">
                    [4] 秒背 · {ratingPreviews?.easy.intervalDays ?? 8} 天后
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                data-arsenal-flip-btn
                onClick={() => onSetFlipped(true)}
                className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-riso-butter px-6 py-2.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                <Sparkles className="size-4" aria-hidden />
                翻看核心答案与落地示范（Space）
              </button>
            </div>
          )}
        </article>
      ) : (
        <div className="riso-sheet space-y-3 p-8 text-center">
          <CheckCircle2 className="mx-auto size-8 text-positive" aria-hidden />
          <p className="text-sm font-bold text-ink">
            {sessionReviewedCount > 0
              ? "本轮到期高 ROI 记忆卡已全部完成！"
              : "当前筛选条件下暂无到期记忆卡"}
          </p>
          <p className="text-xs text-muted">
            {onlyHighRoiSrs && tab === "theory-effect"
              ? "「政策理论」默认作为「纯速查参考卡」不进 SRS；如需强制闪卡浏览，可取消勾选上方「只背高 ROI 记忆卡」。"
              : "可以切换「全部」或取消「只背到期卡」浏览全量素材，也可以去真题考场继续做题沉淀新漏点。"}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onBrowseAll}
              className="riso-tool px-3.5 py-1.5 text-xs font-medium text-ink"
            >
              浏览全部卡片
            </button>
            <button
              type="button"
              onClick={onBackToBrowse}
              className="riso-pill bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink"
            >
              返回速查库
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
