"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Circle,
  CircleDot,
  Clock,
  Grid3X3,
  Layers,
  Sparkles,
} from "lucide-react";
import type { LessonStatus, ShenlunOverviewSnapshot } from "@kg/db";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal-meta";
import type {
  ShenlunTrack,
  ShenlunTrackId,
} from "@kg/tutorial/shenlun-curriculum";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { Progress } from "@/components/ui/progress";
import type { ArsenalSrsEntry } from "@/lib/shenlun-arsenal-srs";
import {
  pickRecommendedNextShenlunLesson,
  type ShenlunErrorCauseProfileEntry,
} from "@/lib/shenlun-review-helpers";
import { shenlunPaperProvinceDisplay } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

const DynamicHomeDailyMicroRecall = dynamic(
  () =>
    import("@/components/shenlun/home-daily-micro-recall").then(
      (m) => m.HomeDailyMicroRecall,
    ),
  { ssr: false },
);

type HomeViewMode = "tracks" | "unmastered" | "pending-bank" | "bookmarked";

export interface ShenlunHomeLessonRow {
  slug: string;
  order: number;
  code: string;
  trackId: ShenlunTrackId;
  title: string;
  subtitle: string;
  mantra: string;
  durationMin: number;
  status: LessonStatus;
  bookmarked: boolean;
  guidedDone: boolean;
  guidedHasDraft: boolean;
  bankDone: number;
  bankTotal: number;
  practiceKeys: readonly string[];
  priority: "core" | "high-freq" | "extended";
}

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

function StatusBadge({ status }: { status: LessonStatus }) {
  if (status === "mastered") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
        <CheckCircle2 className="size-3 shrink-0" aria-hidden />
        已过关
      </span>
    );
  }
  if (status === "methods_read") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
        <CircleDot className="size-3 shrink-0" aria-hidden />
        已学方法
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line bg-surface-2 px-2 py-0.5 text-2xs font-medium text-subtle">
      <Circle className="size-3 shrink-0" aria-hidden />
      未开始
    </span>
  );
}

function PriorityBadge({
  priority,
}: {
  priority: "core" | "high-freq" | "extended";
}) {
  if (priority === "high-freq") {
    return (
      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-line-strong bg-riso-coral/20 px-2 py-0.5 text-2xs font-semibold text-ink">
        本考区高频
      </span>
    );
  }
  if (priority === "extended") {
    return (
      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs font-medium text-subtle">
        跨区拓展
      </span>
    );
  }
  return null;
}

