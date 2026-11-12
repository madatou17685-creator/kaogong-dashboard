"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  RotateCcw,
} from "lucide-react";
import {
  SHENLUN_ESSAY_ROLE_KEYS,
  SHENLUN_ESSAY_ROLE_LABELS,
  SHENLUN_ESSAY_SKELETON_OPTIONS,
  SHENLUN_ESSAY_THEME_TYPES,
  checkShenlunEssayStep1,
  checkShenlunEssayStep2,
  checkShenlunEssayStep3,
  shenlunEssayModelRows,
  shenlunEssaySkeletonIndex,
  shenlunEssayThemeIndex,
  type ShenlunEssayDrill,
  type ShenlunEssayRoleKey,
  shenlunEssayReferenceSourceLabel,
} from "@kg/tutorial/shenlun-essay-drills";
import { shenlunProvinceLabel } from "@/lib/shenlun-province";
import { SHENLUN_SENTENCES } from "@kg/tutorial/shenlun-sentences";
import { EssayTrainQuestionPicker } from "@/components/shenlun/essay-train-question-picker";
import type { ShenlunEssayTrainEntry, ShenlunEssayTrainStoreV1 } from "@/lib/shenlun-essay-train";
import type { ShenlunEssayTrainQuestionView } from "@/lib/shenlun-essay-view";
import { cn } from "@/lib/cn";

type StepNumber = 1 | 2 | 3;

function roleLabel(role: ShenlunEssayRoleKey | null): string {
  return role ? SHENLUN_ESSAY_ROLE_LABELS[role] : "不圈";
}

function Feedback({
  correct,
  title,
  children,
}: {
  correct: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        "mt-3 rounded-lg border px-3 py-2.5 text-xs leading-5",
        correct
          ? "border-positive/40 bg-positive/10"
          : "border-negative/40 bg-negative/10",
      )}
    >
      <p className={cn("font-medium", correct ? "text-positive" : "text-negative")}>
        {title}
      </p>
      <div className="mt-1 text-muted">{children}</div>
    </div>
  );
}

