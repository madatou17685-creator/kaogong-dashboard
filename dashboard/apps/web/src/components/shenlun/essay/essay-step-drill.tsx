"use client";

import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2 } from "lucide-react";
import {
  SHENLUN_ESSAY_ROLE_KEYS,
  SHENLUN_ESSAY_ROLE_LABELS,
  SHENLUN_ESSAY_SKELETON_BY_THEME,
  SHENLUN_ESSAY_SKELETON_OPTIONS,
  SHENLUN_ESSAY_THEME_TYPES,
  checkShenlunEssayStep2,
  type ShenlunEssayDrill,
  type ShenlunEssayRoleKey,
  type ShenlunEssayThemeType,
} from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export interface EssayDrillProgressState {
  selectedTheme?: ShenlunEssayThemeType;
  themePassed?: boolean;
  chunkRoles?: Record<number, ShenlunEssayRoleKey | null>;
  chunksChecked?: boolean;
  selectedSkeleton?: number;
  skeletonPassed?: boolean;
}

const ROLE_TONE: Record<ShenlunEssayRoleKey, string> = {
  material: "border-accent/50 bg-accent/15 text-accent",
  topic: "border-mark/60 bg-mark/20 text-mark",
  limit: "border-warning/50 bg-warning/15 text-warning",
  task: "border-positive/50 bg-positive/15 text-positive",
};

