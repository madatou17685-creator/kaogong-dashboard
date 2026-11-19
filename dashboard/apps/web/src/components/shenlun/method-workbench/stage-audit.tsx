"use client";

import { useState } from "react";
import type { ShenlunWorkbenchProjection } from "@/lib/shenlun-method-workbench";
import type { ShenlunWorkbenchState } from "@/lib/shenlun-method-workbench-learning";
import {
  compareShenlunAuditField,
  formatShenlunMaterialScope,
  type ShenlunAuditFieldKey,
} from "@/lib/shenlun-audit-feedback";
import type { ShenlunWorkbenchProgress } from "@/components/shenlun/use-shenlun-workbench";

import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchCard,
  WorkbenchInner,
  WorkbenchSectionTitle,
} from "@/components/shenlun/method-workbench/workbench-ui";

const ROLE_LABELS: Record<string, string> = {
  verb: "动词",
  noun: "对象",
  scope: "范围",
  requirement: "要求",
  score: "分值",
  "word-limit": "字数",
};

const ROLE_TONE: Record<string, "accent" | "mark" | "positive" | "warning" | "line"> =
  {
    scope: "accent",
    noun: "mark",
    verb: "positive",
    requirement: "warning",
    score: "line",
    "word-limit": "line",
  };

type FieldKey = ShenlunAuditFieldKey;

const FIELD_LABELS: Record<FieldKey, string> = {
  questionType: "题型",
  object: "作答对象",
  scope: "材料范围",
  form: "答案形式",
  score: "分值",
  wordLimit: "字数上限",
};

function formPlaceholder(
  answerForm: ShenlunWorkbenchProjection["model"]["audit"]["expected"]["answerForm"],
): string {
  switch (answerForm) {
    case "one-paragraph":
      return "一段话";
    case "bullets":
      return "分条";
    case "official-doc":
      return "简讯 / 通知 / 总结";
    case "free":
      return "一段话或分条";
  }
}

function statusBadge(status: "match" | "close" | "off" | "empty") {
  if (status === "match") return <WorkbenchBadge tone="positive">对上了</WorkbenchBadge>;
  if (status === "close") return <WorkbenchBadge tone="warning">接近</WorkbenchBadge>;
  if (status === "off") return <WorkbenchBadge tone="negative">再想想</WorkbenchBadge>;
  return <WorkbenchBadge>未填</WorkbenchBadge>;
}

