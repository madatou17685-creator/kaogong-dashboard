"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Clock,
  Download,
  Flame,
  Sparkles,
  Upload,
  Zap,
} from "lucide-react";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDateTime, formatInt } from "@/lib/format";
import type { WorkbenchHomeData } from "@/lib/queries/tutorial-workbench-core";

function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(digits)}%`;
}

export function WorkbenchHome({ data }: { data: WorkbenchHomeData }) {
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 严格只渲染行测课程（申论独立归口 /shenlun，绝不混入行测工作台）
  const visibleCourses = data.courses.filter(
    (c) =>
      c.manifest.courseKey !== "shenlun" &&
      c.manifest.courseKey !== "shenlun-fangfa" &&
      Boolean(c.manifest.moduleName),
  );
  const nonExamSet = new Set(data.activePreset.nonExamCourseKeys);
  const coreCourses = visibleCourses.filter(
    (c) => !nonExamSet.has(c.manifest.courseKey),
  );
  const extendedCourses = visibleCourses.filter((c) =>
    nonExamSet.has(c.manifest.courseKey),
  );

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch("/api/learning?mode=export", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const jsonText = await res.text();
      const blob = new Blob([jsonText], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `learning-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "导出失败，请稍后重试",
      );
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `确认从「${file.name}」恢复学习进度并合并写入本机 learning.db？`,
      )
    ) {
      return;
    }

    setImporting(true);
    setExportError(null);
    setImportMessage(null);
    try {
      const text = await file.text();
      const payload: unknown = JSON.parse(text);
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import-backup", payload }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        imported?: Record<string, number>;
      };
      if (!res.ok || !json.ok || !json.imported) {
        throw new Error(json.error ?? `HTTP ${res.status}`);
      }
      const counts = json.imported;
      const shenlunTotal =
        (counts.shenlunAttempts ?? 0) +
        (counts.shenlunAnnotations ?? 0) +
        (counts.shenlunEssayAssets ?? 0);
      setImportMessage(
        `恢复成功：课时 ${counts.lessonProgress ?? 0} 条、题目状态 ${counts.questionStates ?? 0} 条、答题历史 ${counts.questionAttempts ?? 0} 条、笔记 ${counts.userNotes ?? 0} 条${shenlunTotal > 0 ? `、申论记录 ${shenlunTotal} 条` : ""}。`,
      );
      router.refresh();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "恢复备份失败，请确认文件格式",
      );
    } finally {
      setImporting(false);
    }
  };

  const { prescription } = data;
  const continueTarget = prescription.continueTarget;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`学习工作台 / 行测 ${visibleCourses.length} 课`}
        title="行测诊断学习台"
        description={
          <span className="num">
            {visibleCourses.length} 门行测课程 · {formatInt(data.totalLessons)}{" "}
            节方法课 · {formatInt(data.totalQuestions)} 道精练题。粉笔真实考情（只读）与本地学习进度（learning.db）分列对照，不混算。
          </span>
        }
        actions={
          <>
            <TutorialSearch tutorialKey={null} defaultScope="all" />
            <Link
              href="/tutorials/practice"
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Zap className="size-3.5" aria-hidden />
              统一刷题
              {data.totalDueReviews > 0 ? (
                <span className="ml-0.5 rounded-full border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-2xs font-bold num text-ink">
                  {data.totalDueReviews}
                </span>
              ) : null}
            </Link>
            <Link
              href="/tutorials/notebook"
              className="riso-tool tap-control inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <BookMarked className="size-3.5" aria-hidden />
              讲义夹
            </Link>
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="riso-tool tap-control inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium text-muted hover:bg-riso-mint hover:text-riso-ink disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Download className="size-3.5" aria-hidden />
              {exporting ? "导出中..." : "备份进度"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(event) => void handleImportFile(event)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="riso-tool tap-control inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium text-muted hover:bg-riso-mint hover:text-riso-ink disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Upload className="size-3.5" aria-hidden />
              {importing ? "恢复中..." : "恢复备份"}
            </button>
          </>
        }
      />

      {exportError ? (
        <p className="rounded-card border-2 border-line-strong bg-riso-coral/22 px-4 py-2.5 text-xs font-medium text-ink shadow-card-sm">
          操作失败：{exportError}
        </p>
      ) : null}
      {importMessage ? (
        <p className="rounded-card border-2 border-line-strong bg-riso-mint/30 px-4 py-2.5 text-xs font-medium text-ink shadow-card-sm">
          {importMessage}
        </p>
      ) : null}

      {/* ── 第 1 层：今日学习处方 ─────────────────────────────────────── */}
      <section
        data-workbench-prescription
        aria-label="今日学习处方"
        className="grid gap-5 lg:grid-cols-12"
      >
        <div className="riso-card-active relative flex flex-col justify-between p-6 text-today-ink lg:col-span-8">
          <div className="space-y-4">
            <span
              aria-hidden
              className="inline-flex w-fit items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink"
            >
              <span className="size-2 rounded-full border border-line-strong bg-riso-coral" />
              今日处方
            </span>

            {prescription.dueReviewCount > 0 ? (
              <div className="riso-sheet flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-2 text-sm text-ink">
                  <Flame className="size-4 shrink-0 text-accent" aria-hidden />
                  <span>
                    今日到期复习{" "}
                    <strong className="font-mono num">
                      {prescription.dueReviewCount}
                    </strong>{" "}
                    题（错题次日巩固 · 3/7/14 天间隔复习）
                  </span>
                </div>
                <Link
                  href={prescription.dueReviewHref}
                  className="riso-pill inline-flex items-center gap-1 bg-riso-coral px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  立即复习清零
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            ) : null}

            {prescription.primaryWeak ? (
              <div>
                <p className="font-mono text-2xs font-medium tracking-wide text-today-muted">
                  粉笔报告头号提分目标 · {prescription.primaryWeak.courseTitle}
                </p>
                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="font-display text-2xl font-bold leading-tight text-today-ink">
                    先补「{prescription.primaryWeak.title}」
                  </h2>
                  <span className="font-mono text-xs font-medium num text-today-muted">
                    缺口 {prescription.primaryWeak.gapPt.toFixed(1)}pt · 正确率{" "}
                    {formatPct(prescription.primaryWeak.accuracyPct)} · n{" "}
                    {formatInt(prescription.primaryWeak.n)}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-today-muted">
                  考点路径：{prescription.primaryWeak.keypointPath}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <Link
                    href={prescription.primaryWeak.href}
                    className="riso-pill tap-control inline-flex items-center gap-2 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    进入对症课节（学方法 → 盲测）
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                  {prescription.secondaryWeaks.map((item) => (
                    <Link
                      key={`${item.courseKey}/${item.lessonId}`}
                      href={item.href}
                      className="riso-pill tap-control inline-flex items-center gap-1.5 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <span className="truncate">{item.title}</span>
                      <span className="font-mono text-2xs num text-muted">
                        -{item.gapPt.toFixed(1)}pt
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <h2 className="font-display text-xl font-bold text-today-ink">
                  保持规律节奏，逐节推进盲测过关
                </h2>
                <p className="mt-1.5 text-xs text-today-muted">
                  当前未检测到待补报告缺口或尚未同步粉笔报告；可直接按下方课程卡片进入学习。
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 右侧：续学卡片 + 学习库总览 */}
        <div className="riso-card flex flex-col justify-between p-6 lg:col-span-4">
          {continueTarget !== null && continueTarget.lastVisitedAt !== null ? (
            <div>
              <p className="flex items-center gap-1.5 font-mono text-2xs text-subtle">
                <Clock className="size-3.5" aria-hidden />
                <span>
                  上次学习 · {formatDateTime(continueTarget.lastVisitedAt)}
                </span>
              </p>
              <p className="mt-2 text-xs font-bold text-accent">
                {continueTarget.courseTitle}
              </p>
              <h3 className="mt-1 line-clamp-2 font-display text-lg font-bold leading-snug text-ink">
                {continueTarget.lessonTitle}
              </h3>
              <Link
                href={continueTarget.href}
                className="riso-pill tap-control mt-4 inline-flex w-full items-center justify-between bg-riso-mint px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-butter focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span>继续上次课节</span>
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          ) : (
            <div>
              <p className="flex items-center gap-1.5 font-mono text-2xs text-subtle">
                <Sparkles className="size-3.5 text-accent" aria-hidden />
                <span>本地学习账本已就绪</span>
              </p>
              <h3 className="mt-2 font-display text-lg font-bold text-ink">
                从薄弱模块开始第一讲
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted">
                推荐先看「今日处方」，每节先用 3–5 分钟读方法卡，再切入盲测练记入掌握度。
              </p>
            </div>
          )}

          <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-xs">
            <div>
              <dt className="text-2xs text-subtle">已过关</dt>
              <dd className="mt-0.5 font-mono text-sm font-bold num text-ink">
                {data.totalMasteredLessons}/{data.totalLessons}
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-subtle">待复习</dt>
              <dd
                className={cn(
                  "mt-0.5 font-mono text-sm font-bold num",
                  data.totalDueReviews > 0 ? "text-mark" : "text-ink",
                )}
              >
                {data.totalDueReviews} 题
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-subtle">申论独立区</dt>
              <dd className="mt-0.5">
                <Link
                  href="/shenlun"
                  className="tap-control inline-flex items-center text-xs font-bold text-accent hover:underline"
                >
                  去申论 →
                </Link>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ── 第 2 层：行测课程全景（按当前考情蓝图分为本省核心课 + 跨省/国考拓展课）─────── */}
      <section aria-labelledby="courses-matrix-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-line pb-2.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="courses-matrix-heading"
              className="font-display text-[20px] font-bold text-ink"
            >
              {data.activePreset.shortLabel}核心考纲课程（{coreCourses.length} 门）
            </h2>
            <Link
              href="/settings"
              className="tap-control inline-flex items-center font-mono text-2xs text-accent hover:underline"
            >
              当前蓝图：{data.activePreset.name} · 去切换
            </Link>
          </div>
          <span className="font-mono text-2xs text-subtle">
            左栏：粉笔报告真实水平 · 右栏：本课练习与过关进度
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {coreCourses.map((card) => {
            const { manifest, diagnostic, learning } = card;
            const firstAcc =
              learning.firstAttemptSamples > 0
                ? (learning.firstAttemptCorrect / learning.firstAttemptSamples) *
                  100
                : null;
            const hasStarted =
              learning.lastLessonId !== null ||
              learning.answeredQuestions > 0 ||
              learning.methodsReadLessons > 0;
            const hasGap = (diagnostic?.gapPt ?? 0) > 0;

            return (
              <article
                key={manifest.courseKey}
                data-course-card={manifest.courseKey}
                className="riso-card flex flex-col justify-between p-5 transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none"
              >
                <div>
                  {/* 顶部标题 */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border-[1.5px] border-line-strong bg-surface-2 px-2.5 py-0.5 text-2xs font-semibold text-ink">
                          {manifest.moduleName}
                        </span>
                        {learning.dueReviews > 0 ? (
                          <span className="rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                            待复习 {learning.dueReviews}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-2.5 font-display text-lg font-bold text-ink">
                        <Link
                          href={manifest.basePath}
                          className="tap-control inline-flex items-center hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          {manifest.title}
                        </Link>
                      </h3>
                      {manifest.subtitle ? (
                        <p className="mt-0.5 text-xs text-muted">
                          {manifest.subtitle}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* 双账本对照框 */}
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-card border-2 border-line-strong bg-surface-2 p-3 text-xs">
                    {/* 粉笔真实考情 */}
                    <div className="min-w-0 border-r border-line pr-2">
                      <p className="truncate text-2xs font-medium text-subtle">
                        {diagnostic?.label ?? "粉笔考情"}
                      </p>
                      {diagnostic && diagnostic.n !== null && diagnostic.n > 0 ? (
                        <>
                          <p className="mt-1 font-mono text-base font-bold num text-ink">
                            {formatPct(diagnostic.accuracyPct)}
                            <span className="ml-1 text-2xs font-normal text-subtle">
                              / {formatPct(diagnostic.targetPct, 0)}
                            </span>
                          </p>
                          <p className="mt-0.5 font-mono text-2xs num">
                            {hasGap ? (
                              <span className="font-semibold text-negative">
                                缺口 {diagnostic.gapPt?.toFixed(1)}pt
                              </span>
                            ) : (
                              <span className="font-semibold text-positive">已达目标</span>
                            )}
                            <span className="mx-1 text-subtle">·</span>
                            <span className="text-muted">n {diagnostic.n}</span>
                          </p>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs text-subtle">
                          暂无报告数据
                        </p>
                      )}
                    </div>

                    {/* 本地学习账本 */}
                    <div className="min-w-0 pl-1">
                      <p className="truncate text-2xs font-medium text-subtle">
                        本课掌握（本机）
                      </p>
                      <p className="mt-1 font-mono text-base font-bold num text-ink">
                        {learning.masteredLessons}
                        <span className="text-2xs font-normal text-subtle">
                          /{manifest.totals.lessons} 节过关
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-2xs num text-muted">
                        首答 {formatPct(firstAcc)}
                        <span className="mx-1 text-subtle">·</span>
                        {manifest.totals.practiceQuestions} 题
                      </p>
                    </div>
                  </div>
                </div>

                {/* 底部操作行 */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={hasStarted ? card.recommendedHref : card.firstLessonHref}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {hasStarted ? "继续学习" : "开始第 1 讲"}
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                    {!hasStarted &&
                    card.weakTarget &&
                    card.weakTarget.href !== card.firstLessonHref ? (
                      <Link
                        href={card.weakTarget.href}
                        className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-coral/85 px-3 py-1.5 text-xs font-semibold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        title={`粉笔报告缺口 ${card.weakTarget.gapPt.toFixed(1)}pt，直达薄弱课节`}
                      >
                        优先补弱：{card.weakTarget.title}
                      </Link>
                    ) : null}
                    <Link
                      href={manifest.basePath}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <BookOpen className="size-3" aria-hidden />
                      目录
                    </Link>
                    <Link
                      href={`/tutorials/practice?mode=weak&course=${manifest.courseKey}`}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      专项练
                    </Link>
                  </div>

                  {manifest.capabilities.externalDrillHref &&
                  !manifest.capabilities.externalDrillHref.startsWith(
                    "/tutorials/practice",
                  ) ? (
                    <Link
                      href={manifest.capabilities.externalDrillHref}
                      className="tap-control inline-flex items-center text-2xs font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {manifest.capabilities.externalDrillLabel ?? "专项练"} →
                    </Link>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {extendedCourses.length > 0 ? (
        <section aria-labelledby="extended-courses-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-line pb-2.5">
            <h2
              id="extended-courses-heading"
              className="font-display text-lg font-bold text-ink"
            >
              跨省 / 国考拓展课程（{extendedCourses.length} 门 · 非{data.activePreset.shortLabel}必考）
            </h2>
            <span className="font-mono text-2xs text-subtle">
              保留完整入口供跨省联考或拔高选学，不隐藏
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {extendedCourses.map((card) => {
              const { manifest, diagnostic, learning } = card;
              const firstAcc =
                learning.firstAttemptSamples > 0
                  ? (learning.firstAttemptCorrect /
                      learning.firstAttemptSamples) *
                    100
                  : null;
              const hasStarted =
                learning.lastLessonId !== null ||
                learning.answeredQuestions > 0 ||
                learning.methodsReadLessons > 0;
              const hasGap = (diagnostic?.gapPt ?? 0) > 0;

              return (
                <article
                  key={manifest.courseKey}
                  data-course-card={manifest.courseKey}
                  className="riso-card flex flex-col justify-between p-5 opacity-95 transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border-[1.5px] border-line-strong bg-surface-2 px-2.5 py-0.5 text-2xs font-semibold text-ink">
                        {manifest.moduleName}
                      </span>
                      <span className="rounded-full border-[1.5px] border-line-strong bg-surface px-2.5 py-0.5 text-2xs font-medium text-muted">
                        非{data.activePreset.shortLabel}考纲
                      </span>
                      {learning.dueReviews > 0 ? (
                        <span className="rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                          待复习 {learning.dueReviews}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-2.5 font-display text-lg font-bold text-ink">
                      <Link
                        href={manifest.basePath}
                        className="tap-control inline-flex items-center hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {manifest.title}
                      </Link>
                    </h3>
                    {manifest.subtitle ? (
                      <p className="mt-0.5 text-xs text-muted">
                        {manifest.subtitle}
                      </p>
                    ) : null}

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-card border-2 border-line-strong bg-surface-2 p-3 text-xs">
                      <div className="min-w-0 border-r border-line pr-2">
                        <p className="truncate text-2xs font-medium text-subtle">
                          {diagnostic?.label ?? "粉笔考情"}
                        </p>
                        {diagnostic &&
                        diagnostic.n !== null &&
                        diagnostic.n > 0 ? (
                          <>
                            <p className="mt-1 font-mono text-base font-bold num text-ink">
                              {formatPct(diagnostic.accuracyPct)}
                              <span className="ml-1 text-2xs font-normal text-subtle">
                                / {formatPct(diagnostic.targetPct, 0)}
                              </span>
                            </p>
                            <p className="mt-0.5 font-mono text-2xs num">
                              {hasGap ? (
                                <span className="font-semibold text-negative">
                                  缺口 {diagnostic.gapPt?.toFixed(1)}pt
                                </span>
                              ) : (
                                <span className="font-semibold text-positive">
                                  已达目标
                                </span>
                              )}
                              <span className="mx-1 text-subtle">·</span>
                              <span className="text-muted">n {diagnostic.n}</span>
                            </p>
                          </>
                        ) : (
                          <p className="mt-1.5 text-2xs text-subtle">
                            当前{data.activePreset.shortLabel}蓝图不考此题型
                          </p>
                        )}
                      </div>

                      <div className="min-w-0 pl-1">
                        <p className="truncate text-2xs font-medium text-subtle">
                          本课掌握（本机）
                        </p>
                        <p className="mt-1 font-mono text-base font-bold num text-ink">
                          {learning.masteredLessons}
                          <span className="text-2xs font-normal text-subtle">
                            /{manifest.totals.lessons} 节过关
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-2xs num text-muted">
                          首答 {formatPct(firstAcc)}
                          <span className="mx-1 text-subtle">·</span>
                          {manifest.totals.practiceQuestions} 题
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                    <Link
                      href={hasStarted ? card.recommendedHref : card.firstLessonHref}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3.5 py-1.5 text-xs font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {hasStarted ? "继续学习" : "开始第 1 讲"}
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                    {!hasStarted &&
                    card.weakTarget &&
                    card.weakTarget.href !== card.firstLessonHref ? (
                      <Link
                        href={card.weakTarget.href}
                        className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-coral/80 px-3 py-1.5 text-xs font-semibold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        title={`粉笔报告缺口 ${card.weakTarget.gapPt.toFixed(1)}pt，直达薄弱课节`}
                      >
                        优先补弱：{card.weakTarget.title}
                      </Link>
                    ) : null}
                    <Link
                      href={manifest.basePath}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <BookOpen className="size-3" aria-hidden />
                      目录
                    </Link>
                    <Link
                      href={`/tutorials/practice?mode=weak&course=${manifest.courseKey}`}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      专项练
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
