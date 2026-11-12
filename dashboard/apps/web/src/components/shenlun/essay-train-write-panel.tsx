"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  FileText,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  shenlunEssayModelRows,
  type ShenlunEssayDrill,
} from "@kg/tutorial/shenlun-essay-drills";
import {
  buildProvinceHref,
  shenlunProvinceLabel,
} from "@/lib/shenlun-province";
import { EssayTrainQuestionPicker } from "@/components/shenlun/essay-train-question-picker";
import { useShenlunEssayOutline } from "@/components/shenlun/use-shenlun-essay-outline";
import { isShenlunEssayOutlineFilled } from "@/lib/shenlun-essay-outline";
import {
  compareShenlunEssayAnswer,
  type ShenlunEssaySuggestion,
} from "@/lib/shenlun-essay-compare";
import {
  countShenlunEssayWords,
  latestShenlunEssayTrainAttempt,
  type ShenlunEssayTrainEntry,
  type ShenlunEssayTrainEvaluation,
  type ShenlunEssayTrainStoreV1,
} from "@/lib/shenlun-essay-train";
import type { ShenlunEssayTrainQuestionView } from "@/lib/shenlun-essay-view";
import { cn } from "@/lib/cn";

const SUGGESTED_MINUTES = 30;

function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(
    safe % 60,
  ).padStart(2, "0")}`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

const EVALUATION_BUTTONS: Array<{
  value: Exclude<ShenlunEssayTrainEvaluation, "">;
  label: string;
}> = [
  { value: "correct", label: "✓ 已掌握" },
  { value: "partial", label: "◐ 部分掌握" },
  { value: "wrong", label: "✗ 需复习" },
];

function SuggestionChip({ suggestion }: { suggestion: ShenlunEssaySuggestion }) {
  return (
    <span
      className={cn(
        "rounded-[3px] px-1.5 py-0.5 text-2xs",
        suggestion === "correct"
          ? "bg-positive/15 text-positive"
          : suggestion === "partial"
            ? "bg-warning/15 text-warning"
            : "bg-negative/15 text-negative",
      )}
    >
      建议：{suggestion === "correct" ? "已掌握" : suggestion === "partial" ? "部分掌握" : "需复习"}
    </span>
  );
}

export function EssayTrainWritePanel({
  questions,
  drills,
  question,
  drill,
  questionKey,
  store,
  entry,
  ready,
  onSelect,
  onSaveDraft,
  onSubmit,
  onEvaluate,
  onClearDraft,
  onGoDrill,
  onGoTemplate,
}: {
  questions: readonly ShenlunEssayTrainQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  question: ShenlunEssayTrainQuestionView;
  drill: ShenlunEssayDrill;
  questionKey: string;
  store: ShenlunEssayTrainStoreV1;
  entry: ShenlunEssayTrainEntry | null;
  ready: boolean;
  onSelect: (questionKey: string) => void;
  onSaveDraft: (questionKey: string, text: string) => void;
  onSubmit: (questionKey: string, text: string) => void;
  onEvaluate: (
    questionKey: string,
    evaluation: ShenlunEssayTrainEvaluation,
    attemptId?: string,
  ) => void;
  onClearDraft: (questionKey: string) => void;
  onGoDrill: () => void;
  onGoTemplate: () => void;
}) {
  const outlineStore = useShenlunEssayOutline();
  const outline = outlineStore.get(questionKey);
  const step3Passed = entry?.step3?.passed === true;
  const outlineFilled = isShenlunEssayOutlineFilled(outline);
  const filledCount = outline
    ? [
        outline.title,
        outline.thesis,
        ...outline.points,
      ].filter((value) => value.trim().length > 0).length
    : 0;
  const gated = !step3Passed || !outlineFilled;

  const [text, setText] = useState("");
  const [view, setView] = useState<"write" | "compare">("write");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const hydratedKeyRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const latest = latestShenlunEssayTrainAttempt(entry);

  // 等本机存储 ready 后再灌入草稿；之后不再覆盖用户输入。
  useEffect(() => {
    if (!ready || gated) return;
    if (hydratedKeyRef.current === questionKey) return;
    const draft = entry?.draft ?? latest?.text ?? "";
    setText(draft);
    setView(latest && draft === latest.text ? "compare" : "write");
    setStartedAt(Date.now());
    hydratedKeyRef.current = questionKey;
  }, [entry, gated, latest, questionKey, ready]);

  useEffect(() => {
    if (view !== "write" || gated) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [gated, view]);

  // 1.5s 防抖自动保存；切题/卸载时清理定时器。
  useEffect(() => {
    if (!ready || gated) return;
    if (hydratedKeyRef.current !== questionKey) return;
    if (text === (entry?.draft ?? "")) return;
    setSaveStatus("saving");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onSaveDraft(questionKey, text);
      setSaveStatus("saved");
    }, 1500);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [entry?.draft, gated, onSaveDraft, questionKey, ready, text]);

  const result = useMemo(() => {
    if (!latest) return null;
    return compareShenlunEssayAnswer({
      answer: latest.text,
      model: shenlunEssayModelRows(drill),
      keywords: [drill.keywords.a, drill.keywords.b, drill.keywords.c].filter(
        (item): item is string => Boolean(item && item.trim()),
      ),
    });
  }, [drill, latest]);

  const wordCount = countShenlunEssayWords(text);
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));

  const submit = (): void => {
    if (!text.trim() || gated) return;
    onSubmit(questionKey, text);
    setView("compare");
  };

  const rewrite = (): void => {
    onClearDraft(questionKey);
    setText("");
    setView("write");
    setStartedAt(Date.now());
    setSaveStatus("idle");
  };

  return (
    <div className="space-y-3">
      <section className="rounded-card border border-line bg-surface p-4">
        <EssayTrainQuestionPicker
          questions={questions}
          drills={drills}
          questionKey={questionKey}
          store={store}
          onSelect={onSelect}
          mode="write"
          writeReady={(key) => {
            const target = drills.find((item) => item.questionKey === key);
            const targetEntry = store.entries[key];
            const targetOutline = outlineStore.get(key);
            return (
              target !== undefined &&
              targetEntry?.step3?.passed === true &&
              isShenlunEssayOutlineFilled(targetOutline)
            );
          }}
        />
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-2xs text-subtle">
            {question.year} 年 · {shenlunProvinceLabel(drill.province)} {question.questionId.toUpperCase()} · 上手写
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
            {gated ? "先学方法，再动笔" : view === "compare" && latest ? "对照：我的作答 vs 6 段骨架" : "写这道题"}
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            训练写作与正式作答分开：这里不生成 attempt、不进正确率；完整范文与 5 维复盘仍在作答页。
          </p>
        </div>

        {!outlineStore.ready ? (
          <p className="mt-3 rounded-md border border-line bg-surface-2/50 px-3 py-2 text-2xs text-subtle">
            正在读取本题提纲…
          </p>
        ) : gated ? (
          <div className="mt-3 rounded-lg border border-warning/30 bg-warning/10 p-3">
            <p className="text-xs font-medium text-warning">还差两步才能写</p>
            <ul className="mt-2 space-y-1 text-2xs text-muted">
              <li className={step3Passed ? "text-positive" : "text-warning"}>
                {step3Passed ? "✓" : "!"} 第 3 步「定骨架」通过
              </li>
              <li className={outlineFilled ? "text-positive" : "text-warning"}>
                {outlineFilled ? "✓" : "!"} 模板 5 个必填槽位（已填 {filledCount}/5）
              </li>
            </ul>
            <div className="mt-2 flex flex-wrap gap-2">
              {!step3Passed ? (
                <button
                  type="button"
                  onClick={onGoDrill}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
                >
                  去拆题
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              ) : null}
              {!outlineFilled ? (
                <button
                  type="button"
                  onClick={onGoTemplate}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
                >
                  <ClipboardCheck className="size-3.5" aria-hidden />
                  去填模板
                </button>
              ) : null}
            </div>
          </div>
        ) : view === "write" ? (
          <div className="mt-3">
            <div className="flex flex-wrap gap-1.5 text-2xs">
              <span className="rounded-md border border-line bg-surface-2 px-2 py-1 text-muted">
                {question.maxScore} 分
              </span>
              <span className="rounded-md border border-line bg-surface-2 px-2 py-1 text-muted">
                {question.wordLimitLabel}
              </span>
              <span className="rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-accent">
                {drill.themeType} · {drill.genre}
              </span>
              <span className="rounded-md border border-line bg-surface-2 px-2 py-1 text-muted">
                建议 {SUGGESTED_MINUTES} 分钟
              </span>
            </div>
            <p className="mt-2 text-sm leading-6 text-ink">{question.prompt}</p>
            <details className="mt-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
              <summary className="cursor-pointer select-none text-2xs text-muted">
                看材料（{question.materials.length} 份）
              </summary>
              <div className="mt-2 space-y-2">
                {question.materials.map((material) => (
                  <div key={material.materialId}>
                    <p className="text-2xs text-subtle">
                      {material.label}
                      {material.title ? ` · ${material.title}` : ""}
                    </p>
                    {material.paragraphs.map((paragraph) => (
                      <p
                        key={paragraph.paragraphId}
                        className="mt-1 text-xs leading-6 text-muted"
                      >
                        {paragraph.text}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </details>
            <label className="mt-3 block">
              <span className="sr-only">写作正文</span>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                data-shenlun-essay-train-text
                rows={14}
                spellCheck={false}
                placeholder="按骨架写整篇：开头 → 分论点 1 → 分论点 2 → 分论点 3 → 结尾……"
                className="w-full resize-y rounded-md border border-line bg-surface-2 px-3 py-2 text-sm leading-7 text-ink outline-none placeholder:text-subtle focus:border-accent/60"
              />
            </label>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
              <span className="num">
                已写 {wordCount} 字
                {question.wordLimitLabel ? `（目标 ${question.wordLimitLabel}）` : ""}
              </span>
              <span className="inline-flex items-center gap-1 num">
                <Clock3 className="size-3" aria-hidden />
                {formatElapsed(elapsed)} · 建议 {SUGGESTED_MINUTES} 分钟
              </span>
              <span role="status">
                {saveStatus === "saving"
                  ? "保存中…"
                  : saveStatus === "saved"
                    ? "草稿已保存"
                    : "草稿自动保存"}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={submit}
                disabled={!text.trim()}
                data-shenlun-essay-train-submit
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save className="size-3.5" aria-hidden />
                写完了，对照 6 段骨架
              </button>
              <button
                type="button"
                onClick={rewrite}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                清空重写
              </button>
              <Link
                href={buildProvinceHref(
                `/shenlun/q/${question.paperId}/${question.questionId}`,
                drill.province,
              )}
              data-shenlun-essay-train-formal
                prefetch={false}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
              >
                <ExternalLink className="size-3.5" aria-hidden />
                去正式作答页
              </Link>
            </div>
            <p className="mt-2 text-2xs leading-4 text-subtle">
              对照为本地文字比对，仅供自评参考，不是评分；用自己的话复述覆盖率会偏低，以自我判断为准。
            </p>
          </div>
        ) : latest && result ? (
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span className="rounded-md border border-line bg-surface-2 px-2 py-1 text-muted">
                整体覆盖 {percent(result.coverage)}
              </span>
              <span className="rounded-md border border-line bg-surface-2 px-2 py-1 text-muted">
                我的字数 {latest.wordCount}
              </span>
              <SuggestionChip suggestion={result.suggestion} />
              <span className="text-subtle">
                {latest.evaluation ? "已自评，可改" : "按自己的判断选择自评"}
              </span>
            </div>

            <div
              className="mt-2 flex flex-wrap gap-1.5"
              role="group"
              aria-label="写题自评"
            >
              {EVALUATION_BUTTONS.map((button) => {
                const active = latest.evaluation === button.value;
                const suggested =
                  !latest.evaluation && result.suggestion === button.value;
                return (
                  <button
                    key={button.value}
                    type="button"
                    onClick={() =>
                      onEvaluate(questionKey, button.value, latest.id)
                    }
                    aria-pressed={active}
                    data-shenlun-essay-train-eval={button.value}
                    className={cn(
                      "min-h-8 rounded-md border px-2.5 text-2xs transition-colors",
                      active
                        ? "border-accent/50 bg-accent/10 text-accent"
                        : suggested
                          ? "border-dashed border-accent/40 text-accent"
                          : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {button.label}
                  </button>
                );
              })}
            </div>

            <details className="mt-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
              <summary className="cursor-pointer select-none text-2xs text-muted">
                我的作答（{latest.wordCount} 字）
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-muted">
                {latest.text}
              </p>
            </details>

            <div className="mt-3 space-y-2">
              <p className="text-2xs tracking-wide text-subtle">
                逐段对照 ·{" "}
                <mark className="rounded bg-positive/20 px-1 text-ink">
                  绿色
                </mark>
                ＝写到、灰色＝还没写到
              </p>
              {result.roles.map((role) => (
                <section
                  key={role.role}
                  className="rounded-lg border border-line bg-surface-2/40 p-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs font-medium text-ink">{role.role}</h3>
                    <span className="text-2xs text-subtle">
                      覆盖 {percent(role.coverage)} · {role.hitCount}/{role.total} 句命中
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-6">
                    {role.segments.map((segment, index) =>
                      segment.hit ? (
                        <mark
                          key={`${role.role}-${index}-${segment.text}`}
                          className="rounded bg-positive/20 px-0.5 text-ink"
                        >
                          {segment.text}
                        </mark>
                      ) : (
                        <span
                          key={`${role.role}-${index}-${segment.text}`}
                          className="text-subtle"
                        >
                          {segment.text}
                        </span>
                      ),
                    )}
                  </p>
                </section>
              ))}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5 text-2xs">
              {result.keywords.map((keyword) => (
                <span
                  key={keyword.keyword}
                  className={cn(
                    "rounded-md border px-2 py-1",
                    keyword.hit
                      ? "border-positive/30 bg-positive/10 text-positive"
                      : "border-line bg-surface-2 text-subtle",
                  )}
                >
                  {keyword.hit ? "✓" : "✗"} {keyword.keyword}
                </span>
              ))}
            </div>

            <p className="mt-2 text-2xs leading-4 text-subtle">
              {result.disclaimer}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setView("write");
                  setStartedAt(Date.now());
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
              >
                <FileText className="size-3.5" aria-hidden />
                继续修改，再交一次
              </button>
              <button
                type="button"
                onClick={rewrite}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                从空白重写
              </button>
              <Link
                href={buildProvinceHref(
                `/shenlun/q/${question.paperId}/${question.questionId}`,
                drill.province,
              )}
              data-shenlun-essay-train-formal
                prefetch={false}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
              >
                <ExternalLink className="size-3.5" aria-hidden />
                去正式作答页看范文与 5 维复盘
              </Link>
            </div>
            {outline?.title ? (
              <p className="mt-2 flex items-start gap-1 text-2xs leading-4 text-positive">
                <CheckCircle2 className="mt-0.5 size-3 shrink-0" aria-hidden />
                本题提纲：{outline.title}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 rounded-md border border-line bg-surface-2/50 px-3 py-2 text-2xs text-subtle">
            还没有提交记录；写完后点「对照 6 段骨架」。
          </p>
        )}

        {outlineStore.storageError ? (
          <p
            role="alert"
            className="mt-2 rounded-md border border-negative/40 bg-negative/10 px-2 py-1.5 text-2xs text-negative"
          >
            {outlineStore.storageError}
          </p>
        ) : null}
      </section>
    </div>
  );
}
