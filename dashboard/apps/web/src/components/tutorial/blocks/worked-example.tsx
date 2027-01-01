"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  Minus,
  Sparkles,
  X,
} from "lucide-react";
import type {
  RawWorkedExampleArgumentXrayVisual,
  RawWorkedExampleCalcStepsVisual,
  RawWorkedExampleCriteriaMatrixVisual,
  RawWorkedExampleGroupSlotItem,
  RawWorkedExampleGroupSlotVisual,
  RawWorkedExampleLogicChainVisual,
  RawWorkedExampleVisual,
} from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import type { TeachWorkedExampleBlockIR } from "@kg/tutorial/ir-types";
import { AnalysisSupplements } from "@/components/tutorial/analysis-supplements";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { SudokuGrid } from "@/components/tutorial/blocks/sudoku-grid";
import { Figure } from "@/components/tutorial/figure";
import { RichParagraph, RichText } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

type StudyStepViewMode = "all" | "step";
type VisualTone = "default" | "accent" | "positive" | "negative";

function toneBoxClass(tone: VisualTone | undefined): string {
  if (tone === "accent") return "border-accent/45 bg-accent-soft/50 text-ink";
  if (tone === "positive") return "border-positive/45 bg-positive-soft/50 text-ink";
  if (tone === "negative") return "border-negative/45 bg-negative-soft/50 text-ink";
  return "border-line bg-surface text-ink";
}

function toneBadgeClass(tone: VisualTone | undefined): string {
  if (tone === "accent") return "text-accent";
  if (tone === "positive") return "text-positive";
  if (tone === "negative") return "text-negative";
  return "text-subtle";
}

function GroupSlotChip({ item }: { item: RawWorkedExampleGroupSlotItem }) {
  const status = item.status ?? "fixed";
  const style =
    status === "overflow"
      ? "border-negative/50 bg-negative-soft text-negative font-medium"
      : status === "new"
        ? "border-accent/50 bg-accent-soft text-accent font-medium"
        : status === "pair"
          ? "border-dashed border-mark/55 bg-mark-soft text-mark"
          : status === "empty"
            ? "border-dashed border-line-strong bg-canvas text-subtle"
            : "border-line-strong bg-surface-2 text-ink";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[4px] border px-2 py-0.5 text-xs leading-5 tabular-nums",
        style,
      )}
    >
      {item.label}
    </span>
  );
}

