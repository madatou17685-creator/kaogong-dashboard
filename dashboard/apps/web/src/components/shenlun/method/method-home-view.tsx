"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  Clock,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import type {
  CourseLearningSnapshot,
  ShenlunOverviewSnapshot,
} from "@kg/db";
import {
  PRIMARY_LESSON_FOR_ERROR_CAUSE,
  SHENLUN_METHOD_LESSONS,
  SHENLUN_METHOD_PARTS,
  getShenlunMethodLesson,
  searchShenlunMethod,
  type ShenlunMethodProvinceFocus,
} from "@kg/tutorial/shenlun-method";
import {
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import { Panel } from "@/components/panel";
import { Progress } from "@/components/ui/progress";
import { ShenlunCheatsheetDrawer } from "@/components/shenlun/method/cheatsheet-drawer";
import { cn } from "@/lib/cn";

function resolveProvinceScope(
  track: ShenlunTrackFilter,
): "all" | "jiangsu-a" | "zhejiang-a" | "guangdong" {
  if (track.startsWith("guangdong")) return "guangdong";
  if (track === "jiangsu-a" || track === "zhejiang-a") return track;
  return "all";
}

function provinceBadge(focus: ShenlunMethodProvinceFocus): string | null {
  if (focus === "jiangsu-a") return "江苏高频";
  if (focus === "zhejiang-a") return "浙江必考";
  if (focus === "guangdong") return "广东必考";
  return null;
}

export function ShenlunMethodHomeView({
  learningSnapshot,
  shenlunOverview,
  initialProvince = "all",
  isGuokaoBlueprint = false,
}: {
  learningSnapshot: CourseLearningSnapshot;
  shenlunOverview: ShenlunOverviewSnapshot;
  initialProvince?: ShenlunTrackFilter;
  isGuokaoBlueprint?: boolean;
}) {
  const [track, setTrack] = useState<ShenlunTrackFilter>(initialProvince);
  const [query, setQuery] = useState("");
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);

  const provinceScope = resolveProvinceScope(track);

  const masteredCount = useMemo(
    () =>
      SHENLUN_METHOD_LESSONS.filter(
        (l) => learningSnapshot.lessons[l.slug]?.status === "mastered",
      ).length,
    [learningSnapshot.lessons],
  );

  const readCount = useMemo(
    () =>
      SHENLUN_METHOD_LESSONS.filter((l) => {
        const st = learningSnapshot.lessons[l.slug]?.status;
        return st === "methods_read" || st === "mastered";
      }).length,
    [learningSnapshot.lessons],
  );

  // 基于真实 6 类错因生成补弱处方
  const topErrorCauses = useMemo(() => {
    return SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => ({
      cause,
      count: shenlunOverview.errorCauseCounts[cause] ?? 0,
    }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [shenlunOverview.errorCauseCounts]);

  const recommendedLesson = useMemo(() => {
    for (const item of topErrorCauses) {
      const slug = PRIMARY_LESSON_FOR_ERROR_CAUSE[item.cause];
      const primary = getShenlunMethodLesson(slug);
      if (primary && learningSnapshot.lessons[primary.slug]?.status !== "mastered") {
        return primary;
      }
      const alt = SHENLUN_METHOD_LESSONS.find(
        (l) =>
          l.errorCauses.includes(item.cause) &&
          learningSnapshot.lessons[l.slug]?.status !== "mastered",
      );
      if (alt) return alt;
    }
    if (learningSnapshot.lastLessonId) {
      const last = getShenlunMethodLesson(learningSnapshot.lastLessonId);
      if (last && learningSnapshot.lessons[last.slug]?.status !== "mastered") {
        return last;
      }
    }
    return (
      SHENLUN_METHOD_LESSONS.find(
        (l) => learningSnapshot.lessons[l.slug]?.status !== "mastered",
      ) ?? SHENLUN_METHOD_LESSONS[0]!
    );
  }, [learningSnapshot.lastLessonId, learningSnapshot.lessons, topErrorCauses]);

  const searchHits = useMemo(() => searchShenlunMethod(query), [query]);

  const pct = Math.round((masteredCount / SHENLUN_METHOD_LESSONS.length) * 100);

  return (
    <ShenlunPage
      active="method"
      eyebrow="学习 / 申论 / 方法手册"
      title="申论实战方法手册"
      description={`专攻江苏 A + 浙江 A + 广东 · 4 篇 ${SHENLUN_METHOD_LESSONS.length} 节实战课（已掌握 ${masteredCount}/${SHENLUN_METHOD_LESSONS.length} · 已读 ${readCount}）；含真实材料解剖、红笔压字 Diff、公文版式器与全真题直连。`}
      actions={
        <button
          type="button"
          onClick={() => setCheatsheetOpen(true)}
          className="riso-pill tap-control inline-flex min-h-9 items-center gap-1.5 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <BookOpenCheck className="size-3.5" />
          考场速查卡（5 栏）
        </button>
      }
    >
      {/* 1. 智能处方与学习进度条 */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span className="inline-flex items-center gap-1 font-mono uppercase tracking-wider text-mark">
                <Target className="size-3.5" />
                {topErrorCauses.length > 0 ? "错因补弱处方" : "推荐下一节"}
              </span>
              {topErrorCauses.map((item) => (
                <span
                  key={item.cause}
                  className="rounded-control border border-negative/40 bg-negative/10 px-1.5 py-0.5 text-negative num"
                >
                  {SHENLUN_ERROR_CAUSE_META[item.cause].shortLabel} ×{" "}
                  {item.count}
                </span>
              ))}
            </div>
            {recommendedLesson && (
              <>
                <h2 className="text-base font-semibold text-ink">
                  {recommendedLesson.code} · {recommendedLesson.title}
                </h2>
                <p className="text-xs leading-5 text-muted">
                  {recommendedLesson.summary}
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-2xs text-subtle">
              {topErrorCauses.length > 0
                ? "根据你在申论工坊归档的高频错因自动匹配未掌握补弱章节。"
                : "读完并过掉本节真实材料微判别题，自动点亮「已掌握」。"}
            </p>
            {recommendedLesson && (
              <Link
                href={`/shenlun/method/${recommendedLesson.slug}`}
                prefetch={false}
                className="riso-pill inline-flex min-h-8 items-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                进入本节
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
        </section>

        <section className="flex flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-2xs font-medium text-subtle">
                方法掌握进度
              </span>
              <span className="font-mono text-sm font-semibold text-ink num">
                {masteredCount} / {SHENLUN_METHOD_LESSONS.length} 节
              </span>
            </div>
            <Progress value={pct} label="申论方法掌握进度" />
            <p className="text-2xs leading-5 text-muted num">
              已读 {readCount} 节 · 已通关微练 {masteredCount} 节 · 全部同步至本机
              learning.db
            </p>
          </div>
          <div className="space-y-2 border-t border-line pt-2.5 text-2xs">
            <div className="flex items-center justify-between">
              <span className="text-subtle">小题四步精拆 & 3 分钟微练</span>
              <Link
                href="/shenlun/xiaoti"
                prefetch={false}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                直达小题专项工坊
                <ArrowRight className="size-3" />
              </Link>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-subtle">大作文套壳速练？</span>
              <Link
                href="/shenlun/essay"
                prefetch={false}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                直达大作文工坊
                <ArrowRight className="size-3" />
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* 2. 筛选 + 全文检索栏 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ShenlunProvinceFilter
          value={track}
          onChange={(next) => {
            setTrack(next);
            persistShenlunProvinceFilter(next);
          }}
          showGuokaoHint={isGuokaoBlueprint}
          className="sm:items-start"
        />

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索方法：短评、一段话、AB/ABC、百千万、对策配对..."
            className="h-9 w-full rounded-control border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </div>
      </div>

      {/* 搜索结果视图 */}
      {query.trim().length > 0 && (
        <Panel
          title={`搜索「${query.trim()}」命中 ${searchHits.length} 节`}
          bodyClassName="p-0"
        >
          {searchHits.length === 0 ? (
            <p className="p-4 text-xs text-muted">
              未找到直接匹配章节，可试试搜“审题”“信号词”“规范词”“短评”“公文”“ABC”或打开右上角「考场速查卡」。
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {searchHits.map((hit) => (
                <li key={hit.slug}>
                  <Link
                    href={`/shenlun/method/${hit.slug}`}
                    prefetch={false}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-surface-2/50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-ink">
                        <span className="mr-2 font-mono text-2xs text-accent">
                          {hit.code}
                        </span>
                        {hit.title}
                      </p>
                      <p className="truncate text-2xs text-muted">
                        {hit.snippet}
                      </p>
                    </div>
                    <ArrowRight className="size-3.5 shrink-0 text-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {/* 3. 四篇课程矩阵 */}
      <div className="space-y-5">
        {SHENLUN_METHOD_PARTS.map((part) => {
          const lessons = SHENLUN_METHOD_LESSONS.filter(
            (l) => l.partId === part.id,
          );
          const partMastered = lessons.filter(
            (l) => learningSnapshot.lessons[l.slug]?.status === "mastered",
          ).length;

          return (
            <Panel
              key={part.id}
              eyebrow={part.ordinal}
              title={part.title}
              description={`${part.subtitle} · 已掌握 ${partMastered}/${lessons.length} 节`}
              bodyClassName="p-0"
            >
              <div className="grid divide-y divide-line md:grid-cols-2 md:divide-y-0 md:gap-px md:bg-line">
                {lessons.map((lesson) => {
                  const status =
                    learningSnapshot.lessons[lesson.slug]?.status ??
                    "unstarted";
                  const pBadge = provinceBadge(lesson.provinceFocus);
                  const dimmed =
                    provinceScope !== "all" &&
                    lesson.provinceFocus !== "both" &&
                    lesson.provinceFocus !== provinceScope;
                  const emphasized =
                    provinceScope !== "all" &&
                    lesson.provinceFocus === provinceScope;

                  const doneRealQs = lesson.relatedQuestions.filter(
                    (q) =>
                      (shenlunOverview.questions[q.questionKey]
                        ?.submittedCount ?? 0) > 0,
                  ).length;

                  const matchedErrorCause = lesson.errorCauses.find(
                    (c) => (shenlunOverview.errorCauseCounts[c] ?? 0) > 0,
                  );

                  return (
                    <Link
                      key={lesson.slug}
                      href={`/shenlun/method/${lesson.slug}`}
                      prefetch={false}
                      className={cn(
                        "group flex flex-col justify-between gap-3 bg-surface p-4 transition-colors hover:bg-surface-2/40",
                        dimmed && "opacity-55",
                        emphasized && "ring-1 ring-inset ring-mark/40",
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-2xs font-semibold text-accent">
                              {lesson.code}
                            </span>
                            {pBadge && (
                              <span className="rounded-control border border-mark/30 bg-mark-soft px-1.5 py-0.5 text-2xs font-medium text-mark">
                                {pBadge}
                              </span>
                            )}
                            {matchedErrorCause && (
                              <span className="rounded-control border border-negative/30 bg-negative-soft px-1.5 py-0.5 text-2xs font-medium text-negative">
                                补「
                                {
                                  SHENLUN_ERROR_CAUSE_META[matchedErrorCause]
                                    .shortLabel
                                }
                                」
                              </span>
                            )}
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-2xs">
                            {status === "mastered" ? (
                              <span className="inline-flex items-center gap-1 font-medium text-positive">
                                <CheckCircle2 className="size-3.5" />
                                已掌握
                              </span>
                            ) : status === "methods_read" ? (
                              <span className="inline-flex items-center gap-1 text-mark">
                                <Sparkles className="size-3" />
                                阅读中
                              </span>
                            ) : (
                              <Circle className="size-3 text-subtle" />
                            )}
                          </span>
                        </div>

                        <h3 className="text-sm font-semibold text-ink group-hover:text-accent">
                          {lesson.title}
                        </h3>
                        <p className="text-xs leading-5 text-muted">
                          {lesson.summary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-[11px] text-subtle">
                        <span className="inline-flex items-center gap-2 num">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {lesson.estimatedMinutes} 分钟
                          </span>
                          <span>·</span>
                          <span>
                            关联真题 {doneRealQs}/{lesson.relatedQuestions.length}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-muted group-hover:text-accent">
                          进入学习
                          <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </Panel>
          );
        })}
      </div>

      {/* 4. 教研口径说明（统一收纳在页底，不污染正文） */}
      <details className="rounded-card border border-line bg-surface px-4 py-3 text-xs leading-5 text-subtle">
        <summary className="cursor-pointer select-none font-medium text-muted hover:text-ink">
          教研口径与数据说明
        </summary>
        <div className="mt-2 space-y-1.5 text-2xs leading-5 text-muted">
          <p>
            本手册面向江苏省考 A 类（4 题 100 分）、浙江省考 A 类（3 题 100 分）与广东省考省市/县镇卷（3 题 100 分）实战备考编排，摒弃机械套壳八股，强调「材料至上、规范转化、短评叙议结合与红笔二稿精修」。
          </p>
          <p>
            本手册所有真题切片、公文图谱与范文透视均围绕本机 21 卷 61
            道江浙粤真题库构建；学习进度、微判别作答与个人笔记统一保存在本机{" "}
            <code className="rounded bg-surface-2 px-1">data/learning.db</code>
            ，不依赖浏览器缓存。
          </p>
        </div>
      </details>

      <ShenlunCheatsheetDrawer
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
      />
    </ShenlunPage>
  );
}
