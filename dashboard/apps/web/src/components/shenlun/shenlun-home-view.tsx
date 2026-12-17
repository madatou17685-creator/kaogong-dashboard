"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock3,
  FileEdit,
  Sparkles,
} from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type { CourseLearningSnapshot, ShenlunOverviewSnapshot } from "@kg/db";
import {
  SHENLUN_COURSE_LESSONS,
  SHENLUN_COURSE_STAGES,
  getLessonsForStage,
  resolveShenlunLessonStatus,
} from "@kg/tutorial/shenlun-course";
import { SHENLUN_ARSENAL_CARDS } from "@kg/tutorial/shenlun-arsenal";
import { shenlunPaperProvinceDisplay } from "@/lib/shenlun2-types";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/cn";

function questionHref(
  paperId: string,
  questionKey: string,
  opts?: { stage?: string; returnTo?: string },
): string {
  const qid = questionKey.split("/")[1] ?? "q1";
  const params = new URLSearchParams();
  if (opts?.stage) params.set("stage", opts.stage);
  if (opts?.returnTo) params.set("returnTo", opts.returnTo);
  const qs = params.toString();
  return `/shenlun/q/${paperId}/${qid}${qs ? `?${qs}` : ""}`;
}

function readStringArrayPref(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === "string");
  }
  return [];
}

function masterBadgeClass(master: "白鹭" | "袁东" | "双师融合"): string {
  if (master === "白鹭") return "bg-mark/12 text-mark border-mark/30";
  if (master === "袁东") return "bg-accent/12 text-accent border-accent/30";
  return "bg-riso-butter/60 text-riso-ink border-line-strong/30";
}

