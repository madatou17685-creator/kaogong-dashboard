"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock3,
  ListChecks,
  RotateCcw,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { tutorialProgressKey } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";
import { toAssetUrl, tutorialBasePath } from "@kg/tutorial/asset-url";
import type {
  TutorialDrillData,
  TutorialDrillItem,
  TutorialDrillOption,
} from "@/lib/tutorial-drill-data";
import { parseProgress } from "@/lib/tutorial-learning";
import {
  drillChapterAccuracy,
  drillStorageKey,
  emptyDrillProgress,
  formatDrillDuration,
  parseDrillProgress,
  recordDrillAttempts,
  recordDrillRun,
  type DrillAttempt,
  type DrillKind,
  type DrillProgress,
  type DrillRun,
} from "@/lib/tutorial-drill";

type Tab = "recognize" | "timed" | "rehab" | "records";

interface SessionOption {
  key: string;
  text: string;
  media?: TutorialDrillOption["media"];
}

interface SessionItem {
  item: TutorialDrillItem;
  options: SessionOption[];
  correctKey: string;
}

interface Session {
  id: string;
  kind: DrillKind;
  items: SessionItem[];
  startedAt: number;
  deadline: number | null;
  chapter: number | null;
}

interface SessionAnswer {
  item: TutorialDrillItem;
  chosen: string;
  correct: boolean;
  durationMs: number;
}

interface SessionResult {
  run: DrillRun;
  answers: SessionAnswer[];
}

const LETTERS = ["A", "B", "C", "D", "E"];
const RECOGNIZE_SIZE = 10;
const REHAB_SIZE = 20;

function shuffle<T>(list: readonly T[]): T[] {
  const next = [...list];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [next[index], next[swap]] = [next[swap]!, next[index]!];
  }
  return next;
}

