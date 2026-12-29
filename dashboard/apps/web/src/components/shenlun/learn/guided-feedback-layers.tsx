"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, MapPin } from "lucide-react";
import type { ShenlunInputMedium } from "@kg/db";
import type {
  GuidedExampleData,
  SmallGuidedExampleData,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { extractPointMatchDetails } from "@/lib/shenlun-small-checks";
import type {
  GuidedBlindGateDecision,
  GuidedPassGateResult,
} from "@/lib/shenlun-guided-pass";
import type { EssayYuanDongDiagnosis } from "@/lib/shenlun-yuandong-engine";
import { cn } from "@/lib/cn";
import { GuidedExternalAiLoop } from "./guided-external-ai-loop";

/**
 * 渲染考生自写草稿中命中参考采分点关键词的高亮视图（Layer 2 同屏对照）
 */
function HighlightedDraftPreview({
  text,
  points,
}: {
  text: string;
  points: SmallGuidedExampleData["points"];
}) {
  const spans = useMemo(() => {
    const raw: Array<{ start: number; end: number }> = [];
    for (const pt of points) {
      const detail = extractPointMatchDetails(
        text,
        pt.pointId,
        pt.label,
        pt.materialEvidence.map((e) => e.quote),
      );
      for (const sp of detail.spans) {
        raw.push({ start: sp.start, end: sp.end });
      }
    }
    raw.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged: Array<{ start: number; end: number }> = [];
    for (const sp of raw) {
      const last = merged[merged.length - 1];
      if (!last || sp.start > last.end) {
        merged.push({ ...sp });
      } else if (sp.end > last.end) {
        last.end = sp.end;
      }
    }
    return merged;
  }, [points, text]);

  if (!text.trim()) return null;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (let i = 0; i < spans.length; i += 1) {
    const sp = spans[i]!;
    if (sp.start > cursor) nodes.push(text.slice(cursor, sp.start));
    nodes.push(
      <mark
        key={i}
        className="rounded-sm border-b-2 border-positive bg-positive/18 px-0.5 text-ink"
      >
        {text.slice(sp.start, sp.end)}
      </mark>,
    );
    cursor = sp.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));

  return (
    <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
      <p className="text-2xs font-bold text-ink">
        你的成稿关键词命中透视（绿色底纹 = 命中参考采分词根，仅供参考请结合语义自查）
      </p>
      <p className="shenlun-scaled-sm whitespace-pre-line text-ink">{nodes}</p>
    </div>
  );
}

