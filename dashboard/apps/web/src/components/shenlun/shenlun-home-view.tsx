"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Timer } from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunOverviewSnapshot } from "@kg/db";
import {
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  isShenlunShortReviewTitle,
  type ShenlunProvinceFilter,
} from "@/lib/shenlun2-types";
import { Panel } from "@/components/panel";
import { NextActionCard } from "@/components/ui/next-action-card";
import { Progress } from "@/components/ui/progress";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { ButtonLink } from "@/components/ui/button";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { ShenlunLegacyMigrator } from "@/components/shenlun/shenlun-legacy-migrator";
import { cn } from "@/lib/cn";

const PROVINCE_OPTIONS: ReadonlyArray<{
  value: ShenlunProvinceFilter;
  label: string;
}> = [
  { value: "all", label: "全部（43 题）" },
  { value: "jiangsu-a", label: "江苏 A（28 题）" },
  { value: "zhejiang-a", label: "浙江 A（15 题）" },
];

const QUESTION_TYPES = ["归纳概括", "综合分析", "公文写作", "综合写作"] as const;

function questionHref(paperId: string, questionKey: string, stage?: string): string {
  const qid = questionKey.split("/")[1] ?? "q1";
  return `/shenlun/q/${paperId}/${qid}${stage ? `?stage=${stage}` : ""}`;
}

