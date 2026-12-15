"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Bookmark,
  CheckCircle2,
  Circle,
  Maximize2,
  Minimize2,
  Sparkles,
} from "lucide-react";
import type {
  CourseLearningSnapshot,
  LessonStatus,
  ShenlunQuestionStage,
} from "@kg/db";
import {
  SHENLUN_METHOD_COURSE_KEY,
  SHENLUN_METHOD_LESSONS,
  SHENLUN_METHOD_PARTS,
  getCheatsheetTabForQuestionType,
  getMicroPracticeBlocks,
  getShenlunMethodNeighbors,
  type ShenlunMethodBlock,
  type ShenlunMethodLesson,
} from "@kg/tutorial/shenlun-method";
import { SHENLUN_ERROR_CAUSE_META } from "@/lib/shenlun2-types";
import { ShenlunNav } from "@/components/shenlun/shenlun-nav";
import { MaterialAnatomyCard } from "@/components/shenlun/method/material-anatomy-card";
import { DraftCompressionDiff } from "@/components/shenlun/method/draft-compression-diff";
import { GongwenFormatMatrix } from "@/components/shenlun/method/gongwen-format-matrix";
import { EssayAnatomyViewer } from "@/components/shenlun/method/essay-anatomy-viewer";
import { MicroPracticeCard } from "@/components/shenlun/method/micro-practice-card";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import { cn } from "@/lib/cn";

function stageLabel(stage: ShenlunQuestionStage | undefined): {
  text: string;
  cls: string;
} {
  switch (stage) {
    case "revised":
      return { text: "已二稿精修", cls: "bg-positive/15 text-positive" };
    case "reviewed":
      return { text: "已完成复盘", cls: "bg-positive/10 text-positive" };
    case "needs-revision":
      return { text: "待二稿精修", cls: "bg-negative/15 text-negative" };
    case "reviewing":
      return { text: "待逐点自评", cls: "bg-mark/15 text-mark" };
    case "drafting":
      return { text: "有未完草稿", cls: "bg-mark/10 text-mark" };
    default:
      return { text: "未作答", cls: "bg-surface-2 text-subtle" };
  }
}

function defaultCheatsheetTabForLesson(lesson: ShenlunMethodLesson) {
  if (lesson.partId === "essay") return "essay-skeleton" as const;
  if (lesson.partId === "exam") return "exam-pace" as const;
  if (lesson.slug.includes("gongwen") || lesson.slug.includes("short-review")) {
    return getCheatsheetTabForQuestionType("公文写作");
  }
  if (
    lesson.slug.includes("expression") ||
    lesson.slug.includes("compression")
  ) {
    return "compress-expr" as const;
  }
  return "audit-reading" as const;
}

