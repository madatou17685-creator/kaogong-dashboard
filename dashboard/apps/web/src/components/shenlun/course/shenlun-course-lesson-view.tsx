"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  PenLine,
  Sparkles,
} from "lucide-react";
import type { LessonStatus, ShenlunQuestionStage } from "@kg/db";
import type { ShenlunBankManifest } from "@kg/tutorial";
import {
  SHENLUN_COURSE_KEY,
  SHENLUN_COURSE_STAGES,
  getAdjacentCourseLessons,
  type PdfCaseHighlight,
  type PdfClassicCase,
  type ShenlunCourseLesson,
} from "@kg/tutorial/shenlun-course";
import { getShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal";
import { ShenlunNav } from "@/components/shenlun/shenlun-nav";
import { shenlunPaperProvinceDisplay } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

const HIGHLIGHT_TONE: Record<PdfCaseHighlight["tone"], string> = {
  key: "bg-riso-butter/70 text-riso-ink border-b-2 border-mark",
  problem: "bg-negative/15 text-ink border-b-2 border-negative",
  measure: "bg-accent/15 text-ink border-b-2 border-accent",
  effect: "bg-positive/15 text-ink border-b-2 border-positive",
  warning: "bg-riso-coral/30 text-riso-ink border-b-2 border-negative",
};

function renderHighlightedParagraph(
  text: string,
  highlights: readonly PdfCaseHighlight[],
  enabled: boolean,
  activeQuote: string | null,
  onSelect: (hl: PdfCaseHighlight) => void,
): React.ReactNode {
  if (!enabled || highlights.length === 0) return text;

  const matches: Array<{ start: number; end: number; hl: PdfCaseHighlight }> =
    [];
  for (const hl of highlights) {
    const idx = text.indexOf(hl.quote);
    if (idx >= 0) {
      matches.push({ start: idx, end: idx + hl.quote.length, hl });
    }
  }
  if (matches.length === 0) return text;
  matches.sort((a, b) => a.start - b.start);

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start < cursor) continue;
    if (m.start > cursor) {
      nodes.push(text.slice(cursor, m.start));
    }
    const isActive = activeQuote === m.hl.quote;
    nodes.push(
      <button
        key={`${m.start}-${m.end}`}
        type="button"
        data-inline-trigger="1"
        onClick={() => onSelect(m.hl)}
        className={cn(
          "inline rounded-sm px-0.5 text-left transition-colors",
          HIGHLIGHT_TONE[m.hl.tone],
          isActive && "ring-2 ring-line-strong",
        )}
      >
        {text.slice(m.start, m.end)}
      </button>,
    );
    cursor = m.end;
  }
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