export function ShenlunHomeView({
  manifest,
  overview,
  methodReadCount,
  methodTotalCount,
  defaultProvince = "all",
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  methodReadCount: number;
  methodTotalCount: number;
  defaultProvince?: ShenlunProvinceFilter;
}) {
  const router = useRouter();
  const initialPref = overview.prefs.province;
  const [province, setProvince] = useState<ShenlunProvinceFilter>(
    initialPref === "jiangsu-a" || initialPref === "zhejiang-a"
      ? initialPref
      : defaultProvince,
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

  const handleProvinceChange = (next: ShenlunProvinceFilter) => {
    setProvince(next);
    void fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setPref", key: "province", value: next }),
    }).catch(() => {});
  };

  const questions = useMemo(
    () =>
      province === "all"
        ? manifest.questions
        : manifest.questions.filter((q) => q.province === province),
    [manifest.questions, province],
  );

  const completePapers = useMemo(
    () =>
      manifest.papers
        .filter((p) => p.complete && (province === "all" || p.province === province))
        .sort((a, b) => b.year - a.year),
    [manifest.papers, province],
  );

  // 今日处方：1. 未完草稿 → 2. 待二稿精修的弱题 → 3. 待自评的题 → 4. 最新年份未练真题
  const prescription = useMemo(() => {
    const drafting = questions.find(
      (q) => overview.questions[q.questionKey]?.stage === "drafting",
    );
    if (drafting) {
      return {
        eyebrow: "继续未完草稿",
        title: `${drafting.year} ${drafting.province === "zhejiang-a" ? "浙江 A" : "江苏 A"} · ${drafting.title}`,
        detail: "你上次在本题留有草稿，接着写完并进入对照复盘。",
        href: questionHref(drafting.paperId, drafting.questionKey),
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
        title: `${needsRev.year} ${needsRev.province === "zhejiang-a" ? "浙江 A" : "江苏 A"} · ${needsRev.title}`,
        detail: `上一稿尚有 ${weak} 条未达标要点；写 10 道新题不如改透 1 道旧题，进二稿精修并看逐字 Diff。`,
        href: questionHref(needsRev.paperId, needsRev.questionKey, "revise"),
        cta: "进入二稿精修",
      };
    }

    const reviewing = questions.find(
      (q) => overview.questions[q.questionKey]?.stage === "reviewing",
    );
    if (reviewing) {
      return {
        eyebrow: "待完成自评",
        title: `${reviewing.year} ${reviewing.province === "zhejiang-a" ? "浙江 A" : "江苏 A"} · ${reviewing.title}`,
        detail: "已交卷但尚未完成逐点自评与错因归档，趁记忆清晰完成复盘。",
        href: questionHref(reviewing.paperId, reviewing.questionKey, "review"),
        cta: "去对照复盘",
      };
    }

    const fresh = [...questions]
      .filter((q) => !overview.questions[q.questionKey])
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal)[0];
    if (fresh) {
      return {
        eyebrow: "今日推荐精练",
        title: `${fresh.year} ${fresh.province === "zhejiang-a" ? "浙江 A" : "江苏 A"} · ${fresh.title}`,
        detail: "在双栏精练台先划词标要素、限时限格完成一稿，再多版对照诊断。",
        href: questionHref(fresh.paperId, fresh.questionKey),
        cta: "开始精练",
      };
    }

    const fallback = questions[0]!;
    return {
      eyebrow: "全库已覆盖",
      title: `${fallback.year} ${fallback.title}`,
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
  const weakQuestionCount = questions.filter(
    (q) => overview.questions[q.questionKey]?.stage === "needs-revision",
  ).length;

  const topCauses = useMemo(() => {
    return SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => ({
      cause,
      count: overview.errorCauseCounts[cause] ?? 0,
    }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [overview.errorCauseCounts]);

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
      title="申论精练台"
      description="读材料划要素 → 限时限格成文 → 多版对照诊断 → 红笔二稿精修。"
      actions={
        <div
          role="group"
          aria-label="省份范围"
          className="inline-flex rounded-control border border-line bg-surface-2/75 p-1 text-2xs"
        >
          {PROVINCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleProvinceChange(opt.value)}
              className={cn(
                "rounded-[6px] px-2.5 py-1 font-medium transition-[color,background-color,border-color,box-shadow] duration-[150ms]",
                province === opt.value
                  ? "border border-line bg-surface text-ink shadow-control"
                  : "border border-transparent text-muted hover:text-ink",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      }
    >
      <ShenlunLegacyMigrator migratedKeys={overview.migratedKeys} />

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
          label="待补漏题"
          value={`${weakQuestionCount}`}
          unit="题"
          note={
            topCauses.length > 0
              ? `高频错因：${topCauses
                  .map((c) => SHENLUN_ERROR_CAUSE_META[c.cause].shortLabel)
                  .join(" · ")}`
              : "暂无未解决错因"
          }
        />
        <Stat
          className="h-full"
          label="方法手册"
          value={`${methodReadCount}`}
          unit={`/ ${methodTotalCount} 节`}
          note={`材料积累星标 ${overview.starredAnnotationsCount} 条`}
        />
      </StatRibbon>

      {/* 3. 四题型能力矩阵 */}
      <Panel
        eyebrow="题型矩阵"
        title="按题型精练"
        description="覆盖江苏 A / 浙江 A 全量真题；浙江公文含 4 道新闻短评与微评论。"
        bodyClassName="p-0"
      >
        <div className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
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
                href={
                  type === "综合写作"
                    ? "/shenlun/essay"
                    : `/shenlun/xiaoti?type=${encodeURIComponent(type)}`
                }
                prefetch={false}
                className="group flex flex-col gap-2 bg-surface p-5 transition-[background-color,color] duration-[160ms] hover:bg-surface-2/50"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="catalog-no">
                    题型 0{idx + 1}
                  </span>
                  <span className="text-2xs num text-muted">
                    {list.length} 题
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink transition-colors duration-[160ms] group-hover:text-accent">
                    {type === "综合写作" ? "大作文（综合写作）" : type}
                  </h3>
                  <ArrowRight className="size-3.5 text-subtle transition-[transform,color] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-accent motion-reduce:transition-none" />
                </div>
                <Progress value={pct} label={`${type} 完成进度`} />
                <p className="text-2xs num text-muted">
                  已写 {done}/{list.length} · 精修 {revised}
                  {shortReviewCount > 0 ? ` · 含短评 ${shortReviewCount}` : ""}
                </p>
              </Link>
            );
          })}
        </div>
      </Panel>

      {/* 4. 完整真卷速览条 */}
      <Panel
        eyebrow="整卷模考"
        title={`${completePapers.length} 套完整真题卷`}
        description="支持 150 分钟考场限时锁定，全卷答完统一交卷解锁复盘。"
        actions={
          <ButtonLink
            href="/shenlun/practice?view=papers"
            prefetch={false}
            variant="ghost"
            size="sm"
          >
            查看全部套卷
            <ArrowRight className="size-3" />
          </ButtonLink>
        }
      >
        {sessionError ? (
          <p className="mb-3 rounded-control border border-negative/40 bg-negative-soft px-3 py-2 text-xs text-negative">
            {sessionError}
          </p>
        ) : null}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {completePapers.map((paper) => {
            const pQs = manifest.questions
              .filter((q) => q.paperId === paper.paperId)
              .sort((a, b) => a.ordinal - b.ordinal);
            const firstQ = pQs[0];
            const firstHref = firstQ
              ? questionHref(paper.paperId, firstQ.questionKey)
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
                className="paper-card-interactive flex flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4 hover:border-line-strong"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-2xs">
                    <span className="font-mono text-subtle">
                      {paper.year} ·{" "}
                      {paper.province === "zhejiang-a" ? "浙江 A" : "江苏 A"}
                    </span>
                    <span
                      className={cn(
                        "rounded-[4px] border px-1.5 py-0.5 text-2xs font-medium",
                        isActive
                          ? "border-mark/25 bg-mark-soft text-mark-strong dark:text-mark"
                          : isDone
                            ? "border-positive/25 bg-positive-soft text-positive"
                            : "border-line bg-surface-2/80 text-subtle",
                      )}
                    >
                      {isActive ? "模考进行中" : isDone ? "已模考" : "未模考"}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-ink">
                    已写 <span className="num">{answered}/{pQs.length}</span> 题
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Link
                    href={firstHref}
                    prefetch={false}
                    className="inline-flex flex-1 items-center justify-center rounded-control border border-line bg-surface px-2 py-1.5 text-2xs font-medium text-ink shadow-control transition-[color,background-color,border-color,transform] duration-[150ms] hover:border-line-strong hover:bg-surface-2 active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none"
                  >
                    自由单题练
                  </Link>
                  <button
                    type="button"
                    disabled={starting || !firstQ}
                    onClick={() =>
                      void handleStartExam(
                        paper.paperId,
                        paper.province,
                        firstHref,
                      )
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-control bg-accent px-2 py-1.5 text-2xs font-medium text-accent-ink shadow-control transition-[background-color,transform] duration-[150ms] hover:bg-accent-strong active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none motion-reduce:transform-none"
                  >
                    <Timer className="size-3" aria-hidden />
                    {isActive
                      ? "继续模考"
                      : starting
                        ? "启动中…"
                        : "150分钟模考"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </ShenlunPage>
  );
}