export function ShenlunMethodLessonView({
  lesson,
  initialSnapshot,
  questionStages,
}: {
  lesson: ShenlunMethodLesson;
  initialSnapshot: CourseLearningSnapshot;
  questionStages: Record<string, ShenlunQuestionStage>;
}) {
  const initialLessonState = initialSnapshot.lessons[lesson.slug];
  const [status, setStatus] = useState<LessonStatus>(
    initialLessonState?.status ?? "unstarted",
  );
  const [bookmarked, setBookmarked] = useState<boolean>(
    initialLessonState?.bookmarked ?? false,
  );
  const [noteText, setNoteText] = useState<string>(
    initialSnapshot.notes[lesson.slug]?.noteText ?? "",
  );
  const [noteSavedHint, setNoteSavedHint] = useState<string>("");
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState<boolean>(false);
  const [scrollPct, setScrollPct] = useState<number>(0);
  const autoMarkedReadRef = useRef<boolean>(
    initialLessonState?.status === "methods_read" ||
      initialLessonState?.status === "mastered",
  );

  const microPracticeBlocks = useMemo(
    () => getMicroPracticeBlocks(lesson),
    [lesson],
  );
  const [answeredMap, setAnsweredMap] = useState<Record<string, boolean>>(
    () => {
      const m: Record<string, boolean> = {};
      for (const mp of microPracticeBlocks) {
        const saved = initialSnapshot.questions[mp.id];
        if (saved?.currentChoice) {
          m[mp.id] = Boolean(saved.currentCorrect);
        }
      }
      return m;
    },
  );

  const { prev, next } = useMemo(
    () => getShenlunMethodNeighbors(lesson.slug),
    [lesson.slug],
  );
  const part = useMemo(
    () => SHENLUN_METHOD_PARTS.find((p) => p.id === lesson.partId),
    [lesson.partId],
  );

  // 记录访问时间（不自动标已读，避免 1.5s 伪打卡）
  useEffect(() => {
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "visit",
        courseKey: SHENLUN_METHOD_COURSE_KEY,
        lessonId: lesson.slug,
      }),
    }).catch(() => {});
  }, [lesson.slug]);

  const persistLessonStatus = useCallback(
    (nextStatus: LessonStatus, readPercent?: number) => {
      setStatus(nextStatus);
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "lesson-status",
          courseKey: SHENLUN_METHOD_COURSE_KEY,
          lessonId: lesson.slug,
          status: nextStatus,
          ...(readPercent !== undefined ? { readPercent } : {}),
        }),
      }).catch(() => {});
    },
    [lesson.slug],
  );

  // 滚动进度 ≥ 70% 时自动推进到 methods_read（阅读中）
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct =
        max <= 0
          ? 100
          : Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)));
      setScrollPct(pct);
      if (pct >= 70 && !autoMarkedReadRef.current) {
        autoMarkedReadRef.current = true;
        persistLessonStatus("methods_read", Math.max(70, pct));
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [persistLessonStatus]);

  const handleToggleBookmark = () => {
    setBookmarked((v) => !v);
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "bookmark",
        courseKey: SHENLUN_METHOD_COURSE_KEY,
        lessonId: lesson.slug,
      }),
    }).catch(() => {});
  };

  const handleMicroPracticeAnswer = (
    blockId: string,
    choice: string,
    correct: boolean,
  ) => {
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "answer",
        courseKey: SHENLUN_METHOD_COURSE_KEY,
        questionId: blockId,
        lessonId: lesson.slug,
        source: "lesson",
        choice,
        correct,
      }),
    }).catch(() => {});

    const nextMap = { ...answeredMap, [blockId]: correct };
    setAnsweredMap(nextMap);

    // 完成本节所有微练题且全部答对才自动升级为 mastered；存在错题保持 methods_read
    const allCorrect =
      microPracticeBlocks.length > 0 &&
      microPracticeBlocks.every((mp) => nextMap[mp.id] === true);
    if (allCorrect && status !== "mastered") {
      autoMarkedReadRef.current = true;
      persistLessonStatus("mastered", 100);
    }
  };

  const handleSaveNote = () => {
    setNoteSavedHint("保存中…");
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "note",
        courseKey: SHENLUN_METHOD_COURSE_KEY,
        targetId: lesson.slug,
        lessonId: lesson.slug,
        text: noteText,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setNoteSavedHint("已保存到本机");
      })
      .catch(() => setNoteSavedHint("保存失败，请重试"));
  };

  const renderBlock = (block: ShenlunMethodBlock) => {
    switch (block.type) {
      case "prose":
        return (
          <section key={block.id} id={block.id} className="space-y-2.5">
            <h2 className="text-base font-semibold tracking-tight text-ink">
              {block.title}
            </h2>
            {block.lead && (
              <p className="border-l-2 border-mark pl-3 text-sm font-medium leading-6 text-ink">
                {block.lead}
              </p>
            )}
            <div className="space-y-2 text-[14px] leading-7 text-muted">
              {block.paragraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </section>
        );

      case "rule-cards":
        return (
          <section key={block.id} id={block.id} className="space-y-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                {block.title}
              </h2>
              {block.subtitle && (
                <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
              )}
            </div>
            <div
              className={cn(
                "grid gap-3",
                block.columns === 3 ? "md:grid-cols-3" : "sm:grid-cols-2",
              )}
            >
              {block.items.map((item) => (
                <div
                  key={item.title}
                  className="flex flex-col justify-between gap-2 rounded-card border border-line bg-surface p-3.5"
                >
                  <div className="space-y-1">
                    <span className="font-mono text-2xs text-accent">
                      {item.label}
                    </span>
                    <h3 className="text-sm font-semibold text-ink">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-5 text-muted">
                      {item.detail}
                    </p>
                  </div>
                  {item.example && (
                    <p className="rounded-control bg-surface-2 px-2.5 py-1.5 text-[11px] leading-5 text-ink">
                      {item.example}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case "steps":
        return (
          <section
            key={block.id}
            id={block.id}
            className="rounded-card border border-line bg-surface p-4"
          >
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-ink">{block.title}</h2>
              {block.subtitle && (
                <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
              )}
            </div>
            <ol className="space-y-2.5">
              {block.steps.map((step, i) => (
                <li key={step.title} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-control border border-accent/40 bg-accent/10 font-mono text-2xs font-semibold text-accent">
                    {i + 1}
                  </span>
                  <div className="min-w-0 space-y-0.5 text-xs leading-5">
                    <p className="font-semibold text-ink">{step.title}</p>
                    <p className="text-muted">{step.action}</p>
                    {step.tip && <p className="text-2xs text-mark">{step.tip}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );

      case "compare":
        return (
          <section
            key={block.id}
            id={block.id}
            className="overflow-hidden rounded-card border border-line bg-surface"
          >
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">{block.title}</h2>
              {block.subtitle && (
                <p className="mt-0.5 text-xs text-muted">{block.subtitle}</p>
              )}
            </div>
            <div className="grid grid-cols-2 border-b border-line bg-surface-2/60 text-2xs font-semibold">
              <div
                className={cn(
                  "px-4 py-2",
                  block.leftTone === "negative"
                    ? "text-negative"
                    : block.leftTone === "positive"
                      ? "text-positive"
                      : "text-ink",
                )}
              >
                {block.leftTitle}
              </div>
              <div
                className={cn(
                  "border-l border-line px-4 py-2",
                  block.rightTone === "positive"
                    ? "text-positive"
                    : block.rightTone === "negative"
                      ? "text-negative"
                      : "text-ink",
                )}
              >
                {block.rightTitle}
              </div>
            </div>
            <div className="divide-y divide-line">
              {block.pairs.map((pair, idx) => (
                <div key={idx} className="space-y-1.5 px-4 py-3">
                  {pair.label && (
                    <span className="inline-block rounded-control bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-subtle">
                      {pair.label}
                    </span>
                  )}
                  <div className="grid gap-3 md:grid-cols-2">
                    <p className="text-xs leading-6 text-muted">{pair.left}</p>
                    <p className="text-xs leading-6 text-ink md:border-l md:border-line md:pl-3">
                      {pair.right}
                    </p>
                  </div>
                  {pair.why && (
                    <p className="text-[11px] leading-5 text-accent">
                      拆解：{pair.why}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case "table":
        return (
          <section
            key={block.id}
            id={block.id}
            className="overflow-hidden rounded-card border border-line bg-surface"
          >
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">{block.title}</h2>
              {block.caption && (
                <p className="mt-0.5 text-xs text-muted">{block.caption}</p>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-2/60 text-2xs text-subtle">
                    {block.columns.map((col) => (
                      <th key={col} className="px-3.5 py-2 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="align-top">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={cn(
                            "px-3.5 py-2.5 leading-5",
                            cIdx === 0
                              ? "font-medium text-ink"
                              : "text-muted",
                          )}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );

      case "callout":
        return (
          <section
            key={block.id}
            id={block.id}
            className={cn(
              "rounded-card border px-4 py-3.5",
              block.tone === "warning"
                ? "border-negative/35 bg-negative/5"
                : block.tone === "rule"
                  ? "border-accent/35 bg-accent/5"
                  : "border-mark/35 bg-mark/5",
            )}
          >
            <h3
              className={cn(
                "text-xs font-semibold",
                block.tone === "warning"
                  ? "text-negative"
                  : block.tone === "rule"
                    ? "text-accent"
                    : "text-mark",
              )}
            >
              {block.title}
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-5 text-ink">
              {block.points.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-current opacity-60" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </section>
        );

      case "material-anatomy":
        return <MaterialAnatomyCard key={block.id} block={block} />;

      case "draft-diff":
        return <DraftCompressionDiff key={block.id} block={block} />;

      case "gongwen-matrix":
        return <GongwenFormatMatrix key={block.id} block={block} />;

      case "essay-anatomy":
        return <EssayAnatomyViewer key={block.id} block={block} />;

      case "micro-practice": {
        const saved = initialSnapshot.questions[block.id];
        return (
          <MicroPracticeCard
            key={block.id}
            block={block}
            initialChoice={saved?.currentChoice}
            initialCorrect={saved?.currentCorrect}
            onSubmitAnswer={handleMicroPracticeAnswer}
          />
        );
      }
    }
  };

  return (
    <div className="space-y-5">
      {!focusMode && <ShenlunNav active="method" />}

      {/* 沉浸单行顶栏（AppShell 在 /shenlun/method/[pageId] 已自动收起全局顶栏） */}
      <div className="sticky top-0 z-30 -mx-4 border-b border-line-sheet bg-canvas px-4 py-2 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Link
              href="/shenlun/method"
              prefetch={false}
              className="inline-flex shrink-0 items-center gap-1 text-muted hover:text-ink"
            >
              <ArrowLeft className="size-3.5" />
              方法手册
            </Link>
            <span className="text-subtle">/</span>
            <span className="truncate font-mono text-2xs text-accent">
              {lesson.code}
            </span>
            <span className="truncate font-medium text-ink">
              {lesson.shortTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCheatsheetOpen(true)}
              className="inline-flex items-center gap-1 rounded-control border border-mark/40 bg-mark/10 px-2.5 py-1 text-2xs font-medium text-mark hover:bg-mark/20"
            >
              <BookOpenCheck className="size-3.5" />
              速查卡
            </button>
            <button
              type="button"
              onClick={handleToggleBookmark}
              aria-pressed={bookmarked}
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-2xs font-medium transition-colors",
                bookmarked
                  ? "border-mark/50 bg-mark/15 text-mark"
                  : "border-line text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <Bookmark
                className={cn("size-3.5", bookmarked && "fill-mark")}
              />
              {bookmarked ? "已收藏" : "收藏"}
            </button>
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              className="hidden items-center gap-1 rounded-control border border-line px-2.5 py-1 text-2xs text-muted hover:bg-surface-2 hover:text-ink lg:inline-flex"
            >
              {focusMode ? (
                <>
                  <Minimize2 className="size-3.5" />
                  退出专注
                </>
              ) : (
                <>
                  <Maximize2 className="size-3.5" />
                  专注阅读
                </>
              )}
            </button>
          </div>
        </div>
        <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full bg-mark transition-[width] duration-150 motion-reduce:transition-none"
            style={{ width: `${scrollPct}%` }}
          />
        </div>
      </div>

      {/* 主体：左侧大纲 + 中间精读区 */}
      <div
        className={cn(
          "grid gap-6",
          focusMode
            ? "grid-cols-1"
            : "lg:grid-cols-[248px_minmax(0,1fr)]",
        )}
      >
        {!focusMode && (
          <aside className="hidden lg:block">
            <nav
              aria-label="申论方法目录"
              className="riso-sheet sticky top-[calc(var(--sticky-chrome-h,56px)+1rem)] max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] space-y-4 overflow-y-auto p-3"
            >
              {SHENLUN_METHOD_PARTS.map((p) => {
                const items = SHENLUN_METHOD_LESSONS.filter(
                  (l) => l.partId === p.id,
                );
                return (
                  <div key={p.id} className="space-y-1">
                    <p className="px-2 font-mono text-2xs uppercase tracking-wider text-subtle">
                      {p.ordinal} · {p.title}
                    </p>
                    <ul className="space-y-0.5">
                      {items.map((item) => {
                        const active = item.slug === lesson.slug;
                        const st =
                          item.slug === lesson.slug
                            ? status
                            : (initialSnapshot.lessons[item.slug]?.status ??
                              "unstarted");
                        return (
                          <li key={item.slug}>
                            <Link
                              href={`/shenlun/method/${item.slug}`}
                              prefetch={false}
                              aria-current={active ? "page" : undefined}
                              className={cn(
                                "flex items-center justify-between gap-2 rounded-control px-2 py-1.5 text-xs transition-colors",
                                active
                                  ? "bg-mark/15 font-medium text-mark"
                                  : "text-muted hover:bg-surface-2 hover:text-ink",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="font-mono text-2xs opacity-75">
                                  {item.code}
                                </span>
                                <span className="truncate">
                                  {item.shortTitle}
                                </span>
                              </span>
                              {st === "mastered" ? (
                                <CheckCircle2 className="size-3 shrink-0 text-positive" />
                              ) : st === "methods_read" ? (
                                <Sparkles className="size-3 shrink-0 text-mark" />
                              ) : (
                                <Circle className="size-2.5 shrink-0 text-subtle/60" />
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </nav>
          </aside>
        )}

        <article className="mx-auto w-full max-w-[780px] space-y-6">
          {/* 页头 + 核心心法卡片 */}
          <header className="space-y-3 border-b border-line pb-5">
            <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
              <span className="font-mono text-accent">
                {part?.ordinal} · {part?.title}
              </span>
              <span>·</span>
              <span className="num">预计 {lesson.estimatedMinutes} 分钟</span>
              {lesson.errorCauses.slice(0, 3).map((c) => (
                <span
                  key={c}
                  className="rounded-control border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted"
                >
                  治「{SHENLUN_ERROR_CAUSE_META[c].shortLabel}」
                </span>
              ))}
            </div>
            <h1 className="font-display text-2xl font-normal tracking-tight text-ink">
              {lesson.code} · {lesson.title}
            </h1>
            <p className="text-sm leading-6 text-muted">{lesson.summary}</p>

            {/* 顶部 3 条硬核心法 */}
            <div className="rounded-card border border-accent/25 bg-accent-soft p-4">
              <p className="font-mono text-2xs font-medium uppercase tracking-wider text-accent-strong dark:text-accent">
                本节核心心法（考前 10 秒速记）
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-5 text-ink">
                {lesson.keyTakeaways.map((kt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-2xs font-semibold text-mark">
                      0{i + 1}
                    </span>
                    <span>{kt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </header>

          {/* 正文语义块 */}
          <div className="space-y-6">{lesson.blocks.map(renderBlock)}</div>

          {/* 关联真题直连（实时注入作答状态） */}
          <section className="rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="font-mono text-2xs uppercase tracking-wider text-accent">
                  学完即练 · 真题检验
                </p>
                <h2 className="mt-0.5 text-sm font-semibold text-ink">
                  用真实真题验证本节方法
                </h2>
              </div>
              {lesson.essayStudioHref ? (
                <Link
                  href={lesson.essayStudioHref}
                  prefetch={false}
                  className="inline-flex items-center gap-1 text-xs font-medium text-mark hover:underline"
                >
                  进入大作文专项工坊
                  <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <Link
                  href="/shenlun/xiaoti"
                  prefetch={false}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  进入小题专项工坊（四步精拆 + 微练）
                  <ArrowRight className="size-3.5" />
                </Link>
              )}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {lesson.relatedQuestions.map((q) => {
                const badge = stageLabel(questionStages[q.questionKey]);
                return (
                  <Link
                    key={q.questionKey}
                    href={`/shenlun/q/${q.questionKey}`}
                    prefetch={false}
                    className="group flex flex-col justify-between gap-2 rounded-control border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/50 hover:bg-accent/5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-ink group-hover:text-accent">
                        {q.label}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-control px-1.5 py-0.5 text-2xs font-medium",
                          badge.cls,
                        )}
                      >
                        {badge.text}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span>{q.focus}</span>
                      <ArrowRight className="size-3 shrink-0 text-subtle group-hover:text-accent" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* 掌握打卡 + 个人笔记 */}
          <section className="space-y-4 rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-ink">
                  本节掌握状态：
                  <span
                    className={cn(
                      "ml-1",
                      status === "mastered"
                        ? "text-positive"
                        : status === "methods_read"
                          ? "text-mark"
                          : "text-subtle",
                    )}
                  >
                    {status === "mastered"
                      ? "已掌握"
                      : status === "methods_read"
                        ? "阅读中"
                        : "未开始"}
                  </span>
                </p>
                <p className="text-2xs text-subtle">
                  {microPracticeBlocks.length > 0
                    ? `微判别进度 ${Object.keys(answeredMap).length}/${microPracticeBlocks.length} 题（全部答对自动标为「已掌握」，有错题可修正后重判或手动标记）。`
                    : "读完本节后可手动标记「已掌握」，进度同步至首页与目录。"}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  persistLessonStatus(
                    status === "mastered" ? "methods_read" : "mastered",
                    100,
                  )
                }
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-control border px-3.5 text-xs font-medium transition-colors",
                  status === "mastered"
                    ? "border-positive/50 bg-positive/15 text-positive hover:bg-positive/20"
                    : "border-mark/50 bg-mark/15 text-mark hover:bg-mark/25",
                )}
              >
                <CheckCircle2 className="size-3.5" />
                {status === "mastered" ? "已掌握（点击撤销）" : "标记本节已掌握"}
              </button>
            </div>

            <div className="space-y-2 border-t border-line pt-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="method-lesson-note"
                  className="text-2xs font-medium text-muted"
                >
                  我的本节实战笔记（持久化至 learning.db）
                </label>
                {noteSavedHint && (
                  <span
                    className={cn(
                      "text-2xs",
                      noteSavedHint.includes("失败")
                        ? "text-negative"
                        : "text-positive",
                    )}
                  >
                    {noteSavedHint}
                  </span>
                )}
              </div>
              <textarea
                id="method-lesson-note"
                rows={3}
                value={noteText}
                onChange={(e) => {
                  setNoteText(e.target.value);
                  setNoteSavedHint("");
                }}
                placeholder="记下你最容易忘的一条口诀或常踩的坑…"
                className="w-full rounded-control border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-ink placeholder:text-subtle focus:border-accent"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="rounded-control border border-line bg-surface-2 px-3 py-1 text-2xs font-medium text-ink hover:border-accent/50 hover:text-accent"
                >
                  保存笔记
                </button>
              </div>
            </div>
          </section>

          {/* 上下节导航 */}
          <nav
            aria-label="章节翻页"
            className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2"
          >
            {prev ? (
              <Link
                href={`/shenlun/method/${prev.slug}`}
                prefetch={false}
                className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3.5 transition-colors hover:border-accent/40 hover:bg-surface-2/40"
              >
                <span className="inline-flex items-center gap-1 text-2xs text-subtle">
                  <ArrowLeft className="size-3" />
                  上一节
                </span>
                <span className="text-xs font-semibold text-ink">
                  {prev.code} · {prev.title}
                </span>
              </Link>
            ) : (
              <div />
            )}

            {next ? (
              <Link
                href={`/shenlun/method/${next.slug}`}
                prefetch={false}
                className="flex flex-col items-end gap-1 rounded-card border border-line bg-surface p-3.5 text-right transition-colors hover:border-accent/40 hover:bg-surface-2/40"
              >
                <span className="inline-flex items-center gap-1 text-2xs text-subtle">
                  下一节
                  <ArrowRight className="size-3" />
                </span>
                <span className="text-xs font-semibold text-ink">
                  {next.code} · {next.title}
                </span>
              </Link>
            ) : (
              <Link
                href="/shenlun/practice"
                prefetch={false}
                className="flex flex-col items-end gap-1 rounded-card border border-mark/40 bg-mark/10 p-3.5 text-right transition-colors hover:bg-mark/15"
              >
                <span className="inline-flex items-center gap-1 text-2xs text-mark">
                  全部 {SHENLUN_METHOD_LESSONS.length} 节完结
                  <ArrowRight className="size-3" />
                </span>
                <span className="text-xs font-semibold text-ink">
                  进入江浙粤真题库整卷实战
                </span>
              </Link>
            )}
          </nav>
        </article>
      </div>

      <ShenlunCheatsheetDrawer
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
        initialTab={defaultCheatsheetTabForLesson(lesson)}
      />
    </div>
  );
}
