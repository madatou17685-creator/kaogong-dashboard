"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Info,
  Lightbulb,
  Scissors,
  ShieldAlert,
} from "lucide-react";
import type {
  EssayAnatomyDimension,
  MaterialAnatomySegment,
  MaterialSegmentRole,
  MethodDraftDiffBlock,
  MethodEssayAnatomyBlock,
  MethodGongwenMatrixBlock,
  MethodMaterialAnatomyBlock,
  MethodMicroPracticeBlock,
} from "@kg/tutorial/shenlun-method";
import {
  getLessonMicroPractices,
  type ShenlunLesson,
  type ShenlunTeachBlock,
  type ShenlunTriggerCard,
} from "@kg/tutorial/shenlun-curriculum";
import { cn } from "@/lib/cn";

const MATERIAL_ROLE_STYLE: Record<MaterialSegmentRole, string> = {
  plain: "text-ink",
  signal: "rounded-sm bg-riso-butter/75 px-0.5 text-riso-ink border-b-2 border-mark",
  point: "rounded-sm bg-positive/15 px-0.5 text-ink border-b-2 border-positive font-medium",
  trap: "rounded-sm bg-negative/12 px-0.5 text-muted line-through decoration-negative/70",
};

const MATERIAL_ROLE_LABEL: Record<MaterialSegmentRole, string> = {
  plain: "常规语境",
  signal: "信号路标",
  point: "核心采分点",
  trap: "干扰陷阱（砍）",
};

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

const FORMAT_BADGE: Record<
  "required" | "optional" | "none",
  { label: string; cls: string }
> = {
  required: {
    label: "必写",
    cls: "border-line-strong bg-riso-butter text-riso-ink font-bold",
  },
  optional: {
    label: "视题干",
    cls: "border-line bg-surface-2 text-muted",
  },
  none: {
    label: "免写",
    cls: "border-line bg-surface text-subtle line-through",
  },
};

