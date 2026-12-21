"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  Eye,
  Lock,
  Plus,
  Scissors,
  Trash2,
} from "lucide-react";
import type { ShenlunGuidedExampleConfig } from "@kg/tutorial/shenlun-curriculum";
import {
  GONGWEN_FORMAT_SPECIMENS,
  type GongwenFormatTierId,
} from "@kg/tutorial/shenlun-gongwen-specimens";
import { GongwenGridSpecimenCard } from "@/components/shenlun/gongwen-grid-specimen-card";
import {
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import type { UserMaterialHighlight } from "@/lib/shenlun-highlight-match";
import { inspectCountermeasureLine } from "@/lib/shenlun-small-checks";
import { cn } from "@/lib/cn";

interface SpecializedDrillsProps {
  lessonSlug: string;
  config: ShenlunGuidedExampleConfig;
  currentChars: number;
  currentCells: number;
  targetMax: number;
  userHighlights: readonly UserMaterialHighlight[];
  onLoadIntoEditor: (text: string, mode?: "replace" | "append") => void;
}

const FOUR_KNIVES = [
  "① 砍空帽与人物对话（删“根据材料3/董事长从小认为”）",
  "② 砍过程与细枝数字（“种5000株/减重2克/省几百万张”→提炼实词）",
  "③ 换规范词提炼（“比外面凉快”→降温增汇，“不提供一次性”→无纸化办公）",
  "④ 合并多余换行（25 格每多 1 次回车最多白丢 26 格！）",
] as const;

function CompressionGuidedDrill({
  flawedDraft,
  flawedLabel,
  currentChars,
  currentCells,
  targetMax,
  onLoadIntoEditor,
}: {
  flawedDraft: string;
  flawedLabel?: string;
  currentChars: number;
  currentCells: number;
  targetMax: number;
  onLoadIntoEditor: (text: string, mode?: "replace" | "append") => void;
}) {
  const baseline = useMemo(() => {
    const chars = countNonSpaceChars(flawedDraft);
    const cells = layoutShenlunText(flawedDraft, 2400).physicalCellCount;
    return { chars, cells };
  }, [flawedDraft]);

  const savedCells = baseline.cells - currentCells;
  const overRedLine = currentCells - targetMax;
  const hasDraft = currentChars > 0;
  const inTarget = hasDraft && currentCells <= targetMax;

  return (
    <section
      data-guided-drill="compression"
      className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/60 p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-mark">
            <Scissors className="size-3.5" aria-hidden />
            专项改稿台 · 四刀压字实战
          </p>
          <p className="text-2xs text-muted">
            {flawedLabel ??
              `超限病稿（${baseline.chars} 实字 / ${baseline.cells} 物理格）→ 砍水分、并换行，死守 ${targetMax} 物理格不漏 5 维采分点`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onLoadIntoEditor(flawedDraft, "replace")}
          className="riso-pill tap-compact inline-flex shrink-0 items-center gap-1.5 bg-riso-butter px-3 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <ArrowDownToLine className="size-3.5" aria-hidden />
          载入 {baseline.chars} 字病稿开始砍字
        </button>
      </div>

      {/* 实时压字进度仪表 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-2xs">
        <div className="flex flex-wrap items-center gap-2 num">
          <span className="text-muted">
            原病稿 <strong className="text-ink">{baseline.cells} 格</strong>
          </span>
          <span className="text-subtle">→</span>
          <span className="text-muted">
            当前{" "}
            <strong
              className={cn(
                inTarget
                  ? "text-positive"
                  : hasDraft && overRedLine > 0
                    ? "text-negative"
                    : "text-ink",
              )}
            >
              {currentCells} 格
            </strong>
          </span>
          {hasDraft ? (
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 font-semibold",
                savedCells > 0
                  ? "border-positive/40 bg-positive/10 text-positive"
                  : "border-warning/40 bg-warning/10 text-warning",
              )}
            >
              {savedCells >= 0 ? `已压减 ${savedCells} 格` : `反增 ${Math.abs(savedCells)} 格`}
            </span>
          ) : null}
        </div>
        <span
          className={cn(
            "num font-bold",
            inTarget
              ? "text-positive"
              : hasDraft && overRedLine > 0
                ? "text-negative"
                : "text-mark",
          )}
        >
          {!hasDraft
            ? `距 ${targetMax} 格需至少压减 ${Math.max(0, baseline.cells - targetMax)} 格`
            : inTarget
              ? `✓ 已压进 ${targetMax} 格红线（余 ${targetMax - currentCells} 格）`
              : `⚠ 仍超红线 ${overRedLine} 格，继续砍水词/并换行`}
        </span>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-2">
        {FOUR_KNIVES.map((knife) => (
          <div
            key={knife}
            className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-[11px] leading-5 text-muted"
          >
            {knife}
          </div>
        ))}
      </div>

      <details className="rounded-control border border-line bg-surface px-3 py-2">
        <summary className="cursor-pointer select-none text-2xs font-semibold text-muted hover:text-ink">
          查看超限病稿原文对照（{baseline.chars} 字 / {baseline.cells} 格）
        </summary>
        <p className="mt-2 whitespace-pre-line text-2xs leading-6 text-muted">
          {flawedDraft}
        </p>
      </details>
    </section>
  );
}

interface CountermeasurePairRow {
  id: string;
  problem: string;
  measure: string;
}

const INITIAL_COUNTERMEASURE_ROWS: readonly CountermeasurePairRow[] = [
  { id: "pair-1", problem: "", measure: "" },
  { id: "pair-2", problem: "", measure: "" },
  { id: "pair-3", problem: "", measure: "" },
];

function CountermeasureMatchDrill({
  userHighlights,
  targetMax,
  onLoadIntoEditor,
}: {
  userHighlights: readonly UserMaterialHighlight[];
  targetMax: number;
  onLoadIntoEditor: (text: string, mode?: "replace" | "append") => void;
}) {
  const [rows, setRows] = useState<CountermeasurePairRow[]>(() =>
    INITIAL_COUNTERMEASURE_ROWS.map((r) => ({ ...r })),
  );

  const inspectedRows = useMemo(
    () =>
      rows.map((row) => ({
        row,
        inspection: inspectCountermeasureLine(row.measure),
      })),
    [rows],
  );

  const pairedCount = inspectedRows.filter(
    ({ row }) => row.problem.trim().length >= 3 && row.measure.trim().length >= 4,
  ).length;
  const solidMeasureCount = inspectedRows.filter(
    ({ inspection }) => inspection.status === "ok",
  ).length;
  const warnCount = inspectedRows.filter(
    ({ inspection }) =>
      inspection.status === "hollow" || inspection.status === "overreach",
  ).length;

  const handleUpdate = (
    id: string,
    field: "problem" | "measure",
    value: string,
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    );
  };

  const handleQuickFillProblem = (quote: string) => {
    const clean = quote.trim().slice(0, 36);
    setRows((prev) => {
      const emptyIdx = prev.findIndex((r) => r.problem.trim().length === 0);
      if (emptyIdx >= 0) {
        return prev.map((r, i) => (i === emptyIdx ? { ...r, problem: clean } : r));
      }
      if (prev.length < 6) {
        return [
          ...prev,
          { id: `pair-${Date.now()}`, problem: clean, measure: "" },
        ];
      }
      return prev;
    });
  };

  const handleAssembleIntoEditor = () => {
    const filledProblems = rows
      .map((r) => r.problem.trim().replace(/[。；;]+$/u, ""))
      .filter(Boolean);
    const filledMeasures = rows
      .map((r) => r.measure.trim().replace(/[。；;]+$/u, ""))
      .filter(Boolean);
    if (filledProblems.length === 0 && filledMeasures.length === 0) return;

    const blocks: string[] = [];
    if (filledProblems.length > 0) {
      blocks.push(
        `一、存在问题：${filledProblems.map((p, i) => `${i + 1}.${p}`).join("；")}。`,
      );
    }
    if (filledMeasures.length > 0) {
      blocks.push(
        `二、对策建议：${filledMeasures.map((m, i) => `${i + 1}.${m}`).join("；")}。`,
      );
    }
    onLoadIntoEditor(blocks.join("\n"), "replace");
  };

  return (
    <section
      data-guided-drill="countermeasure-match"
      className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/60 p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-mark">
            专项核销板 · 问题 ↔ 对策连连看（1:2 黄金配比）
          </p>
          <p className="text-2xs text-muted">
            左侧列材料痛点，右侧逐条配对具象实策（主体 + 抓手）；系统实时拦截空洞套话与越权举措，核销完一键按 1:2 拼装进 {targetMax} 格稿纸。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={rows.length >= 6}
            onClick={() =>
              setRows((prev) => [
                ...prev,
                { id: `pair-${Date.now()}-${prev.length}`, problem: "", measure: "" },
              ])
            }
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-semibold text-ink disabled:opacity-40"
          >
            <Plus className="size-3" aria-hidden />
            加一行
          </button>
          <button
            type="button"
            disabled={pairedCount === 0 && solidMeasureCount === 0}
            onClick={handleAssembleIntoEditor}
            className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-3 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
          >
            <ArrowDownToLine className="size-3" aria-hidden />
            按 1:2 拼装入稿纸
          </button>
        </div>
      </div>

      {userHighlights.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 py-2 text-[11px]">
          <span className="font-semibold text-muted">点选 Step② 划线填入左栏痛点：</span>
          {userHighlights.slice(0, 8).map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => handleQuickFillProblem(h.quote)}
              className="max-w-[200px] truncate rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink hover:border-line-strong hover:bg-riso-butter/35"
              title={`填入左栏痛点：${h.quote}`}
            >
              + {h.quote}
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        {inspectedRows.map(({ row, inspection }, idx) => (
          <div
            key={row.id}
            className="space-y-1.5 rounded-control border border-line bg-surface p-2.5"
          >
            <div className="grid gap-2 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)_auto]">
              <input
                type="text"
                value={row.problem}
                onChange={(e) => handleUpdate(row.id, "problem", e.target.value)}
                aria-label={`问题 ${idx + 1}`}
                placeholder={`痛点 ${idx + 1}（简练概括，占 1/3 篇幅）`}
                className="w-full rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5 text-2xs text-ink placeholder:text-subtle focus:border-accent"
              />
              <input
                type="text"
                value={row.measure}
                onChange={(e) => handleUpdate(row.id, "measure", e.target.value)}
                aria-label={`对应实策 ${idx + 1}`}
                placeholder={`对应实策 ${idx + 1}（主体+具体抓手，占 2/3 篇幅）`}
                className={cn(
                  "w-full rounded-control border bg-surface px-2.5 py-1.5 text-2xs text-ink placeholder:text-subtle focus:border-accent",
                  inspection.status === "overreach"
                    ? "border-negative"
                    : inspection.status === "hollow"
                      ? "border-warning"
                      : inspection.status === "ok"
                        ? "border-positive/60"
                        : "border-line",
                )}
              />
              {rows.length > 2 ? (
                <button
                  type="button"
                  aria-label={`删除第 ${idx + 1} 行`}
                  onClick={() =>
                    setRows((prev) => prev.filter((r) => r.id !== row.id))
                  }
                  className="rounded-control p-1.5 text-subtle hover:bg-surface-2 hover:text-negative"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
            <p
              className={cn(
                "text-[11px]",
                inspection.status === "overreach"
                  ? "font-semibold text-negative"
                  : inspection.status === "hollow"
                    ? "font-semibold text-warning"
                    : inspection.status === "ok"
                      ? "text-positive"
                      : "text-subtle",
              )}
            >
              {inspection.status === "ok" ? "✓ " : inspection.status === "overreach" ? "✗ " : inspection.status === "hollow" ? "⚠ " : "· "}
              {inspection.message}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
        <span className="num">
          已配对 <strong className="text-ink">{pairedCount}</strong> 组 · 具象实策{" "}
          <strong className="text-positive">{solidMeasureCount}</strong> 条
          {warnCount > 0 ? (
            <span className="ml-1.5 font-semibold text-warning">
              · {warnCount} 条待去空话/越权
            </span>
          ) : null}
        </span>
        <span className="text-subtle">
          口诀：痛点短写（占 1/3），实策细写（占 2/3）
        </span>
      </div>
    </section>
  );
}

function describeTierElements(tierId: GongwenFormatTierId): string {
  const tier = GONGWEN_FORMAT_SPECIMENS.find((s) => s.id === tierId);
  if (!tier) return "";
  const parts: string[] = [];
  if (tier.elements.title) parts.push("标题");
  if (tier.elements.salutation) parts.push("称谓");
  if (tier.elements.signature) parts.push("落款");
  if (tier.elements.date) parts.push("日期");
  return parts.length > 0 ? parts.join(" + ") : "纯正文（免头尾）";
}

function buildTierMismatchReason(
  pickedId: GongwenFormatTierId,
  expectedId: GongwenFormatTierId,
): string {
  const picked = GONGWEN_FORMAT_SPECIMENS.find((s) => s.id === pickedId);
  const expected = GONGWEN_FORMAT_SPECIMENS.find((s) => s.id === expectedId);
  if (!picked || !expected) return "";
  const extra: string[] = [];
  const missing: string[] = [];
  const keys: Array<["title" | "salutation" | "signature" | "date", string]> = [
    ["title", "标题"],
    ["salutation", "顶格称谓"],
    ["signature", "落款单位"],
    ["date", "日期"],
  ];
  for (const [k, label] of keys) {
    if (picked.elements[k] && !expected.elements[k]) extra.push(label);
    if (!picked.elements[k] && expected.elements[k]) missing.push(label);
  }
  const hints: string[] = [];
  if (extra.length > 0) hints.push(`多写了「${extra.join("、")}」（浪费宝贵 25 格）`);
  if (missing.length > 0) hints.push(`漏写了「${missing.join("、")}」（易扣格式分）`);
  return `应为「${expected.tierLabel}（${describeTierElements(expectedId)}）」；你所选档位${hints.join("，且")}。`;
}

function GongwenTierBlindDrill({
  expectedTierId,
  flawedDraft,
  flawedLabel,
  onLoadIntoEditor,
}: {
  expectedTierId: GongwenFormatTierId;
  flawedDraft?: string;
  flawedLabel?: string;
  onLoadIntoEditor: (text: string, mode?: "replace" | "append") => void;
}) {
  const [pickedTierId, setPickedTierId] = useState<GongwenFormatTierId | null>(
    null,
  );
  const [submitted, setSubmitted] = useState(false);

  const expectedTier = useMemo(
    () => GONGWEN_FORMAT_SPECIMENS.find((s) => s.id === expectedTierId),
    [expectedTierId],
  );
  const isCorrect = submitted && pickedTierId === expectedTierId;

  return (
    <section
      data-guided-drill="gongwen-tier"
      className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/60 p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wide text-mark">
            {submitted ? (
              <Eye className="size-3.5" aria-hidden />
            ) : (
              <Lock className="size-3.5" aria-hidden />
            )}
            专项盲判门禁 · 先判 5 档公文格式再解锁 25 格图鉴
          </p>
          <p className="text-2xs text-muted">
            对照左栏题干的文种与受众对象，独立判断本题属于哪一档格式（提交盲判前严格隐藏图鉴，杜绝提前剧透）。
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="选择本题对应的公文格式档位"
        className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3"
      >
        {GONGWEN_FORMAT_SPECIMENS.map((tier) => {
          const active = pickedTierId === tier.id;
          const isExpected = tier.id === expectedTierId;
          return (
            <button
              key={tier.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setPickedTierId(tier.id)}
              className={cn(
                "rounded-control border p-2.5 text-left transition-colors motion-reduce:transition-none",
                submitted && isExpected
                  ? "border-positive bg-positive/12"
                  : submitted && active && !isExpected
                    ? "border-negative bg-negative/10"
                    : active
                      ? "border-line-strong bg-riso-butter/60 font-bold text-riso-ink"
                      : "border-line bg-surface hover:border-line-strong",
              )}
            >
              <p className="text-2xs font-bold text-ink">{tier.shortLabel}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {describeTierElements(tier.id)}
              </p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-2xs text-subtle">
          {pickedTierId
            ? `当前已选：${GONGWEN_FORMAT_SPECIMENS.find((s) => s.id === pickedTierId)?.tierLabel}`
            : "请先点选上方 5 档之一"}
        </span>
        <button
          type="button"
          disabled={!pickedTierId}
          onClick={() => setSubmitted(true)}
          className="riso-pill tap-compact inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
        >
          {submitted ? "已核对 · 重新校验" : "提交盲判并解锁 25 格图鉴"}
        </button>
      </div>

      {submitted && pickedTierId && expectedTier ? (
        <div className="space-y-3 border-t border-line pt-3">
          <div
            className={cn(
              "flex items-start gap-2 rounded-control border px-3 py-2 text-2xs",
              isCorrect
                ? "border-positive/45 bg-positive/10 text-positive"
                : "border-warning/50 bg-warning/10 text-ink",
            )}
          >
            {isCorrect ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            )}
            <div className="space-y-0.5">
              <p className="font-bold">
                {isCorrect
                  ? `盲判命中！本题属「${expectedTier.tierLabel}」`
                  : "盲判偏差，对照差异立刻校正："}
              </p>
              <p className={isCorrect ? "text-ink/85" : "text-muted"}>
                {isCorrect
                  ? expectedTier.triggerRule
                  : buildTierMismatchReason(pickedTierId, expectedTierId)}
              </p>
            </div>
          </div>

          <GongwenGridSpecimenCard
            defaultTierId={expectedTierId}
            lockTier
            compact
          />
        </div>
      ) : null}

      {flawedDraft ? (
        <div className="space-y-1.5 rounded-control border border-negative/35 bg-negative/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-negative">
              {flawedLabel ?? "视角/第三人称采访腔病句排雷"}
            </span>
            <button
              type="button"
              onClick={() => onLoadIntoEditor(flawedDraft, "replace")}
              className="riso-tool tap-compact px-2.5 py-0.5 text-2xs font-semibold text-ink"
            >
              载入病句练手纠错
            </button>
          </div>
          <p className="whitespace-pre-line text-2xs leading-6 text-muted">
            {flawedDraft}
          </p>
          <p className="text-[11px] text-negative/90">
            排雷提示：面向社会公众的启事不写顶格称谓，且必须以主办方第一人称口吻直述，删掉「据记者采访 / 据悉 / 高度重视」等第三方报道腔！
          </p>
        </div>
      ) : null}
    </section>
  );
}

export function ShenlunGuidedSpecializedDrills({
  lessonSlug,
  config,
  currentChars,
  currentCells,
  targetMax,
  userHighlights,
  onLoadIntoEditor,
}: SpecializedDrillsProps) {
  if (config.drillMode === "compression" && config.flawedDraftForRevision) {
    return (
      <CompressionGuidedDrill
        key={lessonSlug}
        flawedDraft={config.flawedDraftForRevision}
        flawedLabel={config.flawedDraftLabel}
        currentChars={currentChars}
        currentCells={currentCells}
        targetMax={targetMax}
        onLoadIntoEditor={onLoadIntoEditor}
      />
    );
  }

  if (config.drillMode === "countermeasure-match") {
    return (
      <CountermeasureMatchDrill
        key={lessonSlug}
        userHighlights={userHighlights}
        targetMax={targetMax}
        onLoadIntoEditor={onLoadIntoEditor}
      />
    );
  }

  if (config.drillMode === "gongwen-tier" && config.gongwenTierId) {
    return (
      <GongwenTierBlindDrill
        key={lessonSlug}
        expectedTierId={config.gongwenTierId}
        flawedDraft={config.flawedDraftForRevision}
        flawedLabel={config.flawedDraftLabel}
        onLoadIntoEditor={onLoadIntoEditor}
      />
    );
  }

  return null;
}