export function EssayTrainDrillPanel({
  questions,
  drills,
  question,
  drill,
  questionKey,
  store,
  entry,
  onSelect,
  onRecordStep,
  onGoTemplate,
  onGoWrite,
}: {
  questions: readonly ShenlunEssayTrainQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  question: ShenlunEssayTrainQuestionView;
  drill: ShenlunEssayDrill;
  questionKey: string;
  store: ShenlunEssayTrainStoreV1;
  entry: ShenlunEssayTrainEntry | null;
  onSelect: (questionKey: string) => void;
  onRecordStep: (
    questionKey: string,
    step: "step1" | "step2" | "step3",
    payload: {
      choice?: number;
      roles?: Partial<Record<ShenlunEssayRoleKey, number[]>>;
    },
    correct: boolean,
  ) => void;
  onGoTemplate: () => void;
  onGoWrite: () => void;
}) {
  const [step, setStep] = useState<StepNumber>(1);
  const [choice1, setChoice1] = useState<number | null>(null);
  const [choice3, setChoice3] = useState<number | null>(null);
  const [roles, setRoles] = useState<
    Partial<Record<ShenlunEssayRoleKey, number[]>>
  >({});
  const [activeRole, setActiveRole] = useState<ShenlunEssayRoleKey>("topic");
  const [checked2, setChecked2] = useState(false);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [materialsOpen, setMaterialsOpen] = useState(false);

  useEffect(() => {
    setStep(1);
    setChoice1(null);
    setChoice3(null);
    setRoles({});
    setActiveRole("topic");
    setChecked2(false);
    setSummaryVisible(false);
    setMaterialsOpen(false);
  }, [questionKey]);

  const themeAnswer = shenlunEssayThemeIndex(drill.themeType);
  const skeletonAnswer = shenlunEssaySkeletonIndex(drill.themeType);
  const step1Result =
    choice1 === null ? null : checkShenlunEssayStep1(drill, choice1);
  const step2Result = checked2
    ? checkShenlunEssayStep2(drill, roles)
    : null;
  const step3Result =
    choice3 === null ? null : checkShenlunEssayStep3(drill, choice3);
  const stepPassed: Record<StepNumber, boolean> = {
    1: entry?.step1?.passed === true,
    2: entry?.step2?.passed === true,
    3: entry?.step3?.passed === true,
  };
  const allPassed = stepPassed[1] && stepPassed[2] && stepPassed[3];
  const totalRolePicks = SHENLUN_ESSAY_ROLE_KEYS.reduce(
    (sum, key) => sum + (roles[key]?.length ?? 0),
    0,
  );
  const roleByChunk = useMemo(() => {
    const map = new Map<number, ShenlunEssayRoleKey>();
    for (const key of SHENLUN_ESSAY_ROLE_KEYS) {
      for (const index of roles[key] ?? []) map.set(index, key);
    }
    return map;
  }, [roles]);
  const phrases = useMemo(
    () =>
      drill.phraseIds
        .map((id) => SHENLUN_SENTENCES.find((sentence) => sentence.id === id))
        .filter((sentence): sentence is (typeof SHENLUN_SENTENCES)[number] =>
          Boolean(sentence),
        ),
    [drill.phraseIds],
  );
  const mismatchedChunks =
    step2Result?.chunkResults.filter((chunk) => !chunk.correct) ?? [];
  const materialParagraphs = question.materials.reduce(
    (sum, material) => sum + material.paragraphs.length,
    0,
  );

  const answerStep1 = (index: number): void => {
    if (step1Result !== null) return;
    setChoice1(index);
    onRecordStep(
      questionKey,
      "step1",
      { choice: index },
      checkShenlunEssayStep1(drill, index),
    );
  };

  const toggleChunk = (index: number): void => {
    if (step2Result) return;
    setRoles((current) => {
      const next: Partial<Record<ShenlunEssayRoleKey, number[]>> = {};
      for (const key of SHENLUN_ESSAY_ROLE_KEYS) {
        next[key] = (current[key] ?? []).filter((value) => value !== index);
      }
      const active = next[activeRole] ?? [];
      next[activeRole] = active.includes(index)
        ? active.filter((value) => value !== index)
        : [...active, index];
      return next;
    });
  };

  const checkRoles = (): void => {
    if (totalRolePicks === 0) return;
    const result = checkShenlunEssayStep2(drill, roles);
    setChecked2(true);
    onRecordStep(
      questionKey,
      "step2",
      { roles },
      result.correct,
    );
  };

  const answerStep3 = (index: number): void => {
    if (step3Result !== null) return;
    setChoice3(index);
    onRecordStep(
      questionKey,
      "step3",
      { choice: index },
      checkShenlunEssayStep3(drill, index),
    );
  };

  const restart = (): void => {
    setStep(1);
    setChoice1(null);
    setChoice3(null);
    setRoles({});
    setActiveRole("topic");
    setChecked2(false);
    setSummaryVisible(false);
  };

  const stepTitle =
    step === 1 ? "第 1 步 · 判主题类型" : step === 2 ? "第 2 步 · 圈题干" : "第 3 步 · 定骨架";

  return (
    <div className="space-y-3">
      <section className="rounded-card border border-line bg-surface p-4">
        <EssayTrainQuestionPicker
          questions={questions}
          drills={drills}
          questionKey={questionKey}
          store={store}
          onSelect={onSelect}
        />
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
          <div>
            <p className="text-2xs text-subtle">{question.year} 年 · {shenlunProvinceLabel(drill.province)} {question.questionId.toUpperCase()}</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
              {stepTitle}
            </h2>
          </div>
          <div className="flex items-center gap-1.5" aria-label="拆题进度">
            {([1, 2, 3] as const).map((number) => (
              <span
                key={number}
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded-full border text-2xs num",
                  stepPassed[number]
                    ? "border-positive/40 bg-positive/15 text-positive"
                    : number === step
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-line bg-surface-2 text-subtle",
                )}
              >
                {stepPassed[number] ? "✓" : number}
              </span>
            ))}
          </div>
        </div>

        <p className="mt-3 text-sm leading-6 text-ink">{question.prompt}</p>
        <details
          open={materialsOpen}
          onToggle={(event) => setMaterialsOpen(event.currentTarget.open)}
          className="mt-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2"
        >
          <summary className="cursor-pointer select-none text-2xs text-muted">
            看材料（{question.materials.length} 份 / {materialParagraphs} 段）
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

        {step === 1 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">
              这道题的主题类型是哪一种？
            </h3>
            <p className="mt-0.5 text-2xs text-subtle">
              先看题干给了几个主题词、它们是什么关系，再选；选完立即反馈。
            </p>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {SHENLUN_ESSAY_THEME_TYPES.map((label, index) => {
                const answer = index === themeAnswer;
                const mine = index === choice1;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => answerStep1(index)}
                    disabled={step1Result !== null}
                    data-shenlun-essay-step1={index}
                    className={cn(
                      "min-h-10 rounded-md border px-3 py-2 text-left text-xs transition-colors",
                      step1Result === null
                        ? "border-line bg-surface-2/50 text-ink hover:border-accent/40"
                        : answer
                          ? "border-positive/50 bg-positive/10 text-positive"
                          : mine
                            ? "border-negative/50 bg-negative/10 text-negative"
                            : "border-line bg-surface text-subtle opacity-70",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {step1Result !== null ? (
              <Feedback
                correct={step1Result}
                title={step1Result ? "✓ 判对了" : "✗ 再想想"}
              >
                <p>
                  本题属于「{drill.themeType}」。{drill.note}
                </p>
                {!step1Result ? (
                  <p className="mt-1 text-2xs text-subtle">
                    正确答案：{drill.themeType}
                  </p>
                ) : null}
              </Feedback>
            ) : null}
            {step1Result !== null ? (
              <button
                type="button"
                onClick={() => setStep(2)}
                className="mt-3 inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
              >
                下一步 · 圈题干
                <ArrowRight className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">
              圈出题干四要素；没有的角色留空。
            </h3>
            <p className="mt-0.5 text-2xs text-subtle">
              先选角色，再点题干块；再点一次取消。材料范围、主题词、限定语、写作任务各自只圈一次。
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SHENLUN_ESSAY_ROLE_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveRole(key)}
                  disabled={step2Result !== null}
                  aria-pressed={activeRole === key}
                  data-shenlun-essay-role={key}
                  className={cn(
                    "min-h-8 rounded-md border px-2.5 text-2xs transition-colors",
                    activeRole === key
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {SHENLUN_ESSAY_ROLE_LABELS[key]}
                  {roles[key]?.length ? (
                    <span className="ml-1 num">{roles[key]?.length}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <p className="mt-2 text-2xs text-subtle">
              现在圈「{SHENLUN_ESSAY_ROLE_LABELS[activeRole]}」。
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {drill.chunks.map((chunk, index) => {
                const role = roleByChunk.get(index) ?? null;
                const feedback = step2Result?.chunkResults[index];
                return (
                  <button
                    key={`${index}-${chunk.text}`}
                    type="button"
                    onClick={() => toggleChunk(index)}
                    disabled={step2Result !== null}
                    aria-pressed={role !== null}
                    data-shenlun-essay-chunk={index}
                    className={cn(
                      "rounded-md border px-2 py-1.5 text-left text-xs leading-5 transition-colors",
                      role
                        ? "border-accent/40 bg-accent/10 text-ink"
                        : "border-line bg-surface-2/50 text-muted hover:border-accent/30",
                      feedback && !feedback.correct && "border-negative/50",
                      feedback && feedback.correct && "border-positive/40",
                    )}
                  >
                    {role ? (
                      <span className="mr-1 rounded-[3px] bg-accent/15 px-1 text-[10px] text-accent">
                        {SHENLUN_ESSAY_ROLE_LABELS[role]}
                      </span>
                    ) : null}
                    {chunk.text}
                    {feedback ? (
                      <span
                        className={cn(
                          "ml-1 text-2xs",
                          feedback.correct ? "text-positive" : "text-negative",
                        )}
                      >
                        {feedback.correct ? "✓" : "✗"}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {step2Result === null ? (
                <button
                  type="button"
                  onClick={checkRoles}
                  disabled={totalRolePicks === 0}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  检查圈选（已圈 {totalRolePicks} 块）
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
                >
                  下一步 · 定骨架
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            {step2Result ? (
              <Feedback
                correct={step2Result.correct}
                title={step2Result.correct ? "✓ 判对了" : "✗ 再想想"}
              >
                <ul className="space-y-0.5">
                  {step2Result.roleResults.map((result) => (
                    <li key={result.key}>
                      {result.label}：{result.correct ? "✓" : "✗"}
                    </li>
                  ))}
                </ul>
                {mismatchedChunks.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-2xs">
                    {mismatchedChunks.map((chunk) => (
                      <li key={chunk.index}>
                        「{chunk.text}」你圈：{roleLabel(chunk.mine)} / 参考：
                        {roleLabel(chunk.reference)}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-1 text-2xs text-subtle">
                  “根据材料”“请围绕”等引导语按参考圈；没有的角色留空也算对。
                </p>
              </Feedback>
            ) : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">
              三条分论点按哪套骨架写？
            </h3>
            <p className="mt-0.5 text-2xs text-subtle">
              先定骨架，再选文体；文体可以在填模板时改。
            </p>
            <div className="mt-2 grid gap-1.5">
              {SHENLUN_ESSAY_SKELETON_OPTIONS.map((label, index) => {
                const answer = index === skeletonAnswer;
                const mine = index === choice3;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => answerStep3(index)}
                    disabled={step3Result !== null}
                    data-shenlun-essay-step3={index}
                    className={cn(
                      "min-h-10 rounded-md border px-3 py-2 text-left text-xs transition-colors",
                      step3Result === null
                        ? "border-line bg-surface-2/50 text-ink hover:border-accent/40"
                        : answer
                          ? "border-positive/50 bg-positive/10 text-positive"
                          : mine
                            ? "border-negative/50 bg-negative/10 text-negative"
                            : "border-line bg-surface text-subtle opacity-70",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {step3Result !== null ? (
              <Feedback
                correct={step3Result}
                title={step3Result ? "✓ 判对了" : "✗ 再想想"}
              >
                <p>
                  本题骨架：{SHENLUN_ESSAY_SKELETON_OPTIONS[skeletonAnswer]}。
                  推荐文体：{drill.genre}——{drill.genreReason}
                </p>
              </Feedback>
            ) : null}
            {step3Result !== null ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSummaryVisible(true)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
                >
                  看拆题总结
                  <ChevronDown className="size-3.5" aria-hidden />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {!summaryVisible && step3Result === null && entry?.step3?.passed ? (
          <button
            type="button"
            onClick={() => setSummaryVisible(true)}
            className="mt-3 inline-flex min-h-8 items-center gap-1 rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
          >
            直接看总结
            <ArrowRight className="size-3" aria-hidden />
          </button>
        ) : null}
      </section>

      {summaryVisible ? (
        <section className="rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-2xs text-accent">
                {question.year} 年 · 拆题总结
              </p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                结构、分论点与本题句
              </h2>
            </div>
            <span className="rounded-[3px] bg-positive/15 px-1.5 py-0.5 text-2xs text-positive">
              ✓ 三步已完成
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 text-2xs">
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
              {SHENLUN_ESSAY_SKELETON_OPTIONS[skeletonAnswer]}
            </span>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              <section className="rounded-lg border border-line bg-surface-2/40 p-3">
                <p className="text-2xs tracking-wide text-accent">参考提纲</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {drill.referenceTitle}
                </p>
                <p className="mt-1 text-xs leading-6 text-muted">
                  {drill.referenceThesis}
                </p>
                <ol className="mt-2 space-y-1 text-xs leading-5 text-muted">
                  {drill.referencePoints.map((point, index) => (
                    <li key={point.text}>
                      <span className="mr-1 num text-subtle">{index + 1}.</span>
                      {point.text}
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-2xs text-subtle">
                  参考提纲据题库{shenlunEssayReferenceSourceLabel(drill.province)}提炼，不唯一，以题干和材料为准。
                </p>
              </section>

              <section className="rounded-lg border border-line bg-surface-2/40 p-3">
                <p className="text-2xs tracking-wide text-accent">本题相关句</p>
                <ul className="mt-1.5 space-y-1.5">
                  {phrases.map((phrase) => (
                    <li
                      key={phrase.id}
                      className="rounded-md border border-line bg-surface px-2 py-1.5"
                    >
                      <p className="text-xs leading-5 text-ink">{phrase.text}</p>
                      <p className="mt-0.5 text-2xs text-subtle">
                        {phrase.category} · {phrase.usage}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="space-y-3">
              <section className="rounded-lg border border-line bg-surface-2/40 p-3">
                <p className="text-2xs tracking-wide text-accent">6 段骨架</p>
                <div className="mt-1.5 space-y-1.5">
                  {shenlunEssayModelRows(drill).map((row) => (
                    <div
                      key={row.role}
                      className="rounded-md border border-line bg-surface px-2 py-1.5"
                    >
                      <p className="text-[10px] text-accent">{row.role}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted">
                        {row.text}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onGoTemplate}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
                >
                  <ClipboardCheck className="size-3.5" aria-hidden />
                  去填模板
                </button>
                <button
                  type="button"
                  onClick={onGoWrite}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
                >
                  <FileText className="size-3.5" aria-hidden />
                  直接上手写
                </button>
                <button
                  type="button"
                  onClick={restart}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-line px-3 text-xs text-muted hover:text-ink"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  再拆一次
                </button>
              </div>
              {allPassed ? (
                <p className="flex items-center gap-1 text-2xs text-positive">
                  <Check className="size-3" aria-hidden />
                  三步都曾答对；写作页会检查 5 个模板槽位。
                </p>
              ) : null}
              {entry?.step3?.passed === false ? (
                <p className="flex items-center gap-1 text-2xs text-warning">
                  第 3 步最近一次未通过，建议再拆一次。
                </p>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
