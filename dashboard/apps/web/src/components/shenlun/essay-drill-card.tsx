"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Layers3,
  PenLine,
  RotateCcw,
  Wand2,
} from "lucide-react";
import {
  SHENLUN_ESSAY_THEME_TYPES,
  shenlunEssayReferenceSourceLabel,
  type ShenlunEssayDrill,
} from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunEssayQuestionView } from "@/lib/shenlun-essay-view";
import type { ShenlunEssayOutline } from "@/lib/shenlun-essay-outline";
import { buildProvinceHref } from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

function themeLabel(value: string): string {
  return value.trim().length > 0 ? value : "未判主题";
}

export function EssayDrillCard({
  question,
  drill,
  outline,
  written,
  reviewed,
  onUpdate,
  onClear,
}: {
  question: ShenlunEssayQuestionView;
  drill: ShenlunEssayDrill;
  outline: ShenlunEssayOutline | null;
  written: boolean;
  reviewed: boolean;
  onUpdate: (
    patch: Partial<Omit<ShenlunEssayOutline, "updatedAt">>,
  ) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [showReference, setShowReference] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const panelId = useId();
  const filled =
    outline !== null &&
    outline.themeType.trim().length > 0 &&
    outline.title.trim().length > 0 &&
    outline.thesis.trim().length > 0 &&
    outline.points.every((point) => point.trim().length > 0);
  const themeType = outline?.themeType ?? "";
  const title = outline?.title ?? "";
  const thesis = outline?.thesis ?? "";
  const points = outline?.points ?? ["", "", ""];

  const patch = (
    next: Partial<Omit<ShenlunEssayOutline, "updatedAt">>,
  ): void => {
    onUpdate(next);
  };

  return (
    <article
      data-shenlun-essay-card={question.year}
      data-shenlun-essay-question-key={question.questionKey}
      data-shenlun-essay-question-id={question.questionId}
      className="rounded-card border border-line bg-surface"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs num text-subtle">
              {question.year}
            </span>
            <span className="rounded-[3px] border border-line px-1.5 py-0.5 text-2xs text-muted">
              {drill.themeType}
            </span>
            {filled ? (
              <span className="inline-flex items-center gap-1 rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-2xs text-accent">
                <Check className="size-2.5" aria-hidden />
                已填提纲
              </span>
            ) : null}
            {written ? (
              <span className="rounded-[3px] border border-positive/30 bg-positive/10 px-1.5 py-0.5 text-2xs text-positive">
                已成文
              </span>
            ) : null}
            {reviewed ? (
              <span className="rounded-[3px] border border-line px-1.5 py-0.5 text-2xs text-muted">
                已复盘
              </span>
            ) : null}
          </div>
          <h2 className="mt-1.5 text-sm font-semibold text-ink">
            {question.title}
          </h2>
          <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-muted">
            {question.prompt}
          </p>
          <p className="mt-1 text-2xs text-subtle">
            {question.maxScore} 分 · {question.wordLimitLabel} · 采分点{" "}
            {question.pointLabels.length} 条
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          data-shenlun-essay-toggle={question.year}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
        >
          <PenLine className="size-3" aria-hidden />
          {open ? "收起提纲" : filled ? "改提纲" : "练提纲"}
          {open ? (
            <ChevronUp className="size-3" aria-hidden />
          ) : (
            <ChevronDown className="size-3" aria-hidden />
          )}
        </button>
      </div>

      {open ? (
        <div
          id={panelId}
          data-shenlun-essay-panel={question.year}
          className="border-t border-line px-4 pb-4 pt-3"
        >
          <p className="text-xs leading-5 text-subtle">
            先自己写，再对照参考；只保存在本机，不计入作答字数，也不进入题库统计。
          </p>

          <div className="mt-3 grid gap-3">
            <label className="grid gap-1 text-xs text-muted">
              主题类型
              <select
                value={themeType}
                onChange={(event) => patch({ themeType: event.target.value })}
                data-shenlun-essay-field="theme"
                className="min-h-10 rounded-md border border-line bg-surface-2 px-2 text-[13px] text-ink outline-none focus:border-accent/60"
              >
                <option value="">未判 / 先不选</option>
                {SHENLUN_ESSAY_THEME_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-xs text-muted">
              标题
              <input
                value={title}
                onChange={(event) => patch({ title: event.target.value })}
                data-shenlun-essay-field="title"
                placeholder="用题干关键词，写成「对策 + 影响」"
                className="min-h-10 rounded-md border border-line bg-surface-2 px-2 text-[13px] text-ink outline-none focus:border-accent/60"
              />
            </label>

            <label className="grid gap-1 text-xs text-muted">
              总论点
              <textarea
                value={thesis}
                onChange={(event) => patch({ thesis: event.target.value })}
                data-shenlun-essay-field="thesis"
                rows={2}
                placeholder="一句话：谁通过什么，达到什么；与标题同义"
                className="resize-y rounded-md border border-line bg-surface-2 px-2 py-1.5 text-[13px] leading-6 text-ink outline-none focus:border-accent/60"
              />
            </label>

            {points.map((point, index) => (
              <label
                key={index}
                className="grid gap-1 text-xs text-muted"
              >
                分论点 {index + 1}
                <input
                  value={point}
                  onChange={(event) => {
                    const next = [...points] as [string, string, string];
                    next[index] = event.target.value;
                    patch({ points: next });
                  }}
                  data-shenlun-essay-field={`point-${index + 1}`}
                  placeholder={
                    index === 0
                      ? "第一条：从题干或材料来的对策 / 影响"
                      : "与上一条同一句式，不重复"
                  }
                  className="min-h-10 rounded-md border border-line bg-surface-2 px-2 text-[13px] text-ink outline-none focus:border-accent/60"
                />
              </label>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowReference((value) => !value)}
              data-shenlun-essay-reference-toggle={question.year}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line bg-surface-2 px-2.5 text-xs text-muted hover:text-ink"
            >
              {showReference ? "收起参考" : "对照参考"}
            </button>
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    setConfirmClear(false);
                    setShowReference(false);
                  }}
                  data-shenlun-essay-clear-confirm={question.year}
                  className="inline-flex min-h-9 items-center rounded-md border border-negative/40 bg-negative/10 px-2.5 text-xs text-negative"
                >
                  确认清空
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-9 items-center rounded-md border border-line px-2.5 text-xs text-muted"
                >
                  取消
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                data-shenlun-essay-clear={question.year}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-2.5 text-xs text-muted hover:text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                清空
              </button>
            )}
            <Link
              href={buildProvinceHref("/shenlun/essay/train", drill.province, {
                question: question.questionKey,
              })}
              prefetch={false}
              data-shenlun-essay-train-link={question.year}
              className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2.5 text-xs font-medium text-accent hover:bg-accent/15"
            >
              <Layers3 className="size-3" aria-hidden />
              方法训练
            </Link>
            <Link
              href={buildProvinceHref("/shenlun/template", drill.province, {
                question: question.questionKey,
              })}
              prefetch={false}
              data-shenlun-essay-template={question.year}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-2.5 text-xs text-muted hover:text-ink"
            >
              <Wand2 className="size-3" aria-hidden />
              用模板
            </Link>
            <Link
              href={buildProvinceHref(
                `/shenlun/q/${question.paperId}/${question.questionId}`,
                drill.province,
              )}
              prefetch={false}
              data-shenlun-essay-write={question.year}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2.5 text-xs font-medium text-accent hover:bg-accent/15"
            >
              去写全文
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>

          {showReference ? (
            <div
              data-shenlun-essay-reference={question.year}
              className="mt-3 rounded-lg border border-accent/25 bg-accent/5 p-3"
            >
              <p className="text-2xs tracking-wide text-accent">
                参考提纲 · {shenlunEssayReferenceSourceLabel(drill.province)} ·
                非官方评分标准
              </p>
              <p className="mt-2 text-[13px] font-semibold text-ink">
                {drill.referenceTitle}
              </p>
              <p className="mt-1 text-[12px] leading-6 text-muted">
                {drill.referenceThesis}
              </p>
              <ol className="mt-2 space-y-1.5">
                {drill.referencePoints.map((point, index) => (
                  <li
                    key={point.text}
                    className="text-[12px] leading-6 text-muted"
                  >
                    <span className="mr-1 num text-subtle">
                      {index + 1}.
                    </span>
                    {point.text}
                  </li>
                ))}
              </ol>
              <p className="mt-2 border-t border-accent/20 pt-2 text-xs leading-5 text-subtle">
                {drill.note}
              </p>
              <ul className="mt-2 space-y-1 text-xs leading-5 text-muted">
                {drill.checks.map((check) => (
                  <li key={check} className="flex gap-1.5">
                    <span className="text-accent" aria-hidden>
                      ·
                    </span>
                    {check}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="mt-3 text-2xs leading-5 text-subtle">
            参考提纲不唯一：只对照「关键词有没有丢、分论点是否同一层」，不要照抄标题。
          </p>
        </div>
      ) : null}
    </article>
  );
}
