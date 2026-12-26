"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Info,
  ShieldAlert,
} from "lucide-react";
import type {
  EssayAnatomyDimension,
  MethodEssayAnatomyBlock,
} from "@kg/tutorial/shenlun-method";
import type {
  ShenlunLesson,
  ShenlunReferenceBlock,
} from "@kg/tutorial/shenlun-curriculum";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import { ShenlunWorkedTheater } from "@/components/shenlun/learn/shenlun-worked-theater";
import type { WorkedExampleLoadedItem } from "@/components/shenlun/learn/shenlun-guided-types";
import { cn } from "@/lib/cn";

const DynamicGongwenGridSpecimenCard = dynamic(
  () =>
    import("@/components/shenlun/gongwen-grid-specimen-card").then(
      (mod) => mod.GongwenGridSpecimenCard,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-busy="true"
        className="riso-sheet flex min-h-[460px] flex-col justify-between p-5 text-xs text-subtle"
      >
        <div className="space-y-3">
          <div className="h-4 w-48 rounded-control bg-surface-2" />
          <div className="flex flex-wrap gap-2">
            <div className="h-7 w-24 rounded-full bg-surface-2" />
            <div className="h-7 w-24 rounded-full bg-surface-2" />
            <div className="h-7 w-24 rounded-full bg-surface-2" />
          </div>
          <div className="h-72 w-full rounded-control border border-line bg-surface-2/60" />
        </div>
        <p className="pt-3">正在加载公文 25 格标准版式图鉴…</p>
      </div>
    ),
  },
);

const DynamicEssayOutlineTrainer = dynamic(
  () =>
    import("@/components/shenlun/essay-outline-trainer").then(
      (mod) => mod.EssayOutlineTrainer,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-busy="true"
        className="riso-sheet flex min-h-[460px] flex-col justify-between p-5 text-xs text-subtle"
      >
        <div className="space-y-3">
          <div className="h-4 w-56 rounded-control bg-surface-2" />
          <div className="h-24 w-full rounded-control border border-line bg-surface-2/60" />
          <div className="h-52 w-full rounded-control border border-line bg-surface-2/60" />
        </div>
        <p className="pt-3">正在加载 10 分钟大作文提纲快练…</p>
      </div>
    ),
  },
);

const ESSAY_DIM_META: Record<
  EssayAnatomyDimension,
  { label: string; style: string }
> = {
  thesis: {
    label: "立意总论",
    style: "bg-riso-butter/80 text-riso-ink border-b-2 border-line-strong",
  },
  opening: {
    label: "破题开头",
    style: "bg-accent/15 text-ink border-b-2 border-accent",
  },
  subpoints: {
    label: "分论点骨架",
    style: "bg-mark/15 text-ink border-b-2 border-mark font-medium",
  },
  evidence: {
    label: "例证与理证",
    style: "bg-positive/15 text-ink border-b-2 border-positive",
  },
  ending: {
    label: "回扣结尾",
    style: "bg-riso-mint/45 text-riso-ink border-b-2 border-mark",
  },
};