function TriggerCard({ card }: { card: ShenlunTriggerCard }) {
  return (
    <section
      data-trigger-card
      className="riso-sheet border-mark/45 p-4 sm:p-5"
    >
      <div className="flex items-start gap-2.5">
        <Compass className="mt-0.5 size-4 shrink-0 text-mark" aria-hidden />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[4px] bg-mark px-2 py-0.5 font-mono text-2xs font-semibold tracking-wide text-mark-ink">
              30 秒题型识别卡
            </span>
          </div>
          <p className="text-sm font-medium leading-6 text-ink">{card.summary}</p>

          {card.signals.length > 0 ? (
            <div className="space-y-1.5 border-t border-line pt-2.5">
              <p className="text-2xs font-semibold text-subtle">考场动作信号</p>
              <ul className="space-y-1.5 text-xs leading-6 text-muted">
                {card.signals.map((sig, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="font-mono font-bold text-accent">•</span>
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {card.redLines.length > 0 ? (
            <div className="rounded-control border border-warning/35 bg-warning-soft px-3.5 py-2.5 text-xs text-ink">
              <p className="flex items-center gap-1.5 font-semibold text-warning">
                <ShieldAlert className="size-3.5 shrink-0" aria-hidden />
                避坑红线
              </p>
              <ul className="mt-1.5 space-y-1 leading-5 text-muted">
                {card.redLines.map((line, idx) => (
                  <li key={idx}>• {line}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function MaterialAnatomyBlockView({
  block,
}: {
  block: MethodMaterialAnatomyBlock;
}) {
  const [xray, setXray] = useState(true);
  const annotated = block.segments.filter((s) => s.role !== "plain");
  const [selected, setSelected] = useState<MaterialAnatomySegment | null>(
    annotated[0] ?? null,
  );

  return (
    <section className="riso-sheet space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="rounded-full border border-line-strong/30 bg-riso-mint/40 px-2 py-0.5 font-bold text-riso-ink">
              真题切片解剖
            </span>
            <span className="text-subtle">{block.sourceLabel}</span>
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            {block.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setXray((v) => !v)}
          className={cn(
            "riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 text-xs font-medium",
            xray ? "border-mark bg-mark/10 text-mark" : "text-muted hover:text-ink",
          )}
        >
          {xray ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
          {xray ? "透视高亮中" : "开启切片透视"}
        </button>
      </div>

      <p className="rounded-control border border-line bg-surface-2/70 px-3.5 py-2.5 text-xs leading-6 text-ink">
        <strong className="text-mark">题干指令：</strong>
        {block.promptSummary}
      </p>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-full bg-positive" />
            核心采分点
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-full bg-riso-butter border border-mark" />
            信号路标
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-full bg-negative" />
            干扰陷阱（砍）
          </span>
          <span className="ml-auto">点击带色原文查看剖析</span>
        </div>

        <div className="shenlun-scaled-text rounded-control border border-line bg-surface p-4 text-ink">
          {block.segments.map((seg, idx) => {
            if (!xray || seg.role === "plain") {
              return <span key={idx}>{seg.text}</span>;
            }
            const active = selected?.text === seg.text;
            return (
              <button
                key={idx}
                type="button"
                data-inline-trigger="1"
                onClick={() => setSelected(seg)}
                className={cn(
                  "inline text-left transition-colors",
                  MATERIAL_ROLE_STYLE[seg.role],
                  active && "ring-2 ring-line-strong",
                )}
              >
                {seg.text}
              </button>
            );
          })}
        </div>

        {xray && selected ? (
          <div className="rounded-control border border-line bg-surface-2/70 p-3.5 text-xs leading-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line-strong/30 bg-surface px-2 py-0.5 text-2xs font-bold text-ink">
                {MATERIAL_ROLE_LABEL[selected.role]}
              </span>
              {selected.tag ? (
                <span className="font-semibold text-mark">{selected.tag}</span>
              ) : null}
            </div>
            {selected.note ? (
              <p className="mt-1.5 text-ink">{selected.note}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="flex items-start gap-2 rounded-control border-l-4 border-mark bg-surface-2/60 px-3.5 py-2 text-xs leading-6 text-ink">
        <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-mark" aria-hidden />
        <span>
          <strong>本片收获：</strong>
          {block.takeaway}
        </span>
      </p>
    </section>
  );
}

function DraftDiffBlockView({ block }: { block: MethodDraftDiffBlock }) {
  const beforeLen = block.beforeText.replace(/\s+/gu, "").length;
  const afterLen = block.afterText.replace(/\s+/gu, "").length;
  const delta = beforeLen - afterLen;

  return (
    <section className="riso-sheet space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong/30 bg-riso-coral/35 px-2 py-0.5 font-bold text-riso-ink">
              <Scissors className="size-3" aria-hidden />
              红笔改写对照
            </span>
            <span className="text-subtle">{block.wordLimitNote}</span>
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            {block.title}
          </h3>
          {block.subtitle ? (
            <p className="text-xs text-muted">{block.subtitle}</p>
          ) : null}
        </div>
        {delta > 0 ? (
          <span className="num rounded-full border border-positive/40 bg-positive/10 px-2.5 py-1 font-mono text-2xs font-bold text-positive">
            净挤水分 -{delta} 字
          </span>
        ) : null}
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2">
        <div className="space-y-2 rounded-control border border-negative/30 bg-negative/5 p-3.5">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-bold text-negative">{block.beforeLabel}</span>
            <span className="num font-mono text-subtle">{beforeLen} 字</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-6 text-muted">
            {block.beforeText}
          </p>
        </div>

        <div className="space-y-2 rounded-control border border-positive/40 bg-positive/5 p-3.5">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-bold text-positive">{block.afterLabel}</span>
            <span className="num font-mono text-ink">{afterLen} 字</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-6 text-ink">
            {block.afterText}
          </p>
        </div>
      </div>

      {block.cuts.length > 0 ? (
        <div className="space-y-1.5 rounded-control border border-line bg-surface-2/60 p-3.5">
          <p className="text-2xs font-bold text-ink">逐刀改写拆解</p>
          <ul className="space-y-1.5 text-xs leading-6 text-muted">
            {block.cuts.map((cut, idx) => (
              <li key={idx}>
                <strong className="text-mark">{cut.step}：</strong>
                {cut.detail}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function GongwenMatrixBlockView({
  block,
}: {
  block: MethodGongwenMatrixBlock;
}) {
  const [selectedId, setSelectedId] = useState(block.genres[0]?.id ?? "");
  const active =
    block.genres.find((g) => g.id === selectedId) ?? block.genres[0];

  if (!active) return null;

  return (
    <section className="riso-sheet space-y-4 p-5">
      <div className="space-y-1">
        <span className="inline-flex rounded-full border border-line-strong/30 bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
          交互公文图谱 · {block.genres.length} 大高频文种
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          {block.title}
        </h3>
        {block.subtitle ? (
          <p className="text-xs text-muted">{block.subtitle}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {block.genres.map((g) => {
          const isCurrent = g.id === active.id;
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => setSelectedId(g.id)}
              className={cn(
                "riso-pill tap-control px-3 py-1 text-xs transition-colors",
                isCurrent
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "bg-surface font-medium text-ink hover:bg-surface-2",
              )}
            >
              {g.name}
            </button>
          );
        })}
      </div>

      <div className="space-y-3.5 rounded-control border border-line bg-surface-2/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-base font-bold text-ink">
              {active.name}
            </h4>
            <p className="text-2xs text-subtle">
              {active.category} · {active.frequencyNote}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-2xs">
            {(
              [
                ["标题", active.format.title],
                ["称谓", active.format.salutation],
                ["落款", active.format.signature],
                ["日期", active.format.date],
              ] as const
            ).map(([label, state]) => (
              <span
                key={label}
                className={cn(
                  "rounded-full border px-2 py-0.5",
                  FORMAT_BADGE[state].cls,
                )}
              >
                {label}：{FORMAT_BADGE[state].label}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs leading-6 text-ink">
          <strong className="text-mark">语体与受众：</strong>
          {active.tone}
        </p>

        <div className="space-y-1.5">
          <p className="text-2xs font-bold text-ink">标准正文骨架</p>
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-6 text-muted">
            {active.structure.map((st, idx) => (
              <li key={idx}>{st}</li>
            ))}
          </ol>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-control border border-line bg-surface px-3 py-2 text-xs">
            <span className="font-semibold text-mark">示范标题：</span>
            <span className="text-ink">{active.exampleTitle}</span>
          </div>
          <div className="rounded-control border border-negative/30 bg-negative/8 px-3 py-2 text-xs text-negative">
            <strong>高频失分雷：</strong>
            {active.pitfall}
          </div>
        </div>
      </div>
    </section>
  );
}

function EssayAnatomyBlockView({ block }: { block: MethodEssayAnatomyBlock }) {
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
    <section className="riso-sheet space-y-4 p-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="rounded-full border border-line-strong/30 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
            五维范文透视
          </span>
          <span className="text-subtle">{block.sourceLabel}</span>
          <span className="text-mark font-medium">{block.themeTypeLabel}</span>
        </div>
        <h3 className="font-display text-base font-bold text-ink">
          {block.title}
        </h3>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={activeDim === "all"}
          onClick={() => setActiveDim("all")}
          className={cn(
            "riso-pill tap-control px-3 py-1 text-xs",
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
              "riso-pill tap-control px-3 py-1 text-xs",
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
        <p className="rounded-control border border-mark/30 bg-mark/8 px-3.5 py-2.5 text-xs leading-6 text-ink">
          <strong className="text-mark">
            {ESSAY_DIM_META[activeDim].label}点评：
          </strong>
          {block.dimensionSummaries[activeDim]}
        </p>
      ) : null}

      <div className="space-y-3 rounded-control border border-line bg-surface p-4">
        <h4 className="text-center font-display text-base font-bold text-ink">
          {block.essayTitle}
        </h4>
        <div className="shenlun-scaled-text space-y-3 text-ink">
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

function TeachBlockItem({ block }: { block: ShenlunTeachBlock }) {
  switch (block.type) {
    case "prose":
      return (
        <section className="riso-sheet space-y-3 p-5">
          <h3 className="font-display text-base font-bold text-ink">
            {block.title}
          </h3>
          {block.lead ? (
            <p className="text-sm font-medium leading-6 text-mark">
              {block.lead}
            </p>
          ) : null}
          <div className="shenlun-scaled-text space-y-2.5 text-ink">
            {block.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </section>
      );

    case "steps":
      return (
        <section className="riso-sheet space-y-3.5 p-5">
          <div>
            <h3 className="font-display text-base font-bold text-ink">
              {block.title}
            </h3>
            {block.subtitle ? (
              <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
            ) : null}
          </div>
          <ol className="space-y-2.5">
            {block.steps.map((step, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 rounded-control border border-line bg-surface-2/50 p-3.5"
              >
                <span className="num flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-riso-butter font-mono text-xs font-bold text-riso-ink">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-ink">{step.title}</p>
                  <p className="text-xs leading-6 text-muted">{step.action}</p>
                  {step.tip ? (
                    <p className="text-2xs font-medium text-mark">
                      提示：{step.tip}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      );

    case "rule-cards":
      return (
        <section className="space-y-3">
          <div>
            <h3 className="font-display text-base font-bold text-ink">
              {block.title}
            </h3>
            {block.subtitle ? (
              <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
            ) : null}
          </div>
          <div
            className={cn(
              "grid gap-3.5",
              block.columns === 3 ? "md:grid-cols-3" : "md:grid-cols-2",
            )}
          >
            {block.items.map((item, idx) => (
              <div key={idx} className="riso-sheet space-y-2 p-4">
                <span className="inline-block rounded-full border border-line bg-surface-2 px-2 py-0.5 font-mono text-2xs font-semibold text-mark">
                  {item.label}
                </span>
                <h4 className="text-sm font-bold text-ink">{item.title}</h4>
                <p className="text-xs leading-6 text-muted">{item.detail}</p>
                {item.example ? (
                  <p className="rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5 text-2xs leading-5 text-ink">
                    示例：{item.example}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      );

    case "compare":
      return (
        <section className="riso-sheet space-y-3.5 p-5">
          <div>
            <h3 className="font-display text-base font-bold text-ink">
              {block.title}
            </h3>
            {block.subtitle ? (
              <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
            ) : null}
          </div>
          <div className="space-y-3">
            {block.pairs.map((pair, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3.5"
              >
                {pair.label ? (
                  <p className="font-mono text-2xs font-bold text-mark">
                    {pair.label}
                  </p>
                ) : null}
                <div className="grid gap-3 md:grid-cols-2">
                  <div
                    className={cn(
                      "rounded-control border p-3 text-xs leading-6",
                      block.leftTone === "negative"
                        ? "border-negative/30 bg-negative/5 text-muted"
                        : block.leftTone === "positive"
                          ? "border-positive/35 bg-positive/5 text-ink"
                          : "border-line bg-surface text-ink",
                    )}
                  >
                    <p className="mb-1 text-2xs font-bold text-subtle">
                      {block.leftTitle}
                    </p>
                    <p>{pair.left}</p>
                  </div>
                  <div
                    className={cn(
                      "rounded-control border p-3 text-xs leading-6",
                      block.rightTone === "positive"
                        ? "border-positive/40 bg-positive/8 text-ink"
                        : block.rightTone === "negative"
                          ? "border-negative/30 bg-negative/5 text-muted"
                          : "border-line bg-surface text-ink",
                    )}
                  >
                    <p className="mb-1 text-2xs font-bold text-mark">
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

    case "table":
      return (
        <section className="riso-sheet space-y-3 p-5">
          <div>
            <h3 className="font-display text-base font-bold text-ink">
              {block.title}
            </h3>
            {block.caption ? (
              <p className="mt-0.5 text-xs text-muted">{block.caption}</p>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-line-strong bg-surface-2">
                  {block.columns.map((col, idx) => (
                    <th
                      key={idx}
                      className="px-3 py-2.5 font-bold text-ink whitespace-nowrap"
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
                          "px-3 py-2.5 leading-5 align-top",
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
            "riso-sheet space-y-2.5 p-4 sm:p-5",
            block.tone === "warning" && "border-negative/40 bg-negative/5",
            block.tone === "tip" && "border-positive/40 bg-positive/5",
            block.tone === "rule" && "border-mark/40 bg-surface-2/50",
          )}
        >
          <h3
            className={cn(
              "flex items-center gap-2 text-sm font-bold",
              block.tone === "warning"
                ? "text-negative"
                : block.tone === "tip"
                  ? "text-positive"
                  : "text-mark",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {block.title}
          </h3>
          <ul className="space-y-1.5 text-xs leading-6 text-ink">
            {block.points.map((pt, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="font-mono text-subtle">•</span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "material-anatomy":
      return <MaterialAnatomyBlockView block={block} />;
    case "draft-diff":
      return <DraftDiffBlockView block={block} />;
    case "gongwen-matrix":
      return <GongwenMatrixBlockView block={block} />;
    case "essay-anatomy":
      return <EssayAnatomyBlockView block={block} />;
  }
}

function MicroPracticeQuizCard({
  block,
}: {
  block: MethodMicroPracticeBlock;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);

  const toggleOption = (key: string) => {
    if (revealed) return;
    if (block.mode === "single") {
      setSelected([key]);
      setRevealed(true);
    } else {
      setSelected((cur) =>
        cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key],
      );
    }
  };

  const answerSet = new Set(block.answers);
  const isCorrect =
    revealed &&
    selected.length === block.answers.length &&
    selected.every((k) => answerSet.has(k));

  return (
    <article className="riso-sheet space-y-3 border-line-strong/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {block.badge} · {block.mode === "multiple" ? "多选判别" : "单选快测"}
          </span>
          <h4 className="font-display text-sm font-bold text-ink">
            {block.title}
          </h4>
        </div>
        {revealed ? (
          <button
            type="button"
            onClick={() => {
              setSelected([]);
              setRevealed(false);
            }}
            className="text-2xs font-medium text-muted hover:text-ink"
          >
            重做一题
          </button>
        ) : null}
      </div>

      {block.context ? (
        <p className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs leading-6 text-muted">
          {block.context}
        </p>
      ) : null}

      <p className="text-xs font-semibold leading-6 text-ink">{block.stem}</p>

      <div className="space-y-1.5">
        {block.options.map((opt) => {
          const picked = selected.includes(opt.key);
          const right = answerSet.has(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={picked}
              onClick={() => toggleOption(opt.key)}
              className={cn(
                "w-full rounded-control border px-3 py-2 text-left text-xs transition-colors motion-reduce:transition-none",
                revealed
                  ? right
                    ? "border-positive/50 bg-positive/12 text-ink"
                    : picked
                      ? "border-negative/50 bg-negative/12 text-ink"
                      : "border-line bg-surface text-muted"
                  : picked
                    ? "border-line-strong bg-riso-butter/60 font-semibold text-riso-ink"
                    : "border-line bg-surface text-ink hover:bg-surface-2",
              )}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5 font-mono text-2xs font-bold text-mark">
                  {opt.key}.
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="leading-5">{opt.text}</p>
                  {revealed ? (
                    <p
                      className={cn(
                        "text-2xs leading-5",
                        right ? "text-positive" : "text-muted",
                      )}
                    >
                      {right ? "✓ " : "✗ "}
                      {opt.explanation}
                    </p>
                  ) : null}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {block.mode === "multiple" && !revealed ? (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => setRevealed(true)}
            className="riso-pill tap-compact bg-riso-butter px-3.5 py-1 text-2xs font-bold text-riso-ink disabled:opacity-45"
          >
            核对多选答案
          </button>
        </div>
      ) : null}

      {revealed ? (
        <div
          role="status"
          className={cn(
            "rounded-control border px-3 py-2 text-2xs leading-5",
            isCorrect
              ? "border-positive/40 bg-positive/10 text-positive"
              : "border-warning/40 bg-warning/10 text-ink",
          )}
        >
          <strong className="font-bold">
            {isCorrect
              ? "判断准确！"
              : `参考答案：${block.answers.join("、")}。`}
          </strong>{" "}
          {block.takeaway}
        </div>
      ) : null}
    </article>
  );
}

export function ShenlunTeachRenderer({ lesson }: { lesson: ShenlunLesson }) {
  const microPractices = getLessonMicroPractices(lesson.slug);
  const navItems = [
    ...lesson.teachBlocks.map((b) => ({
      id: b.id,
      label: b.title.length > 18 ? `${b.title.slice(0, 18)}…` : b.title,
    })),
    ...(microPractices.length > 0
      ? [{ id: "micro-check", label: `学后即测 (${microPractices.length})` }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* 核心一句话口诀 */}
      <div className="rounded-control border-l-4 border-mark bg-surface-2/85 px-4 py-3">
        <p className="font-mono text-2xs font-bold uppercase tracking-wider text-mark">
          本讲核心口诀
        </p>
        <p className="mt-1 text-sm font-bold leading-6 text-ink">
          {lesson.mantra}
        </p>
      </div>

      {/* 本讲小节快速跳转 */}
      {navItems.length >= 2 ? (
        <nav
          aria-label="本讲小节导航"
          className="riso-sheet flex flex-wrap items-center gap-1.5 px-3.5 py-2.5 text-xs"
        >
          <span className="mr-1 font-mono text-2xs text-subtle">本讲导航：</span>
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#sl-block-${item.id}`}
              className="tap-compact inline-flex min-h-7 items-center rounded-control border border-line bg-surface-2/70 px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent/50 hover:text-accent"
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}

      {/* 30 秒题型识别卡 */}
      <TriggerCard card={lesson.triggerCard} />

      {/* 教学积木正文 */}
      <div className="space-y-6">
        {lesson.teachBlocks.map((block) => (
          <div
            key={block.id}
            id={`sl-block-${block.id}`}
            className="scroll-mt-20"
          >
            <TeachBlockItem block={block} />
          </div>
        ))}
      </div>

      {/* 学后即测（盘活真实材料微判别题） */}
      {microPractices.length > 0 ? (
        <section
          id="sl-block-micro-check"
          className="scroll-mt-20 space-y-3 border-t-2 border-dashed border-line pt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-ink">
              学后即测 · 真实材料 30 秒微判别（{microPractices.length} 题）
            </h3>
            <span className="text-2xs text-subtle">
              先自检是否真正听懂，再进「2 · 例题带练」动笔
            </span>
          </div>
          <div className="space-y-3">
            {microPractices.map((mp) => (
              <MicroPracticeQuizCard key={mp.id} block={mp} />
            ))}
          </div>
        </section>
      ) : null}

      {/* 页底低调出处说明 */}
      <p className="border-t border-line pt-3 text-2xs text-subtle">
        教研整合说明：{lesson.sourceNote}
      </p>
    </div>
  );
}
