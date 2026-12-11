"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Timer } from "lucide-react";
import { getShenlunProvinceGuide } from "@kg/tutorial/shenlun-province-guide";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunOverviewSnapshot } from "@kg/db";
import {
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  isShenlunShortReviewTitle,
  isShenlunTrackFilter,
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { Panel } from "@/components/panel";
import { NextActionCard } from "@/components/ui/next-action-card";
import { Progress } from "@/components/ui/progress";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { ButtonLink } from "@/components/ui/button";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import { cn } from "@/lib/cn";

const QUESTION_TYPES = [
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
  "综合写作",
] as const;

function questionHref(
  paperId: string,
  questionKey: string,
  opts?: { stage?: string; mode?: "exam"; returnTo?: string },
): string {
  const qid = questionKey.split("/")[1] ?? "q1";
  const params = new URLSearchParams();
  if (opts?.stage) params.set("stage", opts.stage);
  if (opts?.mode) params.set("mode", opts.mode);
  if (opts?.returnTo) params.set("returnTo", opts.returnTo);
  const qs = params.toString();
  return `/shenlun/q/${paperId}/${qid}${qs ? `?${qs}` : ""}`;
}

export function ShenlunHomeView({
  manifest,
  overview,
  methodReadCount,
  methodTotalCount,
  defaultProvince = "all",
  isGuokaoBlueprint = false,
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  methodReadCount: number;
  methodTotalCount: number;
  defaultProvince?: ShenlunTrackFilter;
  isGuokaoBlueprint?: boolean;
}) {
  const router = useRouter();
  const initialPref = overview.prefs.province;
  const [province, setProvince] = useState<ShenlunTrackFilter>(
    isShenlunTrackFilter(initialPref) ? initialPref : defaultProvince,
  );
  const provinceCounts = useMemo(
    () => ({
      all: manifest.counts.questions,
      "jiangsu-a": manifest.counts.byProvince["jiangsu-a"]?.questions ?? 0,
      "zhejiang-a": manifest.counts.byProvince["zhejiang-a"]?.questions ?? 0,
      guangdong: manifest.counts.byProvince.guangdong?.questions ?? 0,
      "guangdong-shishi": manifest.questions.filter((q) =>
        matchesShenlunTrackFilter(q, "guangdong-shishi"),
      ).length,
      "guangdong-xianzhen": manifest.questions.filter((q) =>
        matchesShenlunTrackFilter(q, "guangdong-xianzhen"),
      ).length,
    }),
    [manifest.counts, manifest.questions],
  );
  const [startingPaperId, setStartingPaperId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const handleStartExam = async (
    paperId: string,
    paperProvince: string,
    firstQuestionHref: string,
  ) => {
    setStartingPaperId(paperId);
    setSessionError(null);
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "startPaperSession",
          paperId,
          province: paperProvince,
          examMode: true,
          durationLimitSec: 9000,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      }
      router.push(firstQuestionHref);
    } catch (err) {
      setSessionError(
        `开启整卷模考失败：${err instanceof Error ? err.message : "网络错误"}`,
      );
      setStartingPaperId(null);
    }
  };

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvince(next);
    persistShenlunProvinceFilter(next);
  };

  const questions = useMemo(
    () => manifest.questions.filter((q) => matchesShenlunTrackFilter(q, province)),
    [manifest.questions, province],
  );

  const completePapers = useMemo(
    () =>
      manifest.papers
        .filter((p) => p.complete && matchesShenlunTrackFilter(p, province))
        .sort((a, b) => b.year - a.year),
    [manifest.papers, province],
  );

  // 今日处方：1. 最新未完草稿 → 2. 待二稿精修的弱题 → 3. 最新待自评的题 → 4. 最新年份未练真题
  const prescription = useMemo(() => {
    const drafting = questions
      .filter((q) => overview.questions[q.questionKey]?.stage === "drafting")
      .sort(
        (a, b) =>
          (overview.questions[b.questionKey]?.latestUpdatedAt ?? 0) -
          (overview.questions[a.questionKey]?.latestUpdatedAt ?? 0),
      )[0];
    if (drafting) {
      return {
        eyebrow: "继续未完草稿",
        title: `${drafting.year} ${shenlunPaperProvinceDisplay(drafting.province, drafting.paperId)} · ${drafting.title}`,
        detail: "你上次在本题留有草稿，接着写完并进入对照复盘。",
        href: questionHref(drafting.paperId, drafting.questionKey, {
          returnTo: "/shenlun",
        }),
        cta: "继续作答",
      };
    }

    const needsRev = questions
      .filter(
        (q) => overview.questions[q.questionKey]?.stage === "needs-revision",
      )
      .sort(
        (a, b) =>
          (overview.questions[b.questionKey]?.weakItemCount ?? 0) -
          (overview.questions[a.questionKey]?.weakItemCount ?? 0),
      )[0];
    if (needsRev) {
      const weak = overview.questions[needsRev.questionKey]?.weakItemCount ?? 0;
      return {
        eyebrow: "今日优先 · 红笔二稿精修",
        title: `${needsRev.year} ${shenlunPaperProvinceDisplay(needsRev.province, needsRev.paperId)} · ${needsRev.title}`,
        detail: `上一稿尚有 ${weak} 条未达标要点；写 10 道新题不如改透 1 道旧题，进二稿精修并看逐字 Diff。`,
        href: questionHref(needsRev.paperId, needsRev.questionKey, {
          stage: "revise",
          returnTo: "/shenlun",
        }),
        cta: "进入二稿精修",
      };
    }

    const reviewing = questions
      .filter((q) => overview.questions[q.questionKey]?.stage === "reviewing")
      .sort(
        (a, b) =>
          (overview.questions[b.questionKey]?.latestSubmittedAt ?? 0) -
          (overview.questions[a.questionKey]?.latestSubmittedAt ?? 0),
      )[0];
    if (reviewing) {
      return {
        eyebrow: "待完成自评",
        title: `${reviewing.year} ${shenlunPaperProvinceDisplay(reviewing.province, reviewing.paperId)} · ${reviewing.title}`,
        detail: "已交卷但尚未完成逐点自评与错因归档，趁记忆清晰完成复盘。",
        href: questionHref(reviewing.paperId, reviewing.questionKey, {
          stage: "review",
          returnTo: "/shenlun",
        }),
        cta: "去对照复盘",
      };
    }

    const fresh = [...questions]
      .filter((q) => !overview.questions[q.questionKey])
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal)[0];
    if (fresh) {
      return {
        eyebrow: "今日推荐精练",
        title: `${fresh.year} ${shenlunPaperProvinceDisplay(fresh.province, fresh.paperId)} · ${fresh.title}`,
        detail: "在双栏工坊先划词标要素、限时限格完成一稿，再多版对照诊断。",
        href: questionHref(fresh.paperId, fresh.questionKey, {
          returnTo: "/shenlun",
        }),
        cta: "开始精练",
      };
    }

    const fallback = questions[0];
    return {
      eyebrow: "全库已覆盖",
      title: fallback ? `${fallback.year} ${fallback.title}` : "查看整卷模考",
      detail: "当前筛选下真题已全部练过，建议挑一套整卷做 150 分钟考场限时模考。",
      href: "/shenlun/practice?view=papers",
      cta: "去整卷模考",
    };
  }, [overview.questions, questions]);

  const answeredCount = questions.filter(
    (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
  ).length;
  const revisedCount = questions.filter(
    (q) => (overview.questions[q.questionKey]?.revisionCount ?? 0) > 0,
  ).length;
  const pendingReviewCount = questions.filter(
    (q) => overview.questions[q.questionKey]?.stage === "reviewing",
  ).length;
  const weakQuestionCount = questions.filter(
    (q) => overview.questions[q.questionKey]?.stage === "needs-revision",
  ).length;

  const activeQuestionKeySet = useMemo(
    () => new Set(questions.map((q) => q.questionKey)),
    [questions],
  );

  const topCauses = useMemo(() => {
    const counts: Partial<Record<(typeof SHENLUN_UNIFIED_ERROR_CAUSES)[number], number>> =
      {};
    if (province === "all") {
      for (const cause of SHENLUN_UNIFIED_ERROR_CAUSES) {
        counts[cause] = overview.errorCauseCounts[cause] ?? 0;
      }
    } else {
      for (const [qk, perQ] of Object.entries(
        overview.errorCauseCountsByQuestion,
      )) {
        if (!activeQuestionKeySet.has(qk)) continue;
        for (const cause of SHENLUN_UNIFIED_ERROR_CAUSES) {
          counts[cause] = (counts[cause] ?? 0) + (perQ[cause] ?? 0);
        }
      }
    }
    return SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => ({
      cause,
      count: counts[cause] ?? 0,
    }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [
    activeQuestionKeySet,
    overview.errorCauseCounts,
    overview.errorCauseCountsByQuestion,
    province,
  ]);

  const starredCountForProvince = useMemo(() => {
    if (province === "all") return overview.starredAnnotationsCount;
    let total = 0;
    for (const [qk, count] of Object.entries(
      overview.starredAnnotationsByQuestion,
    )) {
      if (activeQuestionKeySet.has(qk)) {
        total += count;
      }
    }
    return total;
  }, [
    activeQuestionKeySet,
    overview.starredAnnotationsByQuestion,
    overview.starredAnnotationsCount,
    province,
  ]);

  const provinceGuide = useMemo(() => {
    if (province === "all") return null;
    if (province.startsWith("guangdong")) {
      return getShenlunProvinceGuide("guangdong");
    }
    if (province === "jiangsu-a" || province === "zhejiang-a") {
      return getShenlunProvinceGuide(province);
    }
    return null;
  }, [province]);

  const completedPaperIds = useMemo(
    () =>
      new Set(
        overview.sessions
          .filter((s) => s.completedAt !== null)
          .map((s) => s.paperId),
      ),
    [overview.sessions],
  );
  const activePaperIds = useMemo(
    () =>
      new Set(
        overview.sessions
          .filter((s) => s.completedAt === null && s.abandonedAt === null)
          .map((s) => s.paperId),
      ),
    [overview.sessions],
  );

  return (
    <ShenlunPage
      active="home"
      eyebrow="学习 / 申论"
      title="申论工坊"
      description="读材料划要素 → 限时限格成文 → 多版对照诊断 → 红笔二稿精修。"
      actions={
        <ShenlunProvinceFilter
          value={province}
          onChange={handleProvinceChange}
          counts={provinceCounts}
          showGuokaoHint={isGuokaoBlueprint}
        />
      }
    >
      {/* 1. 今日练笔处方 */}
      <NextActionCard
        index="01"
        eyebrow={prescription.eyebrow}
        title={prescription.title}
        detail={prescription.detail}
        href={prescription.href}
        cta={prescription.cta}
        secondary={
          <>
            <ButtonLink
              href="/shenlun/xiaoti"
              prefetch={false}
              variant="secondary"
              size="sm"
            >
              小题四步精拆
            </ButtonLink>
            <ButtonLink
              href="/shenlun/essay"
              prefetch={false}
              variant="secondary"
              size="sm"
            >
              大作文模板兜底
            </ButtonLink>
            <ButtonLink
              href="/shenlun/practice?view=papers"
              prefetch={false}
              variant="ghost"
              size="sm"
            >
              150 分钟整卷模考
            </ButtonLink>
          </>
        }
      />

      {/* 2. 四格核心进度带 */}
      <StatRibbon label="申论真实进度" columns={4}>
        <Stat
          className="h-full"
          label="真题已写"
          value={`${answeredCount}`}
          unit={`/ ${questions.length} 题`}
          note="含键盘与纸笔作答"
        />
        <Stat
          className="h-full"
          label="二稿精修"
          value={`${revisedCount}`}
          unit="题"
          note="完成二稿删改或闭卷重写"
        />
        <Stat
          className="h-full"
          label="待复盘 · 补漏"
          value={`${pendingReviewCount + weakQuestionCount}`}
          unit="题"
          note={
            <span>
              待自批 {pendingReviewCount} · 待二稿 {weakQuestionCount}
              {topCauses.length > 0
                ? ` · ${topCauses
                    .map((c) => SHENLUN_ERROR_CAUSE_META[c.cause].shortLabel)
                    .join(" / ")}`
                : ""}
              {" · "}
              <Link href="/shenlun/review" prefetch={false} className="underline hover:text-ink">
                去复盘
              </Link>
            </span>
          }
        />
        <Stat
          className="h-full"
          label="方法手册"
          value={`${methodReadCount}`}
          unit={`/ ${methodTotalCount} 节`}
          note={`材料积累星标 ${starredCountForProvince} 条`}
        />
      </StatRibbon>

      {provinceGuide ? (
        <details className="riso-card-sm border-line bg-surface p-4 text-xs">
          <summary className="cursor-pointer select-none font-semibold text-ink">
            {provinceGuide.label}申论考情指导卡（{provinceGuide.papers} 卷 ·{" "}
            {provinceGuide.questions} 题 · 满分 {provinceGuide.totalScore} 分）
          </summary>
          <div className="mt-3 space-y-2.5 border-t border-line pt-3 text-muted">
            <div className="flex flex-wrap gap-2 text-2xs">
              <span className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink">
                分值结构：{provinceGuide.scoreSplit.join(" / ")} 分
              </span>
              <span className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink">
                大作文：第 {provinceGuide.essay.ordinal} 题（
                {provinceGuide.essay.score} 分 ·{" "}
                {provinceGuide.essay.wordLimitLabel}）
              </span>
              <span className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink">
                材料范围：{provinceGuide.materialRange.min}–
                {provinceGuide.materialRange.max} 份
              </span>
            </div>
            <p className="leading-5">{provinceGuide.missingYearNote}</p>
            <ul className="list-disc space-y-1 pl-4 leading-5">
              {provinceGuide.comparison.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="font-medium text-ink">备考路径参考：</span>
              {provinceGuide.reviewSteps.map((stepLabel) => (
                <span
                  key={stepLabel}
                  className="rounded-control border border-accent/35 bg-accent/10 px-2 py-0.5 text-accent"
                >
                  {stepLabel}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-subtle">{provinceGuide.dataNote}</p>
          </div>
        </details>
      ) : null}

      {/* 3. 五题型能力矩阵 */}
      <Panel
        eyebrow="题型矩阵"
        title="按题型精练"
        description="覆盖江苏 A / 浙江 A / 广东全量真题（含广东问题＋对策与浙江新闻短评）。"
        bodyClassName="p-0"
      >
        <div className="grid gap-[2px] bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {QUESTION_TYPES.map((type, idx) => {
            const list = questions.filter((q) => q.questionType === type);
            const done = list.filter(
              (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
            ).length;
            const revised = list.filter(
              (q) => (overview.questions[q.questionKey]?.revisionCount ?? 0) > 0,
            ).length;
            const shortReviewCount =
              type === "公文写作"
                ? list.filter((q) => isShenlunShortReviewTitle(q.title)).length
                : 0;
            const pct =
              list.length > 0 ? Math.round((done / list.length) * 100) : 0;
            return (
              <Link
                key={type}
                href={`/shenlun/practice?view=questions&type=${encodeURIComponent(type)}`}
                prefetch={false}
                className="group flex flex-col gap-2.5 bg-surface p-5 transition-[background-color,color] duration-[160ms] hover:bg-surface-2 motion-reduce:transition-none"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="catalog-no">
                    题型 0{idx + 1}
                  </span>
                  <span className="font-mono text-2xs font-medium num text-muted">
                    {list.length} 题
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-ink transition-colors duration-[160ms] group-hover:text-accent">
                    {type === "综合写作" ? "大作文（综合写作）" : type}
                  </h3>
                  <ArrowRight className="size-3.5 text-subtle transition-[transform,color] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-accent motion-reduce:transition-none" />
                </div>
                <Progress value={pct} label={`${type} 完成进度`} />
                <p className="font-mono text-2xs num text-muted">
                  已写 {done}/{list.length} · 精修 {revised}
                  {shortReviewCount > 0 ? ` · 含短评 ${shortReviewCount}` : ""}
                </p>
              </Link>
            );
          })}
        </div>
      </Panel>

      {/* 4. 完整真卷速览条（首页最多展示 4 张，进行中模考优先） */}
      <Panel
        eyebrow="整卷模考"
        title={`完整真题卷速览（${completePapers.length} 套）`}
        description="支持 150 分钟考场限时锁定，全卷答完统一交卷解锁复盘。"
        actions={
          <ButtonLink
            href="/shenlun/practice?view=papers"
            prefetch={false}
            variant="secondary"
            size="sm"
          >
            查看全部 {completePapers.length} 套真卷
            <ArrowRight className="size-3" />
          </ButtonLink>
        }
      >
        {sessionError ? (
          <p className="mb-3 rounded-card border-2 border-line-strong bg-riso-coral/22 px-3 py-2 text-xs font-medium text-ink">
            {sessionError}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...completePapers]
            .sort((a, b) => {
              const aActive = activePaperIds.has(a.paperId) ? 1 : 0;
              const bActive = activePaperIds.has(b.paperId) ? 1 : 0;
              if (aActive !== bActive) return bActive - aActive;
              return b.year - a.year;
            })
            .slice(0, 4)
            .map((paper) => {
              const pQs = manifest.questions
                .filter((q) => q.paperId === paper.paperId)
                .sort((a, b) => a.ordinal - b.ordinal);
              const firstQ = pQs[0];
              const nextUnansweredQ =
                pQs.find(
                  (q) =>
                    (overview.questions[q.questionKey]?.submittedCount ?? 0) ===
                    0,
                ) ?? firstQ;
              const firstHref = firstQ
                ? questionHref(paper.paperId, firstQ.questionKey, {
                    returnTo: "/shenlun",
                  })
                : "/shenlun/practice?view=papers";
              const resumeExamHref = nextUnansweredQ
                ? questionHref(paper.paperId, nextUnansweredQ.questionKey, {
                    mode: "exam",
                    returnTo: "/shenlun",
                  })
                : "/shenlun/practice?view=papers";
              const isDone = completedPaperIds.has(paper.paperId);
              const isActive = activePaperIds.has(paper.paperId);
              const answered = pQs.filter(
                (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
              ).length;
              const starting = startingPaperId === paper.paperId;
              return (
                <div
                  key={paper.paperId}
                  className="riso-card-sm paper-card-interactive flex flex-col justify-between gap-3 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-2xs">
                      <span className="font-mono font-medium text-subtle">
                        {paper.year} ·{" "}
                        {shenlunPaperProvinceDisplay(paper.province, paper.paperId)}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border-[1.5px] border-line-strong px-2 py-0.5 text-2xs font-semibold",
                          isActive
                            ? "bg-riso-butter text-riso-ink"
                            : isDone
                              ? "bg-riso-mint text-riso-ink"
                              : "bg-surface-2 text-ink",
                        )}
                      >
                        {isActive ? "模考进行中" : isDone ? "已模考" : "未模考"}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-ink">
                      已写 <span className="font-mono num">{answered}/{pQs.length}</span> 题
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Link
                      href={firstHref}
                      prefetch={false}
                      className="riso-pill tap-control inline-flex flex-1 items-center justify-center bg-surface px-2 py-1.5 text-2xs font-semibold text-ink hover:bg-surface-2"
                    >
                      自由单题练
                    </Link>
                    {isActive ? (
                      <Link
                        href={resumeExamHref}
                        prefetch={false}
                        className="riso-pill tap-control inline-flex flex-1 items-center justify-center gap-1 bg-riso-butter px-2 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                      >
                        <Timer className="size-3" aria-hidden />
                        继续模考
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={starting || !firstQ}
                        onClick={() =>
                          void handleStartExam(
                            paper.paperId,
                            paper.province,
                            resumeExamHref,
                          )
                        }
                        className="riso-pill tap-control inline-flex flex-1 items-center justify-center gap-1 bg-riso-butter px-2 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50"
                      >
                        <Timer className="size-3" aria-hidden />
                        {starting ? "启动中…" : "150分钟模考"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </Panel>
    </ShenlunPage>
  );
}