function EssayAnatomyReferenceView({
  block,
}: {
  block: MethodEssayAnatomyBlock;
}) {
  const [activeDim, setActiveDim] = useState<EssayAnatomyDimension | "all">(
    "thesis",
  );
  const [pickedNote, setPickedNote] = useState<{
    text: string;
    dim: EssayAnatomyDimension;
    note: string;
  } | null>(null);

  const dims: readonly EssayAnatomyDimension[] = [
    "thesis",
    "opening",
    "subpoints",
    "evidence",
    "ending",
  ];

  return (
    <section className="riso-sheet space-y-3.5 p-4 sm:p-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="rounded-full border border-line-strong/30 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
            五维范文透视
          </span>
          <span className="text-subtle">{block.sourceLabel}</span>
          <span className="font-medium text-mark">{block.themeTypeLabel}</span>
        </div>
        <h4 className="font-display text-base font-bold text-ink">
          {block.title}
        </h4>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={activeDim === "all"}
          onClick={() => setActiveDim("all")}
          className={cn(
            "riso-pill tap-compact px-2.5 py-1 text-xs",
            activeDim === "all"
              ? "bg-riso-mint font-bold text-riso-ink"
              : "bg-surface text-ink hover:bg-surface-2",
          )}
        >
          全维高亮
        </button>
        {dims.map((dim) => (
          <button
            key={dim}
            type="button"
            aria-pressed={activeDim === dim}
            onClick={() => setActiveDim(dim)}
            className={cn(
              "riso-pill tap-compact px-2.5 py-1 text-xs",
              activeDim === dim
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {ESSAY_DIM_META[dim].label}
          </button>
        ))}
      </div>

      {activeDim !== "all" ? (
        <p className="rounded-control border border-mark/30 bg-mark/8 px-3 py-2 text-xs leading-6 text-ink">
          <strong className="text-mark">
            {ESSAY_DIM_META[activeDim].label}点评：
          </strong>
          {block.dimensionSummaries[activeDim]}
        </p>
      ) : null}

      <div className="space-y-2.5 rounded-control border border-line bg-surface p-4">
        <h5 className="text-center font-display text-sm font-bold text-ink">
          {block.essayTitle}
        </h5>
        <div className="shenlun-scaled-text space-y-2.5 text-ink">
          {block.paragraphs.map((para) => (
            <div key={para.id} className="space-y-1">
              <span className="inline-block rounded bg-surface-2 px-1.5 py-0.5 font-mono text-2xs font-semibold text-subtle">
                {para.roleLabel}
              </span>
              <p>
                {para.sentences.map((sent, idx) => {
                  const show =
                    sent.dimension &&
                    (activeDim === "all" || activeDim === sent.dimension);
                  if (!show || !sent.dimension) {
                    return <span key={idx}>{sent.text}</span>;
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      data-inline-trigger="1"
                      onClick={() => {
                        if (sent.note && sent.dimension) {
                          setPickedNote({
                            text: sent.text,
                            dim: sent.dimension,
                            note: sent.note,
                          });
                        }
                      }}
                      className={cn(
                        "inline rounded-sm px-0.5 text-left transition-colors",
                        ESSAY_DIM_META[sent.dimension].style,
                      )}
                    >
                      {sent.text}
                    </button>
                  );
                })}
              </p>
            </div>
          ))}
        </div>
      </div>

      {pickedNote ? (
        <div className="rounded-control border border-line bg-surface-2/70 p-3 text-xs leading-6">
          <p className="font-semibold text-mark">
            [{ESSAY_DIM_META[pickedNote.dim].label}] 原句精解：
          </p>
          <p className="mt-1 text-ink">{pickedNote.note}</p>
        </div>
      ) : null}
    </section>
  );
}

function ReferenceBlockItem({ block }: { block: ShenlunReferenceBlock }) {
  switch (block.type) {
    case "table":
      return (
        <section className="riso-sheet space-y-2.5 p-4">
          <div>
            <h4 className="font-display text-sm font-bold text-ink">
              {block.title}
            </h4>
            {block.caption ? (
              <p className="mt-0.5 text-2xs text-muted">{block.caption}</p>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                {block.title || block.caption || "申论方法对照表"}
              </caption>
              <thead>
                <tr className="border-b-2 border-line-strong bg-surface-2">
                  {block.columns.map((col, idx) => (
                    <th
                      key={idx}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 font-bold text-ink"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {block.rows.map((row, ri) => (
                  <tr key={ri} className="hover:bg-surface-2/40">
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={cn(
                          "px-3 py-2 align-top leading-5",
                          ci === 0 ? "font-semibold text-ink" : "text-muted",
                        )}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      );

    case "compare":
      return (
        <section className="riso-sheet space-y-3 p-4">
          <div>
            <h4 className="font-display text-sm font-bold text-ink">
              {block.title}
            </h4>
            {block.subtitle ? (
              <p className="mt-0.5 text-2xs text-muted">{block.subtitle}</p>
            ) : null}
          </div>
          <div className="space-y-2.5">
            {block.pairs.map((pair, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-control border border-line bg-surface-2/40 p-3"
              >
                {pair.label ? (
                  <p className="font-mono text-2xs font-bold text-mark">
                    {pair.label}
                  </p>
                ) : null}
                <div className="grid gap-2.5 md:grid-cols-2">
                  <div
                    className={cn(
                      "rounded-control border p-2.5 text-xs leading-6",
                      block.leftTone === "negative"
                        ? "border-negative/30 bg-negative/5 text-muted"
                        : "border-line bg-surface text-ink",
                    )}
                  >
                    <p className="mb-0.5 text-2xs font-bold text-subtle">
                      {block.leftTitle}
                    </p>
                    <p>{pair.left}</p>
                  </div>
                  <div
                    className={cn(
                      "rounded-control border p-2.5 text-xs leading-6",
                      block.rightTone === "positive"
                        ? "border-positive/40 bg-positive/8 text-ink"
                        : "border-line bg-surface text-ink",
                    )}
                  >
                    <p className="mb-0.5 text-2xs font-bold text-mark">
                      {block.rightTitle}
                    </p>
                    <p>{pair.right}</p>
                  </div>
                </div>
                {pair.why ? (
                  <p className="text-2xs leading-5 text-muted">
                    <strong className="text-ink">拆解：</strong>
                    {pair.why}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      );

    case "rule-cards":
      return (
        <section className="space-y-2.5">
          <h4 className="font-display text-sm font-bold text-ink">
            {block.title}
          </h4>
          <div
            className={cn(
              "grid gap-3",
              block.columns === 3 ? "md:grid-cols-3" : "md:grid-cols-2",
            )}
          >
            {block.items.map((item, idx) => (
              <div key={idx} className="riso-sheet space-y-1.5 p-3.5">
                <span className="inline-block rounded-full border border-line bg-surface-2 px-2 py-0.5 font-mono text-2xs font-semibold text-mark">
                  {item.label}
                </span>
                <p className="text-xs font-bold text-ink">{item.title}</p>
                <p className="text-xs leading-5 text-muted">{item.detail}</p>
                {item.example ? (
                  <p className="rounded-control border border-line bg-surface-2/60 px-2 py-1 text-2xs leading-5 text-ink">
                    示例：{item.example}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      );

    case "steps":
      return (
        <section className="riso-sheet space-y-2.5 p-4">
          <h4 className="font-display text-sm font-bold text-ink">
            {block.title}
          </h4>
          <ol className="space-y-2">
            {block.steps.map((step, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-control border border-line bg-surface-2/50 p-3 text-xs"
              >
                <span className="num flex size-5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-riso-butter font-mono text-2xs font-bold text-riso-ink">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-bold text-ink">{step.title}</p>
                  <p className="leading-5 text-muted">{step.action}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      );

    case "callout": {
      const Icon =
        block.tone === "warning"
          ? AlertTriangle
          : block.tone === "tip"
            ? CheckCircle2
            : Info;
      return (
        <section
          className={cn(
            "riso-sheet space-y-2 p-4",
            block.tone === "warning" && "border-negative/40 bg-negative/5",
            block.tone === "tip" && "border-positive/40 bg-positive/5",
            block.tone === "rule" && "border-mark/40 bg-surface-2/50",
          )}
        >
          <h4
            className={cn(
              "flex items-center gap-1.5 text-xs font-bold",
              block.tone === "warning"
                ? "text-negative"
                : block.tone === "tip"
                  ? "text-positive"
                  : "text-mark",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {block.title}
          </h4>
          <ul className="space-y-1 text-xs leading-5 text-ink">
            {block.points.map((pt, idx) => (
              <li key={idx}>• {pt}</li>
            ))}
          </ul>
        </section>
      );
    }

    case "essay-anatomy":
      return <EssayAnatomyReferenceView block={block} />;
  }
}

/**
 * Tab 1「1 · 学方法」主渲染器（v5 范例驱动版）
 * 彻底砍掉旧版「30 秒题型识别卡」「痛点剖析长文」与「学后即测选择题」，
 * 改为「≤3 行极简动作条 + 1–2 道完整真题双栏逐刀演示剧场 + 公文 5 档 25 格视觉图鉴 + 可折叠速查规格表」。
 */
export function ShenlunTeachRenderer({
  lesson,
  workedExamples,
  defaultExampleIndex,
  initialOutlineDrafts = {},
  onGoToPractice,
}: {
  lesson: ShenlunLesson;
  workedExamples: readonly WorkedExampleLoadedItem[];
  defaultExampleIndex: number;
  initialOutlineDrafts?: Readonly<Record<string, SavedEssayOutlineDraft>>;
  onGoToPractice: () => void;
}) {
  const isFormatMainLesson = lesson.slug === "sl-09-gongwen-format-structure";

  return (
    <div className="space-y-3.5">
      {/* 1. 紧凑单行方法提示条（步骤与易错点按需展开，不挤占双栏首屏高度） */}
      <details
        data-action-strip
        className="group rounded-control border border-line bg-surface-2/60 px-3.5 py-2"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs">
          <span className="min-w-0 flex-1 truncate text-ink">
            <strong className="mr-2 font-mono text-mark">核心做法</strong>
            {lesson.actionStrip.principle}
          </span>
          <span className="shrink-0 font-medium text-muted group-open:text-ink">
            <span className="group-open:hidden">展开步骤与易错点 ▾</span>
            <span className="hidden group-open:inline">收起 ▴</span>
          </span>
        </summary>
        <div className="mt-2.5 space-y-2 border-t border-line pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {lesson.actionStrip.steps.map((step, idx) => (
              <span key={idx} className="inline-flex items-center gap-1">
                <span className="rounded-full bg-riso-butter/80 px-2.5 py-0.5 font-semibold text-riso-ink">
                  {step}
                </span>
                {idx < lesson.actionStrip.steps.length - 1 ? (
                  <ChevronRight
                    className="size-3 shrink-0 text-muted"
                    aria-hidden
                  />
                ) : null}
              </span>
            ))}
          </div>
          <p className="flex items-start gap-1.5 text-xs leading-5 text-negative">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>
              <strong>常见失分：</strong>
              {lesson.actionStrip.redLine}
            </span>
          </p>
        </div>
      </details>

      {/* 2. 公文格式专题课：置顶 5 档 25 格视觉格式图鉴（先看清 5 套占格版式，再看真题逐刀演示） */}
      {lesson.gongwenSpecimensDefaultTier && isFormatMainLesson ? (
        <DynamicGongwenGridSpecimenCard
          defaultTierId={lesson.gongwenSpecimensDefaultTier}
          heading="先看 5 套 25 格标准版式（支持「空白骨架 ↔ 真题满格」即时切换）"
        />
      ) : null}

      {/* 3. 核心主体：1–2 道完整真题双栏逐刀演示剧场 */}
      <ShenlunWorkedTheater
        lessonSlug={lesson.slug}
        workedExamples={workedExamples}
        defaultExampleIndex={defaultExampleIndex}
        onGoToPractice={onGoToPractice}
      />

      {/* 4. 公文拓展/短评课：可一键展开对照 5 档 25 格标准格式图鉴 */}
      {lesson.gongwenSpecimensDefaultTier && !isFormatMainLesson ? (
        <details className="riso-sheet p-4">
          <summary className="cursor-pointer select-none text-xs font-bold text-mark">
            展开对照：公文与应用文 5 档 25 格标准格式图鉴（默认定位本讲对应档位）
          </summary>
          <div className="mt-3">
            <DynamicGongwenGridSpecimenCard
              defaultTierId={lesson.gongwenSpecimensDefaultTier}
            />
          </div>
        </details>
      ) : null}

      {/* 5. 大作文第 1 讲内嵌：10 分钟真题手写提纲快练 */}
      {lesson.embedEssayOutlineTool ? (
        <details className="riso-sheet p-4">
          <summary className="cursor-pointer select-none text-xs font-bold text-mark">
            展开加练：10 分钟大作文真题手写提纲训（17 道真题实时扣词校验）
          </summary>
          <div className="mt-3">
            <DynamicEssayOutlineTrainer
              compact
              initialOutlineDrafts={initialOutlineDrafts}
              defaultQuestionKey={lesson.workedExamples[0]?.questionKey}
            />
          </div>
        </details>
      ) : null}

      {/* 6. 可选底部折叠：极简速查规格表（非核心说教，按需查阅） */}
      {lesson.referenceBlocks && lesson.referenceBlocks.length > 0 ? (
        <details className="riso-sheet p-4">
          <summary className="cursor-pointer select-none text-xs font-bold text-ink">
            展开本讲速查规格与结构对照（{lesson.referenceBlocks.length} 项辅助速查）
          </summary>
          <div className="mt-3.5 space-y-4">
            {lesson.referenceBlocks.map((block) => (
              <ReferenceBlockItem key={block.id} block={block} />
            ))}
          </div>
        </details>
      ) : null}

      <p className="text-xs leading-5 text-muted">
        材料说明：{lesson.sourceNote}
      </p>
    </div>
  );
}