export function EssayStepDrill({
  question,
  drill,
  state,
  onChangeState,
  onGoTemplate,
}: {
  question: ShenlunUnifiedQuestionProjection;
  drill: ShenlunEssayDrill;
  state: EssayDrillProgressState;
  onChangeState: (next: EssayDrillProgressState) => void;
  onGoTemplate: () => void;
}) {
  const [activeRole, setActiveRole] = useState<ShenlunEssayRoleKey>("topic");
  const [showMaterials, setShowMaterials] = useState(false);
  const [showReferenceThesis, setShowReferenceThesis] = useState(false);

  const expectedSkeleton = SHENLUN_ESSAY_SKELETON_BY_THEME[drill.themeType];
  const chunkRoles = useMemo(() => state.chunkRoles ?? {}, [state.chunkRoles]);
  const allStepsTouched =
    state.themePassed === true &&
    state.chunksChecked === true &&
    state.skeletonPassed === true;
  const skeletonRevealed = state.selectedSkeleton !== undefined;

  const step2Check = useMemo(() => {
    if (!state.chunksChecked) return null;
    const byRole: Partial<Record<ShenlunEssayRoleKey, number[]>> = {};
    for (const [idxStr, role] of Object.entries(chunkRoles)) {
      if (!role) continue;
      const idx = Number(idxStr);
      if (!Number.isFinite(idx)) continue;
      (byRole[role] ??= []).push(idx);
    }
    return checkShenlunEssayStep2(drill, byRole);
  }, [chunkRoles, drill, state.chunksChecked]);

  const toggleChunk = (idx: number) => {
    const current = chunkRoles[idx] ?? null;
    const nextVal = current === activeRole ? null : activeRole;
    onChangeState({
      ...state,
      chunkRoles: { ...chunkRoles, [idx]: nextVal },
    });
  };

  return (
    <div data-shenlun-essay-step="drill" className="space-y-4">
      {/* 题干 + 可折叠材料脉络速览 */}
      <section className="space-y-2.5 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
          <span>
            {question.year} {question.provinceLabel} · 第 {question.ordinal} 题 ·{" "}
            {question.maxScore ?? 40} 分 · {question.wordLimit?.label ?? "1000字"}
          </span>
          <button
            type="button"
            onClick={() => setShowMaterials((v) => !v)}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-1 text-2xs text-muted hover:text-ink"
          >
            <BookOpen className="size-3" />
            {showMaterials
              ? "收起本卷材料脉络"
              : `速览本卷 ${question.paperMaterials.length} 份给定资料`}
          </button>
        </div>
        <p className="text-sm font-medium leading-6 text-ink">
          {question.prompt}
        </p>
        {showMaterials && (
          <div className="max-h-60 space-y-2 overflow-y-auto rounded-control border border-line bg-surface-2 p-3 text-xs">
            {question.paperMaterials.map((m) => (
              <div key={m.materialId} className="space-y-0.5">
                <p className="font-semibold text-ink">
                  {m.label}
                  {m.title ? ` · ${m.title}` : ""}
                </p>
                <p className="line-clamp-2 text-2xs leading-5 text-muted">
                  {m.paragraphs[0]?.text ?? ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 快拆 1：判主题类型 */}
      <section className="space-y-2.5 rounded-card border border-line bg-surface p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-ink">
            1. 判主题类型（决定套哪套兜底母版）
          </h3>
          {state.themePassed && (
            <span className="inline-flex items-center gap-1 text-2xs text-positive">
              <CheckCircle2 className="size-3.5" />
              已判对：{drill.themeType}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {SHENLUN_ESSAY_THEME_TYPES.map((t) => {
            const selected = state.selectedTheme === t;
            const correct = t === drill.themeType;
            return (
              <button
                key={t}
                type="button"
                onClick={() =>
                  onChangeState({
                    ...state,
                    selectedTheme: t,
                    themePassed: t === drill.themeType,
                  })
                }
                className={cn(
                  "rounded-control border px-3 py-1.5 text-xs font-medium transition-colors",
                  selected && correct
                    ? "border-positive/50 bg-positive/15 text-positive"
                    : selected && !correct
                      ? "border-negative/50 bg-negative/15 text-negative"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
        {state.selectedTheme && !state.themePassed && (
          <p className="text-2xs text-negative">
            再看题干关键词：本题核心词为「{drill.keywords.a}
            {drill.keywords.b ? ` / ${drill.keywords.b}` : ""}
            {drill.keywords.c ? ` → ${drill.keywords.c}` : ""}」，属于{" "}
            <strong>{drill.themeType}</strong>。
          </p>
        )}
      </section>

      {/* 快拆 2：圈题干四角色 */}
      <section className="space-y-2.5 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-ink">
            2. 圈出题干关键词（防漏词跑题）
          </h3>
          <div className="flex flex-wrap gap-1 text-2xs">
            {SHENLUN_ESSAY_ROLE_KEYS.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setActiveRole(role)}
                className={cn(
                  "rounded-control border px-2 py-0.5 font-medium",
                  activeRole === role
                    ? ROLE_TONE[role]
                    : "border-line text-muted hover:text-ink",
                )}
              >
                {SHENLUN_ESSAY_ROLE_LABELS[role]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-control border border-line bg-surface-2 p-3 text-sm leading-7">
          {drill.chunks.map((chunk, idx) => {
            const picked = chunkRoles[idx] ?? null;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => toggleChunk(idx)}
                className={cn(
                  "rounded-control border px-1.5 py-0.5 text-left transition-colors motion-reduce:transition-none",
                  picked
                    ? ROLE_TONE[picked]
                    : "border-dashed border-line text-ink hover:border-accent/50",
                )}
              >
                {chunk.text}
                {picked && (
                  <span className="ml-1 text-2xs opacity-80">
                    [{SHENLUN_ESSAY_ROLE_LABELS[picked]}]
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-2xs">
          <button
            type="button"
            onClick={() =>
              onChangeState({ ...state, chunksChecked: !state.chunksChecked })
            }
            className="text-accent underline underline-offset-4"
          >
            {state.chunksChecked ? "收起参考圈词" : "核对参考题干关键词"}
          </button>
          <span className="text-subtle">
            {state.chunksChecked ? (
              <>
                核心词：{drill.keywords.a}
                {drill.keywords.b ? ` · ${drill.keywords.b}` : ""}
                {drill.keywords.c ? ` · ${drill.keywords.c}` : ""}
              </>
            ) : (
              "先点击题干词块完成圈词，再点左侧核对"
            )}
          </span>
        </div>

        {state.chunksChecked && step2Check && (
          <div className="space-y-2 rounded-control border border-line bg-surface-2 p-2.5 text-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "font-semibold",
                  step2Check.correct ? "text-positive" : "text-warning",
                )}
              >
                {step2Check.correct
                  ? "圈词完全精准！四类角色全部对应到位。"
                  : `核对结果：${step2Check.chunkResults.filter((c) => c.correct).length}/${step2Check.chunkResults.length} 词块匹配`}
              </span>
              <span className="text-subtle">
                {step2Check.roleResults
                  .map((r) => `${r.label}${r.correct ? "✓" : "△"}`)
                  .join(" · ")}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {drill.chunks
                .filter((c) => c.role !== null)
                .map((c, idx) => (
                  <span
                    key={idx}
                    className={cn(
                      "rounded-control border px-1.5 py-0.5",
                      ROLE_TONE[c.role!],
                    )}
                  >
                    {SHENLUN_ESSAY_ROLE_LABELS[c.role!]}：{c.text}
                  </span>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* 快拆 3：定论证骨架与文体 */}
      <section className="space-y-2.5 rounded-card border border-line bg-surface p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-ink">
            3. 定分论点骨架
            {skeletonRevealed ? `（推荐文体：${drill.genre}）` : "（先选定论证逻辑）"}
          </h3>
          {state.skeletonPassed && (
            <span className="inline-flex items-center gap-1 text-2xs text-positive">
              <CheckCircle2 className="size-3.5" />
              骨架已锁定
            </span>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {SHENLUN_ESSAY_SKELETON_OPTIONS.map((opt, idx) => {
            const selected = state.selectedSkeleton === idx;
            const correct = idx === expectedSkeleton;
            return (
              <button
                key={opt}
                type="button"
                onClick={() =>
                  onChangeState({
                    ...state,
                    selectedSkeleton: idx,
                    skeletonPassed: idx === expectedSkeleton,
                  })
                }
                className={cn(
                  "rounded-card border px-3 py-2 text-left text-xs transition-colors",
                  selected && correct
                    ? "border-positive/50 bg-positive/15 font-medium text-positive"
                    : selected && !correct
                      ? "border-negative/50 bg-negative/15 text-negative"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {skeletonRevealed ? (
          <p className="text-2xs text-subtle">文体提示：{drill.genreReason}</p>
        ) : (
          <p className="text-2xs text-subtle">
            选定论证骨架后，揭晓推荐文体与拆题理由。
          </p>
        )}
      </section>

      {/* 完成提示 & 直通第 2 步 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-line-strong bg-riso-butter/40 p-3.5">
        <div className="min-w-0 flex-1 space-y-1 text-xs">
          <p className="font-semibold text-ink">
            {allStepsTouched
              ? "三项快拆全部完成！可独立构思总论点，或展开参考立意对照"
              : "完成主题判别、圈词核对与骨架选定即可锁定思路（也可随时直入第 2 步填模板）"}
          </p>
          {showReferenceThesis ? (
            <div className="space-y-1.5 rounded-control border border-line bg-surface p-2.5 text-2xs text-muted">
              <p className="font-medium text-ink">
                参考立意：{drill.referenceTitle} —— {drill.referenceThesis}
              </p>
              <p className="text-subtle">{drill.note}</p>
              <ul className="space-y-0.5 pl-3 text-ink/90">
                {drill.referencePoints.map((pt, idx) => (
                  <li key={pt.text} className="list-disc">
                    分论点 {idx + 1}：{pt.text}
                  </li>
                ))}
                {(drill.extraReferencePoints ?? []).map((pt, idx) => (
                  <li key={pt.text} className="list-disc text-accent">
                    拓展分论点 {drill.referencePoints.length + idx + 1}：{pt.text}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setShowReferenceThesis((v) => !v)}
            className="text-2xs text-accent underline underline-offset-4"
          >
            {showReferenceThesis ? "收起参考立意" : "展开参考立意对照"}
          </button>
        </div>
        <button
          type="button"
          onClick={onGoTemplate}
          className="riso-pill tap-control inline-flex min-h-9 shrink-0 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          带入主题词，去填兜底模板
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