function randomId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sampleByChapter(
  items: readonly TutorialDrillItem[],
  size: number,
): TutorialDrillItem[] {
  const byChapter = new Map<number, TutorialDrillItem[]>();
  for (const item of items) {
    const bucket = byChapter.get(item.chapter) ?? [];
    bucket.push(item);
    byChapter.set(item.chapter, bucket);
  }
  const chapters = shuffle([...byChapter.keys()]);
  const picked: TutorialDrillItem[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (picked.length < size && guard < size * 20) {
    guard += 1;
    for (const chapter of chapters) {
      const pool = byChapter.get(chapter) ?? [];
      if (pool.length === 0) continue;
      const candidate = pool[Math.floor(Math.random() * pool.length)];
      if (!candidate || used.has(candidate.blockId)) continue;
      used.add(candidate.blockId);
      picked.push(candidate);
      if (picked.length >= size) break;
    }
  }
  return picked;
}

function toExamItem(item: TutorialDrillItem): SessionItem {
  return { item, options: item.options, correctKey: item.answer };
}

function toRecognitionItem(
  item: TutorialDrillItem,
  chapters: TutorialDrillData["chapters"],
): SessionItem {
  const correct = chapters.find((entry) => entry.chapter === item.chapter);
  const distractors = shuffle(
    chapters.filter((entry) => entry.chapter !== item.chapter),
  ).slice(0, 3);
  const ordered = shuffle(
    correct ? [correct, ...distractors] : distractors,
  );
  const options = ordered.map((entry, index) => ({
    key: LETTERS[index] ?? String(index + 1),
    text: entry.title,
  }));
  const correctIndex = ordered.findIndex(
    (entry) => entry.chapter === item.chapter,
  );
  return {
    item,
    options,
    correctKey: options[Math.max(0, correctIndex)]?.key ?? options[0]?.key ?? "A",
  };
}

function pageHref(item: TutorialDrillItem, tutorialKey: string): string {
  return `${tutorialBasePath(tutorialKey)}/${item.pageId}#tutorial-block-${item.blockId}`;
}

function readWrongIds(tutorialKey: string): string[] {
  try {
    const raw = window.localStorage.getItem(tutorialProgressKey(tutorialKey));
    const pageProgress = parseProgress(raw);
    const latest = new Map<string, boolean>();
    for (const [id, list] of Object.entries(pageProgress.attempts)) {
      const last = list[list.length - 1];
      if (last) latest.set(id, last.correct);
    }
    for (const [id, answer] of Object.entries(pageProgress.answers)) {
      if (!latest.has(id)) latest.set(id, answer.correct);
    }
    return [...latest.entries()]
      .filter(([, correct]) => !correct)
      .map(([id]) => id);
  } catch {
    return [];
  }
}

export function DrillCenter({
  tutorialKey = "shuliang",
  data,
}: {
  tutorialKey?: string;
  data: TutorialDrillData;
}) {
  const [tab, setTab] = useState<Tab>("recognize");
  const [progress, setProgress] = useState<DrillProgress>(emptyDrillProgress);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<SessionAnswer[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [recognizeChapter, setRecognizeChapter] = useState<number | "all">(
    "all",
  );
  const [timedChapter, setTimedChapter] = useState<number | "all">("all");
  const [timedSize, setTimedSize] = useState(RECOGNIZE_SIZE);
  const [timedMinutes, setTimedMinutes] = useState(10);
  const [wrongIds, setWrongIds] = useState<string[]>([]);

  useEffect(() => {
    const raw = window.localStorage.getItem(drillStorageKey(tutorialKey));
    setProgress(parseDrillProgress(raw));
    setReady(true);
    setWrongIds(readWrongIds(tutorialKey));
  }, [tutorialKey]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(
        drillStorageKey(tutorialKey),
        JSON.stringify(progress),
      );
    } catch {
      // 存储失败时保留内存态，不阻断训练
    }
  }, [progress, ready, tutorialKey]);

  const current = session ? session.items[index] : null;

  function resetSessionState() {
    setIndex(0);
    setAnswers([]);
    setPicked(null);
    setRevealed(null);
    setResult(null);
    setNotice(null);
  }

  function startRecognition() {
    const pool =
      recognizeChapter === "all"
        ? data.items
        : data.items.filter((item) => item.chapter === recognizeChapter);
    if (pool.length === 0) {
      setNotice(`这一${chapterUnit}暂时没有可训练的题。`);
      return;
    }
    const sampled = sampleByChapter(pool, Math.min(RECOGNIZE_SIZE, pool.length));
    resetSessionState();
    setSession({
      id: randomId(),
      kind: "recognize",
      items: sampled.map((item) => toRecognitionItem(item, data.chapters)),
      startedAt: Date.now(),
      deadline: null,
      chapter: recognizeChapter === "all" ? null : recognizeChapter,
    });
  }

  function startTimed() {
    const pool =
      timedChapter === "all"
        ? data.items
        : data.items.filter((item) => item.chapter === timedChapter);
    if (pool.length === 0) {
      setNotice(`这一${chapterUnit}暂时没有可训练的题。`);
      return;
    }
    const sampled = shuffle(pool).slice(0, Math.min(timedSize, pool.length));
    const startedAt = Date.now();
    resetSessionState();
    setRemainingMs(timedMinutes * 60_000);
    setSession({
      id: randomId(),
      kind: "timed",
      items: sampled.map(toExamItem),
      startedAt,
      deadline: startedAt + timedMinutes * 60_000,
      chapter: timedChapter === "all" ? null : timedChapter,
    });
  }

  function startRehab() {
    const ids = readWrongIds(tutorialKey);
    setWrongIds(ids);
    const pool = data.items.filter((item) => ids.includes(item.blockId));
    if (pool.length === 0) {
      setNotice(
        "还没有页内错题。先去做几道例题，答错的题会自动出现在这里。",
      );
      return;
    }
    const sampled = shuffle(pool).slice(0, REHAB_SIZE);
    resetSessionState();
    setSession({
      id: randomId(),
      kind: "rehab",
      items: sampled.map(toExamItem),
      startedAt: Date.now(),
      deadline: null,
      chapter: null,
    });
  }

  function finish(finalAnswers: SessionAnswer[], active: Session) {
    const durationMs = Date.now() - active.startedAt;
    const correct = finalAnswers.filter((answer) => answer.correct).length;
    const run: DrillRun = {
      id: active.id,
      kind: active.kind,
      chapter: active.chapter,
      size: active.items.length,
      correct,
      durationMs,
      at: Date.now(),
    };
    const attempts: DrillAttempt[] = finalAnswers.map((answer) => ({
      itemId: answer.item.blockId,
      kind: active.kind,
      chapter: answer.item.chapter,
      correct: answer.correct,
      at: active.startedAt + answer.durationMs,
      durationMs: answer.durationMs,
      runId: active.id,
    }));
    setProgress((previous) =>
      recordDrillRun(recordDrillAttempts(previous, attempts), run),
    );
    setResult({ run, answers: finalAnswers });
    setSession(null);
    setIndex(0);
    setPicked(null);
    setRevealed(null);
    setWrongIds(readWrongIds(tutorialKey));
  }

  function answerRecognition(key: string) {
    if (!session || !current || revealed) return;
    const answer: SessionAnswer = {
      item: current.item,
      chosen: key,
      correct: key === current.correctKey,
      durationMs: Date.now() - session.startedAt,
    };
    setRevealed(key);
    setAnswers((previous) => [...previous, answer]);
  }

  function nextRecognition() {
    if (!session) return;
    if (index + 1 < session.items.length) {
      setIndex((value) => value + 1);
      setRevealed(null);
      return;
    }
    finish(answers, session);
  }

  function commitAndNext() {
    if (!session || !current || !picked) return;
    const answer: SessionAnswer = {
      item: current.item,
      chosen: picked,
      correct: picked === current.correctKey,
      durationMs: Date.now() - session.startedAt,
    };
    const nextAnswers = [...answers, answer];
    if (index + 1 < session.items.length) {
      setAnswers(nextAnswers);
      setIndex((value) => value + 1);
      setPicked(null);
      return;
    }
    finish(nextAnswers, session);
  }

  const stateRef = useRef({
    session,
    index,
    answers,
    picked,
    current,
    result,
  });
  stateRef.current = { session, index, answers, picked, current, result };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    if (!session || session.deadline === null) return;
    const deadline = session.deadline;
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setRemainingMs(left);
      if (left > 0) return;
      const state = stateRef.current;
      if (!state.session || state.result) return;
      const finalAnswers = [...state.answers];
      if (state.picked && state.current) {
        finalAnswers.push({
          item: state.current.item,
          chosen: state.picked,
          correct: state.picked === state.current.correctKey,
          durationMs: Date.now() - state.session.startedAt,
        });
      }
      finishRef.current(finalAnswers, state.session);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [session?.id, session?.deadline]);

  useEffect(() => {
    if (!session) return;
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toUpperCase();
      if (session.kind === "recognize") {
        const position = ["1", "2", "3", "4"].indexOf(key);
        if (position >= 0 && current?.options[position]) {
          event.preventDefault();
          answerRecognition(current.options[position].key);
          return;
        }
        if (key === "ENTER" && revealed) {
          event.preventDefault();
          nextRecognition();
        }
        return;
      }
      const position = LETTERS.indexOf(key);
      if (position >= 0 && current?.options[position]) {
        event.preventDefault();
        setPicked(current.options[position].key);
        return;
      }
      if (key === "ENTER" && picked) {
        event.preventDefault();
        commitAndNext();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, current, revealed, picked, index, answers]);

  const accuracy = drillChapterAccuracy(progress);
  const recentRuns = [...progress.runs].reverse().slice(0, 10);
  const wrongCount = data.items.filter((item) =>
    wrongIds.includes(item.blockId),
  ).length;
  const totalAttempts = progress.attempts.length;
  const totalCorrect = progress.attempts.filter((item) => item.correct).length;
  const overallPct =
    totalAttempts > 0
      ? Math.round((totalCorrect / totalAttempts) * 1000) / 10
      : 0;

  const chapterOptions = data.chapters.map((chapter) => (
    <option key={chapter.chapter} value={chapter.chapter}>
      {chapter.title}
    </option>
  ));
  const tutorialLabel =
    tutorialKey === "tuxing"
      ? "图形推理"
      : tutorialKey === "shuliang"
        ? "数量关系"
        : "教程";
  const chapterUnit = tutorialKey === "shuliang" ? "讲" : "类";
  const chapterFilterLabel = tutorialKey === "shuliang" ? "讲次" : "类别";
  const chapterAllLabel = tutorialKey === "shuliang" ? "全部讲" : "全部类别";
  const chapterFeedback = tutorialKey === "shuliang" ? "讲次" : "类别";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <header className="space-y-1">
        <p className="catalog-no text-2xs text-subtle">{tutorialLabel} · 训练场</p>
        <h1 className="font-display text-xl tracking-tight text-ink">
          识别 · 限时 · 回炉
        </h1>
        <p className="max-w-3xl text-xs leading-5 text-muted">
          训练记录只存本机，不计入页内正确率与答题卡；页内答错的题会自动进入「错题回炉」。
          识别训练只给题干，先判断属于哪一组；限时小测按套卷节奏收卷。
        </p>
      </header>

      {notice ? (
        <p
          role="status"
          className="rounded-card border border-mark/30 bg-mark-soft/40 px-3 py-2 text-xs leading-5 text-ink"
        >
          {notice}
        </p>
      ) : null}

      {result ? (
        <ResultPanel
          result={result}
          tutorialKey={tutorialKey}
          onRestart={() => {
            setResult(null);
            setTab(result.run.kind === "recognize" ? "recognize" : result.run.kind === "timed" ? "timed" : "rehab");
          }}
        />
      ) : session && current ? (
        <section className="space-y-3 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="catalog-no text-2xs text-mark">
                {session.kind === "recognize"
                  ? "识别训练"
                  : session.kind === "timed"
                    ? "限时小测"
                    : "错题回炉"}
              </span>
              <span className="num text-xs text-subtle">
                {index + 1}/{session.items.length}
              </span>
            </div>
            {session.deadline !== null ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs num",
                  remainingMs <= 60_000 ? "text-negative" : "text-muted",
                )}
                aria-live="off"
              >
                <Timer className="size-3.5" aria-hidden />
                剩余 {formatDrillDuration(remainingMs)}
              </span>
            ) : (
              <span className="text-xs text-subtle">按 Enter 进入下一题</span>
            )}
          </div>
          <Progress
            value={index}
            max={session.items.length}
            label="本组进度"
          />

          <div className="rounded-card border border-line bg-surface-2/40 p-3">
            <p className="text-2xs text-subtle">
              {session.kind === "recognize"
                ? "先只看题干，判断它属于哪一组"
                : `${current.item.chapterTitle} · 第 ${current.item.pageId.match(/-p(\d+)$/u)?.[1] ?? "?"} 页`}
            </p>
            <p data-drill-stem className="mt-2 text-sm leading-7 text-ink">
              {current.item.stem}
            </p>
            {current.item.stemMedia ? (
              <img
                data-drill-stem-media
                src={toAssetUrl(current.item.stemMedia.src, tutorialKey)}
                alt={current.item.stemMedia.alt}
                loading="lazy"
                decoding="async"
                className="mt-3 block h-auto max-h-[22rem] w-auto max-w-full rounded-control border border-line bg-media-paper p-1.5"
              />
            ) : null}
          </div>

          <div
            role="group"
            aria-label={
              session.kind === "recognize" ? "选择组" : "选择答案"
            }
            className="grid gap-2 sm:grid-cols-2"
          >
            {current.options.map((option, position) => {
              const isPicked =
                session.kind === "recognize"
                  ? revealed === option.key
                  : picked === option.key;
              const isCorrect =
                (session.kind === "recognize" && revealed !== null) ||
                session.kind !== "recognize"
                  ? option.key === current.correctKey
                  : false;
              const showState =
                session.kind === "recognize"
                  ? revealed !== null
                  : false;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => {
                    if (session.kind === "recognize") {
                      answerRecognition(option.key);
                    } else {
                      setPicked(option.key);
                    }
                  }}
                  aria-pressed={isPicked}
                  className={cn(
                    "tap-control flex min-h-11 items-start gap-2 rounded-control border px-3 py-2 text-left text-xs leading-5 transition-colors",
                    isPicked
                      ? "border-accent bg-accent/10 text-ink"
                      : "border-line bg-surface text-ink hover:bg-surface-2",
                    showState && isCorrect
                      ? "border-positive/50 bg-positive-soft"
                      : "",
                    showState &&
                      isPicked &&
                      !isCorrect
                      ? "border-negative/50 bg-negative-soft"
                      : "",
                  )}
                >
                  <span className="num mt-0.5 shrink-0 text-subtle">
                    {session.kind === "recognize"
                      ? position + 1
                      : option.key}
                  </span>
                  <span className="min-w-0 flex-1 space-y-2">
                    {option.media ? (
                      <img
                        data-drill-option-media
                        src={toAssetUrl(option.media.src, tutorialKey)}
                        alt={option.media.alt}
                        loading="lazy"
                        decoding="async"
                        className="mx-auto block h-auto max-h-32 w-auto max-w-full rounded-control border border-line bg-media-paper p-1"
                      />
                    ) : null}
                    {option.text ? (
                      <span className="block">{option.text}</span>
                    ) : null}
                  </span>
                  {showState && isCorrect ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
                  ) : null}
                  {showState && isPicked && !isCorrect ? (
                    <X className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden />
                  ) : null}
                </button>
              );
            })}
          </div>

          {session.kind === "recognize" && revealed !== null ? (
            <div role="status" className="space-y-2 rounded-card border border-line bg-surface-2/50 p-3">
              <p className="text-xs leading-5 text-ink">
                {revealed === current.correctKey ? "答对了。" : "答错了。"}
                本题属于{" "}
                <span className="font-medium">
                  {current.options.find(
                    (option) => option.key === current.correctKey,
                  )?.text ?? current.item.chapterTitle}
                </span>
                ，对应页「{current.item.pageTitle}」。
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={pageHref(current.item, tutorialKey)}
                  prefetch={false}
                  className="tap-control inline-flex items-center gap-1 text-xs text-accent underline-offset-4 hover:underline"
                >
                  去这一页 <Target className="size-3.5" aria-hidden />
                </Link>
                <Button size="sm" variant="primary" onClick={nextRecognition}>
                  下一题
                </Button>
              </div>
            </div>
          ) : null}

          {session.kind !== "recognize" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <p className="text-2xs text-subtle">
                本题来源：{current.item.source || "原稿"}
              </p>
              <Button
                size="sm"
                variant="primary"
                onClick={commitAndNext}
                disabled={!picked}
              >
                {index + 1 >= session.items.length ? "交卷" : "下一题"}
              </Button>
            </div>
          ) : null}
        </section>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="训练模式"
            className="flex flex-wrap gap-1 border-b border-line"
          >
            {(
              [
                ["recognize", "识别训练"],
                ["timed", "限时小测"],
                ["rehab", "错题回炉"],
                ["records", "训练记录"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => {
                  setTab(value);
                  setNotice(null);
                }}
                className={cn(
                  "tap-control -mb-px border-b-2 px-3 py-2 text-xs transition-colors",
                  tab === value
                    ? "border-mark text-ink"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "recognize" ? (
            <section className="space-y-3 rounded-card border border-line bg-surface p-4">
              <div className="flex items-start gap-2">
                <ListChecks className="mt-0.5 size-4 shrink-0 text-mark" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    先判断「这是哪一{chapterUnit}」
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    只给题干，不显示选项；选完立即反馈{chapterFeedback}、对应页和识别信号。
                    默认每组 {RECOGNIZE_SIZE} 题，按{chapterUnit}轮转抽样，避免前面几{chapterUnit}刷屏。
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-2xs text-subtle">
                  {chapterFilterLabel}
                  <select
                    value={recognizeChapter}
                    onChange={(event) =>
                      setRecognizeChapter(
                        event.target.value === "all"
                          ? "all"
                          : Number(event.target.value),
                      )
                    }
                    className="mt-1 block h-8 rounded-control border border-line bg-surface px-2 text-xs text-ink"
                  >
                    <option value="all">{chapterAllLabel}</option>
                    {chapterOptions}
                  </select>
                </label>
                <Button variant="primary" size="sm" onClick={startRecognition}>
                  开始识别训练
                </Button>
              </div>
            </section>
          ) : null}

          {tab === "timed" ? (
            <section className="space-y-3 rounded-card border border-line bg-surface p-4">
              <div className="flex items-start gap-2">
                <Clock3 className="mt-0.5 size-4 shrink-0 text-mark" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    按套卷节奏收卷
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    中途不显示对错；到点自动交卷。交卷后给分数、总时长和逐题回看。
                    建议先按 10 题 / 10 分钟起步，再逐步加量。
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-2xs text-subtle">
                  {chapterFilterLabel}
                  <select
                    value={timedChapter}
                    onChange={(event) =>
                      setTimedChapter(
                        event.target.value === "all"
                          ? "all"
                          : Number(event.target.value),
                      )
                    }
                    className="mt-1 block h-8 rounded-control border border-line bg-surface px-2 text-xs text-ink"
                  >
                    <option value="all">{chapterAllLabel}</option>
                    {chapterOptions}
                  </select>
                </label>
                <label className="text-2xs text-subtle">
                  题量
                  <select
                    value={timedSize}
                    onChange={(event) => setTimedSize(Number(event.target.value))}
                    className="mt-1 block h-8 rounded-control border border-line bg-surface px-2 text-xs text-ink"
                  >
                    {[10, 15, 20].map((size) => (
                      <option key={size} value={size}>
                        {size} 题
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-2xs text-subtle">
                  时限
                  <select
                    value={timedMinutes}
                    onChange={(event) =>
                      setTimedMinutes(Number(event.target.value))
                    }
                    className="mt-1 block h-8 rounded-control border border-line bg-surface px-2 text-xs text-ink"
                  >
                    {[10, 15, 20].map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} 分钟
                      </option>
                    ))}
                  </select>
                </label>
                <Button variant="primary" size="sm" onClick={startTimed}>
                  开始限时小测
                </Button>
              </div>
            </section>
          ) : null}

          {tab === "rehab" ? (
            <section className="space-y-3 rounded-card border border-line bg-surface p-4">
              <div className="flex items-start gap-2">
                <RotateCcw className="mt-0.5 size-4 shrink-0 text-mark" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    只练最近一次答错的页内题
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    读取页内作答记录，取最近一次为错的题，最多 {REHAB_SIZE} 道。
                    回炉不会改动页内正确率；答对后回页内重做，才会更新页内记录。
                  </p>
                </div>
              </div>
              <p className="num text-xs text-subtle">
                当前可回炉 <span className="text-ink">{wrongCount}</span> 道
                {wrongCount === 0 ? "（先去做几道例题）" : ""}
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={startRehab}
                disabled={wrongCount === 0}
              >
                开始回炉
              </Button>
            </section>
          ) : null}

          {tab === "records" ? (
            <section className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label="训练作答" value={totalAttempts} unit="次" />
                <StatCard
                  label="训练正确率"
                  value={`${overallPct}%`}
                  hint={`n=${totalAttempts}`}
                />
                <StatCard label="完成组数" value={progress.runs.length} unit="组" />
              </div>

              <div className="rounded-card border border-line bg-surface p-4">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <TrendingUp className="size-4 text-mark" aria-hidden />
                  按{chapterUnit}正确率
                </h2>
                {accuracy.length === 0 ? (
                  <p className="mt-2 text-xs text-subtle">
                    还没有训练记录；做完一组后这里按{chapterUnit}显示正确率。
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {accuracy.map((entry) => (
                      <li key={entry.chapter} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="text-ink">
                            {
                              data.chapters.find(
                                (chapter) => chapter.chapter === entry.chapter,
                              )?.title
                            }
                          </span>
                          <span className="num text-subtle">
                            {entry.correct}/{entry.total} · {entry.pct}%
                          </span>
                        </div>
                        <Progress
                          value={entry.pct}
                          tone={entry.pct >= 70 ? "positive" : "warning"}
                          label={`第 ${entry.chapter} ${chapterUnit}正确率`}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-card border border-line bg-surface p-4">
                <h2 className="text-sm font-semibold text-ink">最近训练</h2>
                {recentRuns.length === 0 ? (
                  <p className="mt-2 text-xs text-subtle">还没有完成过整组训练。</p>
                ) : (
                  <ul className="mt-2 divide-y divide-line text-xs">
                    {recentRuns.map((run) => (
                      <li
                        key={run.id}
                        className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                      >
                        <span className="text-ink">
                          {run.kind === "recognize"
                            ? "识别训练"
                            : run.kind === "timed"
                              ? "限时小测"
                              : "错题回炉"}
                          {run.chapter
                            ? ` · 第 ${run.chapter} ${chapterUnit}`
                            : ` · 全部${chapterUnit}`}
                        </span>
                        <span className="num text-subtle">
                          {run.correct}/{run.size} ·{" "}
                          {formatDrillDuration(run.durationMs)} ·{" "}
                          {new Date(run.at).toLocaleDateString("zh-CN")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-4">
                <p className="text-2xs leading-5 text-subtle">
                  训练记录与页内记录分开存放；清空训练记录不会影响页内作答、笔记和收藏。
                </p>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (
                      window.confirm(
                        "清空训练场的全部记录？页内作答、笔记、收藏不会受影响。",
                      )
                    ) {
                      setProgress(emptyDrillProgress());
                      setNotice("训练记录已清空。");
                    }
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  清空训练记录
                </Button>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  unit,
  hint,
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
}) {
  return (
    <div
      data-drill-stat={label}
      className="rounded-card border border-line bg-surface p-4"
    >
      <p className="catalog-no text-2xs text-subtle">{label}</p>
      <p className="mt-1 font-display text-2xl tracking-tight text-ink num">
        {value}
        {unit ? <span className="ml-1 text-sm text-muted">{unit}</span> : null}
      </p>
      {hint ? <p className="mt-1 text-2xs text-subtle num">{hint}</p> : null}
    </div>
  );
}

function ResultPanel({
  result,
  tutorialKey,
  onRestart,
}: {
  result: SessionResult;
  tutorialKey: string;
  onRestart: () => void;
}) {
  const { run, answers } = result;
  const pct = run.size > 0 ? Math.round((run.correct / run.size) * 100) : 0;
  return (
    <section className="space-y-4 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="catalog-no text-2xs text-mark">本组结束</p>
          <h2 className="mt-1 font-display text-2xl tracking-tight text-ink num">
            {run.correct}/{run.size}
            <span className="ml-2 text-sm text-muted">{pct}%</span>
          </h2>
        </div>
        <p className="num text-xs text-subtle">
          用时 {formatDrillDuration(run.durationMs)}
        </p>
      </div>
      <Progress value={pct} tone={pct >= 70 ? "positive" : "warning"} label="本组正确率" />
      <ul className="divide-y divide-line rounded-card border border-line">
        {answers.map((answer) => (
          <li
            key={`${answer.item.blockId}-${answer.chosen}`}
            className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-xs"
          >
            <span className="min-w-0">
              <span
                className={cn(
                  "mr-1 inline-flex size-4 items-center justify-center rounded-full",
                  answer.correct
                    ? "bg-positive-soft text-positive"
                    : "bg-negative-soft text-negative",
                )}
              >
                {answer.correct ? (
                  <Check className="size-3" aria-hidden />
                ) : (
                  <X className="size-3" aria-hidden />
                )}
              </span>
              <span className="text-ink">{answer.item.chapterTitle}</span>
              <span className="ml-1 text-subtle">{answer.item.pageTitle}</span>
            </span>
            <Link
              href={pageHref(answer.item, tutorialKey)}
              prefetch={false}
              className="tap-control shrink-0 text-accent underline-offset-4 hover:underline"
            >
              回看本题
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" onClick={onRestart}>
          返回设置
        </Button>
      </div>
    </section>
  );
}
