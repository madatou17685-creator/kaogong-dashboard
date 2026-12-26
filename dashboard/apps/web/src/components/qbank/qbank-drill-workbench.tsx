"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { ArrowLeft, ArrowRight, Menu } from "lucide-react";
import type {
  CourseLearningSnapshot,
  LearningErrorTag,
  LearningQuestionState,
} from "@kg/db";
import type { QbankRevealedQuestion } from "@kg/qbank/types";
import { useAppShell } from "@/components/app-shell-context";
import { QbankAnalysisCard } from "@/components/qbank/qbank-analysis-card";
import { QbankMaterialBlocks } from "@/components/qbank/qbank-material-panel";
import {
  LazyQuestionScratchpad,
  LazyQuestionScratchpadButton,
} from "@/components/tutorial/workbench/lazy-scratchpad";
import { PracticeQuestionView } from "@/components/tutorial/workbench/practice-question-view";
import { LearningSessionProvider } from "@/components/tutorial/workbench/use-learning-session";
import { qbankQuestionToIR } from "@/lib/qbank-adapter";
import type { QbankDrillPageData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

function emptyState(
  courseKey: string,
  questionId: string,
  lessonId: string,
): LearningQuestionState {
  return {
    courseKey,
    questionId,
    lessonId,
    currentChoice: null,
    currentCorrect: null,
    currentAt: null,
    draftChoice: null,
    draftExcludedKeys: [],
    draftPayload: null,
    favorite: false,
    errorTags: [],
    dueAt: null,
    streak: 0,
    firstAttemptUntraceable: false,
    lapses: 0,
    leech: false,
    fsrsStabilityDays: null,
    fsrsDifficulty: null,
    fsrsState: null,
    attemptCount: 0,
    firstAttemptCorrect: null,
    latestAttemptCorrect: null,
    latestAttemptAt: null,
  };
}

async function postQbank(payload: Record<string, unknown>) {
  const res = await fetch("/api/qbank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" ? data.error : `请求失败 (${res.status})`,
    );
  }
  return data;
}

