"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Sparkles,
} from "lucide-react";
import {
  SHENLUN_AUDIT_ROLES,
  type ShenlunAuditRole,
  type ShenlunMethodAnswerForm,
} from "@kg/tutorial/shenlun-method-model";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export interface XiaotiAuditState {
  /** 用户点选的题干切片角色映射（按 chunk 下标） */
  chunkRoles?: Record<number, ShenlunAuditRole | null>;
  /** 用户自填审题四要素（通用保底，含无 model 旧题） */
  general?: {
    verb: string;
    object: string;
    scope: string;
    form: string;
  };
  /** 是否已揭晓参考审题解析 */
  checked?: boolean;
}

const AUDIT_ROLE_META: Record<
  ShenlunAuditRole,
  { label: string; hint: string; tone: string }
> = {
  verb: {
    label: "作答动词",
    hint: "概括/简述/分析/谈启示/写短评",
    tone: "border-accent/50 bg-accent/15 text-accent",
  },
  noun: {
    label: "作答对象",
    hint: "成效/原因/变化/意义/对策",
    tone: "border-mark/60 bg-mark/20 text-mark",
  },
  scope: {
    label: "材料范围",
    hint: "根据给定资料X",
    tone: "border-positive/50 bg-positive/15 text-positive",
  },
  requirement: {
    label: "作答要求",
    hint: "全面、准确、有条理/分条作答",
    tone: "border-warning/50 bg-warning/15 text-warning",
  },
  score: {
    label: "分值线索",
    hint: "反推采分点粒度",
    tone: "border-line-strong bg-surface-2 text-ink",
  },
  "word-limit": {
    label: "字数红线",
    hint: "不超过X字/约X字",
    tone: "border-negative/50 bg-negative/10 text-negative",
  },
};

const ANSWER_FORM_LABEL: Record<ShenlunMethodAnswerForm, string> = {
  "one-paragraph": "一段话连贯式（江苏高密风）",
  bullets: "分条列点式（每条带前置概括词）",
  "official-doc": "公文 / 实用文格式",
  free: "叙议短评 / 自由段落",
};

