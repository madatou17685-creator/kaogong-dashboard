"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  Play,
  RotateCcw,
  Star,
  Target,
} from "lucide-react";
import { formatPeanutDelta, padSetNo } from "@kg/qbank/client";
import type { QbankSubject } from "@kg/qbank/types";
import type { QbankHomeData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

function formatMinutes(sec: number | null): string {
  if (sec === null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function QbankHome({
  data,
  initialBankKey,
}: {
  data: QbankHomeData;
  initialBankKey?: string;
}) {
  const [selectedSubject, setSelectedSubject] = useState<QbankSubject | "all">(
    "all",
  );
  const resolvedInitialBankKey =
    initialBankKey &&
    data.banks.some(
      (b) =>
        b.definition.status === "active" &&
        b.definition.bankKey === initialBankKey,
    )
      ? initialBankKey
      : null;
  const [selectedBankKey, setSelectedBankKey] = useState<string | null>(
    resolvedInitialBankKey,
  );

  const visibleBanks =
    selectedSubject === "all"
      ? data.banks
      : data.banks.filter((b) => b.definition.subject === selectedSubject);

  const activeBanks = visibleBanks.filter(
    (b) => b.definition.status === "active",
  );

  const primaryBank =
    activeBanks.find((b) => b.definition.bankKey === selectedBankKey) ??
    activeBanks[0] ??
    null;

  const isStandalone =
    primaryBank?.definition.structure?.kind === "standalone-sets";
  const hasBenchmark =
    primaryBank?.definition.structure?.hasBenchmark !== false;
  const hasRefAcc =
    primaryBank?.definition.structure?.hasReferenceAccuracy !== false;
  const pitfallLabel = hasRefAcc ? "低正确率坑题" : "难题与重点题";
  const practiceLabel = isStandalone ? "逐题精练" : "单篇精练（一拖五）";
  const practiceLockedLabel = isStandalone
    ? "模考中已锁定逐题精练"
    : "模考中已锁定单篇精练";

  const placeholderSubjects = data.subjects.filter((s) =>
    selectedSubject === "all"
      ? !data.banks.some((b) => b.definition.subject === s.subject)
      : s.subject === selectedSubject &&
        !data.banks.some((b) => b.definition.subject === s.subject),
  );

  const firstAttemptPct =
    primaryBank && primaryBank.stats.firstAttemptSamples > 0
      ? Math.round(
          (primaryBank.stats.firstAttemptCorrect /
            primaryBank.stats.firstAttemptSamples) *
            100,
        )
      : null;

  // 计算已完成模考相对花生平均对题数的平均差值（仅 hasBenchmark === true 题库）
  let peanutDeltaSummary: {
    label: string;
    tone: "positive" | "negative" | "neutral";
  } | null = null;
  let bestMockScore: number | null = null;
  let latestMockScore: number | null = null;
  let latestMockAt = -1;
  if (primaryBank && primaryBank.manifest) {
    const readySets = primaryBank.manifest.sets.filter(
      (s) => s.status === "ready",
    );
    for (const s of readySets) {
      const st = primaryBank.stats.bySet[s.setNo];
      if (!st) continue;
      if (
        st.bestMockCorrect !== null &&
        (bestMockScore === null || st.bestMockCorrect > bestMockScore)
      ) {
        bestMockScore = st.bestMockCorrect;
      }
      if (
        st.latestMockCorrect !== null &&
        st.latestMockAt !== null &&
        st.latestMockAt > latestMockAt
      ) {
        latestMockAt = st.latestMockAt;
        latestMockScore = st.latestMockCorrect;
      }
    }
    if (hasBenchmark) {
      const completedMockSets = readySets.filter((s) => {
        if (!s.benchmark) return false;
        const st = primaryBank.stats.bySet[s.setNo];
        return st && st.latestMockCorrect !== null;
      });
      if (completedMockSets.length > 0) {
        const avgScore =
          completedMockSets.reduce(
            (sum, s) =>
              sum + (primaryBank.stats.bySet[s.setNo]?.latestMockCorrect ?? 0),
            0,
          ) / completedMockSets.length;
        const avgBench =
          completedMockSets.reduce(
            (sum, s) => sum + (s.benchmark?.peanutAvgCorrect ?? 12.6),
            0,
          ) / completedMockSets.length;
        peanutDeltaSummary = formatPeanutDelta(avgScore, avgBench);
      }
    }
  }

  // 动态主 CTA：优先续做进行中模考 > 首个未完成套卷 > 全部完成后再刷第 01 套
  const primaryHeroCta = (() => {
    if (!primaryBank || !primaryBank.manifest) return null;
    const readySets = primaryBank.manifest.sets.filter(
      (s) => s.status === "ready",
    );
    const activeSet = readySets.find(
      (s) => primaryBank.stats.bySet[s.setNo]?.activeMockSession !== null &&
        primaryBank.stats.bySet[s.setNo]?.activeMockSession !== undefined,
    );
    if (activeSet) {
      return {
        href: `/qbank/${primaryBank.definition.bankKey}/set/${activeSet.setNo}?mode=mock`,
        label: `继续第 ${padSetNo(activeSet.setNo)} 套模考`,
      };
    }
    const nextUnfinished = readySets.find((s) => {
      const st = primaryBank.stats.bySet[s.setNo];
      return !st || st.answeredQuestions < s.questionCount;
    });
    if (nextUnfinished) {
      return {
        href: `/qbank/${primaryBank.definition.bankKey}/set/${nextUnfinished.setNo}?mode=mock`,
        label: `开始第 ${padSetNo(nextUnfinished.setNo)} 套模考`,
      };
    }
    return {
      href: `/qbank/${primaryBank.definition.bankKey}/set/1?mode=mock`,
      label: "再刷第 01 套模考",
    };
  })();

  return (
    <div className="space-y-6">
      {/* 标题与科目筛选 */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="eyebrow font-mono text-2xs uppercase tracking-[0.12em] text-subtle">
              Question Bank · 独立题库工坊
            </p>
            <h1 className="font-display text-[length:var(--text-display)] font-bold tracking-tight text-ink">
              题库刷题
            </h1>
            <p className="max-w-2xl text-sm text-muted">
              独立于行测教程课节的整套实战题库，支持限时模考断点续做、单篇/逐题精练与智能间隔错题复习（FSRS-6 算法按遗忘曲线与配速自动排期）。
            </p>
          </div>
          {primaryBank ? (
            <Link
              href={`/qbank/${primaryBank.definition.bankKey}/drill?mode=review`}
              className={cn(
                "riso-pill tap-control inline-flex min-h-10 items-center gap-2 px-4 py-2 text-xs font-bold transition-transform hover:-translate-y-0.5 motion-reduce:transform-none",
                primaryBank.stats.dueReviews > 0
                  ? "bg-riso-butter text-riso-ink"
                  : "bg-surface text-muted hover:text-ink",
              )}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              {primaryBank.stats.dueReviews > 0 ? "到期复习" : "暂无到期复习"}
              <span className="num rounded-full border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-2xs text-ink">
                {primaryBank.stats.dueReviews}
              </span>
            </Link>
          ) : null}
        </div>

        {/* 科目筛选胶囊（预留科目禁用防误点清空主视图） */}
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="题库科目筛选"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedSubject === "all"}
            onClick={() => setSelectedSubject("all")}
            className={cn(
              "tap-control inline-flex min-h-9 items-center rounded-full border-2 px-3.5 py-1 text-xs font-medium transition-colors",
              selectedSubject === "all"
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            全部科目
          </button>
          {data.subjects.map((sub) => {
            const hasActive = data.banks.some(
              (b) =>
                b.definition.subject === sub.subject &&
                b.definition.status === "active",
            );
            return (
              <button
                key={sub.subject}
                type="button"
                role="tab"
                disabled={!hasActive}
                aria-disabled={!hasActive ? "true" : undefined}
                aria-selected={selectedSubject === sub.subject}
                title={
                  hasActive
                    ? `筛选${sub.label}题库`
                    : `${sub.label}题库架构已预留，敬请期待`
                }
                onClick={() => {
                  if (hasActive) {
                    setSelectedSubject(sub.subject);
                    const first = data.banks.find(
                      (b) =>
                        b.definition.subject === sub.subject &&
                        b.definition.status === "active",
                    );
                    if (first) setSelectedBankKey(first.definition.bankKey);
                  }
                }}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-xs font-medium transition-colors",
                  !hasActive
                    ? "cursor-not-allowed border-dashed border-line bg-surface-2/50 text-subtle opacity-75"
                    : selectedSubject === sub.subject
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                      : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {sub.label}
                {!hasActive ? (
                  <span className="font-mono text-2xs text-subtle">预留</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* 多题库切换卡片区（全部科目下存在 ≥2 个激活题库时展示） */}
        {selectedSubject === "all" && activeBanks.length > 1 ? (
          <div
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            aria-label="切换已开放题库"
          >
            {activeBanks.map((bank) => {
              const selected =
                primaryBank?.definition.bankKey === bank.definition.bankKey;
              return (
                <button
                  key={bank.definition.bankKey}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedBankKey(bank.definition.bankKey)}
                  className={cn(
                    "tap-control flex flex-col items-start gap-1.5 p-4 text-left transition-colors",
                    selected ? "riso-card-active" : "riso-card hover:bg-surface-2/40",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="rounded-full border border-line-strong bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
                      {bank.definition.subjectLabel}
                    </span>
                    <span className="font-mono text-2xs num text-muted">
                      已开放 {bank.manifest?.readySetCount ?? 0}/
                      {bank.definition.totalPlannedSets} 套
                    </span>
                  </div>
                  <p className="font-display text-lg font-bold text-ink">
                    {bank.definition.title}
                  </p>
                  <p className="font-mono text-2xs num text-muted">
                    已作答 {bank.stats.totalAnswered}/
                    {bank.manifest?.readyQuestionCount ?? 0} 题
                    {bank.stats.dueReviews > 0
                      ? ` · 到期 ${bank.stats.dueReviews}`
                      : ""}
                  </p>
                </button>
              );
            })}
          </div>
        ) : null}
      </header>

      {/* 当前激活题库汇总卡 + 专项入口 */}
      {primaryBank && primaryBank.manifest ? (
        <>
          <section className="riso-card-active grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                  {primaryBank.definition.subjectLabel}
                </span>
                <span className="font-mono text-2xs num text-muted">
                  已开放 {primaryBank.manifest.readySetCount}/
                  {primaryBank.manifest.totalPlannedSets} 套（
                  {primaryBank.manifest.readyQuestionCount} 题）
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                {primaryBank.definition.title}
              </h2>
              <p className="text-xs leading-6 text-muted">
                {primaryBank.definition.subtitle}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                {primaryHeroCta ? (
                  <Link
                    href={primaryHeroCta.href}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
                  >
                    <Play className="size-3.5" aria-hidden />
                    {primaryHeroCta.label}
                  </Link>
                ) : null}
                <Link
                  href={`/qbank/${primaryBank.definition.bankKey}/drill?mode=pitfall`}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-bold text-ink hover:bg-surface-2"
                >
                  <Flame className="size-3.5 text-negative" aria-hidden />
                  {pitfallLabel}（
                  <span className="num">{primaryBank.pitfallTotal}</span>）
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
              <div className="riso-sheet p-3">
                <p className="text-2xs text-subtle">已作答 / 已开放</p>
                <p className="mt-1 font-mono text-xl font-bold num text-ink">
                  {primaryBank.stats.totalAnswered}
                  <span className="text-xs font-normal text-muted">
                    /{primaryBank.manifest.readyQuestionCount}
                  </span>
                </p>
              </div>
              <div className="riso-sheet p-3">
                <p className="text-2xs text-subtle">首答正确率</p>
                <p className="mt-1 font-mono text-xl font-bold num text-ink">
                  {firstAttemptPct !== null ? `${firstAttemptPct}%` : "—"}
                </p>
                <p className="mt-0.5 text-2xs text-muted num">
                  样本 {primaryBank.stats.firstAttemptSamples} 题
                </p>
              </div>
              <div className="riso-sheet p-3">
                <p className="text-2xs text-subtle">FSRS 到期 / 错题</p>
                <p className="mt-1 font-mono text-xl font-bold num text-ink">
                  {primaryBank.stats.dueReviews}
                  <span className="text-xs font-normal text-muted">
                    {" "}
                    / {primaryBank.stats.wrongCount}
                  </span>
                </p>
                {primaryBank.stats.leechCount > 0 ? (
                  <p className="mt-0.5 text-2xs font-medium text-negative num">
                    顽固错题 {primaryBank.stats.leechCount}
                  </p>
                ) : null}
              </div>
              <div className="riso-sheet p-3">
                <p className="text-2xs text-subtle">
                  {hasBenchmark ? "对比花生均分" : "模考战绩"}
                </p>
                {hasBenchmark ? (
                  peanutDeltaSummary ? (
                    <p
                      className={cn(
                        "mt-1 font-mono text-sm font-bold num",
                        peanutDeltaSummary.tone === "positive"
                          ? "text-positive"
                          : peanutDeltaSummary.tone === "negative"
                            ? "text-negative"
                            : "text-ink",
                      )}
                    >
                      {peanutDeltaSummary.label}
                    </p>
                  ) : (
                    <p className="mt-1 font-mono text-sm font-bold text-muted">
                      待完成模考
                    </p>
                  )
                ) : latestMockScore !== null ? (
                  <p className="mt-1 font-mono text-sm font-bold num text-ink">
                    最佳 {bestMockScore ?? latestMockScore} · 最近 {latestMockScore}
                  </p>
                ) : (
                  <p className="mt-1 font-mono text-sm font-bold text-muted">
                    待完成模考
                  </p>
                )}
                <p className="mt-0.5 text-2xs text-muted num">
                  模考已完成 {primaryBank.stats.completedMockSessions} 次
                </p>
              </div>
            </div>
          </section>

          {/* 专项入口：按【题型分类】 / 低正确率坑题 / 错题与收藏 */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="riso-card space-y-3 p-4 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Layers className="size-4 text-accent" aria-hidden />
                  按【题型分类】专项刷题
                </h3>
                <span className="font-mono text-2xs num text-subtle">
                  共 {primaryBank.categoryStats.length} 大类
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {primaryBank.categoryStats.map((cat) => {
                  const pct =
                    cat.firstAttemptSamples > 0
                      ? Math.round(
                          (cat.firstAttemptCorrect / cat.firstAttemptSamples) *
                            100,
                        )
                      : null;
                  return (
                    <Link
                      key={cat.category}
                      href={`/qbank/${primaryBank.definition.bankKey}/drill?mode=category&category=${encodeURIComponent(cat.category)}`}
                      className="riso-sheet tap-control inline-flex min-h-10 items-center gap-2 px-3 py-1.5 text-xs transition-colors hover:border-line-strong hover:bg-riso-butter/35"
                    >
                      <span className="font-semibold text-ink">
                        {cat.category}
                      </span>
                      <span className="font-mono text-2xs num text-muted">
                        {cat.answeredQuestions}/{cat.totalQuestions}
                      </span>
                      {pct !== null ? (
                        <span
                          className={cn(
                            "rounded-full border px-1.5 py-0.5 font-mono text-2xs font-medium num",
                            pct >= 70
                              ? "border-positive/40 bg-positive-soft text-positive"
                              : "border-warning/40 bg-warning-soft text-warning",
                          )}
                        >
                          {pct}%
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
              <Link
                href={`/qbank/${primaryBank.definition.bankKey}/drill?mode=pitfall`}
                className="riso-card flex flex-col justify-between gap-2 p-4 transition-transform hover:-translate-y-0.5 hover:shadow-card-hover motion-reduce:transform-none"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-8 items-center justify-center rounded-full border-2 border-line-strong bg-riso-coral text-riso-ink">
                    <AlertTriangle className="size-4" aria-hidden />
                  </span>
                  <span className="font-mono text-lg font-bold num text-ink">
                    {primaryBank.pitfallTotal}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-bold text-ink">{pitfallLabel}</p>
                  <p className="text-2xs text-muted">
                    {hasRefAcc ? (
                      <>
                        参考正确率 &lt; {primaryBank.manifest.pitfallThreshold}%（已练{" "}
                        <span className="num">{primaryBank.pitfallAnswered}</span>）
                      </>
                    ) : (
                      <>
                        难题清单 / 五星重点 / 复盘紫框题（已练{" "}
                        <span className="num">{primaryBank.pitfallAnswered}</span>）
                      </>
                    )}
                  </p>
                </div>
              </Link>

              <Link
                href={`/qbank/${primaryBank.definition.bankKey}/drill?mode=review&tab=wrong`}
                className="riso-card flex flex-col justify-between gap-2 p-4 transition-transform hover:-translate-y-0.5 hover:shadow-card-hover motion-reduce:transform-none"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-8 items-center justify-center rounded-full border-2 border-line-strong bg-riso-mint text-riso-ink">
                    <Target className="size-4" aria-hidden />
                  </span>
                  <span className="font-mono text-lg font-bold num text-ink">
                    {primaryBank.stats.wrongCount}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-bold text-ink">错题与收藏复习</p>
                  <p className="flex items-center gap-1.5 text-2xs text-muted">
                    <Star className="size-3 text-mark" aria-hidden />
                    收藏 <span className="num">{primaryBank.stats.favoritesCount}</span> · 到期{" "}
                    <span className="num">{primaryBank.stats.dueReviews}</span>
                  </p>
                </div>
              </Link>
            </div>
          </section>

          {/* 30 套状态网格 */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                <BookOpen className="size-4 text-accent" aria-hidden />
                {primaryBank.manifest.totalPlannedSets} 套练习题状态总览
              </h2>
              <span className="font-mono text-2xs num text-muted">
                已就绪 {primaryBank.manifest.readySetCount} 套 · 待提取{" "}
                {primaryBank.manifest.totalPlannedSets -
                  primaryBank.manifest.readySetCount}{" "}
                套
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {primaryBank.manifest.sets.map((s) => {
                const st = primaryBank.stats.bySet[s.setNo];
                const isReady = s.status === "ready";
                const answered = st?.answeredQuestions ?? 0;
                const firstPct =
                  st && st.firstAttemptSamples > 0
                    ? Math.round(
                        (st.firstAttemptCorrect / st.firstAttemptSamples) * 100,
                      )
                    : null;
                const latestDelta =
                  isReady && s.benchmark && st && st.latestMockCorrect !== null
                    ? formatPeanutDelta(
                        st.latestMockCorrect,
                        s.benchmark.peanutAvgCorrect,
                      )
                    : null;
                const activeMock = st?.activeMockSession ?? null;

                if (!isReady) {
                  return (
                    <div
                      key={s.setNo}
                      className="riso-sheet flex flex-col justify-between gap-2 bg-surface-2/40 p-3.5 opacity-75"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold num text-muted">
                          第 {padSetNo(s.setNo)} 套
                        </span>
                        <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-2xs text-subtle">
                          待提取
                        </span>
                      </div>
                      <p className="font-mono text-2xs num text-subtle">
                        {s.sourcePages.questionPdf
                          ? `讲义页 p.${s.sourcePages.questionPdf[0]}–${s.sourcePages.questionPdf[1]}`
                          : `解析页 p.${s.sourcePages.answerPdf[0]}–${s.sourcePages.answerPdf[1]}`}{" "}
                        · {s.questionCount} 题
                      </p>
                    </div>
                  );
                }

                return (
                  <article
                    key={s.setNo}
                    className={cn(
                      "flex flex-col justify-between gap-3 p-3.5",
                      activeMock
                        ? "riso-card-active"
                        : answered >= s.questionCount
                          ? "riso-card border-positive/60"
                          : "riso-card",
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-sm font-bold num text-ink">
                          {s.title}
                        </span>
                        {activeMock ? (
                          <span className="shrink-0 whitespace-nowrap rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
                            模考进行中
                          </span>
                        ) : answered >= s.questionCount ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-positive/40 bg-positive-soft px-2 py-0.5 text-2xs font-medium text-positive">
                            <CheckCircle2 className="size-3" aria-hidden />
                            已完成
                          </span>
                        ) : (
                          <span className="shrink-0 whitespace-nowrap rounded-full border border-line-strong bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
                            可刷题
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 text-2xs text-muted">
                        <div className="flex items-center justify-between">
                          <span>已做进度</span>
                          <span className="font-mono font-semibold num text-ink">
                            {answered}/{s.questionCount}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>首答正确率</span>
                          <span className="font-mono font-semibold num text-ink">
                            {firstPct !== null ? `${firstPct}%` : "未作答"}
                          </span>
                        </div>
                        {hasBenchmark ? (
                          <div className="flex items-center justify-between">
                            <span>花生均分</span>
                            <span className="font-mono num text-ink">
                              {s.benchmark?.peanutAvgCorrect ?? "—"}/{s.questionCount}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span>难题 / 重点题</span>
                            <span className="font-mono num text-ink">
                              {s.pitfallCount} 道
                            </span>
                          </div>
                        )}
                        {st && st.completedMockCount > 0 ? (
                          <div className="flex items-center justify-between">
                            <span>模考最佳/最近</span>
                            <span className="font-mono font-semibold num text-ink">
                              {st.bestMockCorrect}/{s.questionCount} ·{" "}
                              {st.latestMockCorrect} (
                              {formatMinutes(st.latestMockElapsedSec)})
                            </span>
                          </div>
                        ) : null}
                      </div>

                      {latestDelta ? (
                        <p
                          className={cn(
                            "rounded-control border px-2 py-1 text-center font-mono text-2xs font-semibold num",
                            latestDelta.tone === "positive"
                              ? "border-positive/40 bg-positive-soft text-positive"
                              : latestDelta.tone === "negative"
                                ? "border-negative/40 bg-negative-soft text-negative"
                                : "border-line bg-surface-2 text-ink",
                          )}
                        >
                          {latestDelta.label}
                        </p>
                      ) : activeMock ? (
                        <p className="flex items-center justify-center gap-1 rounded-control border border-line-strong bg-surface px-2 py-1 font-mono text-2xs num text-ink">
                          <Clock className="size-3" aria-hidden />
                          已答 {activeMock.answeredCount}/{s.questionCount} ·{" "}
                          {formatMinutes(activeMock.elapsedSec)}
                        </p>
                      ) : (
                        <p className="rounded-control border border-line bg-surface-2 px-2 py-1 text-center text-2xs text-subtle num">
                          {hasRefAcc ? "坑题" : "重点"} {s.pitfallCount} 道 · 限时{" "}
                          {s.recommendedMinutes} 分钟
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Link
                        href={`/qbank/${primaryBank.definition.bankKey}/set/${s.setNo}?mode=mock`}
                        className="riso-pill tap-control inline-flex min-h-9 w-full items-center justify-center gap-1 bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink hover:bg-accent-strong"
                      >
                        {activeMock
                          ? "继续模考"
                          : st && st.completedMockCount > 0
                            ? "再刷模考"
                            : "整套模考"}
                        <ArrowRight className="size-3" aria-hidden />
                      </Link>
                      {!activeMock && st && st.completedMockCount > 0 ? (
                        <Link
                          href={`/qbank/${primaryBank.definition.bankKey}/set/${s.setNo}?mode=mock&view=report`}
                          className="tap-control inline-flex min-h-9 w-full items-center justify-center rounded-full border border-line-strong bg-riso-butter/60 px-3 py-1.5 text-xs font-semibold text-riso-ink hover:bg-riso-butter"
                        >
                          查看战报（{st.completedMockCount}）
                        </Link>
                      ) : null}
                      {activeMock ? (
                        <span
                          aria-disabled="true"
                          title={`当前套卷整套模考进行中，请先交卷或放弃模考后再进入${practiceLabel}`}
                          className="inline-flex min-h-9 w-full cursor-not-allowed items-center justify-center rounded-full border border-dashed border-line bg-surface-2/60 px-3 py-1.5 text-2xs font-medium text-subtle"
                        >
                          {practiceLockedLabel}
                        </span>
                      ) : (
                        <Link
                          href={`/qbank/${primaryBank.definition.bankKey}/set/${s.setNo}?mode=material`}
                          className="tap-control inline-flex min-h-9 w-full items-center justify-center rounded-full border border-line-sheet bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
                        >
                          {practiceLabel}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      ) : null}

      {/* 预留科目扩展占位卡 */}
      {placeholderSubjects.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-muted">
            后续扩展科目（架构已预留）
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {placeholderSubjects.map((sub) => (
              <div
                key={sub.subject}
                className="riso-sheet space-y-1 bg-surface-2/40 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">{sub.label}</span>
                  <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-2xs text-subtle">
                    待接入
                  </span>
                </div>
                <p className="text-xs text-muted">{sub.description}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