export function QbankDrillWorkbench({
  initialData,
}: {
  initialData: QbankDrillPageData;
}) {
  const { openMobileNav } = useAppShell();
  const { definition, courseKey, mode, category, reviewTab, items, counts } =
    initialData;
  const bankKey = definition.bankKey;

  const [snapshot, setSnapshot] = useState<CourseLearningSnapshot>(
    initialData.snapshot,
  );
  const [revealedMap, setRevealedMap] = useState<
    Record<string, QbankRevealedQuestion>
  >(() => {
    const map: Record<string, QbankRevealedQuestion> = {};
    for (const item of items) {
      if (item.revealed) map[item.question.id] = item.revealed;
    }
    return map;
  });
  const [cursor, setCursor] = useState(0);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locatorHighlights, setLocatorHighlights] = useState<
    Record<string, boolean>
  >({});

  const current = items[cursor] ?? items[0] ?? null;

  const handleServerSubmit = useCallback(
    async (questionId: string, choice: string, durationMs: number) => {
      setSubmittingId(questionId);
      setErrorMsg(null);
      try {
        const res = await postQbank({
          action: "submit-question",
          bankKey,
          questionId,
          choice,
          durationMs,
        });
        const revealed = res.revealed as QbankRevealedQuestion;
        const qState = res.questionState as LearningQuestionState | null;
        setRevealedMap((prev) => ({ ...prev, [questionId]: revealed }));
        if (qState) {
          setSnapshot((prev) => ({
            ...prev,
            questions: { ...prev.questions, [questionId]: qState },
          }));
        }
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : "提交失败");
      } finally {
        setSubmittingId(null);
      }
    },
    [bankKey],
  );

  const headingLabel =
    mode === "category"
      ? `题型专项 · ${category ?? "全部"}`
      : mode === "pitfall"
        ? "低正确率坑题专项（< 60%）"
        : reviewTab === "due"
          ? "FSRS-6 到期复习"
          : reviewTab === "favorite"
            ? "收藏题目复习"
            : "错题本复习";

  return (
    <LearningSessionProvider initialSnapshot={snapshot}>
      <div className="min-w-0 space-y-4">
        <header className="sticky top-0 z-30 -mx-4 flex h-14 items-center justify-between gap-2 border-b-2 border-line-strong bg-canvas px-4 lg:-mx-10 lg:px-10">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={openMobileNav}
              aria-label="打开导航"
              className="riso-tool tap-expand inline-flex size-9 shrink-0 items-center justify-center text-ink lg:hidden"
            >
              <Menu className="size-4" aria-hidden />
            </button>
            <Link
              href="/qbank"
              className="tap-expand inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-line-sheet bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-2"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">返回题库</span>
            </Link>
            <h1 className="truncate font-display text-sm font-bold text-ink">
              {headingLabel}
            </h1>
          </div>
          <span className="shrink-0 font-mono text-xs num text-muted">
            {items.length > 0 ? `${cursor + 1} / ${items.length}` : "0 / 0"}
          </span>
        </header>

        {/* 专项切换导航 */}
        <nav className="flex flex-wrap gap-2" aria-label="专项切换">
          {mode === "category"
            ? initialData.availableCategories.map((cat) => (
                <Link
                  key={cat}
                  href={`/qbank/${bankKey}/drill?mode=category&category=${encodeURIComponent(cat)}`}
                  className={cn(
                    "tap-control inline-flex min-h-9 items-center rounded-full border-2 px-3 py-1 text-xs font-medium",
                    cat === category
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {cat}
                </Link>
              ))
            : null}

          {mode === "review" ? (
            <>
              <Link
                href={`/qbank/${bankKey}/drill?mode=review&tab=due`}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-medium",
                  reviewTab === "due"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                到期复习 <span className="font-mono num">{counts.due}</span>
              </Link>
              <Link
                href={`/qbank/${bankKey}/drill?mode=review&tab=wrong`}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-medium",
                  reviewTab === "wrong"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                错题本 <span className="font-mono num">{counts.wrong}</span>
              </Link>
              <Link
                href={`/qbank/${bankKey}/drill?mode=review&tab=favorite`}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-medium",
                  reviewTab === "favorite"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                收藏 <span className="font-mono num">{counts.favorite}</span>
              </Link>
            </>
          ) : null}
        </nav>

        {errorMsg ? (
          <div
            role="alert"
            className="riso-sheet border-negative/60 bg-negative-soft px-4 py-2.5 text-xs text-negative"
          >
            {errorMsg}
          </div>
        ) : null}

        {!current ? (
          <div className="riso-card space-y-2 p-8 text-center">
            <p className="font-display text-lg font-bold text-ink">
              当前队列暂无待练题目
            </p>
            <p className="text-xs text-muted">
              可返回题库首页做整套模考或按题型专项练习。
            </p>
            <div className="pt-2">
              <Link
                href="/qbank"
                className="riso-pill tap-control inline-flex min-h-10 items-center bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
              >
                返回题库首页
              </Link>
            </div>
          </div>
        ) : (
          (() => {
            const rev = revealedMap[current.question.id];
            const qIR = qbankQuestionToIR(current.question, rev);
            const lessonId = qIR.lessonId;
            const rawState = snapshot.questions[current.question.id];
            // 到期复习模式初始强制隐藏提交状态以支持盲测重做
            const effectiveState =
              mode === "review" && reviewTab === "due" && !rev
                ? rawState
                  ? { ...rawState, currentChoice: null, currentCorrect: null }
                  : undefined
                : rawState;
            const adapter = {
              questionState: effectiveState,
              submitAnswer: () => undefined,
              saveDraft: (input: {
                questionId: string;
                lessonId: string;
                choice: string | null;
                excludedKeys: string[];
                payload?: string | null;
              }) => {
                void postQbank({ action: "save-draft", bankKey, ...input }).catch(
                  () => undefined,
                );
              },
              redoQuestions: (questionIds: string[]) => {
                setSnapshot((prev) => {
                  const nextQs = { ...prev.questions };
                  for (const qId of questionIds) {
                    const st = nextQs[qId];
                    if (st) {
                      nextQs[qId] = {
                        ...st,
                        currentChoice: null,
                        currentCorrect: null,
                      };
                    }
                  }
                  return { ...prev, questions: nextQs };
                });
                setRevealedMap((prev) => {
                  const next = { ...prev };
                  for (const qId of questionIds) delete next[qId];
                  return next;
                });
                void postQbank({
                  action: "redo-questions",
                  bankKey,
                  questionIds,
                }).catch(() => undefined);
              },
              setErrorTags: (qId: string, tags: LearningErrorTag[]) => {
                setSnapshot((prev) => {
                  const st =
                    prev.questions[qId] ??
                    emptyState(courseKey, qId, lessonId);
                  return {
                    ...prev,
                    questions: { ...prev.questions, [qId]: { ...st, errorTags: tags } },
                  };
                });
                void postQbank({
                  action: "set-error-tags",
                  bankKey,
                  questionId: qId,
                  tags,
                }).catch(() => undefined);
              },
              toggleFavorite: (qId: string, lId?: string) => {
                setSnapshot((prev) => {
                  const st =
                    prev.questions[qId] ??
                    emptyState(courseKey, qId, lId ?? lessonId);
                  return {
                    ...prev,
                    questions: {
                      ...prev.questions,
                      [qId]: { ...st, favorite: !st.favorite },
                    },
                  };
                });
                void postQbank({
                  action: "toggle-favorite",
                  bankKey,
                  questionId: qId,
                  lessonId: lId ?? lessonId,
                }).catch(() => undefined);
              },
              noteText: snapshot.notes[current.question.id]?.noteText ?? "",
              onSaveNote: (qId: string, text: string, lId?: string) => {
                setSnapshot((prev) => ({
                  ...prev,
                  notes: {
                    ...prev.notes,
                    [qId]: {
                      courseKey,
                      targetId: qId,
                      lessonId: lId ?? lessonId,
                      noteText: text,
                      updatedAt: Date.now(),
                    },
                  },
                }));
                void postQbank({
                  action: "save-note",
                  bankKey,
                  targetId: qId,
                  noteText: text,
                  lessonId: lId ?? lessonId,
                }).catch(() => undefined);
              },
            };

            return (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                <aside className="min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:col-span-5 lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto">
                  <section className="riso-sheet relative space-y-3 p-4">
                    <LazyQuestionScratchpad
                      questionId={`mat:${current.material.id}`}
                      courseKey={courseKey}
                      editing={scratchpadOpen}
                      onExit={() => setScratchpadOpen(false)}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                      <span className="text-xs font-bold text-ink">
                        {current.setTitle} · {current.material.title}
                      </span>
                      <LazyQuestionScratchpadButton
                        questionId={`mat:${current.material.id}`}
                        courseKey={courseKey}
                        editing={scratchpadOpen}
                        onToggle={() => setScratchpadOpen((v) => !v)}
                      />
                    </div>
                    <QbankMaterialBlocks
                      bankKey={bankKey}
                      blocks={current.material.blocks}
                      locators={rev?.materialLocators}
                      highlightEnabled={Boolean(
                        rev && locatorHighlights[current.question.id],
                      )}
                    />
                  </section>
                </aside>

                <div className="min-w-0 space-y-3 lg:col-span-7">
                  <PracticeQuestionView
                    key={current.question.id}
                    question={qIR}
                    indexLabel={`${current.setTitle} · 第 ${current.question.questionNo} 题`}
                    courseKey={courseKey}
                    sessionAdapter={adapter}
                    showScratchpad={false}
                    globalShortcuts
                    hideSourceBeforeSubmit
                    hideDefaultAnalysis
                    hideDefaultErrorTagLink
                    submittingServer={submittingId === current.question.id}
                    onServerSubmit={(choice, durationMs) =>
                      handleServerSubmit(current.question.id, choice, durationMs)
                    }
                    postSubmitExtra={
                      rev ? (
                        <QbankAnalysisCard
                          bankKey={bankKey}
                          revealed={rev}
                          locatorHighlighted={Boolean(
                            locatorHighlights[current.question.id],
                          )}
                          onToggleLocatorHighlight={() =>
                            setLocatorHighlights((prev) => ({
                              ...prev,
                              [current.question.id]: !prev[current.question.id],
                            }))
                          }
                        />
                      ) : null
                    }
                  />

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={cursor <= 0}
                      onClick={() => setCursor((c) => Math.max(0, c - 1))}
                      className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden />
                      上一题
                    </button>
                    <button
                      type="button"
                      disabled={cursor >= items.length - 1}
                      onClick={() =>
                        setCursor((c) => Math.min(items.length - 1, c + 1))
                      }
                      className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink disabled:opacity-40"
                    >
                      下一题
                      <ArrowRight className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>
            );
          })()
        )}
      </div>
    </LearningSessionProvider>
  );
}
