"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock3, Layers, Play } from "lucide-react";
import {
  resolveShenlunPaperProvenance,
  type ShenlunBankManifest,
  type ShenlunBankProvince,
} from "@kg/tutorial/shenlun-bank-meta";
import {
  GUOKAO_SHENLUN_SCOPE_NOTE,
  getShenlunProvinceGuide,
} from "@kg/tutorial/shenlun-province-guide";
import type {
  ShenlunOverviewSnapshot,
  ShenlunQuestionStage,
} from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import {
  formatShenlunDuration,
  isShenlunShortReviewTitle,
  isShenlunTrackFilter,
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

type DirectoryView = "papers" | "questions";
type TypeFilter =
  | "all"
  | "归纳概括"
  | "综合分析"
  | "提出对策"
  | "公文写作"
  | "浙江短评"
  | "综合写作";
type StageFilter = "all" | "not-started" | "drafting" | "needs-revision" | "done";

const STAGE_LABEL: Record<ShenlunQuestionStage, { text: string; tone: string }> = {
  "not-started": { text: "未练", tone: "border-line text-subtle" },
  drafting: { text: "草稿中", tone: "border-warning/40 bg-warning/10 text-warning" },
  reviewing: { text: "待自评", tone: "border-accent/40 bg-accent/10 text-accent" },
  "needs-revision": {
    text: "待精修",
    tone: "border-negative/40 bg-negative/10 text-negative",
  },
  reviewed: { text: "已复盘", tone: "border-positive/40 bg-positive/10 text-positive" },
  revised: { text: "已精修", tone: "border-line-strong bg-riso-butter text-riso-ink font-semibold" },
};

function questionPath(paperId: string, questionKey: string): string {
  const qid = questionKey.split("/")[1] ?? "q1";
  return `/shenlun/q/${paperId}/${qid}`;
}

export function PracticeDirectory({
  manifest,
  overview,
  methodModelKeys,
  initialView,
  initialType,
  initialStage = "all",
  initialProvince,
  initialHighlightPaper,
  isGuokaoBlueprint = false,
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  methodModelKeys: readonly string[];
  initialView: DirectoryView;
  initialType: TypeFilter;
  initialStage?: StageFilter;
  initialProvince?: ShenlunTrackFilter;
  initialHighlightPaper?: string;
  isGuokaoBlueprint?: boolean;
}) {
  const router = useRouter();
  const prefProv = overview.prefs.province;
  const [view, setView] = useState<DirectoryView>(initialView);
  const [province, setProvince] = useState<ShenlunTrackFilter>(
    initialProvince ?? (isShenlunTrackFilter(prefProv) ? prefProv : "all"),
  );
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialType);
  const [stageFilter, setStageFilter] = useState<StageFilter>(initialStage);
  const [onlyCompletePapers, setOnlyCompletePapers] = useState(false);
  const [examDurationMin, setExamDurationMin] = useState<150 | 180>(
    isGuokaoBlueprint ? 180 : 150,
  );
  const [startingPaperId, setStartingPaperId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialHighlightPaper) return;
    const el = document.getElementById(`sl2-paper-${initialHighlightPaper}`);
    if (el) {
      scrollIntoViewSafe(el, { block: "center" });
    }
  }, [initialHighlightPaper]);

  useEffect(() => {
    const sp = new URLSearchParams();
    if (view !== "papers") sp.set("view", view);
    if (province !== "all") sp.set("province", province);
    if (view === "questions" && typeFilter !== "all") sp.set("type", typeFilter);
    if (view === "questions" && stageFilter !== "all") sp.set("stage", stageFilter);
    const qs = sp.toString();
    const nextUrl = qs ? `/shenlun/practice?${qs}` : "/shenlun/practice";
    window.history.replaceState(null, "", nextUrl);
  }, [province, stageFilter, typeFilter, view]);

  const currentListPath = useMemo(() => {
    const sp = new URLSearchParams();
    if (view !== "papers") sp.set("view", view);
    if (province !== "all") sp.set("province", province);
    if (view === "questions" && typeFilter !== "all") sp.set("type", typeFilter);
    if (view === "questions" && stageFilter !== "all") sp.set("stage", stageFilter);
    const qs = sp.toString();
    return qs ? `/shenlun/practice?${qs}` : "/shenlun/practice";
  }, [province, stageFilter, typeFilter, view]);

  const modelKeySet = useMemo(() => new Set(methodModelKeys), [methodModelKeys]);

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

  const activeSessionByPaper = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of overview.sessions) {
      if (s.completedAt === null && s.abandonedAt === null && !map.has(s.paperId)) {
        map.set(s.paperId, s.id);
      }
    }
    return map;
  }, [overview.sessions]);

  const completedPaperSet = useMemo(
    () =>
      new Set(
        overview.sessions
          .filter((s) => s.completedAt !== null)
          .map((s) => s.paperId),
      ),
    [overview.sessions],
  );

  const completedSessions = useMemo(
    () =>
      overview.sessions
        .filter((s) => s.completedAt !== null)
        .slice(0, 5),
    [overview.sessions],
  );

  const paperTitleById = useMemo(
    () => new Map(manifest.papers.map((p) => [p.paperId, p.title])),
    [manifest.papers],
  );

  const allProvincePapers = useMemo(
    () =>
      manifest.papers
        .filter((p) => matchesShenlunTrackFilter(p, province))
        .sort((a, b) => Number(b.complete) - Number(a.complete) || b.year - a.year),
    [manifest.papers, province],
  );

  const completePaperCount = useMemo(
    () => allProvincePapers.filter((p) => p.complete).length,
    [allProvincePapers],
  );

  const papers = useMemo(
    () =>
      onlyCompletePapers
        ? allProvincePapers.filter((p) => p.complete)
        : allProvincePapers,
    [allProvincePapers, onlyCompletePapers],
  );

  const filteredQuestions = useMemo(() => {
    return manifest.questions
      .filter((q) => {
        if (!matchesShenlunTrackFilter(q, province)) return false;
        if (typeFilter === "浙江短评") {
          if (!isShenlunShortReviewTitle(q.title)) return false;
        } else if (typeFilter !== "all" && q.questionType !== typeFilter) {
          return false;
        }
        const stage = overview.questions[q.questionKey]?.stage ?? "not-started";
        if (stageFilter === "not-started" && stage !== "not-started") return false;
        if (stageFilter === "drafting" && stage !== "drafting") return false;
        if (stageFilter === "needs-revision" && stage !== "needs-revision" && stage !== "reviewing") {
          return false;
        }
        if (stageFilter === "done" && stage !== "reviewed" && stage !== "revised") {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal);
  }, [manifest.questions, overview.questions, province, stageFilter, typeFilter]);

  const startExamSession = async (
    paperId: string,
    paperProvince: string,
    firstQuestionKey: string,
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
          durationLimitSec: examDurationMin * 60,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      }
      router.push(
        `${questionPath(paperId, firstQuestionKey)}?mode=exam&returnTo=${encodeURIComponent(currentListPath)}`,
      );
    } catch (err) {
      setSessionError(
        `开启整卷模考失败：${err instanceof Error ? err.message : "网络错误"}`,
      );
      setStartingPaperId(null);
    }
  };

  const activeProvinceGuide = useMemo(() => {
    const key: ShenlunBankProvince | null =
      province === "jiangsu-a"
        ? "jiangsu-a"
        : province === "zhejiang-a"
          ? "zhejiang-a"
          : province === "guangdong" ||
              province === "guangdong-shishi" ||
              province === "guangdong-xianzhen"
            ? "guangdong"
            : null;
    return key ? getShenlunProvinceGuide(key) : null;
  }, [province]);

  return (
    <ShenlunPage
      active="practice"
      eyebrow="学习 / 申论工坊 / 真题模考"
      title="真题模考"
      description={`聚焦广东 / 江苏 A / 浙江 A 三省联备（61 题 · 16 套完整卷）：点击任意单题进入统一双栏实战工作台，或按整卷开启 ${examDurationMin} 分钟考场限时模考。`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/shenlun/drills"
            className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-2xs font-semibold text-mark hover:bg-surface-2"
          >
            专项微训（立意/审题/压字/病文）
            <ArrowRight className="size-3" aria-hidden />
          </Link>
          <div className="riso-sheet inline-flex rounded-full p-1 text-2xs">
            <button
              type="button"
              data-shenlun-dir-view="papers"
              onClick={() => setView("papers")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-3 py-1 transition-colors motion-reduce:transition-none",
                view === "papers"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-transparent font-medium text-muted hover:text-ink",
              )}
            >
              <Clock3 className="size-3" />
              按整卷 ({papers.length})
            </button>
            <button
              type="button"
              data-shenlun-dir-view="questions"
              onClick={() => setView("questions")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-3 py-1 transition-colors motion-reduce:transition-none",
                view === "questions"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-transparent font-medium text-muted hover:text-ink",
              )}
            >
              <Layers className="size-3" />
              按题型 ({filteredQuestions.length})
            </button>
          </div>
        </div>
      }
    >
      {/* 省份、题型与作答状态筛选条 */}
      <div className="space-y-2.5">
        <ShenlunProvinceFilter
          value={province}
          onChange={(next) => {
            setProvince(next);
            persistShenlunProvinceFilter(next);
          }}
          counts={provinceCounts}
          showGuokaoHint={isGuokaoBlueprint}
          className="sm:items-start"
        />

        {isGuokaoBlueprint && (
          <div className="rounded-card border border-line bg-surface-2/80 px-3 py-2 text-2xs leading-relaxed text-muted">
            <span className="font-semibold text-ink">国考备考口径提示：</span>
            {GUOKAO_SHENLUN_SCOPE_NOTE}
          </div>
        )}

        {activeProvinceGuide && (
          <details className="rounded-card border border-line bg-surface px-3.5 py-2.5 text-xs">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold text-ink">
              <span>
                {activeProvinceGuide.label} 考情与配速速览（{activeProvinceGuide.papers} 卷 ·{" "}
                {activeProvinceGuide.questions} 题 · 单卷 {activeProvinceGuide.questionsPerPaper} 题{" "}
                {activeProvinceGuide.scoreSplit.join("+")} 分）
              </span>
              <span className="text-2xs font-normal text-subtle">展开考情对比与复习建议</span>
            </summary>
            <div className="mt-2.5 space-y-2 border-t border-line/70 pt-2.5 text-2xs leading-relaxed text-muted">
              <p>
                <span className="font-semibold text-ink">大作文口径：</span>第{" "}
                {activeProvinceGuide.essay.ordinal} 题 · {activeProvinceGuide.essay.score} 分 ·{" "}
                {activeProvinceGuide.essay.wordLimitLabel}（{activeProvinceGuide.essay.wordLimitNote}）
              </p>
              <ul className="list-disc space-y-1 pl-4">
                {activeProvinceGuide.comparison.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="text-subtle">
                <span className="font-semibold text-ink">备考节奏：</span>
                {activeProvinceGuide.reviewSteps.join(" → ")}
              </p>
              <p className="text-subtle">{activeProvinceGuide.dataNote}</p>
            </div>
          </details>
        )}

        {view === "papers" && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-subtle">模考时长</span>
              {([150, 180] as const).map((min) => (
                <button
                  key={min}
                  type="button"
                  aria-pressed={examDurationMin === min}
                  onClick={() => setExamDurationMin(min)}
                  className={cn(
                    "rounded-control border px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
                    examDurationMin === min
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {min} 分钟{min === 180 ? "（国考）" : "（省考）"}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={onlyCompletePapers}
              onClick={() => setOnlyCompletePapers((v) => !v)}
              className={cn(
                "rounded-control border px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
                onlyCompletePapers
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              仅看完整卷（{completePaperCount}/{allProvincePapers.length}）
            </button>
          </div>
        )}

        {view === "questions" && (
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="text-subtle">题型</span>
            {(
              [
                ["all", "全部"],
                ["归纳概括", "归纳概括"],
                ["综合分析", "综合分析"],
                ["提出对策", "提出对策"],
                ["公文写作", "公文写作"],
                ["浙江短评", "浙江短评"],
                ["综合写作", "大作文"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={typeFilter === val}
                onClick={() => setTypeFilter(val)}
                className={cn(
                  "rounded-control border px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
                  typeFilter === val
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}

            <span className="ml-2 text-subtle">状态</span>
            {(
              [
                ["all", "全部"],
                ["not-started", "未练"],
                ["drafting", "草稿中"],
                ["needs-revision", "待自评/精修"],
                ["done", "已复盘"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={stageFilter === val}
                onClick={() => setStageFilter(val)}
                className={cn(
                  "rounded-control border px-2.5 py-1 transition-colors motion-reduce:transition-none",
                  stageFilter === val
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {sessionError && (
        <p className="rounded-card border-2 border-line-strong bg-riso-coral/22 px-3 py-2 text-xs font-medium text-ink">
          {sessionError}
        </p>
      )}

      {view === "papers" ? (
        papers.length === 0 ? (
          <Panel title="完整套卷目录">
            <EmptyState
              compact
              title="当前省份筛选下暂无套卷"
              description="请切换到其他考区或选择「全部」查看全部 16 套完整真题卷。"
            />
          </Panel>
        ) : (
          <div className="space-y-3">
            {completedSessions.length > 0 && (
              <section className="riso-sheet space-y-2 p-3.5 text-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">最近整卷模考记录</span>
                  <span className="text-subtle">共完成 {overview.sessions.filter((s) => s.completedAt !== null).length} 场</span>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {completedSessions.map((ses) => {
                    const wallSec = Math.max(
                      0,
                      Math.round(((ses.completedAt ?? ses.startedAt) - ses.startedAt) / 1000),
                    );
                    const limitMin = Math.round(ses.durationLimitSec / 60);
                    const pTitle = paperTitleById.get(ses.paperId) ?? ses.paperId;
                    const dateStr = new Date(ses.completedAt ?? ses.startedAt).toLocaleDateString("zh-CN");
                    return (
                      <div
                        key={ses.id}
                        className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{pTitle}</p>
                          <p className="text-[11px] text-subtle num">
                            {dateStr} · 耗时 {formatShenlunDuration(wallSec)} / {limitMin}分
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
            {papers.map((paper) => {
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
              const activeSid = activeSessionByPaper.get(paper.paperId);
              const completed = completedPaperSet.has(paper.paperId);
              const highlighted = initialHighlightPaper === paper.paperId;
              const provenance = resolveShenlunPaperProvenance(
                manifest,
                paper.paperId,
                paper.province,
              );
              const isRecollectionPaper =
                provenance?.sourceKind === "fenbi-recollection";
              const paperKindLabel = isRecollectionPaper
                ? "回忆重构参考卷"
                : paper.complete
                  ? "完整真卷"
                  : "部分收录";
              return (
                <div
                  key={paper.paperId}
                  id={`sl2-paper-${paper.paperId}`}
                  className={cn(
                    highlighted && "rounded-card ring-2 ring-riso-ink ring-offset-2",
                  )}
                >
                  <Panel
                    eyebrow={`${paper.year} · ${shenlunPaperProvinceDisplay(paper.province, paper.paperId)} · ${paperKindLabel}`}
                    title={paper.title}
                    actions={
                      paper.complete && firstQ ? (
                        activeSid && nextUnansweredQ ? (
                          <Link
                            href={`${questionPath(paper.paperId, nextUnansweredQ.questionKey)}?mode=exam&returnTo=${encodeURIComponent(currentListPath)}`}
                            className="riso-pill tap-control inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                          >
                            继续考场模考
                            <ArrowRight className="size-3.5" />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled={startingPaperId === paper.paperId}
                            onClick={() =>
                              void startExamSession(
                                paper.paperId,
                                paper.province,
                                firstQ.questionKey,
                              )
                            }
                            className="riso-pill tap-control inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
                          >
                            <Play className="size-3" />
                            {completed
                              ? `再刷 ${examDurationMin} 分钟模考`
                              : `开启 ${examDurationMin} 分钟考场模式`}
                          </button>
                        )
                      ) : null
                    }
                  >
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {pQs.map((q) => {
                        const st = overview.questions[q.questionKey]?.stage ?? "not-started";
                        const badge = STAGE_LABEL[st];
                        return (
                          <Link
                            key={q.questionKey}
                            href={`${questionPath(q.paperId, q.questionKey)}?returnTo=${encodeURIComponent(currentListPath)}`}
                            prefetch={false}
                            className="flex flex-col justify-between gap-2 rounded-card border border-line bg-surface-2 p-3 transition-colors hover:border-line-strong motion-reduce:transition-none"
                          >
                            <div className="flex items-center justify-between gap-1 text-2xs">
                              <span className="font-mono text-subtle">
                                第 {q.ordinal} 题 ·{" "}
                                {isShenlunShortReviewTitle(q.title)
                                  ? "浙江短评"
                                  : q.questionType}
                              </span>
                              <span
                                className={cn(
                                  "rounded-control border px-1.5 py-0.5 text-2xs",
                                  badge.tone,
                                )}
                              >
                                {badge.text}
                              </span>
                            </div>
                            <p className="line-clamp-2 text-xs font-medium text-ink">
                              {q.title}
                            </p>
                            <p className="text-2xs text-subtle num">
                              {q.maxScore ?? "?"} 分 · {q.wordLimitLabel ?? "见题干"}
                              {(overview.questions[q.questionKey]?.latestElapsedSec ?? 0) > 0
                                ? ` · 用时 ${formatShenlunDuration(overview.questions[q.questionKey]!.latestElapsedSec)}`
                                : ""}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  </Panel>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <Panel
          title={`真题列表（${filteredQuestions.length} 题）`}
          bodyClassName="p-0"
        >
          {filteredQuestions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                compact
                title="当前筛选条件下暂无匹配真题"
                description="试着放宽省份、题型或作答状态筛选。"
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {filteredQuestions.map((q) => {
                const summary = overview.questions[q.questionKey];
                const stage = summary?.stage ?? "not-started";
                const badge = STAGE_LABEL[stage];
                const hasXRay = modelKeySet.has(q.questionKey);
                return (
                  <li key={q.questionKey}>
                    <Link
                      href={`${questionPath(q.paperId, q.questionKey)}?returnTo=${encodeURIComponent(currentListPath)}`}
                      prefetch={false}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2 motion-reduce:transition-none"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                          <span className="font-mono">
                            {q.year} ·{" "}
                            {shenlunPaperProvinceDisplay(q.province, q.paperId)} ·
                            Q{q.ordinal}
                          </span>
                          <span className="rounded-control border border-line px-1.5 py-0.5 text-muted">
                            {isShenlunShortReviewTitle(q.title)
                              ? "浙江短评"
                              : q.questionType}
                          </span>
                          {hasXRay && (
                            <span className="rounded-control border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-accent">
                              含透视镜
                            </span>
                          )}
                        </div>
                        <p className="truncate text-sm font-medium text-ink">
                          {q.title}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 text-2xs">
                        <span className="text-subtle num">
                          {q.maxScore ?? "?"} 分 · {q.wordLimitLabel ?? "—"}
                          {(summary?.latestElapsedSec ?? 0) > 0
                            ? ` · 用时 ${formatShenlunDuration(summary!.latestElapsedSec)}`
                            : ""}
                        </span>
                        <span
                          className={cn(
                            "rounded-control border px-2 py-0.5 font-medium",
                            badge.tone,
                          )}
                        >
                          {badge.text}
                        </span>
                        <ArrowRight className="size-3.5 text-subtle" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}
    </ShenlunPage>
  );
}
