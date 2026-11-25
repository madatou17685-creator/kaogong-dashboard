"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Sparkles,
  XCircle,
} from "lucide-react";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { SudokuGrid } from "@/components/tutorial/blocks/sudoku-grid";
import { Figure } from "@/components/tutorial/figure";
import { RichParagraph } from "@/components/tutorial/rich-text";
import type { PracticeQueueItem } from "@/lib/practice-engine";
import { cn } from "@/lib/cn";

const TARGET_PACE_SEC = 15;

export function RecognitionDrillCard({
  item,
  courseTitle,
  indexLabel,
  answered,
  onSelectCategory,
  onNext,
}: {
  item: PracticeQueueItem;
  courseTitle: string;
  indexLabel: string;
  answered: {
    chosenKey: string;
    correct: boolean;
    durationMs: number;
  } | null;
  onSelectCategory: (
    chosenKey: string,
    correct: boolean,
    durationMs: number,
  ) => void;
  onNext: () => void;
}) {
  const { question, recognition } = item;
  const startedAtRef = useRef<number>(Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    startedAtRef.current = Date.now();
    setElapsedSec(0);
  }, [question.id]);

  useEffect(() => {
    if (answered) return;
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [answered, question.id]);

  // 快捷键 A-D 或 1-4 秒判作答；Enter 下一题
  useEffect(() => {
    if (!recognition) return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!answered) {
        const keyMap: Record<string, string> = {
          a: "A",
          b: "B",
          c: "C",
          d: "D",
          "1": "A",
          "2": "B",
          "3": "C",
          "4": "D",
        };
        const mapped = keyMap[event.key.toLowerCase()];
        if (mapped) {
          const opt = recognition.options.find((o) => o.key === mapped);
          if (opt) {
            event.preventDefault();
            onSelectCategory(
              opt.key,
              opt.categoryKey === recognition.correctCategoryKey,
              Math.max(0, Date.now() - startedAtRef.current),
            );
          }
        }
      } else if (event.key === "Enter") {
        event.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [answered, onNext, onSelectCategory, recognition]);

  if (!recognition) return null;

  const pacePct = Math.min(100, (elapsedSec / TARGET_PACE_SEC) * 100);
  const overtime = !answered && elapsedSec > TARGET_PACE_SEC;
  const lessonHref = `/tutorials/${question.courseKey}/${question.lessonId}`;

  return (
    <article
      data-recognition-question={question.id}
      className="space-y-4 rounded-card border border-line bg-surface p-5"
    >
      {/* 头部状态条 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-[2px] bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium num text-ink">
            {indexLabel}
          </span>
          <span className="rounded-[2px] border border-accent/30 bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent">
            {courseTitle} · 题型秒判（隐去原选项）
          </span>
          {answered ? (
            <span className="text-2xs text-subtle">{question.sourceLabel}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {!answered ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-mono text-xs num",
                overtime ? "text-warning font-medium" : "text-subtle",
              )}
            >
              <Clock className="size-3.5" aria-hidden />
              {elapsedSec}s / 建议 {TARGET_PACE_SEC}s
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-xs font-medium",
                answered.correct
                  ? "bg-positive-soft text-positive"
                  : "bg-negative-soft text-negative",
              )}
            >
              {answered.correct ? (
                <>
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  秒判命中 · {(answered.durationMs / 1000).toFixed(1)}s
                </>
              ) : (
                <>
                  <XCircle className="size-3.5" aria-hidden />
                  判错 · 正解 {recognition.correctCategoryLabel}
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* 15 秒识别节拍条 */}
      <div className="h-1 w-full overflow-hidden rounded-[2px] bg-surface-2">
        <div
          className={cn(
            "h-full transition-all duration-300",
            answered
              ? answered.correct
                ? "bg-positive"
                : "bg-negative"
              : overtime
                ? "bg-warning"
                : "bg-accent",
          )}
          style={{ width: `${answered ? 100 : pacePct}%` }}
        />
      </div>

      {/* 只展示题干、表格与图表（刻意隐藏题干方法标题与 4 个作答选项） */}
      <div className="space-y-3">
        {question.materialGroup ? (
          <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-3.5">
            <p className="text-2xs font-medium text-subtle">
              共用材料（第 {question.materialGroup.questionIndex}/
              {question.materialGroup.totalInGroup} 问）
            </p>
            {typeof question.materialGroup.stem === "string" ? (
              <div className="whitespace-pre-wrap text-[14.5px] leading-[1.85] text-ink">
                {question.materialGroup.stem}
              </div>
            ) : (
              <RichParagraph
                tokens={question.materialGroup.stem}
                courseKey={question.courseKey}
              />
            )}
            {question.materialGroup.stemTable ? (
              <DataTable table={question.materialGroup.stemTable} />
            ) : null}
          </div>
        ) : null}

        {question.stemMedia && question.stemMediaLayout === "above" ? (
          <Figure
            media={question.stemMedia}
            tutorialKey={question.courseKey}
            zoomable={Boolean(question.stemMedia)}
          />
        ) : null}

        {typeof question.stem === "string" ? (
          <div className="whitespace-pre-wrap text-[15px] leading-[1.9] text-ink">
            {question.stem}
          </div>
        ) : (
          <RichParagraph tokens={question.stem} courseKey={question.courseKey} />
        )}

        {question.sudokuSpec ? (
          <SudokuGrid
            spec={question.sudokuSpec}
            interactive={false}
            submitted={Boolean(answered)}
          />
        ) : question.stemTable ? (
          <DataTable table={question.stemTable} />
        ) : null}

        {question.stemMedia && question.stemMediaLayout !== "above" ? (
          <Figure
            media={question.stemMedia}
            tutorialKey={question.courseKey}
            zoomable={Boolean(question.stemMedia)}
          />
        ) : null}
      </div>

      {/* 4 选 1 互斥模型判定区 */}
      <div className="space-y-2 border-t border-line pt-4">
        <p className="text-xs font-medium text-muted">
          第一反应：这道题该用哪个解题模型？（键盘 A–D / 1–4 直选）
        </p>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {recognition.options.map((opt) => {
            const isCorrect = opt.categoryKey === recognition.correctCategoryKey;
            const isChosen = answered?.chosenKey === opt.key;
            let style =
              "border-line bg-surface hover:border-accent/50 hover:bg-surface-2/60";
            if (answered) {
              if (isCorrect) {
                style = "border-positive/60 bg-positive-soft";
              } else if (isChosen && !isCorrect) {
                style = "border-negative/60 bg-negative-soft";
              } else {
                style = "border-line bg-surface/60 opacity-65";
              }
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={Boolean(answered)}
                onClick={() =>
                  onSelectCategory(
                    opt.key,
                    isCorrect,
                    Math.max(0, Date.now() - startedAtRef.current),
                  )
                }
                className={cn(
                  "flex items-start gap-2.5 rounded-control border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  style,
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-[4px] border font-mono text-xs font-medium",
                    answered && isCorrect
                      ? "border-positive bg-positive text-accent-ink"
                      : answered && isChosen && !isCorrect
                        ? "border-negative bg-negative text-accent-ink"
                        : "border-line bg-surface-2 text-ink",
                  )}
                >
                  {opt.key}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{opt.label}</p>
                  {answered ? (
                    <p className="mt-0.5 text-xs leading-5 text-muted">
                      {opt.hint}
                    </p>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 提交后：揭示识别信号、原方法提示与回原课链接 */}
      {answered ? (
        <div className="space-y-3 rounded-control border border-line bg-surface-2/50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-accent">
              <Sparkles className="size-3.5" aria-hidden />
              考场识别信号（{item.lessonTitle}）
            </span>
            <Link
              href={lessonHref}
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              去原课学方法 / 做本题
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          {question.methodHintTitle ? (
            <p className="text-ink">解法定位：{question.methodHintTitle}</p>
          ) : null}

          {item.triggerSignals.length > 0 ? (
            <ul className="list-disc space-y-1 pl-4 text-muted">
              {item.triggerSignals.slice(0, 3).map((sig, i) => (
                <li key={i}>{sig}</li>
              ))}
            </ul>
          ) : null}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onNext}
              className="tap-control inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-1.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong"
            >
              下一题 (Enter)
              <ArrowRight className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