export function StageAudit({
  projection,
  state,
  progress,
}: {
  projection: ShenlunWorkbenchProjection;
  state: ShenlunWorkbenchState;
  progress: ShenlunWorkbenchProgress;
}) {
  const [selectedChunk, setSelectedChunk] = useState<number | null>(null);
  const audit = projection.model.audit;
  const fields = state.audit.fields;
  const submitted = state.audit.submitted;

  const setField = (key: FieldKey, value: string): void => {
    progress.update((current) => ({
      ...current,
      audit: {
        ...current.audit,
        fields: { ...current.audit.fields, [key]: value },
      },
    }));
  };

  const submit = (): void => {
    progress.update((current) => ({
      ...current,
      audit: { ...current.audit, submitted: true },
    }));
  };

  return (
    <WorkbenchCard data-workbench-card="audit">
      <WorkbenchSectionTitle
        eyebrow="第 1 步 · 审题"
        title="先把题干拆成四个约束"
        description="动词定题型，名词定对象，范围定读哪几份材料，要求定答案形式。先自己填，再对照。"
        aside={
          <WorkbenchBadge tone={submitted ? "positive" : "line"}>
            {submitted ? "已对照" : "待提交"}
          </WorkbenchBadge>
        }
      />

      <div className="mt-3">
        <p className="text-2xs text-subtle">
          点题干切块，看它在提醒什么：
        </p>
        <div className="mt-1.5 flex flex-wrap items-start gap-1 text-sm leading-7">
          {audit.chunks.map((chunk, index) => (
            <button
              key={`${chunk.role}-${index}`}
              type="button"
              onClick={() =>
                setSelectedChunk(selectedChunk === index ? null : index)
              }
              className="rounded-[3px] border border-line/70 px-0.5 text-left text-ink hover:border-accent/50 hover:bg-accent/5"
              aria-pressed={selectedChunk === index}
            >
              <span className="border-b border-dashed border-line pb-0.5">
                {chunk.text}
              </span>
              <span className="ml-1 align-middle text-[10px] text-subtle">
                {ROLE_LABELS[chunk.role] ?? chunk.role}
              </span>
            </button>
          ))}
        </div>
        {selectedChunk !== null ? (
          <div className="mt-2 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs leading-5 text-muted">
            <WorkbenchBadge tone={ROLE_TONE[audit.chunks[selectedChunk]?.role ?? "line"] ?? "line"}>
              {ROLE_LABELS[audit.chunks[selectedChunk]?.role ?? ""] ??
                audit.chunks[selectedChunk]?.role}
            </WorkbenchBadge>
            <p className="mt-1">{audit.chunks[selectedChunk]?.note}</p>
          </div>
        ) : null}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="text-muted">题型</span>
          <select
            value={fields.questionType}
            onChange={(event) => setField("questionType", event.target.value)}
            className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink focus:border-accent/60"
          >
            <option value="">未选</option>
            <option value="归纳概括">归纳概括</option>
            <option value="综合分析">综合分析</option>
            <option value="提出对策">提出对策</option>
            <option value="公文写作">公文写作</option>
            <option value="综合写作">综合写作</option>
          </select>
        </label>
        <label className="block text-xs">
          <span className="text-muted">材料范围</span>
          <input
            value={fields.scope}
            onChange={(event) => setField("scope", event.target.value)}
            placeholder={`例如：${formatShenlunMaterialScope(audit.expected.scopeMaterialIds)}`}
            className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink placeholder:text-subtle focus:border-accent/60"
          />
        </label>
        <label className="block text-xs sm:col-span-2">
          <span className="text-muted">作答对象（一句话）</span>
          <input
            value={fields.object}
            onChange={(event) => setField("object", event.target.value)}
            placeholder={`例如：${audit.expected.object}`}
            className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink placeholder:text-subtle focus:border-accent/60"
          />
        </label>
        <label className="block text-xs">
          <span className="text-muted">答案形式</span>
          <input
            value={fields.form}
            onChange={(event) => setField("form", event.target.value)}
            placeholder={`例如：${formPlaceholder(audit.expected.answerForm)}`}
            className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink placeholder:text-subtle focus:border-accent/60"
          />
        </label>
        <label className="block text-xs">
          <span className="text-muted">分值</span>
          <input
            value={fields.score}
            onChange={(event) => setField("score", event.target.value)}
            placeholder={`例如：${projection.question.maxScore ?? 20} 分`}
            className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink placeholder:text-subtle focus:border-accent/60"
          />
        </label>
        <label className="block text-xs">
          <span className="text-muted">字数上限</span>
          <input
            value={fields.wordLimit}
            onChange={(event) => setField("wordLimit", event.target.value)}
            placeholder={`例如：${projection.question.wordLimit?.label ?? "按题干字数"}`}
            className="mt-1 min-h-9 w-full rounded-md border border-line bg-surface px-2 text-xs text-ink placeholder:text-subtle focus:border-accent/60"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <WorkbenchButton
          variant="primary"
          onClick={submit}
          data-workbench-action="submit-audit"
        >
          提交审题
        </WorkbenchButton>
        <WorkbenchButton
          variant="ghost"
          onClick={submit}
          data-workbench-action="skip-audit"
        >
          先看对照
        </WorkbenchButton>
        <span className="text-2xs text-subtle">
          审题不产生采分点，但决定后面找什么、写什么。
        </span>
      </div>

      {submitted ? (
        <div className="mt-3 space-y-2" data-workbench-audit-feedback>
          <WorkbenchInner>
            <p className="text-xs font-medium text-ink">你的约束 vs 参考</p>
            <div className="mt-2 space-y-1.5">
              {(Object.keys(FIELD_LABELS) as FieldKey[]).map((key) => {
                const result = compareShenlunAuditField(
                  key,
                  fields[key],
                  audit.expected,
                  {
                    maxScore: projection.question.maxScore,
                    wordLimitLabel:
                      projection.question.wordLimit?.label ?? null,
                  },
                );
                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-baseline gap-1.5 text-xs leading-5"
                  >
                    <span className="w-16 shrink-0 text-subtle">
                      {FIELD_LABELS[key]}
                    </span>
                    <span className="min-w-0 flex-1 text-ink">
                      {fields[key].trim() || "—"}
                    </span>
                    {statusBadge(result.status)}
                    <span className="w-full text-2xs text-muted sm:w-auto sm:flex-1">
                      {result.note}
                    </span>
                  </div>
                );
              })}
            </div>
          </WorkbenchInner>

          <WorkbenchInner>
            <p className="text-xs font-medium text-ink">参考约束</p>
            <ul className="mt-1 space-y-1 text-xs leading-5 text-muted">
              <li>
                题型：{audit.expected.questionType} · 对象：
                {audit.expected.object}
              </li>
              <li>
                范围：
                {formatShenlunMaterialScope(audit.expected.scopeMaterialIds)} ·
                形式：{formPlaceholder(audit.expected.answerForm)}
              </li>
              <li>
                参考句数：{audit.expected.sentenceRange[0]}–
                {audit.expected.sentenceRange[1]} 句 · 参考要点数：
                {audit.expected.pointCountRange[0]}–
                {audit.expected.pointCountRange[1]} 个
              </li>
            </ul>
          </WorkbenchInner>

          <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
            <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
              本题常见审题陷阱（{audit.traps.length} 条）
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-muted">
              {audit.traps.map((trap) => (
                <li key={trap}>{trap}</li>
              ))}
            </ul>
          </details>
        </div>
      ) : null}
    </WorkbenchCard>
  );
}