function PdfClassicCaseWorkbench({ item }: { item: PdfClassicCase }) {
  const [showXRay, setShowXRay] = useState(true);
  const [selectedHl, setSelectedHl] = useState<PdfCaseHighlight | null>(
    item.highlights[0] ?? null,
  );
  const [tryOpen, setTryOpen] = useState(false);
  const storageKey = `shenlun-course-try:${item.id}`;
  const [tryText, setTryText] = useState("");
  const [revealModel, setRevealModel] = useState(false);

  const handleToggleTry = () => {
    setTryOpen((open) => {
      const nextOpen = !open;
      if (nextOpen && tryText === "" && typeof window !== "undefined") {
        try {
          const saved = window.localStorage.getItem(storageKey);
          if (saved) setTryText(saved);
        } catch {
          // ignore
        }
      }
      return nextOpen;
    });
  };

  const handleChangeTryText = (val: string) => {
    setTryText(val);
    try {
      window.localStorage.setItem(storageKey, val);
    } catch {
      // ignore quota error
    }
  };

  const tryChars = tryText.replace(/\s+/gu, "").length;

  return (
    <article className="riso-sheet space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="rounded-full border border-line-strong/30 bg-riso-butter/60 px-2 py-0.5 font-semibold text-riso-ink">
              {item.examType} · {item.questionType}
            </span>
            <span className="text-subtle">{item.sourceLabel}</span>
            <span className="num font-mono text-subtle">
              {item.wordLimitLabel}
            </span>
          </div>
          <h4 className="font-display text-base font-bold text-ink">
            {item.title}
          </h4>
        </div>

        <button
          type="button"
          onClick={() => setShowXRay((v) => !v)}
          className={cn(
            "riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3 py-1.5 text-xs font-medium",
            showXRay
              ? "border-mark bg-mark/10 text-mark"
              : "text-muted hover:text-ink",
          )}
        >
          {showXRay ? (
            <Eye className="size-3.5" aria-hidden />
          ) : (
            <EyeOff className="size-3.5" aria-hidden />
          )}
          {showXRay ? "已开启名师划词透视" : "开启名师划词透视"}
        </button>
      </div>

      {/* 题干与白鹭/袁东秒判 */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/70 p-3.5">
        <p className="text-sm font-medium leading-6 text-ink">{item.prompt}</p>
        <p className="text-xs leading-5 text-mark">
          <strong className="font-semibold">秒判思路：</strong>
          {item.quickVerdict}
        </p>
      </div>

      {/* 材料正文 + 划词交互 */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-2xs text-subtle">
          <span>给定材料节选（点击高亮处查看名师批注）</span>
          <span className="num">{item.highlights.length} 处关键点</span>
        </div>
        <div className="space-y-3 rounded-control border border-line bg-surface p-4 text-sm leading-7 text-ink">
          {item.materialParagraphs.map((para, i) => (
            <p key={i}>
              {renderHighlightedParagraph(
                para,
                item.highlights,
                showXRay,
                selectedHl?.quote ?? null,
                (hl) => setSelectedHl(hl),
              )}
            </p>
          ))}
        </div>

        {showXRay && item.highlights.length > 0 ? (
          <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {item.highlights.map((hl) => {
                const active = selectedHl?.quote === hl.quote;
                return (
                  <button
                    key={hl.quote}
                    type="button"
                    onClick={() => setSelectedHl(hl)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                      active
                        ? "border-line-strong bg-riso-butter text-riso-ink font-bold"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {hl.tag}
                  </button>
                );
              })}
            </div>
            {selectedHl ? (
              <div className="space-y-1 text-xs leading-6 text-ink">
                <p className="font-medium text-muted">
                  原文：「{selectedHl.quote}」
                </p>
                <p>
                  <strong className="text-mark">名师点评：</strong>
                  {selectedHl.note}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 可选：课内 3 分钟试写练手 + 示范对照 */}
      <div className="space-y-3 border-t border-line pt-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleToggleTry}
            className="riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
          >
            <PenLine className="size-3.5" aria-hidden />
            {tryOpen ? "收起试写框" : "课内 3 分钟试写练手"}
          </button>
          <button
            type="button"
            onClick={() => setRevealModel((v) => !v)}
            className={cn(
              "riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium",
              revealModel
                ? "border-line-strong bg-riso-butter text-riso-ink font-bold"
                : "text-muted hover:text-ink",
            )}
          >
            {revealModel ? "收起名师拆解与示范稿" : "揭晓名师拆解与示范稿"}
          </button>
        </div>

        {tryOpen ? (
          <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span>{item.tryItPrompt}</span>
              <span className="num font-mono text-ink shrink-0">
                {tryChars} 字
              </span>
            </div>
            <textarea
              value={tryText}
              onChange={(e) => handleChangeTryText(e.target.value)}
              rows={5}
              placeholder="在此快速试写要点或段落（自动暂存本机，刷新不丢），写完点「揭晓名师拆解与示范稿」立刻对照……"
              className="w-full rounded-control border border-line bg-surface p-3 text-sm leading-6 text-ink placeholder:text-subtle"
            />
          </div>
        ) : null}

        {revealModel ? (
          <div className="grid gap-3.5 lg:grid-cols-2">
            <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3.5">
              <h5 className="text-xs font-bold text-ink">名师拆解步骤</h5>
              <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-6 text-muted">
                {item.walkthrough.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
            <div className="space-y-2 rounded-control border border-mark/40 bg-surface p-3.5">
              <h5 className="text-xs font-bold text-mark">示范成稿 / 高分改写</h5>
              <p className="whitespace-pre-line text-xs leading-6 text-ink">
                {item.modelAnswer}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function ShenlunCourseLessonView({
  lesson,
  initialStatus,
  practiceQuestions,
  questionStages,
}: {
  lesson: ShenlunCourseLesson;
  initialStatus: LessonStatus;
  practiceQuestions: readonly ShenlunBankManifest["questions"][number][];
  questionStages: Readonly<Record<string, ShenlunQuestionStage>>;
}) {
  const [status, setStatus] = useState<LessonStatus>(initialStatus);
  const [savingStatus, setSavingStatus] = useState(false);

  const stage = useMemo(
    () => SHENLUN_COURSE_STAGES.find((s) => s.id === lesson.stageId),
    [lesson.stageId],
  );
  const { prev, next } = useMemo(
    () => getAdjacentCourseLessons(lesson.slug),
    [lesson.slug],
  );
  const linkedCards = useMemo(
    () =>
      lesson.linkedArsenalIds
        .map((id) => getShenlunArsenalCard(id))
        .filter((c): c is NonNullable<typeof c> => c !== null),
    [lesson.linkedArsenalIds],
  );

  // 记录课程访问，并自动将未开始课节推进为「已读/学习中」（不覆盖已掌握状态）
  useEffect(() => {
    let cancelled = false;
    const trackVisitAndRead = async () => {
      try {
        await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "visit",
            courseKey: SHENLUN_COURSE_KEY,
            lessonId: lesson.slug,
          }),
        });
        await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "lesson-status",
            courseKey: SHENLUN_COURSE_KEY,
            lessonId: lesson.slug,
            status: "methods_read",
            readPercent: 60,
          }),
        });
        if (!cancelled) {
          setStatus((cur) => (cur === "unstarted" ? "methods_read" : cur));
        }
      } catch {
        // ignore network error
      }
    };
    void trackVisitAndRead();
    return () => {
      cancelled = true;
    };
  }, [lesson.slug]);

  const handleSetStatus = useCallback(
    async (nextStatus: LessonStatus) => {
      const prevStatus = status;
      const isDowngrade = prevStatus === "mastered" && nextStatus !== "mastered";
      setSavingStatus(true);
      setStatus(nextStatus);
      try {
        const res = await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "lesson-status",
            courseKey: SHENLUN_COURSE_KEY,
            lessonId: lesson.slug,
            status: nextStatus,
            readPercent: nextStatus === "mastered" ? 100 : 75,
            allowDowngrade: isDowngrade,
          }),
        });
        if (!res.ok) {
          setStatus(prevStatus);
        }
      } catch {
        setStatus(prevStatus);
      } finally {
        setSavingStatus(false);
      }
    },
    [lesson.slug, status],
  );

  const isMastered = status === "mastered";

  return (
    <div className="space-y-6">
      <ShenlunNav active="home" />

      {/* 顶栏返回 + 课节标题 + 掌握按钮 */}
      <header className="riso-sheet space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/shenlun"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            返回路线与课表
          </Link>
          <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
            <span>{stage?.ordinal}</span>
            <span>·</span>
            <span>{lesson.sourceRef}</span>
            <span>·</span>
            <span className="num">预计 {lesson.durationMin} 分钟</span>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num font-mono text-xs font-bold text-mark">
                第 {String(lesson.order).padStart(2, "0")} 节
              </span>
              <span className="rounded-full border border-line-strong/30 bg-riso-butter/60 px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                {lesson.master}体系
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {lesson.title}
            </h1>
            <p className="text-sm leading-6 text-muted">{lesson.subtitle}</p>
          </div>

          <button
            type="button"
            disabled={savingStatus}
            onClick={() =>
              void handleSetStatus(isMastered ? "methods_read" : "mastered")
            }
            className={cn(
              "riso-pill tap-control inline-flex min-h-11 shrink-0 items-center gap-2 px-4 py-2 text-xs font-bold transition-colors",
              isMastered
                ? "bg-riso-mint text-riso-ink"
                : "bg-riso-butter text-riso-ink hover:bg-riso-coral",
            )}
          >
            <CheckCircle2 className="size-4" aria-hidden />
            {isMastered ? "本节已掌握（点击撤销）" : "学完标记「已掌握」"}
          </button>
        </div>

        {/* 一句话核心口诀 */}
        <div className="rounded-control border-l-4 border-mark bg-surface-2/80 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-mark">
            本节核心口诀
          </p>
          <p className="mt-1 text-sm font-bold leading-6 text-ink">
            {lesson.mantra}
          </p>
        </div>
      </header>

      {/* 第一步：3 分钟核心心法图解 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="num flex size-6 items-center justify-center rounded-full bg-riso-butter font-mono text-xs font-bold text-riso-ink border border-line-strong">
            1
          </span>
          <h2 className="font-display text-lg font-bold text-ink">
            3 分钟核心心法图解
          </h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {lesson.mindsetCards.map((card, idx) => (
            <div key={idx} className="riso-sheet space-y-3 p-5">
              <h3 className="text-sm font-bold text-ink">{card.title}</h3>
              <p className="rounded-control border border-line bg-surface-2 px-3 py-2 font-mono text-xs font-semibold text-mark">
                {card.formula}
              </p>
              <ul className="space-y-2 text-xs leading-6 text-ink">
                {card.bullets.map((b, bi) => (
                  <li key={bi} className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-2 size-1.5 shrink-0 rounded-full bg-accent"
                    />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              {card.pitfall ? (
                <div className="flex items-start gap-2 rounded-control border border-negative/30 bg-negative/8 px-3 py-2 text-xs leading-5 text-negative">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    <strong>避坑：</strong>
                    {card.pitfall}
                  </span>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* 第二步：PDF 经典真题交互拆解 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="num flex size-6 items-center justify-center rounded-full bg-riso-butter font-mono text-xs font-bold text-riso-ink border border-line-strong">
            2
          </span>
          <h2 className="font-display text-lg font-bold text-ink">
            名师经典真题交互拆解（含课内试写）
          </h2>
        </div>
        <div className="space-y-4">
          {lesson.classicCases.map((item) => (
            <PdfClassicCaseWorkbench key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* 第三步：直达全真题实战 & 关联武器卡 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="num flex size-6 items-center justify-center rounded-full bg-riso-butter font-mono text-xs font-bold text-riso-ink border border-line-strong">
            3
          </span>
          <h2 className="font-display text-lg font-bold text-ink">
            立刻用进全真题 & 存入武器库
          </h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="riso-sheet space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">推荐配套全真题实战</h3>
              <Link
                href="/shenlun/practice"
                className="text-2xs font-medium text-mark hover:underline"
              >
                全部 61 题 →
              </Link>
            </div>
            <div className="space-y-2.5">
              {practiceQuestions.map((q) => {
                const qid = q.questionKey.split("/")[1] ?? "q1";
                const st = questionStages[q.questionKey];
                return (
                  <Link
                    key={q.questionKey}
                    href={`/shenlun/q/${q.paperId}/${qid}?returnTo=${encodeURIComponent(`/shenlun/course/${lesson.slug}`)}`}
                    className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface-2/60 p-3 transition-colors hover:border-line-strong hover:bg-surface-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                        <span className="num font-mono font-semibold text-ink">
                          {q.year}{" "}
                          {shenlunPaperProvinceDisplay(q.province, q.paperId)}
                        </span>
                        <span>{q.questionType}</span>
                        {st && st !== "not-started" ? (
                          <span className="rounded-full bg-positive/15 px-2 py-0.5 font-medium text-positive">
                            {st === "revised"
                              ? "已二稿精修"
                              : st === "drafting"
                                ? "有草稿"
                                : "已作答"}
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-xs font-semibold text-ink">
                        {q.title}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent">
                      <BookOpen className="size-3.5" aria-hidden />
                      去练
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="riso-sheet space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">本节关联武器卡</h3>
              <Link
                href="/shenlun/arsenal?mode=flashcard"
                className="text-2xs font-medium text-mark hover:underline"
              >
                去闪卡背诵 →
              </Link>
            </div>
            <div className="space-y-2">
              {linkedCards.map((card) => (
                <Link
                  key={card.id}
                  href={`/shenlun/arsenal?focus=${encodeURIComponent(card.id)}`}
                  className="block rounded-control border border-line bg-surface-2/60 p-3 transition-colors hover:border-line-strong"
                >
                  <div className="flex items-center gap-1.5 text-2xs font-semibold text-mark">
                    <Sparkles className="size-3" aria-hidden />
                    <span>{card.subCategory}</span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-ink">{card.title}</p>
                  <p className="mt-0.5 text-2xs text-muted line-clamp-2">
                    {card.mantra}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 上下节切换 */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        {prev ? (
          <Link
            href={`/shenlun/course/${prev.slug}`}
            className="riso-tool tap-control inline-flex min-h-10 items-center gap-2 px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            上一节：{prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={`/shenlun/course/${next.slug}`}
            className="riso-pill tap-control inline-flex min-h-10 items-center gap-2 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            下一节：{next.title}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : (
          <Link
            href="/shenlun/practice"
            className="riso-pill tap-control inline-flex min-h-10 items-center gap-2 bg-riso-mint px-4 py-2 text-xs font-bold text-riso-ink"
          >
            完成全部路线 · 前往真题工坊
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </footer>
    </div>
  );
}