export function ShenlunHomeView({
  manifest,
  overview,
  tracks,
  lessonRows,
  errorProfile = [],
  activePresetId = null,
  activePresetLabel = null,
  dailyMicroCards = [],
  dailyMicroDueTotal = 0,
  initialDailySrsMap = {},
  examDate = null,
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  tracks: readonly ShenlunTrack[];
  lessonRows: readonly ShenlunHomeLessonRow[];
  errorProfile?: readonly ShenlunErrorCauseProfileEntry[];
  activePresetId?: string | null;
  activePresetLabel?: string | null;
  dailyMicroCards?: readonly ShenlunArsenalCard[];
  dailyMicroDueTotal?: number;
  initialDailySrsMap?: Readonly<Record<string, ArsenalSrsEntry>>;
  examDate?: string | null;
}) {
  const [selectedTrack, setSelectedTrack] = useState<ShenlunTrackId | "all">(
    "all",
  );
  const [viewMode, setViewMode] = useState<HomeViewMode>("tracks");
  const [microRecallOpen, setMicroRecallOpen] = useState(false);
  const [dailySrsMap, setDailySrsMap] = useState<
    Record<string, ArsenalSrsEntry>
  >(() => ({ ...initialDailySrsMap }));
  const [clearedCardIds, setClearedCardIds] = useState<string[]>([]);

  const handleDailyCardRated = useCallback(
    (cardId: string, entry: ArsenalSrsEntry) => {
      setDailySrsMap((prev) => ({ ...prev, [cardId]: entry }));
      if (entry.level === 0) {
        setClearedCardIds((prev) => prev.filter((id) => id !== cardId));
      } else {
        setClearedCardIds((prev) =>
          prev.includes(cardId) ? prev : [...prev, cardId],
        );
      }
    },
    [],
  );

  const remainingDueTotal = Math.max(
    0,
    dailyMicroDueTotal - clearedCardIds.length,
  );
  const remainingDailyCards = useMemo(
    () => dailyMicroCards.filter((c) => !clearedCardIds.includes(c.id)),
    [clearedCardIds, dailyMicroCards],
  );
  const isZeroRecallUser = useMemo(() => {
    const rawSrsPref = overview.prefs.arsenal_srs;
    const hasStoredSrs = Boolean(
      rawSrsPref &&
        typeof rawSrsPref === "object" &&
        !Array.isArray(rawSrsPref) &&
        Object.keys(rawSrsPref).length > 0,
    );
    const rawMasteredPref = overview.prefs.arsenal_mastered;
    const hasStoredMastered =
      Array.isArray(rawMasteredPref) && rawMasteredPref.length > 0;
    return (
      !hasStoredSrs &&
      !hasStoredMastered &&
      Object.keys(dailySrsMap).length === 0 &&
      clearedCardIds.length === 0
    );
  }, [clearedCardIds.length, dailySrsMap, overview.prefs.arsenal_mastered, overview.prefs.arsenal_srs]);

  const stats = useMemo(() => {
    const mastered = lessonRows.filter((r) => r.status === "mastered").length;
    const methodsRead = lessonRows.filter(
      (r) => r.status === "methods_read",
    ).length;
    const guidedCompleted = lessonRows.filter((r) => r.guidedDone).length;
    const guidedDrafting = lessonRows.filter((r) => r.guidedHasDraft).length;
    const answeredBank = manifest.questions.filter(
      (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
    ).length;
    const revisedBank = manifest.questions.filter(
      (q) => (overview.questions[q.questionKey]?.revisionCount ?? 0) > 0,
    ).length;
    return {
      mastered,
      methodsRead,
      guidedCompleted,
      guidedDrafting,
      answeredBank,
      revisedBank,
    };
  }, [lessonRows, manifest.questions, overview.questions]);

  const bankCountByFilter = useMemo(() => {
    const map: Record<string, number> = { all: manifest.questions.length };
    for (const q of manifest.questions) {
      map[q.questionType] = (map[q.questionType] ?? 0) + 1;
    }
    return map;
  }, [manifest.questions]);

  const nextRecommendation = useMemo(
    () => pickRecommendedNextShenlunLesson(lessonRows, errorProfile),
    [errorProfile, lessonRows],
  );
  const nextLessonRow = nextRecommendation.lesson;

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
      return {
        badge: "优先 · 10 秒逐点快评",
        title: `${reviewing.year} ${shenlunPaperProvinceDisplay(reviewing.province, reviewing.paperId)} · ${reviewing.title}`,
        detail:
          "刚交完答卷趁记忆最清晰完成逐点快评，标出漏点与错因后自动生成红笔二稿精修任务。",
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
        detail:
          "写 10 道新题不如改透 1 道旧题。进入红笔二稿挤掉水分补齐漏点，查看逐字 Diff 成长。",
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
          "上次在本题留有草稿，直接回到双栏工作台写完，随后进入 10 秒快评与红笔二稿闭环。",
        href: questionHref(drafting.paperId, drafting.questionKey, {
          returnTo: "/shenlun",
        }),
        cta: "继续作答",
      };
    }

    if (stats.mastered < lessonRows.length && nextLessonRow) {
      const track = tracks.find((t) => t.id === nextLessonRow.trackId);
      const goPractice = nextLessonRow.status === "methods_read";
      const isErrorDriven =
        nextRecommendation.reason === "error-cause" &&
        nextRecommendation.errorCauseLabel;
      return {
        badge: isErrorDriven
          ? `错因补漏 · 第 ${nextLessonRow.code} 讲`
          : `${track?.ordinal ?? "题型教程"} · 第 ${nextLessonRow.code} 讲`,
        title: nextLessonRow.title,
        detail: isErrorDriven
          ? `你在复盘中标记了 ${nextRecommendation.errorCauseCount} 次「${nextRecommendation.errorCauseScope} · ${nextRecommendation.errorCauseLabel}」，优先补透本讲再刷题提分最快。`
          : nextLessonRow.mantra,
        href: goPractice
          ? `/shenlun/learn/${nextLessonRow.slug}?tab=practice`
          : `/shenlun/learn/${nextLessonRow.slug}`,
        cta: goPractice ? "进入主动带练" : "开始本讲先学后练",
      };
    }

    return {
      badge: "全课过关 · 考场冲刺",
      title: "挑一套完整真卷做 150 / 180 分钟考场限时模考",
      detail:
        "15 讲题型精学已全部过关，进入真题考场检验整卷配速与红笔二稿提分闭环。",
      href: "/shenlun/practice?view=papers",
      cta: "前往真题考场",
    };
  }, [
    lessonRows.length,
    manifest.questions,
    nextLessonRow,
    nextRecommendation.errorCauseCount,
    nextRecommendation.errorCauseLabel,
    nextRecommendation.errorCauseScope,
    nextRecommendation.reason,
    overview.questions,
    stats.mastered,
    tracks,
  ]);

  const selectedTrackMeta = useMemo(
    () =>
      selectedTrack === "all"
        ? null
        : (tracks.find((t) => t.id === selectedTrack) ?? null),
    [selectedTrack, tracks],
  );

  const scopedRows = useMemo(() => {
    if (selectedTrack === "all") return lessonRows;
    return lessonRows.filter((r) => r.trackId === selectedTrack);
  }, [lessonRows, selectedTrack]);

  const filteredList = useMemo(() => {
    if (viewMode === "unmastered") {
      return scopedRows.filter((r) => r.status !== "mastered");
    }
    if (viewMode === "pending-bank") {
      return scopedRows.filter((r) => r.bankDone < r.bankTotal);
    }
    if (viewMode === "bookmarked") {
      return scopedRows.filter((r) => r.bookmarked);
    }
    return scopedRows;
  }, [scopedRows, viewMode]);

  const visibleTracks = useMemo(() => {
    if (selectedTrack === "all") return tracks;
    return tracks.filter((t) => t.id === selectedTrack);
  }, [selectedTrack, tracks]);

  const coursePct =
    lessonRows.length > 0
      ? Math.round((stats.mastered / lessonRows.length) * 100)
      : 0;

  const showGenericBlueprintNotice =
    Boolean(activePresetId && activePresetLabel) &&
    activePresetId !== "jiangsu-a" &&
    activePresetId !== "zhejiang-a" &&
    activePresetId !== "guangdong";

  return (
    <ShenlunPage
      active="home"
      eyebrow="学习 / 申论工坊"
      title="申论题型精学工作台"
      description="按题型分为 6 篇 15 讲：先看真题双栏拆解，再换新题亲手划线成稿，最后进入 61 道真题考场实战。"
      catalog={`${activePresetLabel ? `激活考情：${activePresetLabel}` : "通用全题型模式"} · 6 篇 ${lessonRows.length} 讲 · ${manifest.counts.questions} 道全真题`}
      className="space-y-4"
    >
      <div className="space-y-3.5">
      {showGenericBlueprintNotice ? (
        <div
          data-shenlun-blueprint-bridge
          className="riso-sheet flex flex-wrap items-center justify-between gap-2 border-l-4 border-l-mark px-4 py-2 text-xs text-muted"
        >
          <span>
            <strong className="text-ink">
              当前激活考情：{activePresetLabel}
            </strong>{" "}
            · 本库精选江浙粤 61 道高质真题（16 套完整卷）覆盖全部申论通用题型，
            {activePresetId === "guokao"
              ? "国考建议按 180 分钟模考档训练，前 4 道小题严控 110 分钟硬红线。"
              : "联考/省考建议参考 150 分钟标准配速，重点用江苏 A 卷 4 题节奏 + 广东对策题做全题型迁移训练。"}
          </span>
          <Link
            href="/shenlun/practice?view=papers"
            className="tap-control inline-flex shrink-0 items-center font-semibold text-mark hover:underline"
          >
            去真题考场 →
          </Link>
        </div>
      ) : null}

      {/* 1. 今日主焦点卡 */}
      <section className="riso-card-active p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3.5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                {primaryFocus.badge}
              </span>
              <span className="text-xs text-today-muted">推荐下一步</span>
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-today-ink sm:text-xl">
              {primaryFocus.title}
            </h2>
            <p className="text-sm leading-6 text-today-muted">
              {primaryFocus.detail}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={primaryFocus.href}
              prefetch={false}
              className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink transition-colors hover:bg-riso-coral"
            >
              {primaryFocus.cta}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            {nextLessonRow?.trackId === "gongwen" ? (
              <Link
                href="/shenlun/arsenal?view=gongwen"
                prefetch={false}
                className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
              >
                <Grid3X3 className="size-3.5" aria-hidden />
                公文格纸图鉴
              </Link>
            ) : nextLessonRow?.trackId === "essay" ? (
              <Link
                href="/shenlun/practice?view=outline"
                prefetch={false}
                className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
              >
                <Sparkles className="size-3.5" aria-hidden />
                10 分钟立意快练
              </Link>
            ) : (
              <Link
                href="/shenlun/practice?view=questions"
                prefetch={false}
                className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
              >
                <BookOpen className="size-3.5" aria-hidden />
                浏览真题考场
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 2. 四格学习账本 */}
      <section className="riso-sheet grid gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-2xs text-subtle">
            <span>题型课节过关</span>
            <span className="num font-mono font-bold text-ink">
              {stats.mastered} / {lessonRows.length} 讲
            </span>
          </div>
          <Progress value={coursePct} />
          <p className="text-2xs text-muted">
            已学方法 {stats.methodsRead} 讲 · 完成完整例题带练即自动过关
          </p>
        </div>

        <Link
          href={`/shenlun/learn/${nextLessonRow.slug}?tab=practice`}
          prefetch={false}
          className="group -m-1 space-y-0.5 rounded-control p-1 transition-colors hover:bg-surface-2"
        >
          <span className="text-2xs text-subtle">完整例题带练</span>
          <div className="flex items-baseline gap-1.5">
            <span className="num font-display text-xl font-bold text-ink">
              {stats.guidedCompleted}
            </span>
            <span className="num text-xs text-muted">
              / {lessonRows.length} 题
            </span>
          </div>
          <p className="text-2xs text-muted group-hover:text-ink">
            {stats.guidedDrafting > 0
              ? `另有 ${stats.guidedDrafting} 题留有带练草稿`
              : "3 步主动带练（大作文 2 步）· 控格自查过关"}
          </p>
        </Link>

        <Link
          href="/shenlun/practice?view=questions"
          prefetch={false}
          className="group -m-1 space-y-0.5 rounded-control p-1 transition-colors hover:bg-surface-2"
        >
          <span className="text-2xs text-subtle">全真题实战</span>
          <div className="flex items-baseline gap-1.5">
            <span className="num font-display text-xl font-bold text-ink">
              {stats.answeredBank}
            </span>
            <span className="num text-xs text-muted">
              / {manifest.counts.questions} 题
            </span>
          </div>
          <p className="text-2xs text-muted group-hover:text-ink">
            全题型标准 25 格双栏实战 · 支持 150/180 分套卷
          </p>
        </Link>

        <Link
          href="/shenlun/review"
          prefetch={false}
          className="group -m-1 space-y-0.5 rounded-control p-1 transition-colors hover:bg-surface-2"
        >
          <span className="text-2xs text-subtle">红笔二稿精修</span>
          <div className="flex items-baseline gap-1.5">
            <span className="num font-display text-xl font-bold text-ink">
              {stats.revisedBank}
            </span>
            <span className="text-xs text-muted">题已改透</span>
          </div>
          <p className="text-2xs text-muted group-hover:text-ink">
            {overview.pendingReviewQuestionKeys.length > 0
              ? `另有 ${overview.pendingReviewQuestionKeys.length} 题待 10 秒快评`
              : "查看一稿 vs 二稿逐字对比档案"}
          </p>
        </Link>
      </section>

      {/* 2.5 今日 10 卡微默写入口（按需懒加载弹窗，不拖慢首屏 JS） */}
      <section
        data-shenlun-daily-micro-recall
        className="riso-card-sm flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong/40 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
              <Sparkles className="size-3 shrink-0" aria-hidden />
              每日微默写
            </span>
            <span className="num font-mono text-2xs font-semibold text-ink">
              {isZeroRecallUser
                ? `今日推荐 ${Math.min(10, remainingDailyCards.length)} 张入门卡（共 ${remainingDueTotal} 张素材库）`
                : `今日待默写 ${remainingDueTotal} 张`}
            </span>
            {clearedCardIds.length > 0 ? (
              <span className="num rounded-full bg-positive/15 px-2 py-0.5 text-2xs font-semibold text-positive">
                本次已清 {clearedCardIds.length} 张
              </span>
            ) : null}
          </div>
          <p className="text-xs text-muted">
            每次精选最多 10 张核心记忆卡（规范词转化、压字对比、个人金句与星标好句），约 3 分钟碎片时间保持手感。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            href="/shenlun/arsenal?mode=flashcard"
            prefetch={false}
            className="riso-tool tap-control inline-flex min-h-10 items-center px-3 py-1.5 text-2xs font-medium text-ink hover:bg-surface-2"
          >
            完整闪卡库 →
          </Link>
          <button
            type="button"
            data-shenlun-daily-micro-btn
            disabled={remainingDailyCards.length === 0}
            onClick={() => setMicroRecallOpen(true)}
            className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="size-3.5 shrink-0" aria-hidden />
            {remainingDailyCards.length > 0
              ? `开始今日 ${Math.min(10, remainingDailyCards.length)} 卡微默写`
              : "今日微默写已清零"}
          </button>
        </div>
      </section>

      {/* 3. 6 大题型模块直达胶囊 */}
      <section
        data-shenlun-track-filter
        aria-label="按申论题型筛选"
        className="riso-card-sm space-y-2 p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-2xs font-semibold uppercase tracking-wide text-subtle">
            按题型模块直达（6 篇 · {lessonRows.length} 讲）
          </span>
          {selectedTrackMeta ? (
            <div className="flex flex-wrap items-center gap-2">
              {selectedTrackMeta.id === "gongwen" ? (
                <Link
                  href="/shenlun/arsenal?view=gongwen"
                  className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1 text-2xs font-bold text-ink hover:bg-riso-mint hover:text-riso-ink"
                >
                  <Grid3X3 className="size-3" aria-hidden />
                  5 档公文格纸速查
                </Link>
              ) : selectedTrackMeta.id === "essay" ? (
                <Link
                  href="/shenlun/practice?view=outline"
                  className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1 text-2xs font-bold text-ink hover:bg-riso-mint hover:text-riso-ink"
                >
                  <Sparkles className="size-3" aria-hidden />
                  10 分钟大作文立意
                </Link>
              ) : null}
              <Link
                href={
                  selectedTrackMeta.practiceTypeFilter === "all"
                    ? "/shenlun/practice?view=questions"
                    : `/shenlun/practice?view=questions&type=${encodeURIComponent(selectedTrackMeta.practiceTypeFilter)}`
                }
                className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-coral px-3 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-butter"
              >
                只刷「{selectedTrackMeta.shortLabel}」真题（
                {bankCountByFilter[selectedTrackMeta.practiceTypeFilter] ??
                  manifest.counts.questions}{" "}
                题）
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={selectedTrack === "all"}
            onClick={() => setSelectedTrack("all")}
            className={cn(
              "riso-pill tap-control inline-flex items-center gap-1.5 px-3 py-1 text-xs",
              selectedTrack === "all"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            <span>全部题型</span>
            <span className="num font-mono text-2xs opacity-80">
              {lessonRows.length}
            </span>
          </button>

          {tracks.map((track) => {
            const active = selectedTrack === track.id;
            const count = lessonRows.filter(
              (r) => r.trackId === track.id,
            ).length;
            return (
              <button
                key={track.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedTrack(track.id)}
                className={cn(
                  "riso-pill tap-control inline-flex items-center gap-1.5 px-3 py-1 text-xs",
                  active
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "bg-surface font-medium text-ink hover:bg-surface-2",
                )}
              >
                <span>{track.shortLabel}</span>
                <span className="num font-mono text-2xs opacity-80">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. 视图切入条 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-line pb-2.5">
        <div
          role="tablist"
          aria-label="课节排序与筛选"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["tracks", "按题型分篇目录"],
              [
                "unmastered",
                `未过关课节 (${scopedRows.filter((r) => r.status !== "mastered").length})`,
              ],
              [
                "pending-bank",
                `待补配套真题 (${scopedRows.filter((r) => r.bankDone < r.bankTotal).length})`,
              ],
              [
                "bookmarked",
                `已收藏课节 (${scopedRows.filter((r) => r.bookmarked).length})`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={viewMode === id}
              onClick={() => setViewMode(id)}
              className={cn(
                "riso-pill tap-control px-3.5 py-1.5 text-xs",
                viewMode === id
                  ? "bg-riso-mint font-bold text-riso-ink"
                  : "bg-surface font-medium text-ink hover:bg-surface-2",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Link
          href="/shenlun/practice?view=papers"
          className="tap-control inline-flex items-center text-2xs font-medium text-subtle hover:text-ink"
        >
          全真考场支持 150 / 180 分钟模考 →
        </Link>
      </div>

      {/* 5. 课节列表 */}
      {viewMode === "tracks" ? (
        <div className="space-y-4">
          {visibleTracks.map((track) => {
            const trackRows = lessonRows.filter((r) => r.trackId === track.id);
            const masteredInTrack = trackRows.filter(
              (r) => r.status === "mastered",
            ).length;
            const bankKeysInTrack = new Set(
              trackRows.flatMap((r) => r.practiceKeys),
            );
            const bankDoneInTrack = [...bankKeysInTrack].filter(
              (qk) => (overview.questions[qk]?.submittedCount ?? 0) > 0,
            ).length;

            return (
              <details
                key={track.id}
                open
                className="riso-card-sm overflow-hidden"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-surface-2 px-4 py-3 hover:bg-riso-butter/35">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-2xs font-bold uppercase tracking-wider text-mark">
                        <Layers className="size-3" aria-hidden />
                        {track.ordinal}
                      </span>
                      <span className="font-display text-sm font-bold text-ink">
                        {track.title}
                      </span>
                    </div>
                    <p className="text-2xs text-muted">{track.subtitle}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <span className="num rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-2xs text-muted">
                      配套真题 {bankDoneInTrack}/{bankKeysInTrack.size}
                    </span>
                    <span className="num rounded-full border-[1.5px] border-line-strong bg-surface px-2.5 py-0.5 font-mono text-2xs font-semibold text-ink">
                      {masteredInTrack}/{trackRows.length} 讲过关
                    </span>
                  </div>
                </summary>

                <ul className="divide-y divide-line border-t-2 border-line-strong bg-surface">
                  {trackRows.map((row) => {
                    const isNext =
                      nextLessonRow?.slug === row.slug &&
                      row.status !== "mastered";
                    return (
                      <li key={row.slug}>
                        <Link
                          href={`/shenlun/learn/${row.slug}`}
                          prefetch={false}
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-riso-butter/20",
                            isNext && "bg-today-surface/65",
                          )}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="num font-mono text-xs font-bold text-subtle">
                                {row.code}
                              </span>
                              <StatusBadge status={row.status} />
                              <span className="text-sm font-bold text-ink">
                                {row.title}
                              </span>
                              <PriorityBadge priority={row.priority} />
                              {isNext ? (
                                <span className="rounded-full bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
                                  {nextRecommendation.reason === "error-cause"
                                    ? "错因优先补漏"
                                    : "下一步"}
                                </span>
                              ) : null}
                              {row.bookmarked ? (
                                <Bookmark
                                  className="size-3.5 fill-mark text-mark"
                                  aria-label="已收藏"
                                />
                              ) : null}
                            </div>
                            <p className="truncate text-xs text-muted">
                              {row.subtitle}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-3 font-mono text-2xs num text-subtle">
                            <span className="inline-flex items-center gap-1 text-subtle">
                              <Clock className="size-3" aria-hidden />
                              约 {row.durationMin} 分钟
                            </span>
                            <span
                              className={cn(
                                row.guidedDone
                                  ? "font-semibold text-ink"
                                  : row.guidedHasDraft
                                    ? "font-semibold text-mark"
                                    : "text-subtle",
                              )}
                            >
                              {row.guidedDone
                                ? "带练 已过关"
                                : row.guidedHasDraft
                                  ? "带练 草稿中"
                                  : "1 道带练"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="size-3" aria-hidden />
                              真题 {row.bankDone}/{row.bankTotal}
                            </span>
                            <ArrowRight
                              className="size-3.5 text-ink"
                              aria-hidden
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </div>
      ) : filteredList.length === 0 ? (
        <div className="riso-card-sm p-6 text-center text-sm text-muted">
          {viewMode === "bookmarked"
            ? "还没有收藏的课节，点开任意一讲顶部的「收藏本讲」即可加入。"
            : viewMode === "unmastered"
              ? "当前筛选下待过关课节已全部清零，干得漂亮！"
              : viewMode === "pending-bank"
                ? "当前筛选下待补实战真题已全部清零，干得漂亮！"
                : "当前筛选下暂无匹配课节。"}
        </div>
      ) : (
        <ul className="riso-card-sm divide-y divide-line overflow-hidden">
          {filteredList.map((row) => {
            const track = tracks.find((t) => t.id === row.trackId);
            return (
              <li key={row.slug}>
                <Link
                  href={`/shenlun/learn/${row.slug}`}
                  prefetch={false}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-riso-butter/20"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num font-mono text-xs font-bold text-subtle">
                        {row.code}
                      </span>
                      <StatusBadge status={row.status} />
                      <span className="text-sm font-bold text-ink">
                        {row.title}
                      </span>
                      <PriorityBadge priority={row.priority} />
                      <span className="num inline-flex items-center gap-1 font-mono text-2xs text-subtle">
                        <Clock className="size-3" aria-hidden />
                        约 {row.durationMin} 分钟
                      </span>
                    </div>
                    <p className="text-2xs text-subtle">
                      {track?.ordinal} · {track?.title} · {row.subtitle}
                    </p>
                  </div>
                  <span className="num font-mono text-2xs font-bold text-accent">
                    {row.guidedDone
                      ? "带练已过关"
                      : row.guidedHasDraft
                        ? "带练草稿中"
                        : "待带练"}{" "}
                    · 真题 {row.bankDone}/{row.bankTotal} →
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {microRecallOpen ? (
        <DynamicHomeDailyMicroRecall
          cards={remainingDailyCards.length > 0 ? remainingDailyCards : dailyMicroCards}
          totalDue={remainingDueTotal}
          initialSrsMap={dailySrsMap}
          examDate={examDate}
          onClose={() => setMicroRecallOpen(false)}
          onRated={handleDailyCardRated}
        />
      ) : null}
      </div>
    </ShenlunPage>
  );
}