export function ShenlunHomeView({
  manifest,
  overview,
  courseSnapshot,
  isGuokaoBlueprint = false,
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  courseSnapshot: CourseLearningSnapshot;
  isGuokaoBlueprint?: boolean;
}) {
  const masteredLessonSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of SHENLUN_COURSE_LESSONS) {
      if (resolveShenlunLessonStatus(courseSnapshot.lessons, lesson.slug) === "mastered") {
        set.add(lesson.slug);
      }
    }
    return set;
  }, [courseSnapshot.lessons]);

  const readLessonSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of SHENLUN_COURSE_LESSONS) {
      const st = resolveShenlunLessonStatus(courseSnapshot.lessons, lesson.slug);
      if (st === "methods_read" || st === "mastered") {
        set.add(lesson.slug);
      }
    }
    return set;
  }, [courseSnapshot.lessons]);

  const nextLesson = useMemo(() => {
    return (
      SHENLUN_COURSE_LESSONS.find((l) => !masteredLessonSlugs.has(l.slug)) ??
      SHENLUN_COURSE_LESSONS[0]!
    );
  }, [masteredLessonSlugs]);

  const answeredCount = useMemo(
    () =>
      manifest.questions.filter(
        (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
      ).length,
    [manifest.questions, overview.questions],
  );

  const revisedCount = useMemo(
    () =>
      manifest.questions.filter(
        (q) => (overview.questions[q.questionKey]?.revisionCount ?? 0) > 0,
      ).length,
    [manifest.questions, overview.questions],
  );

  const masteredArsenalCount = useMemo(() => {
    const builtInIds = new Set(SHENLUN_ARSENAL_CARDS.map((c) => c.id));
    return readStringArrayPref(overview.prefs.arsenal_mastered).filter((id) =>
      builtInIds.has(id),
    ).length;
  }, [overview.prefs.arsenal_mastered]);

  // 今日唯一主焦点：1. 待 10 秒快评 → 2. 待二稿精修 → 3. 有效未完草稿(>=10字) → 4. 路线下一节 → 5. 推荐新题
  const primaryFocus = useMemo(() => {
    const reviewing = manifest.questions
      .filter((q) => overview.questions[q.questionKey]?.stage === "reviewing")
      .sort(
        (a, b) =>
          (overview.questions[b.questionKey]?.latestSubmittedAt ??
            overview.questions[b.questionKey]?.latestUpdatedAt ??
            0) -
          (overview.questions[a.questionKey]?.latestSubmittedAt ??
            overview.questions[a.questionKey]?.latestUpdatedAt ??
            0),
      )[0];
    if (reviewing) {
      const p = overview.questions[reviewing.questionKey];
      const totalItems =
        reviewing.pointIds.length > 0
          ? reviewing.pointIds.length
          : reviewing.criterionIds.length;
      const doneItems = p?.reviewedItemCount ?? 0;
      const progressHint =
        totalItems > 0 ? `（已评 ${doneItems}/${totalItems} 项）` : "";
      return {
        badge: `优先 · 10 秒快评${progressHint}`,
        title: `${reviewing.year} ${shenlunPaperProvinceDisplay(reviewing.province, reviewing.paperId)} · ${reviewing.title}`,
        detail:
          "刚交完答卷趁记忆最清晰完成逐点快评，标记漏点与错因后自动生成红笔二稿任务。",
        href: questionHref(reviewing.paperId, reviewing.questionKey, {
          stage: "review",
          returnTo: "/shenlun",
        }),
        cta: "进入 10 秒快评",
      };
    }

    const needsRev = manifest.questions
      .filter(
        (q) => overview.questions[q.questionKey]?.stage === "needs-revision",
      )
      .sort(
        (a, b) =>
          (overview.questions[b.questionKey]?.weakItemCount ?? 0) -
          (overview.questions[a.questionKey]?.weakItemCount ?? 0),
      )[0];
    if (needsRev) {
      return {
        badge: "优先 · 红笔二稿精修",
        title: `${needsRev.year} ${shenlunPaperProvinceDisplay(needsRev.province, needsRev.paperId)} · ${needsRev.title}`,
        detail: "写 10 道新题不如改透 1 道旧题。进入红笔二稿补齐漏点并查看逐字 Diff。",
        href: questionHref(needsRev.paperId, needsRev.questionKey, {
          stage: "revise",
          returnTo: "/shenlun",
        }),
        cta: "进入二稿精修",
      };
    }

    const drafting = manifest.questions
      .filter((q) => {
        const p = overview.questions[q.questionKey];
        return p?.stage === "drafting" && (p.latestCharCount ?? 0) >= 10;
      })
      .sort(
        (a, b) =>
          (overview.questions[b.questionKey]?.latestUpdatedAt ?? 0) -
          (overview.questions[a.questionKey]?.latestUpdatedAt ?? 0),
      )[0];
    if (drafting) {
      return {
        badge: "继续未完草稿",
        title: `${drafting.year} ${shenlunPaperProvinceDisplay(drafting.province, drafting.paperId)} · ${drafting.title}`,
        detail:
          "上次在本题留有草稿，直接回到双栏工作台写完，随后进入 10 秒快评与红笔二稿。",
        href: questionHref(drafting.paperId, drafting.questionKey, {
          returnTo: "/shenlun",
        }),
        cta: "继续作答",
      };
    }

    if (masteredLessonSlugs.size < SHENLUN_COURSE_LESSONS.length) {
      return {
        badge: `路线第 ${String(nextLesson.order).padStart(2, "0")} 节 · ${nextLesson.master}`,
        title: nextLesson.title,
        detail: nextLesson.mantra,
        href: `/shenlun/course/${nextLesson.slug}`,
        cta: "开始本节三步精学",
      };
    }

    const fresh = [...manifest.questions]
      .filter((q) => !overview.questions[q.questionKey])
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal)[0];
    if (fresh) {
      return {
        badge: "真题实战推进",
        title: `${fresh.year} ${shenlunPaperProvinceDisplay(fresh.province, fresh.paperId)} · ${fresh.title}`,
        detail: "12 节路线已全部掌握，进入双栏工作台检验白鹭小题 / 袁东大作文闭环。",
        href: questionHref(fresh.paperId, fresh.questionKey, {
          returnTo: "/shenlun",
        }),
        cta: "进入工作台",
      };
    }

    return {
      badge: "全库冲刺",
      title: "挑一套完整真卷做 150 分钟考场模考",
      detail: "模考期间自动锁定方法辅助与武器库，交卷统一解锁 10 秒快评与二稿 Diff。",
      href: "/shenlun/practice?view=papers",
      cta: "前往真题工坊",
    };
  }, [manifest.questions, masteredLessonSlugs.size, nextLesson, overview.questions]);

  const coursePct = Math.round(
    (masteredLessonSlugs.size / SHENLUN_COURSE_LESSONS.length) * 100,
  );

  return (
    <ShenlunPage
      active="home"
      eyebrow="学习 / 申论工坊"
      title="申论工坊"
      description="白鹭小题体系 × 袁东大作文体系：先学心法与国考经典拆解，再入双栏实战工作台，最后 10 秒快评与红笔二稿闭环。"
      catalog={
        isGuokaoBlueprint
          ? "当前主考国考 · 课内精选国考/联考经典题 + 61 道江浙粤全真题"
          : `12 节双师路线 · ${manifest.counts.questions} 道全真题 · ${SHENLUN_ARSENAL_CARDS.length} 张武器卡`
      }
    >
      {/* 1. 唯一主焦点卡（外稳内静：全页仅此一处强 Risograph 卡片） */}
      <section className="riso-card-active p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                {primaryFocus.badge}
              </span>
              <span className="text-2xs text-muted">今日聚焦</span>
            </div>
            <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
              {primaryFocus.title}
            </h2>
            <p className="text-sm leading-6 text-muted">{primaryFocus.detail}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={primaryFocus.href}
              className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-riso-butter px-5 py-2.5 text-xs font-bold text-riso-ink transition-colors hover:bg-riso-coral"
            >
              {primaryFocus.cta}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/shenlun/drills"
              className="tap-control inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              <FileEdit className="size-3.5" aria-hidden />
              专项微训场
            </Link>
            <Link
              href="/shenlun/practice"
              className="tap-control inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              <BookOpen className="size-3.5" aria-hidden />
              去真题工坊
            </Link>
            <Link
              href="/shenlun/arsenal?mode=flashcard"
              className="tap-control inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              <Sparkles className="size-3.5" aria-hidden />
              武器库闪卡
            </Link>
          </div>
        </div>
      </section>

      {/* 2. 轻量学习进度条（静谧细线纸卡，不做重框堆砌） */}
      <section className="riso-sheet grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-2xs text-subtle">
            <span>双师路线掌握</span>
            <span className="num font-mono font-semibold text-ink">
              {masteredLessonSlugs.size} / {SHENLUN_COURSE_LESSONS.length} 节
            </span>
          </div>
          <Progress value={coursePct} />
          <p className="text-2xs text-muted">
            已读 {readLessonSlugs.size} 节 · 可自由跳转任意关卡
          </p>
        </div>

        <Link
          href="/shenlun/practice?view=questions"
          className="group space-y-1 rounded-control p-1 -m-1 transition-colors hover:bg-surface-2"
        >
          <span className="text-2xs text-subtle">全真题实战</span>
          <div className="flex items-baseline gap-1.5">
            <span className="num font-display text-2xl font-bold text-ink">
              {answeredCount}
            </span>
            <span className="num text-xs text-muted">
              / {manifest.counts.questions} 题
            </span>
          </div>
          <p className="text-2xs text-muted group-hover:text-ink">
            覆盖江苏 A · 浙江 A · 广东全量真题
          </p>
        </Link>

        <Link
          href="/shenlun/review"
          className="group space-y-1 rounded-control p-1 -m-1 transition-colors hover:bg-surface-2"
        >
          <span className="text-2xs text-subtle">红笔二稿精修</span>
          <div className="flex items-baseline gap-1.5">
            <span className="num font-display text-2xl font-bold text-ink">
              {revisedCount}
            </span>
            <span className="text-xs text-muted">题已改透</span>
          </div>
          <p className="text-2xs text-muted group-hover:text-ink">
            {overview.pendingReviewQuestionKeys.length > 0
              ? `另有 ${overview.pendingReviewQuestionKeys.length} 题可做 10 秒快评`
              : "查看一稿 vs 二稿 Diff 成长档案"}
          </p>
        </Link>

        <Link
          href="/shenlun/arsenal"
          className="group space-y-1 rounded-control p-1 -m-1 transition-colors hover:bg-surface-2"
        >
          <span className="text-2xs text-subtle">武器库掌握</span>
          <div className="flex items-baseline gap-1.5">
            <span className="num font-display text-2xl font-bold text-ink">
              {masteredArsenalCount}
            </span>
            <span className="num text-xs text-muted">
              / {SHENLUN_ARSENAL_CARDS.length} 张
            </span>
          </div>
          <p className="text-2xs text-muted group-hover:text-ink">
            白鹭口诀 · 袁东句库 · 10哲理10效应
          </p>
        </Link>
      </section>

      {/* 3. 4 大阶段 · 12 节双师融合通关路线 */}
      <div className="space-y-8">
        {SHENLUN_COURSE_STAGES.map((stage) => {
          const lessons = getLessonsForStage(stage.id);
          const stageDone = lessons.filter((l) =>
            masteredLessonSlugs.has(l.slug),
          ).length;

          return (
            <section key={stage.id} className="space-y-3.5">
              <header className="flex flex-wrap items-end justify-between gap-2 border-b border-line pb-2.5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-2xs">
                    <span className="font-mono font-semibold uppercase tracking-wider text-mark">
                      {stage.ordinal}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-medium",
                        masterBadgeClass(stage.master),
                      )}
                    >
                      {stage.master}
                    </span>
                    <span className="text-subtle">{stage.daySpan}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-ink">
                    {stage.title}
                  </h3>
                  <p className="text-xs text-muted">{stage.subtitle}</p>
                </div>
                <span className="num font-mono text-xs text-subtle">
                  已掌握 {stageDone}/{lessons.length}
                </span>
              </header>

              <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {lessons.map((lesson) => {
                  const isMastered = masteredLessonSlugs.has(lesson.slug);
                  const isRead = readLessonSlugs.has(lesson.slug);
                  const isNext =
                    nextLesson.slug === lesson.slug && !isMastered;
                  const practicedInLesson = lesson.practiceKeys.filter(
                    (qk) => (overview.questions[qk]?.submittedCount ?? 0) > 0,
                  ).length;

                  return (
                    <Link
                      key={lesson.slug}
                      href={`/shenlun/course/${lesson.slug}`}
                      className={cn(
                        "riso-sheet group flex flex-col justify-between gap-3 p-4 transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-surface-2/50",
                        isNext && "border-line-strong bg-today-surface",
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="num font-mono text-xs font-bold text-subtle">
                              {String(lesson.order).padStart(2, "0")}
                            </span>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-2xs font-medium",
                                masterBadgeClass(lesson.master),
                              )}
                            >
                              {lesson.master}
                            </span>
                            {isNext ? (
                              <span className="rounded-full bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
                                下一步
                              </span>
                            ) : null}
                          </div>
                          {isMastered ? (
                            <CheckCircle2
                              className="size-4 text-positive shrink-0"
                              aria-label="已掌握"
                            />
                          ) : isRead ? (
                            <span className="text-2xs font-medium text-mark">
                              学习中
                            </span>
                          ) : (
                            <Circle
                              className="size-4 text-line-strong/40 shrink-0"
                              aria-hidden
                            />
                          )}
                        </div>

                        <h4 className="text-sm font-bold leading-snug text-ink group-hover:text-accent">
                          {lesson.title}
                        </h4>
                        <p className="text-xs leading-5 text-muted line-clamp-2">
                          {lesson.mantra}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-2xs text-subtle">
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3" aria-hidden />
                          {lesson.durationMin} 分钟 · {lesson.classicCases.length}{" "}
                          例精拆
                        </span>
                        <span className="inline-flex items-center gap-1 num">
                          <FileEdit className="size-3" aria-hidden />
                          真题 {practicedInLesson}/{lesson.practiceKeys.length}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </ShenlunPage>
  );
}