export function GuidedFeedbackLayers({
  data,
  draftText,
  inputMedium,
  charCount,
  gridCells,
  targetMax,
  minPassChars,
  smallGridRedLine,
  isSmallOverRedLine,
  effectiveSubmittedChars,
  checkedPoints,
  totalCheckItems,
  passGate,
  blindGate,
  essayDiagnosis,
  outlineSummary,
  refIdx,
  completed,
  archiving,
  archivedToBank,
  autoArchiveOnPass,
  onSelectRefIdx,
  onToggleCheckedPoint,
  onToggleAutoArchive,
  onLocateParagraph,
  onConfirmPass,
  onArchiveToReviewCenter,
  onGoToBank,
}: {
  data: GuidedExampleData;
  draftText: string;
  inputMedium: ShenlunInputMedium;
  charCount: number;
  gridCells: number;
  targetMax: number;
  minPassChars: number;
  smallGridRedLine: number | null;
  isSmallOverRedLine: boolean;
  effectiveSubmittedChars: number;
  checkedPoints: readonly string[];
  totalCheckItems: number;
  passGate: GuidedPassGateResult;
  blindGate: GuidedBlindGateDecision;
  essayDiagnosis: EssayYuanDongDiagnosis | null;
  outlineSummary: string | null;
  refIdx: number;
  completed: boolean;
  archiving: boolean;
  archivedToBank: boolean;
  autoArchiveOnPass: boolean;
  onSelectRefIdx: (idx: number) => void;
  onToggleCheckedPoint: (id: string) => void;
  onToggleAutoArchive: (checked: boolean) => void;
  onLocateParagraph: (paragraphId: string, materialId?: string) => void;
  onConfirmPass: () => void;
  onArchiveToReviewCenter: () => void;
  onGoToBank: () => void;
}) {
  const activeReference =
    data.references[refIdx % Math.max(1, data.references.length)];
  const meetsCharFloor = passGate.meetsCharFloor;
  const hasSelfChecked = passGate.meetsSelfCheck;
  const canConfirmPass = passGate.canPass && blindGate.canMarkMastered;
  const canPassNow = meetsCharFloor && !isSmallOverRedLine;

  return (
    <div
      data-guided-feedback-layers
      className="space-y-4 border-t-2 border-line-strong pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-sm font-bold text-ink">
          三层零成本闭环反馈（实时体检 → 同屏自查 → 外部 AI 精批）
        </p>
        {completed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-positive/15 px-2.5 py-0.5 text-2xs font-bold text-positive">
            <CheckCircle2 className="size-3.5" />
            本讲带练已过关
          </span>
        ) : !canPassNow ? (
          <span className="inline-flex items-center gap-1 text-2xs font-medium text-warning">
            <AlertTriangle className="size-3.5" />
            {isSmallOverRedLine
              ? `占格超红线（${gridCells}/${smallGridRedLine} 格），请先压字后再过关`
              : `尚差 ${Math.max(1, minPassChars - effectiveSubmittedChars)} 字达标过关`}
          </span>
        ) : null}
      </div>

      {/* 大作文 Layer 1.5：远东四维关键词防跑题矩阵 */}
      {data.kind === "essay" && essayDiagnosis ? (
        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink">
              大作文防跑题关键词四维分布 &amp; 段落配重
            </span>
            <span className="text-2xs font-semibold text-mark">
              {essayDiagnosis.estimatedTierHint}
            </span>
          </div>
          {essayDiagnosis.keywordHits.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-2xs">
                <caption className="sr-only">
                  大作文防跑题关键词四维分布与段落配重
                </caption>
                <thead>
                  <tr className="border-b border-line text-subtle">
                    <th scope="col" className="py-1 pr-2">
                      核心关键词
                    </th>
                    <th scope="col" className="px-2 py-1">
                      标题
                    </th>
                    <th scope="col" className="px-2 py-1">
                      开头
                    </th>
                    <th scope="col" className="px-2 py-1">
                      主体段命中
                    </th>
                    <th scope="col" className="px-2 py-1">
                      结尾
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {essayDiagnosis.keywordHits.map((kh) => (
                    <tr key={kh.keyword}>
                      <td className="py-1 pr-2 font-bold text-ink">
                        {kh.keyword}
                      </td>
                      <td className="px-2 py-1">{kh.inTitle ? "✓" : "—"}</td>
                      <td className="px-2 py-1">{kh.inOpening ? "✓" : "—"}</td>
                      <td className="num px-2 py-1">{kh.inBodyCount} 段</td>
                      <td className="px-2 py-1">{kh.inEnding ? "✓" : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Layer 2：同屏高亮 + 参考对照 + 逐点自检 */}
      {data.kind === "small" ? (
        <div className="space-y-3">
          <HighlightedDraftPreview text={draftText} points={data.points} />

          {data.references.length > 0 ? (
            <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-mark">参考示范对照</span>
                {data.references.length > 1 ? (
                  <div className="flex flex-wrap gap-1">
                    {data.references.map((r, i) => (
                      <button
                        key={r.referenceId}
                        type="button"
                        onClick={() => onSelectRefIdx(i)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs",
                          i === refIdx % data.references.length
                            ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                            : "border-line bg-surface text-muted",
                        )}
                      >
                        <span>{r.label}</span>
                        {r.referenceGroup === "local-compact-demo" ? (
                          <span
                            data-grid-controlled-badge
                            className="rounded border border-positive/40 bg-positive/15 px-1 text-[10px] font-bold text-positive"
                          >
                            已控格
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {activeReference ? (
                <p className="shenlun-scaled-sm whitespace-pre-line leading-6 text-ink">
                  {activeReference.answerText}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
            <p className="font-bold text-ink">
              逐点核对清单（已勾选 {checkedPoints.length}/{data.points.length}{" "}
              条）
            </p>
            <div className="space-y-1.5">
              {data.points.map((pt, idx) => {
                const checked = checkedPoints.includes(pt.pointId);
                const ev = pt.materialEvidence[0];
                return (
                  <div
                    key={pt.pointId}
                    className={cn(
                      "flex items-start justify-between gap-2 rounded-control border p-2",
                      checked
                        ? "border-positive/40 bg-positive/8"
                        : "border-line bg-surface-2/40",
                    )}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleCheckedPoint(pt.pointId)}
                        className="mt-1 size-3.5 accent-positive"
                      />
                      <span className="leading-5 text-ink">
                        <span className="mr-1 font-mono text-2xs text-subtle">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        {pt.label}
                      </span>
                    </label>
                    {ev ? (
                      <button
                        type="button"
                        onClick={() => onLocateParagraph(ev.paragraphId)}
                        className="inline-flex shrink-0 items-center gap-0.5 text-2xs text-accent hover:underline"
                      >
                        <MapPin className="size-3" />
                        原文
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {activeReference ? (
            <details className="rounded-control border border-line bg-surface-2/50 p-3 text-xs">
              <summary className="cursor-pointer select-none font-bold text-mark">
                展开对照参考一类范文（{activeReference.label}）
              </summary>
              <p className="shenlun-scaled-sm mt-2 whitespace-pre-line leading-6 text-ink">
                {activeReference.answerText}
              </p>
            </details>
          ) : null}

          <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
            <p className="font-bold text-ink">
              本题一类文红线自检（已勾选 {checkedPoints.length}/
              {data.drill.checks.length} 条）
            </p>
            {data.drill.checks.map((ck, idx) => {
              const cid = `ec-${idx}`;
              const checked = checkedPoints.includes(cid);
              return (
                <label
                  key={cid}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-control border p-2",
                    checked
                      ? "border-positive/40 bg-positive/8"
                      : "border-line bg-surface-2/40",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleCheckedPoint(cid)}
                    className="mt-1 size-3.5 accent-positive"
                  />
                  <span className="leading-5 text-ink">{ck}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Layer 3：外部 AI 精批闭环（复用 guidedData） */}
      <GuidedExternalAiLoop
        data={data}
        answerText={draftText}
        inputMedium={inputMedium}
        charCount={charCount}
        gridCells={gridCells}
        outlineSummary={outlineSummary}
      />

      {/* 过关验收门禁卡 & 沉淀精修复盘 & 去 Tab 3 真题实战 */}
      <div
        data-guided-pass-gate
        className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/75 p-3.5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-ink">
            过关验收门禁（完成自查后手动确认，杜绝水字与超格直通）
          </p>
          <span className="text-2xs text-subtle">
            {completed
              ? "已通过验收"
              : !blindGate.canMarkMastered
                ? "已学方法（对照复盘 · 暂不可直接过关）"
                : "4 项全绿即可标记过关"}
          </span>
        </div>

        <ul className="grid gap-1.5 text-2xs sm:grid-cols-2 lg:grid-cols-4">
          <li
            className={cn(
              "rounded-control border px-2.5 py-1.5 font-medium",
              meetsCharFloor
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-warning/40 bg-warning/10 text-warning",
            )}
          >
            {meetsCharFloor ? "✓" : "⚠"} 篇幅达标：{effectiveSubmittedChars}/
            {minPassChars} 字{inputMedium === "paper" ? "（纸笔估算）" : ""}
          </li>
          <li
            className={cn(
              "rounded-control border px-2.5 py-1.5 font-medium",
              !isSmallOverRedLine
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-negative/40 bg-negative/10 text-negative",
            )}
          >
            {!isSmallOverRedLine ? "✓" : "✗"}{" "}
            {data.kind === "small"
              ? `控格红线：${gridCells}/${smallGridRedLine ?? targetMax} 格`
              : "篇幅模式：核心段/全篇自由"}
          </li>
          <li
            className={cn(
              "rounded-control border px-2.5 py-1.5 font-medium",
              passGate.notRepetitiveSpam && passGate.meetsPointCoverage
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-negative/40 bg-negative/10 text-negative",
            )}
          >
            {passGate.notRepetitiveSpam && passGate.meetsPointCoverage
              ? "✓ 实质作答：非重复水字"
              : !passGate.notRepetitiveSpam
                ? `✗ 重复水字：重复率 ${Math.round(passGate.repetitionRatio * 100)}%`
                : "✗ 未命中本题材料要点"}
          </li>
          <li
            className={cn(
              "rounded-control border px-2.5 py-1.5 font-medium",
              hasSelfChecked
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-warning/40 bg-warning/10 text-warning",
            )}
          >
            {hasSelfChecked ? "✓" : "⚠"} 自查清单：已勾 {checkedPoints.length}/
            {totalCheckItems} 条
            {passGate.requiredSelfCheckCount > 0
              ? `（至少 ${passGate.requiredSelfCheckCount} 条）`
              : ""}
          </li>
        </ul>

        {!completed &&
        (passGate.blockingReasons.length > 0 || !blindGate.canMarkMastered) ? (
          <p
            role="status"
            data-guided-pass-block-reason
            className="rounded-control border border-negative/35 bg-negative/8 px-2.5 py-1.5 text-2xs font-medium text-negative"
          >
            暂不可过关：
            {[
              ...passGate.blockingReasons,
              ...(!blindGate.canMarkMastered && blindGate.reason
                ? [blindGate.reason]
                : []),
            ].join("；")}
          </p>
        ) : null}

        {!completed ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-2xs text-muted">
              <input
                type="checkbox"
                checked={autoArchiveOnPass}
                onChange={(e) => onToggleAutoArchive(e.target.checked)}
                className="size-3.5 accent-positive"
              />
              可选：过关时同步沉淀至精修复盘（默认关闭，避免混入独立真题实战计数）
            </label>
            <button
              type="button"
              data-confirm-guided-pass-btn
              disabled={!canConfirmPass}
              onClick={onConfirmPass}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-mint px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCircle2 className="size-3.5" />
              确认自查无误 · 标记本讲过关
            </button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {archivedToBank ? (
              <Link
                href={`/shenlun/q/${data.paperId}/${data.questionId}`}
                className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-mint px-3 py-1 font-bold text-riso-ink"
              >
                <CheckCircle2 className="size-3.5" />
                已沉淀至精修复盘 · 去写红笔二稿 →
              </Link>
            ) : (
              <button
                type="button"
                disabled={archiving || effectiveSubmittedChars < 20}
                onClick={onArchiveToReviewCenter}
                className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink disabled:opacity-40"
              >
                {archiving
                  ? "沉淀中…"
                  : "手动沉淀成稿至精修复盘（开启二稿 Diff）"}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToBank}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-1.5 font-bold text-riso-ink hover:bg-riso-coral"
          >
            进入 3 · 脱手真题实战
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