export function XiaotiStepAudit({
  question,
  state,
  onChangeState,
  onGoFind,
}: {
  question: ShenlunUnifiedQuestionProjection;
  state: XiaotiAuditState;
  onChangeState: (next: XiaotiAuditState) => void;
  onGoFind: () => void;
}) {
  const [activeRole, setActiveRole] = useState<ShenlunAuditRole>("noun");
  const [showMaterialsPreview, setShowMaterialsPreview] = useState(false);

  const model = question.methodModel?.model ?? null;
  const chunkRoles = state.chunkRoles ?? {};
  const general = state.general ?? {
    verb: "",
    object: "",
    scope: "",
    form: "",
  };
  const checked = state.checked === true;

  const toggleChunk = (idx: number) => {
    const current = chunkRoles[idx] ?? null;
    const nextRole = current === activeRole ? null : activeRole;
    onChangeState({
      ...state,
      chunkRoles: { ...chunkRoles, [idx]: nextRole },
    });
  };

  const updateGeneral = (
    field: keyof NonNullable<XiaotiAuditState["general"]>,
    value: string,
  ) => {
    onChangeState({
      ...state,
      general: {
        ...general,
        [field]: value,
      },
    });
  };

  const chunksMatchedCount = model
    ? model.audit.chunks.filter((c, i) => chunkRoles[i] === c.role).length
    : 0;

  return (
    <div data-shenlun-xiaoti-step="audit" className="space-y-4">
      {/* 题干 + 材料范围速览 */}
      <section className="space-y-3 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
          <span className="tabular-nums">
            {question.year} {question.provinceLabel} · 第 {question.ordinal} 题 ·{" "}
            {question.isShortReview ? "浙江短评" : question.questionType} ·{" "}
            {question.maxScore ?? "--"} 分 ·{" "}
            {question.wordLimit?.label ?? "字数见题干"}
          </span>
          <button
            type="button"
            onClick={() => setShowMaterialsPreview((v) => !v)}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs text-muted hover:text-ink"
          >
            <BookOpen className="size-3" />
            {showMaterialsPreview
              ? "收起材料概览"
              : `速览本题指定材料（${question.questionMaterialIds.length} / ${question.paperMaterials.length}）`}
          </button>
        </div>

        <p className="text-sm font-medium leading-7 text-ink">
          {question.prompt}
        </p>

        {question.requirements.length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-2xs">
            {question.requirements.map((req, idx) => (
              <span
                key={`${req}-${idx}`}
                className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-muted"
              >
                要求 {idx + 1}：{req}
              </span>
            ))}
          </div>
        )}

        {showMaterialsPreview && (
          <div className="max-h-56 space-y-2 overflow-y-auto rounded-control border border-line bg-surface-2/40 p-3 text-xs">
            {question.paperMaterials.map((m) => {
              const inScope = question.questionMaterialIds.includes(
                m.materialId,
              );
              return (
                <div
                  key={m.materialId}
                  className={cn(
                    "space-y-1 border-b border-line/60 pb-2 last:border-b-0 last:pb-0",
                    !inScope && "opacity-60",
                  )}
                >
                  <div className="flex items-center gap-2 font-medium text-ink">
                    <span>{m.label}</span>
                    {inScope ? (
                      <span className="rounded bg-positive/15 px-1.5 py-0.5 text-2xs text-positive">
                        指定材料
                      </span>
                    ) : (
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-2xs text-subtle">
                        同卷他材
                      </span>
                    )}
                  </div>
                  <p className="line-clamp-3 leading-5 text-muted">
                    {m.paragraphs[0]?.text ?? ""}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 分支 A：有拆题模型（20 道） -> 交互切片点选 */}
      {model ? (
        <section className="space-y-3 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-ink">
                第一步 · 30 秒审题切块（选成分刷子后点击题干词块）
              </h3>
              <p className="text-2xs text-subtle">
                把「动词/对象/材料范围/要求/字数」切分清楚再读材料，零硬门槛，也可直接揭晓标准拆解。
              </p>
            </div>
            <span className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-2xs tabular-nums text-subtle">
              已标 {Object.values(chunkRoles).filter(Boolean).length} /{" "}
              {model.audit.chunks.length} 块
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SHENLUN_AUDIT_ROLES.map((role) => {
              const meta = AUDIT_ROLE_META[role];
              const active = activeRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => setActiveRole(role)}
                  className={cn(
                    "rounded-control border px-2.5 py-1 text-xs transition-colors",
                    active
                      ? meta.tone
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                  title={meta.hint}
                >
                  {meta.label}
                  <span className="ml-1 text-2xs opacity-75">
                    · {meta.hint}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-control border border-line bg-surface-2/40 p-3 leading-7">
            {model.audit.chunks.map((chunk, idx) => {
              const picked = chunkRoles[idx] ?? null;
              const pickedMeta = picked ? AUDIT_ROLE_META[picked] : null;
              const expectedMeta = AUDIT_ROLE_META[chunk.role];
              const isMatch = picked === chunk.role;
              return (
                <button
                  key={`${chunk.text}-${idx}`}
                  type="button"
                  onClick={() => toggleChunk(idx)}
                  className={cn(
                    "inline-flex flex-wrap items-center gap-1 rounded-control border px-2 py-0.5 text-left text-xs transition-colors",
                    pickedMeta
                      ? pickedMeta.tone
                      : "border-line bg-surface text-ink hover:border-line-strong",
                    checked &&
                      !isMatch &&
                      "ring-1 ring-warning/60",
                  )}
                >
                  <span>{chunk.text}</span>
                  {pickedMeta && (
                    <span className="text-2xs opacity-80">
                      [{pickedMeta.label}]
                    </span>
                  )}
                  {checked && !isMatch && (
                    <span className="text-2xs font-medium text-warning">
                      → {expectedMeta.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeState({ ...state, checked: !checked })
              }
              className="inline-flex items-center gap-1.5 rounded-control border border-accent/50 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/20"
            >
              <Compass className="size-3.5" />
              {checked ? "收起标准拆题" : "核对切块并揭晓审题陷阱"}
            </button>
            {checked && (
              <span className="text-2xs tabular-nums text-positive">
                你的切块命中 {chunksMatchedCount} / {model.audit.chunks.length} 处
              </span>
            )}
          </div>

          {checked && (
            <div className="space-y-3 border-t border-line pt-3">
              {/* 预期 4 要素卡 */}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
                  <div className="text-2xs text-subtle">核心作答对象</div>
                  <div className="mt-0.5 text-xs font-medium text-ink">
                    {model.audit.expected.object}
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
                  <div className="text-2xs text-subtle">锁定材料范围</div>
                  <div className="mt-0.5 text-xs font-medium text-ink">
                    {model.audit.expected.scopeMaterialIds.join("、") || "全卷"}
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
                  <div className="text-2xs text-subtle">预期作答形态</div>
                  <div className="mt-0.5 text-xs font-medium text-ink">
                    {ANSWER_FORM_LABEL[model.audit.expected.answerForm]}
                  </div>
                </div>
                <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
                  <div className="text-2xs text-subtle">参考粒度区间</div>
                  <div className="mt-0.5 text-xs font-medium tabular-nums text-ink">
                    {model.audit.expected.pointCountRange[0]}–
                    {model.audit.expected.pointCountRange[1]} 个要点 ·{" "}
                    {model.audit.expected.sentenceRange[0]}–
                    {model.audit.expected.sentenceRange[1]} 句
                  </div>
                </div>
              </div>

              {/* 逐块影响力注释 */}
              <div className="space-y-1.5">
                <div className="text-2xs font-medium text-subtle">
                  逐块审题影响（为什么不能漏）
                </div>
                <div className="grid gap-1.5 md:grid-cols-2">
                  {model.audit.chunks.map((c, idx) => (
                    <div
                      key={`${c.text}-note-${idx}`}
                      className="rounded-control border border-line/70 bg-surface-2/30 px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-2xs",
                            AUDIT_ROLE_META[c.role].tone,
                          )}
                        >
                          {AUDIT_ROLE_META[c.role].label}
                        </span>
                        <span className="font-medium text-ink">{c.text}</span>
                      </div>
                      <p className="mt-1 text-2xs leading-5 text-muted">
                        {c.note}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 审题陷阱 */}
              {model.audit.traps.length > 0 && (
                <div className="rounded-control border border-warning/40 bg-warning/10 p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-warning">
                    <AlertTriangle className="size-3.5" />
                    本题常见审题踩坑（读材料前先拉警戒线）
                  </div>
                  <ul className="mt-1.5 space-y-1 text-muted">
                    {model.audit.traps.map((trap, i) => (
                      <li key={`${trap}-${i}`} className="leading-5">
                        · {trap}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        /* 分支 B：暂无专篇拆题模型（12 道江苏旧题） -> 通用四要素审题工作卡 */
        <section className="space-y-3 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-ink">
                第一步 · 通用审题四要素确认
              </h3>
              <p className="text-2xs text-subtle">
                本题暂未录入专篇拆题切片模型，用「题型 / 对象 / 材料 / 形态」四格手写锚定，系统自动保留到本题练习档案。
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeState({
                  ...state,
                  general: {
                    verb: question.questionType,
                    object: question.title,
                    scope:
                      question.questionMaterialIds.length > 0
                        ? question.questionMaterialIds.join("、")
                        : "请对照题干指定材料",
                    form:
                      question.province === "jiangsu-a" && !question.isShortReview
                        ? "江苏小题通常「一段话+分号串联」或依题干分条"
                        : "分条列点或短评段式",
                  },
                  checked: true,
                })
              }
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs text-muted hover:text-ink"
            >
              <Sparkles className="size-3 text-accent" />
              按题库元信息填入提示
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-2xs text-subtle">1. 作答动词与题型判断</span>
              <input
                type="text"
                value={general.verb}
                onChange={(e) => updateGeneral("verb", e.target.value)}
                placeholder={`例如：${question.questionType}（简述/分析/起草）`}
                className="w-full rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-2xs text-subtle">2. 核心作答对象（问什么）</span>
              <input
                type="text"
                value={general.object}
                onChange={(e) => updateGeneral("object", e.target.value)}
                placeholder="例如：主要变化与原因 / 对某句话的理解"
                className="w-full rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-2xs text-subtle">3. 材料范围与限定要求</span>
              <input
                type="text"
                value={general.scope}
                onChange={(e) => updateGeneral("scope", e.target.value)}
                placeholder={`题库绑定材料：${question.questionMaterialIds.join("、") || "见题干"}`}
                className="w-full rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-2xs text-subtle">4. 预期成文形态与字数卡点</span>
              <input
                type="text"
                value={general.form}
                onChange={(e) => updateGeneral("form", e.target.value)}
                placeholder={`字数：${question.wordLimit?.label ?? "见题干"}`}
                className="w-full rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
              />
            </label>
          </div>
        </section>
      )}

      {/* 底部行动栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-3">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <CheckCircle2
            className={cn(
              "size-4",
              checked || general.object.trim().length > 0
                ? "text-positive"
                : "text-subtle",
            )}
          />
          <span>
            {checked
              ? "已完成审题切块与易错陷阱检查，可带着作答对象进材料找点。"
              : "随时可跳过核对，直接去第二步划材料抓要点。"}
          </span>
        </div>
        <button
          type="button"
          onClick={onGoFind}
          className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink hover:opacity-90"
        >
          带着题干去找点
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
