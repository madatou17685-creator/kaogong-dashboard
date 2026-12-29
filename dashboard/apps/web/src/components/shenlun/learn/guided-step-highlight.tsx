"use client";

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Highlighter,
  MapPin,
  PenLine,
  RotateCcw,
  SkipForward,
  Trash2,
} from "lucide-react";
import type { SmallGuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import type {
  HighlightMatchResult,
  UserMaterialHighlight,
} from "@/lib/shenlun-highlight-match";
import { formatPointCountRange } from "./guided-step-audit";

const TRAP_ZH: Record<string, string> = {
  background: "背景铺垫（非采分要素）",
  process: "过程/细节干扰（需砍掉）",
  "out-of-scope": "超范围/无关段落",
  duplicate: "重复表述（与已有采分点重合）",
};

export function GuidedSmallStepHighlight({
  data,
  userHighlights,
  highlightGraded,
  gradedResult,
  onRemoveHighlight,
  onGrade,
  onReset,
  onPrevStep,
  onNextStep,
  onLocateCandidate,
}: {
  data: SmallGuidedExampleData;
  userHighlights: readonly UserMaterialHighlight[];
  highlightGraded: boolean;
  gradedResult: HighlightMatchResult | null;
  onRemoveHighlight: (id: string) => void;
  onGrade: () => void;
  onReset: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onLocateCandidate: (candidateId: string, materialId?: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 2 步 · 纯白原文自由划线找点
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            在
            <span className="hidden @[800px]/guided:inline">左侧</span>
            <span className="@[800px]/guided:hidden">上方</span>
            干净原文上拖选采分句，写稿前先练“眼力”
          </h3>
        </div>
        <button
          type="button"
          data-skip-highlight-btn
          onClick={onNextStep}
          className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-muted hover:text-ink"
        >
          <SkipForward className="size-3" aria-hidden />
          跳过划线直接写稿
        </button>
      </div>

      {!highlightGraded ? (
        <div className="space-y-3">
          <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs leading-6 text-muted">
            <p className="flex items-center gap-1.5 font-bold text-ink">
              <Highlighter className="size-3.5 text-mark" aria-hidden />
              已划出 {userHighlights.length} 处线索（在
              <span className="hidden @[800px]/guided:inline">左栏</span>
              <span className="@[800px]/guided:hidden">上方材料中</span>
              拖选文字即自动加入）
            </p>
            <p className="mt-0.5 text-2xs">
              建议围绕本题作答对象划出约{" "}
              {formatPointCountRange(data.model.audit.expected.pointCountRange)}{" "}
              个核心采分点对应的硬事实/做法/痛点句，跳过人物故事与背景铺垫。
            </p>
          </div>

          {userHighlights.length > 0 ? (
            <ul className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1 text-xs">
              {userHighlights.map((h, idx) => (
                <li
                  key={h.id}
                  className="flex items-start justify-between gap-2 rounded-control border border-line bg-surface p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <span className="mr-1.5 font-mono text-2xs font-bold text-mark">
                      #{idx + 1} {h.materialId.toUpperCase()}
                    </span>
                    <span className="text-ink">「{h.quote}」</span>
                  </div>
                  <button
                    type="button"
                    aria-label="删除该条划线"
                    onClick={() => onRemoveHighlight(h.id)}
                    className="shrink-0 p-1 text-subtle hover:text-negative"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-control border border-dashed border-line-strong/50 bg-surface p-5 text-center text-xs text-muted">
              还没有划线：请在
              <span className="hidden @[800px]/guided:inline">左栏</span>
              <span className="@[800px]/guided:hidden">上方</span>
              给定资料中用鼠标拖选你认为的采分句。
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onPrevStep}
              className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs text-ink hover:bg-surface-2"
            >
              <ArrowLeft className="size-3.5" />
              上一步
            </button>
            <button
              type="button"
              data-grade-highlights-btn
              onClick={onGrade}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              <CheckCircle2 className="size-3.5" />
              核对找点战报（与真题模型比对）
            </button>
          </div>
        </div>
      ) : gradedResult ? (
        <div data-highlight-report className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-control border border-positive/40 bg-positive/10 p-2.5">
              <p className="num font-mono text-lg font-bold text-positive">
                {gradedResult.hitPointCount}/{gradedResult.totalPoints}
              </p>
              <p className="text-2xs text-ink">
                ✓ 命中采分点 ({gradedResult.hitRate}%)
              </p>
            </div>
            <div className="rounded-control border border-warning/40 bg-riso-butter/40 p-2.5">
              <p className="num font-mono text-lg font-bold text-warning">
                {gradedResult.missedPointCount}
              </p>
              <p className="text-2xs text-ink">⚠ 漏掉采分点</p>
            </div>
            <div className="rounded-control border border-negative/40 bg-negative/10 p-2.5">
              <p className="num font-mono text-lg font-bold text-negative">
                {gradedResult.hitTrapCandidates.length}
              </p>
              <p className="text-2xs text-ink">✗ 误划陷阱</p>
            </div>
          </div>

          {gradedResult.missedPointCandidates.length > 0 ? (
            <div className="space-y-1.5 rounded-control border border-warning/40 bg-riso-butter/20 p-3 text-xs">
              <p className="font-bold text-ink">
                ⚠ 漏掉的核心采分点（点击立刻在
                <span className="hidden @[800px]/guided:inline">左栏</span>
                <span className="@[800px]/guided:hidden">上方</span>
                原文定位）：
              </p>
              <div className="space-y-1.5">
                {gradedResult.missedPointCandidates.map((c) => (
                  <button
                    key={c.candidateId}
                    type="button"
                    onClick={() => onLocateCandidate(c.candidateId, c.materialId)}
                    className="flex w-full items-start justify-between gap-2 rounded-control border border-line bg-surface p-2 text-left hover:border-line-strong"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink">「{c.quote}」</p>
                      <p className="mt-0.5 text-2xs text-muted">{c.note}</p>
                    </div>
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-accent" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-control border border-positive/35 bg-positive/8 px-3 py-2 text-xs font-semibold text-positive">
              ✓ 全部 {gradedResult.totalPoints} 个独立采分点均已命中，无整点遗漏！
            </div>
          )}

          {gradedResult.pointGroups.some(
            (g) => g.hit && g.otherCandidates.length > 0,
          ) ? (
            <details className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <summary className="cursor-pointer select-none text-2xs font-semibold text-muted hover:text-ink">
                查看已命中采分点的其余同点原文表述（可选复核，不计漏点）
              </summary>
              <div className="mt-2 space-y-1.5">
                {gradedResult.pointGroups
                  .filter((g) => g.hit && g.otherCandidates.length > 0)
                  .map((g) => (
                    <div
                      key={g.pointId}
                      className="rounded-control border border-line bg-surface p-2 text-2xs"
                    >
                      <p className="font-semibold text-positive">
                        ✓ 已命中：{g.primaryCandidate.note}
                      </p>
                      <div className="mt-1 space-y-1">
                        {g.otherCandidates.map((sib) => (
                          <button
                            key={sib.candidateId}
                            type="button"
                            onClick={() =>
                              onLocateCandidate(sib.candidateId, sib.materialId)
                            }
                            className="block w-full text-left text-muted hover:text-ink"
                          >
                            • 同点佐证：「{sib.quote}」
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            </details>
          ) : null}

          {gradedResult.hitTrapCandidates.length > 0 ? (
            <div className="space-y-1.5 rounded-control border border-negative/35 bg-negative/6 p-3 text-xs">
              <p className="font-bold text-negative">
                ✗ 误划的背景/干扰陷阱（写稿时坚决砍掉）：
              </p>
              <div className="space-y-1">
                {gradedResult.hitTrapCandidates.map((c) => (
                  <button
                    key={c.candidateId}
                    type="button"
                    onClick={() => onLocateCandidate(c.candidateId, c.materialId)}
                    className="w-full rounded-control border border-negative/25 bg-surface p-2 text-left"
                  >
                    <p className="text-muted line-through">「{c.quote}」</p>
                    <p className="mt-0.5 text-2xs text-negative">
                      陷阱类型：{c.trap ? (TRAP_ZH[c.trap] ?? c.trap) : "干扰项"}
                      {c.note ? ` · ${c.note}` : ""}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onReset}
              className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs text-muted hover:text-ink"
            >
              <RotateCcw className="size-3.5" />
              清空重划
            </button>
            <button
              type="button"
              onClick={onNextStep}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              <PenLine className="size-3.5" />
              带着线索进入第 3 步写稿（25 格/纸笔）
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