function GroupSlotsVisual({
  visual,
}: {
  visual: RawWorkedExampleGroupSlotVisual;
}) {
  const colsClass =
    visual.groups.length >= 3
      ? "grid-cols-1 sm:grid-cols-3"
      : visual.groups.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1";

  return (
    <div className="rounded-control border border-line bg-canvas p-3 space-y-2.5">
      {visual.caption ? (
        <p className="text-2xs font-medium text-muted">{visual.caption}</p>
      ) : null}

      <div className={cn("grid gap-2.5", colsClass)}>
        {visual.groups.map((grp, idx) => (
          <div
            key={idx}
            className={cn(
              "rounded-control border bg-surface p-2.5 space-y-2",
              grp.overflow ? "border-negative/60 bg-negative-soft/30" : "border-line",
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-line pb-1.5">
              <span className="text-xs font-medium text-ink">{grp.name}</span>
              <span
                className={cn(
                  "font-mono text-2xs tabular-nums",
                  grp.overflow ? "font-medium text-negative" : "text-subtle",
                )}
              >
                {grp.capacity}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {grp.items.map((item, iIdx) => (
                <GroupSlotChip key={iIdx} item={item} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {visual.note ? (
        <p className="flex items-start gap-1.5 text-2xs leading-5 text-muted">
          <AlertTriangle
            className="mt-0.5 size-3.5 shrink-0 text-accent"
            strokeWidth={1.5}
            aria-hidden
          />
          <span>{visual.note}</span>
        </p>
      ) : null}
    </div>
  );
}

function CriteriaCellIcon({
  state,
}: {
  state: "pass" | "fail" | "na";
}) {
  if (state === "pass") {
    return (
      <span
        aria-label="符合"
        className="inline-flex size-5 items-center justify-center rounded-[3px] border border-positive/35 bg-positive-soft text-positive"
      >
        <Check className="size-3" strokeWidth={1.5} aria-hidden />
      </span>
    );
  }
  if (state === "fail") {
    return (
      <span
        aria-label="不符合"
        className="inline-flex size-5 items-center justify-center rounded-[3px] border border-negative/35 bg-negative-soft text-negative"
      >
        <X className="size-3" strokeWidth={1.5} aria-hidden />
      </span>
    );
  }
  return (
    <span
      aria-label="未涉及"
      className="inline-flex size-5 items-center justify-center rounded-[3px] border border-line bg-surface-2 text-subtle"
    >
      <Minus className="size-3" strokeWidth={1.5} aria-hidden />
    </span>
  );
}

function CriteriaMatrixVisual({
  visual,
}: {
  visual: RawWorkedExampleCriteriaMatrixVisual;
}) {
  return (
    <div className="rounded-control border border-line bg-canvas p-3 space-y-2">
      {visual.caption ? (
        <p className="text-2xs font-medium text-muted">{visual.caption}</p>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <caption className="sr-only">
            {visual.caption?.trim() || "选项判定矩阵"}
          </caption>
          <thead>
            <tr className="border-b border-line text-left text-2xs text-subtle">
              <th scope="col" className="py-1.5 pr-2 font-medium">选项</th>
              {visual.criteria.map((c, idx) => (
                <th
                  key={idx}
                  scope="col"
                  className="px-2 py-1.5 text-center font-medium"
                >
                  {c}
                </th>
              ))}
              <th scope="col" className="py-1.5 pl-2 font-medium">判定结论</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visual.rows.map((row) => (
              <tr
                key={row.optionKey}
                className={cn(
                  row.isAnswer ? "bg-positive-soft/45" : "bg-surface/60",
                )}
              >
                <td className="py-2 pr-2 align-middle font-medium text-ink whitespace-nowrap">
                  <span className="font-mono text-2xs text-subtle mr-1">
                    {row.optionKey}.
                  </span>
                  {row.label}
                </td>
                {row.checks.map((chk, cIdx) => (
                  <td key={cIdx} className="px-2 py-2 text-center align-middle">
                    <CriteriaCellIcon state={chk} />
                  </td>
                ))}
                <td
                  className={cn(
                    "py-2 pl-2 align-middle text-2xs leading-5",
                    row.isAnswer ? "font-medium text-positive" : "text-muted",
                  )}
                >
                  {row.verdict}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LogicChainVisual({
  visual,
}: {
  visual: RawWorkedExampleLogicChainVisual;
}) {
  return (
    <div className="rounded-control border border-line bg-canvas p-3 space-y-2">
      {visual.caption ? (
        <p className="text-2xs font-medium text-muted">{visual.caption}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {visual.nodes.map((node, idx) => (
          <div key={idx} className="flex items-center gap-2">
            {idx > 0 ? (
              <ArrowRight
                className="size-3.5 shrink-0 text-subtle"
                strokeWidth={1.5}
                aria-hidden
              />
            ) : null}
            <div
              className={cn(
                "rounded-[6px] border px-2.5 py-1.5 text-xs",
                toneBoxClass(node.tone),
              )}
            >
              <p className="font-medium leading-5">{node.label}</p>
              {node.detail ? (
                <p className="text-2xs leading-4 text-muted">{node.detail}</p>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {visual.note ? (
        <p className="text-2xs leading-5 text-muted">{visual.note}</p>
      ) : null}
    </div>
  );
}

function ArgumentXrayVisual({
  visual,
}: {
  visual: RawWorkedExampleArgumentXrayVisual;
}) {
  const colsClass =
    visual.cards.length >= 3
      ? "grid-cols-1 sm:grid-cols-3"
      : visual.cards.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1";

  return (
    <div className="rounded-control border border-line bg-canvas p-3 space-y-2">
      {visual.caption ? (
        <p className="text-2xs font-medium text-muted">{visual.caption}</p>
      ) : null}

      <div className={cn("grid gap-2", colsClass)}>
        {visual.cards.map((card, idx) => (
          <div
            key={idx}
            className={cn(
              "rounded-[6px] border p-2.5 space-y-1",
              toneBoxClass(card.tone),
            )}
          >
            <p
              className={cn(
                "text-2xs font-medium uppercase tracking-wide",
                toneBadgeClass(card.tone),
              )}
            >
              {card.role}
            </p>
            <p className="text-xs leading-5 text-ink">{card.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function CalcStepsVisual({
  visual,
}: {
  visual: RawWorkedExampleCalcStepsVisual;
}) {
  return (
    <div className="rounded-control border border-line bg-canvas p-3 space-y-2">
      {visual.caption ? (
        <p className="text-2xs font-medium text-muted">{visual.caption}</p>
      ) : null}

      <div className="space-y-1.5">
        {visual.items.map((item, idx) => (
          <div
            key={idx}
            className={cn(
              "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-[6px] border px-3 py-2 text-xs",
              toneBoxClass(item.tone),
            )}
          >
            <span
              className={cn(
                "text-2xs font-medium shrink-0",
                toneBadgeClass(item.tone),
              )}
            >
              {item.label}
            </span>
            <span className="font-mono text-xs tabular-nums text-ink flex-1 min-w-[140px]">
              {item.expr}
            </span>
            {item.note ? (
              <span className="text-2xs text-muted">{item.note}</span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function VisualDraftSlot({ visual }: { visual: RawWorkedExampleVisual }) {
  if (visual.kind === "group-slots") {
    return <GroupSlotsVisual visual={visual} />;
  }
  if (visual.kind === "criteria-matrix") {
    return <CriteriaMatrixVisual visual={visual} />;
  }
  if (visual.kind === "logic-chain") {
    return <LogicChainVisual visual={visual} />;
  }
  if (visual.kind === "argument-xray") {
    return <ArgumentXrayVisual visual={visual} />;
  }
  return <CalcStepsVisual visual={visual} />;
}

export function WorkedExampleBlock({
  block,
  courseKey,
  zoomable = false,
}: {
  block: TeachWorkedExampleBlockIR;
  courseKey: string;
  zoomable?: boolean;
}) {
  const [viewMode, setViewMode] = useState<StudyStepViewMode>("all");
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [stepRevealEarly, setStepRevealEarly] = useState(false);
  const [entryPointExpanded, setEntryPointExpanded] = useState(false);
  const [optionNotesExpanded, setOptionNotesExpanded] = useState(false);

  const { question, steps } = block;
  const safeIdx = Math.min(activeStepIdx, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIdx];
  const hasVisualOptions = question.options.some((opt) => Boolean(opt.media));
  const showAnswerSection =
    viewMode === "all" || safeIdx >= steps.length - 1 || stepRevealEarly;
  const hasOptionVerifyStep = steps.some(
    (step) =>
      /逐一核验|逐项核对|逐项匹配|逐项对照|逐项排雷|逐项排除|验证其余|选项核验|四项/u.test(
        step.title,
      ) || step.visual?.kind === "criteria-matrix",
  );
  const notedOptions = question.options.filter((opt) => opt.note !== undefined);
  const collapseDuplicateOptionNotes =
    viewMode === "all" && hasOptionVerifyStep && notedOptions.length > 0;

  return (
    <section
      data-worked-example
      className="riso-sheet space-y-5 p-5"
    >
      {/* ── 顶栏：母题精讲标题 + 双模式开关 ───────────────────────── */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-[4px] border border-accent/35 bg-accent-soft px-1.5 py-0.5 text-2xs font-medium text-accent">
              <Layers className="size-3" strokeWidth={1.5} aria-hidden />
              母题精讲
            </span>
            <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted">
              {question.sourceLabel}
            </span>
          </div>
          <h3 className="text-base font-medium leading-6 text-ink">
            {block.title}
          </h3>
          <p className="text-xs leading-5 text-muted">{block.teachingFocus}</p>
        </div>

        <div
          role="tablist"
          aria-label="母题推演视图切换"
          className="inline-flex shrink-0 rounded-control border border-line bg-surface-2 p-0.5 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "all"}
            onClick={() => setViewMode("all")}
            className={cn(
              "rounded-[4px] px-2.5 py-1 transition-colors",
              viewMode === "all"
                ? "bg-surface font-medium text-ink"
                : "text-muted hover:text-ink",
            )}
          >
            全步精讲
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "step"}
            onClick={() => {
              setViewMode("step");
              setStepRevealEarly(false);
              setEntryPointExpanded(false);
            }}
            className={cn(
              "rounded-[4px] px-2.5 py-1 transition-colors",
              viewMode === "step"
                ? "bg-surface font-medium text-ink"
                : "text-muted hover:text-ink",
            )}
          >
            逐帧演练（{steps.length}步）
          </button>
        </div>
      </header>

      {/* ── 原题干与选项区 ────────────────────────────────────────── */}
      <div className="space-y-3">
        {question.materialStem ? (
          <div className="rounded-control border border-line bg-surface-2/55 p-3.5 space-y-2">
            {question.materialTitle ? (
              <p className="text-2xs font-medium text-subtle">
                共用材料 · {question.materialTitle}
              </p>
            ) : null}
            <div className="text-xs leading-6 text-ink whitespace-pre-line">
              {typeof question.materialStem === "string" ? (
                question.materialStem
              ) : (
                <RichParagraph
                  tokens={question.materialStem}
                  courseKey={courseKey}
                  className="text-xs leading-6 text-ink"
                />
              )}
            </div>
            {question.materialStemTable ? (
              <DataTable table={question.materialStemTable} />
            ) : null}
            {question.materialStemMedia ? (
              <Figure
                media={question.materialStemMedia}
                tutorialKey={courseKey}
                zoomable={zoomable}
              />
            ) : null}
          </div>
        ) : null}

        <div className="rounded-control border border-line bg-canvas/70 p-3.5 space-y-3">
          <div className="text-sm leading-6 text-ink whitespace-pre-line">
            {typeof question.stem === "string" ? (
              question.stem
            ) : (
              <RichParagraph
                tokens={question.stem}
                courseKey={courseKey}
                className="text-sm leading-6 text-ink"
              />
            )}
          </div>

          {question.sudokuSpec ? (
            <SudokuGrid
              spec={question.sudokuSpec}
              interactive={false}
              submitted={true}
            />
          ) : question.stemTable ? (
            <DataTable table={question.stemTable} />
          ) : null}
          {question.stemMedia ? (
            <Figure
              media={question.stemMedia}
              tutorialKey={courseKey}
              zoomable={zoomable}
            />
          ) : null}

          {question.options.length > 0 ? (
            <ul
              className={cn(
                "grid gap-2 pt-1",
                hasVisualOptions
                  ? "grid-cols-2 sm:grid-cols-4"
                  : "grid-cols-1 sm:grid-cols-2",
              )}
            >
              {question.options.map((opt) => {
                const isAns = showAnswerSection && opt.key === question.answer;
                return (
                  <li
                    key={opt.key}
                    className={cn(
                      "rounded-[4px] border px-2.5 py-2 text-xs leading-5",
                      hasVisualOptions
                        ? "flex flex-col items-center gap-1.5 text-center"
                        : "flex items-start gap-2",
                      isAns
                        ? "border-positive/45 bg-positive-soft/50 text-ink"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-2xs font-medium shrink-0",
                        !hasVisualOptions && "mt-0.5",
                        isAns ? "text-positive" : "text-subtle",
                      )}
                    >
                      {opt.key}
                      {isAns && hasVisualOptions ? " ✓" : "."}
                    </span>
                    {opt.media ? (() => {
                      const optSrc = toAssetUrl(opt.media.src, courseKey);
                      const isSvg =
                        opt.media.mediaType === "image/svg+xml" ||
                        /\.svg(?:[?#].*)?$/iu.test(optSrc);
                      const isBlendableBitmap =
                        !isSvg &&
                        (opt.media.mediaType === "image/png" ||
                          opt.media.mediaType === "image/jpeg" ||
                          opt.media.mediaType === "image/webp" ||
                          /\.(?:png|jpe?g|webp)(?:[?#].*)?$/iu.test(optSrc));
                      return (
                        <div className="w-full rounded-[4px] border border-line bg-media-paper p-1.5">
                          <img
                            src={optSrc}
                            alt={opt.media.alt || `选项 ${opt.key}`}
                            loading="lazy"
                            decoding="async"
                            className={cn(
                              "mx-auto block max-h-24 w-auto max-w-full object-contain",
                              isBlendableBitmap && "media-bitmap-blend",
                            )}
                          />
                        </div>
                      );
                    })() : null}
                    {opt.text &&
                    (typeof opt.text === "string"
                      ? opt.text.trim().length > 0
                      : opt.text.some(
                          (t) =>
                            (typeof t.text === "string" &&
                              t.text.trim().length > 0) ||
                            Boolean(t.fraction) ||
                            Boolean(t.media),
                        )) ? (
                      <span className="min-w-0 flex-1">
                        {typeof opt.text === "string" ? (
                          opt.text
                        ) : (
                          <RichText tokens={opt.text} courseKey={courseKey} />
                        )}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </div>

      {/* ── 破题第一眼（切入点） ──────────────────────────────────── */}
      {block.entryPoint ? (
        showAnswerSection || entryPointExpanded ? (
          <div className="flex items-start gap-2 rounded-control border border-accent/30 bg-accent-soft/45 px-3.5 py-2.5 text-xs leading-5 text-ink">
            <Compass
              className="mt-0.5 size-3.5 shrink-0 text-accent"
              strokeWidth={1.5}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <span className="font-medium text-accent">破题第一眼：</span>
              <span>{block.entryPoint}</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-dashed border-line-strong bg-surface-2/40 px-3.5 py-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Compass
                className="size-3.5 shrink-0 text-subtle"
                strokeWidth={1.5}
                aria-hidden
              />
              破题第一眼已收起（防提前剧透结论，推演至最后一步自动展开）
            </span>
            <button
              type="button"
              onClick={() => setEntryPointExpanded(true)}
              className="inline-flex min-h-7 items-center rounded-control border border-line bg-surface px-2.5 py-0.5 text-2xs font-medium text-ink hover:border-accent/50 hover:text-accent"
            >
              查看破题提示
            </button>
          </div>
        )
      ) : null}

      {/* ── 推演拆解区：全步精讲 vs 逐帧演练 ─────────────────────── */}
      {viewMode === "all" ? (
        <ol className="space-y-4">
          {steps.map((step, idx) => (
            <li
              key={idx}
              className="rounded-control border border-line bg-surface p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex size-5 items-center justify-center rounded-full border border-accent/40 bg-accent-soft font-mono text-2xs font-medium tabular-nums text-accent">
                  {idx + 1}
                </span>
                <span className="text-sm font-medium text-ink">
                  {step.title}
                </span>
                {step.ruleTag ? (
                  <span className="rounded-[4px] border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-2xs text-accent">
                    {step.ruleTag}
                  </span>
                ) : null}
              </div>

              <div className="space-y-1.5 pl-7">
                {step.content.map((para, pIdx) => (
                  <RichParagraph
                    key={pIdx}
                    tokens={para}
                    courseKey={courseKey}
                    className="text-xs leading-6 text-muted"
                  />
                ))}
              </div>

              {step.visual ? (
                <div className="pl-0 sm:pl-7">
                  <VisualDraftSlot visual={step.visual} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {steps.map((step, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-xs tabular-nums transition-colors",
                    idx === safeIdx
                      ? "border-accent bg-accent-soft font-medium text-accent"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  <span>第 {idx + 1} 步</span>
                  <span className="hidden sm:inline">· {step.title}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-0.5 rounded-control border border-line bg-surface px-2 py-1 text-xs text-muted hover:text-ink disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" strokeWidth={1.5} aria-hidden />
                上一步
              </button>
              <button
                type="button"
                disabled={safeIdx >= steps.length - 1}
                onClick={() =>
                  setActiveStepIdx((i) => Math.min(steps.length - 1, i + 1))
                }
                className="inline-flex items-center gap-0.5 rounded-control border border-accent/40 bg-accent-soft px-2 py-1 text-xs font-medium text-accent hover:bg-accent hover:text-accent-ink disabled:opacity-40"
              >
                下一步
                <ChevronRight
                  className="size-3.5"
                  strokeWidth={1.5}
                  aria-hidden
                />
              </button>
            </div>
          </div>

          {currentStep ? (
            <div className="rounded-control border border-accent/35 bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex size-5 items-center justify-center rounded-full border border-accent/40 bg-accent-soft font-mono text-2xs font-medium tabular-nums text-accent">
                  {safeIdx + 1}
                </span>
                <span className="text-sm font-medium text-ink">
                  {currentStep.title}
                </span>
                {currentStep.ruleTag ? (
                  <span className="rounded-[4px] border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-2xs text-accent">
                    {currentStep.ruleTag}
                  </span>
                ) : null}
              </div>

              <div className="space-y-1.5">
                {currentStep.content.map((para, pIdx) => (
                  <RichParagraph
                    key={pIdx}
                    tokens={para}
                    courseKey={courseKey}
                    className="text-xs leading-6 text-muted"
                  />
                ))}
              </div>

              {currentStep.visual ? (
                <VisualDraftSlot visual={currentStep.visual} />
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* ── 图解 / 标注补充图（图形推理 & 资料分析） ─────────────── */}
      {(() => {
        if (!showAnswerSection) {
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-dashed border-line-strong bg-surface-2/40 px-3.5 py-2.5 text-xs text-muted">
              <span>
                逐帧演练中（第 {safeIdx + 1} / {steps.length} 步），推演至最后一步后自动揭晓答案与选项排雷
              </span>
              <button
                type="button"
                onClick={() => setStepRevealEarly(true)}
                className="inline-flex min-h-8 items-center rounded-control border border-line bg-surface px-2.5 py-1 text-2xs font-medium text-ink hover:border-accent/50 hover:text-accent"
              >
                提前揭晓答案
              </button>
            </div>
          );
        }
        return (
          <>
            {question.analysisSupplements && question.analysisSupplements.length > 0 ? (
              <div className="space-y-2">
                <p className="text-2xs font-medium text-subtle">老师标注图解</p>
                <AnalysisSupplements
                  supplements={question.analysisSupplements}
                  tutorialKey={courseKey}
                />
              </div>
            ) : null}

            {/* ── 答案锁定与选项排雷 ───────────────────────────────────── */}
            <div className="rounded-control border border-line bg-surface-2/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-ink">
                    答案锁定与选项排雷
                  </span>
                  {collapseDuplicateOptionNotes ? (
                    <button
                      type="button"
                      aria-expanded={optionNotesExpanded}
                      onClick={() => setOptionNotesExpanded((v) => !v)}
                      className="inline-flex min-h-7 items-center rounded-control border border-line bg-surface px-2 py-0.5 text-2xs text-muted hover:border-accent/50 hover:text-ink"
                    >
                      {optionNotesExpanded
                        ? "收起逐项速览"
                        : `上方步骤已核验 · 展开逐项速览（${notedOptions.length} 项）`}
                    </button>
                  ) : null}
                </div>
                <span className="rounded-[4px] border border-positive/40 bg-positive-soft px-2 py-0.5 font-mono text-2xs font-medium text-positive">
                  正确答案 {question.answer}
                </span>
              </div>

              {!collapseDuplicateOptionNotes || optionNotesExpanded ? (
                <ul className="space-y-1.5 text-xs leading-5">
                  {notedOptions.map((opt) => {
                    const isPos = opt.key === question.answer;
                    return (
                      <li
                        key={opt.key}
                        className={cn(
                          "flex items-start gap-2 rounded-[4px] border px-2.5 py-1.5",
                          isPos
                            ? "border-positive/35 bg-positive-soft/45 text-ink"
                            : "border-line bg-surface text-muted",
                        )}
                      >
                        <span
                          className={cn(
                            "font-mono text-2xs font-medium mt-0.5 shrink-0",
                            isPos ? "text-positive" : "text-negative",
                          )}
                        >
                          {opt.key}
                          {isPos ? " ✓" : " ✗"}
                        </span>
                        <span className="min-w-0 flex-1">
                          {typeof opt.note === "string" ? (
                            opt.note
                          ) : opt.note ? (
                            <RichText tokens={opt.note} courseKey={courseKey} />
                          ) : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>

            {/* ── 考场迁移收口 ─────────────────────────────────────────── */}
            <footer className="flex items-start gap-2 border-t border-line pt-3 text-xs leading-5 text-ink">
              <Sparkles
                className="mt-0.5 size-3.5 shrink-0 text-accent"
                strokeWidth={1.5}
                aria-hidden
              />
              <p>
                <span className="font-medium text-accent">考场迁移结论：</span>
                <span>{block.takeaway}</span>
              </p>
            </footer>
          </>
        );
      })()}
    </section>
  );
}
