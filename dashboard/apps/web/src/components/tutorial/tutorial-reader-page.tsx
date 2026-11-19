import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmptyState } from "@/components/states";
import { BlockRenderer } from "@/components/tutorial/block-renderer";
import { QuestionIndex } from "@/components/tutorial/question-index";
import { ReaderShell } from "@/components/tutorial/reader-shell";
import { ReaderUiPreferencesProvider } from "@/components/tutorial/reader-ui-preferences";
import type { OutlineChapterBadge } from "@/components/tutorial/outline";
import { ReaderToolbar } from "@/components/tutorial/reader-toolbar";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { TutorialProgressProvider } from "@/components/tutorial/use-tutorial-progress";
import type { TutorialLearningBlock } from "@/lib/tutorial-learning";
import type { ShenlunGuidedProjection } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  countQuestions,
  getPageNeighbours,
  getTutorialCoverage,
  getTutorialDefinition,
  isBlockOfType,
  resolveTutorialKeypointPaths,
} from "@kg/tutorial";
import type { PdfPageEntry } from "@/components/tutorial/pdf-page-viewer";
import { SourceJump } from "@/components/tutorial/source-jump";
import {
  formatFetchedAt,
  getTutorialIndex,
  getTutorialPage,
} from "@/lib/tutorial";
import { loadTutorialContext } from "@/lib/queries/tutorial-context";
import { moduleKeypointHref } from "@/lib/module-routes";

/**
 * 共享教程阅读页（T10.1）
 *
 * 资料分析旧路由与 /tutorials/[tutorialKey]/... 都走这里；
 * 所有差异来自 registry（标题、模块名、basePath、来源、考点映射）。
 */

function BackLink({
  href = "/tutorials",
  label = "教程列表",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      {label}
    </Link>
  );
}

function buildHint(tutorialKey: string, pageId: string): string {
  if (tutorialKey === "shenlun") return "npm run tutorial:build:shenlun";
  return tutorialKey === "ziliaofenxi"
    ? `npm run tutorial:import -- --page ${pageId}`
    : `npm run tutorial:build -- --tutorial ${tutorialKey} --page ${pageId}`;
}

function fullBuildCommand(tutorialKey: string): string {
  if (tutorialKey === "shenlun") return "npm run tutorial:build:shenlun";
  return tutorialKey === "ziliaofenxi"
    ? "npm run tutorial:import -- --all"
    : `npm run tutorial:build -- --tutorial ${tutorialKey} --all`;
}

function MissingPage({
  tutorialKey,
  pageId,
  backHref,
  backLabel,
}: {
  tutorialKey: string;
  pageId: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <div className="space-y-4">
      <BackLink href={backHref} label={backLabel} />
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          title={`这一页还没有导入：${pageId}`}
          description={
            <span>
              目录里有这一页，但本地内容缺少文件。运行{" "}
              <code className="text-muted">{buildHint(tutorialKey, pageId)}</code>{" "}
              补齐，或 <code className="text-muted">--all</code> 全量构建。
            </span>
          }
        />
      </section>
    </div>
  );
}

export async function TutorialReaderPage({
  tutorialKey,
  pageId,
  backHref = "/tutorials",
  backLabel = "教程列表",
  guided = null,
  province = null,
}: {
  tutorialKey: string;
  pageId: string;
  /** 可选：返回入口。默认保持 /tutorials + 教程列表，旧路由行为不变。 */
  backHref?: string;
  backLabel?: string;
  /** 可选：服务端解析好的申论带做投影；其他教程传 null 时零影响。 */
  guided?: {
    projection: ShenlunGuidedProjection | null;
    error: string | null;
    planned: boolean;
  } | null;
  /** 申论方法页当前省份；用于过滤 shenlun-workbench 入口块。 */
  province?: "jiangsu-a" | "zhejiang-a" | null;
}) {
  await io();

  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) notFound();

  const index = getTutorialIndex(tutorialKey);

  if (!index) {
    return (
      <div className="space-y-4">
        <BackLink href={backHref} label={backLabel} />
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            title="教程内容尚未导入"
            description={
              <span>
                运行{" "}
                <code className="text-muted">{fullBuildCommand(tutorialKey)}</code>{" "}
                后再回到本页。
              </span>
            }
          />
        </section>
      </div>
    );
  }

  const outlinePage = index.outlinePages.find((page) => page.id === pageId);
  if (!outlinePage || outlinePage.accessible === false) notFound();

  const page = getTutorialPage(tutorialKey, pageId);
  if (!page) {
    return (
      <MissingPage
        tutorialKey={tutorialKey}
        pageId={pageId}
        backHref={backHref}
        backLabel={backLabel}
      />
    );
  }

  const questions = countQuestions(page);
  const shenlunMaterialCount = page.blocks.filter(
    (block) => block.type === "shenlun-material",
  ).length;
  const shenlunPracticeCount = page.blocks.filter(
    (block) => block.type === "shenlun-practice",
  ).length;
  const shenlunMethodBridgeCount = page.blocks.filter(
    (block) => block.type === "shenlun-method-bridge",
  ).length;
  const shenlunReviewGuideCount = page.blocks.filter(
    (block) => block.type === "shenlun-review-guide",
  ).length;
  const shenlunErrorChecklistCount = page.blocks.filter(
    (block) => block.type === "shenlun-error-checklist",
  ).length;
  const shenlunPlanChecklistCount = page.blocks.filter(
    (block) => block.type === "shenlun-plan-checklist",
  ).length;
  const isShenlunMethod = tutorialKey === "shenlun-fangfa";
  const compactOutline = isShenlunMethod;
  const wide =
    isShenlunMethod &&
    page.blocks.some((block) => block.type === "shenlun-guided");
  const guidedPageStatus = guided?.projection
    ? {
        guideId: guided.projection.guideId,
        guideVersion: guided.projection.guideVersion,
        steps: guided.projection.steps.map((step) => ({
          stepId: step.stepId,
          kind: step.kind,
        })),
      }
    : null;
  const isShenlun = definition.moduleName === null;
  const isLegacyShenlunRoute =
    (tutorialKey === "shenlun" || tutorialKey === "shenlun-fangfa") &&
    backHref !== "/shenlun";
  const shenlunStatusLabel = isShenlunMethod
    ? "申论方法论 · 阅读与自测，只存本机"
    : isShenlun
    ? shenlunPracticeCount > 0
      ? "申论作答 · 先独立书写，提交后再逐项自评"
      : shenlunMethodBridgeCount > 0
        ? "申论方法导入 · 先看方法，再独立作答"
        : shenlunReviewGuideCount > 0
          ? "申论复盘指引 · 回方法、回本题自评、记录错因"
          : shenlunErrorChecklistCount > 0
            ? "申论错题记录 · 只存本机，不进入行测错题本"
            : shenlunPlanChecklistCount > 0
              ? "训练计划 · 勾选保存在本机"
              : shenlunMaterialCount > 0
                ? "申论材料 · 只读原文，可从作答页跳回证据"
                : pageId === "c3-p0"
                  ? "申论全卷复盘 · 人工判断，不计算正确率"
                  : "申论试卷 · 按阶段完成初稿、自评与改写"
    : undefined;
  const questionCountLabel = isShenlunMethod
    ? `${index.totalOutlinePages} 节 · 本页 ${questions} 道自测${
        guidedPageStatus
          ? " · 1 节带做"
          : guided?.planned
            ? " · 1 节带做（待接入）"
            : ""
      }`
    : isShenlun
    ? shenlunPracticeCount > 0
      ? `${shenlunMaterialCount} 份材料 · ${shenlunPracticeCount} 道申论题`
      : shenlunMethodBridgeCount > 0
        ? "方法导入 · 只读引用"
        : shenlunReviewGuideCount > 0
          ? "复盘指引 · 只读"
          : shenlunErrorChecklistCount > 0
            ? "错题记录 · 本机"
            : shenlunPlanChecklistCount > 0
              ? "4 周计划 · 本机勾选"
              : `${shenlunMaterialCount} 份材料 · ${shenlunPracticeCount} 道申论题`
    : `${questions} 题`;
  const interactiveBlocks: TutorialLearningBlock[] = page.blocks.flatMap(
    (block) => {
      const title =
        "title" in block && typeof block.title === "string"
          ? block.title
          : undefined;
      const source =
        "source" in block && typeof block.source === "string"
          ? block.source
          : undefined;
      if (block.type === "example-reveal") {
        return [
          {
            id: block.id,
            type: block.type,
            ...(title ? { title } : {}),
            ...(source ? { source } : {}),
          },
        ];
      }
      if (
        block.type === "argument-structure" ||
        block.type === "argument-sort" ||
        block.type === "step-drill" ||
        block.type === "calc-input"
      ) {
        return [
          {
            id: block.id,
            type: block.type,
            ...(title ? { title } : {}),
          },
        ];
      }
      return [];
    },
  );
  const argumentBlockCount = interactiveBlocks.filter(
    (block) => block.type !== "example-reveal",
  ).length;
  const pdfPageGroup: PdfPageEntry[] = page.blocks
    .filter((block) => isBlockOfType(block, "pdf-page"))
    .map((block) => ({
      id: block.id,
      src: block.src,
      alt: block.alt,
      pageNumber: block.pageNumber,
      width: block.width,
      height: block.height,
    }));
  const coverage = getTutorialCoverage(tutorialKey);
  const currentPrintedPages = new Set(
    pdfPageGroup.map((entry) => entry.pageNumber),
  );
  const pageCoverage = coverage
    ? coverage.pages.filter((entry) =>
        currentPrintedPages.has(entry.printedPage),
      )
    : [];
  const coverageExamples = pageCoverage.reduce(
    (sum, entry) => sum + entry.examples,
    0,
  );
  const coverageImported = pageCoverage.reduce(
    (sum, entry) => sum + entry.imported,
    0,
  );
  const coverageDeferred = pageCoverage.reduce(
    (sum, entry) => sum + entry.deferred,
    0,
  );
  const uncoveredItems = pageCoverage.flatMap((entry) =>
    entry.items
      .filter((item) => item.status !== "verified")
      .map((item) => ({ ...item, printedPage: entry.printedPage })),
  );
  const coverageNeedsReview = uncoveredItems.filter(
    (item) => item.status === "needs-review",
  ).length;
  const { prev, next } = getPageNeighbours(index, pageId);

  const keypointPaths = resolveTutorialKeypointPaths(tutorialKey, pageId);
  const allOutlinePaths = [
    ...new Set(
      index.outlinePages.flatMap((entry) =>
        resolveTutorialKeypointPaths(tutorialKey, entry.id),
      ),
    ),
  ];
  // 申论没有行测报告树（moduleName=null）：不查报告、不显示 badge，也不伪造考点。
  const tutorialContext = definition.moduleName
    ? loadTutorialContext(allOutlinePaths, definition.moduleName)
    : null;
  const overall = tutorialContext?.overall ?? null;
  const chapterBadges = keypointPaths.flatMap((path) => {
    const badge = tutorialContext?.byPath[path];
    return badge && badge.n > 0 && badge.accuracy !== null ? [badge] : [];
  });

  const outlineChapterBadges: Record<string, OutlineChapterBadge[]> = {};
  for (const entry of index.outlinePages) {
    const badges = resolveTutorialKeypointPaths(tutorialKey, entry.id).flatMap(
      (path) => {
        const badge = tutorialContext?.byPath[path];
        if (!badge || badge.n === 0 || badge.accuracy === null) return [];
        return [
          {
            path: badge.path,
            label: badge.path.split(" > ").at(-1) ?? badge.path,
            n: badge.n,
            accuracy: badge.accuracy,
            target: badge.target,
          },
        ];
      },
    );
    if (badges.length > 0) outlineChapterBadges[entry.id] = badges;
  }

  const visibleBlocks = page.blocks.filter(
    (block) =>
      !(
        isBlockOfType(block, "shenlun-workbench") &&
        block.province &&
        province &&
        block.province !== province
      ),
  );
  const blockIds = new Set(visibleBlocks.map((block) => block.id));
  const sectionNavItems = (page.sectionNav?.items ?? []).filter((item) =>
    blockIds.has(item.targetBlockId),
  );

  return (
    <div className="space-y-4">
      <BackLink href={backHref} label={backLabel} />

      {isLegacyShenlunRoute ? (
        <div
          data-shenlun-legacy-notice
          className="rounded-card border border-accent/30 bg-accent/5 px-3 py-2 text-xs leading-5 text-muted"
        >
          申论已迁移到{" "}
          <Link href="/shenlun" className="text-accent underline decoration-line underline-offset-4">
            /shenlun
          </Link>
          ；本旧路由只保留兼容，不再作为主入口。
        </div>
      ) : null}

      <TutorialProgressProvider tutorialKey={tutorialKey}>
        <ReaderUiPreferencesProvider tutorialKey={tutorialKey}>
          <ReaderShell
          index={index}
          currentPageId={pageId}
          basePath={definition.basePath}
          prev={prev}
          next={next}
          chapterBadges={outlineChapterBadges}
          sectionNavItems={sectionNavItems}
          sourcePages={pdfPageGroup.map((entry) => ({
            blockId: entry.id,
            pageNumber: entry.pageNumber,
          }))}
          interactiveBlocks={interactiveBlocks}
          emptyStatusLabel={shenlunStatusLabel}
          guided={guidedPageStatus}
          compactOutline={compactOutline}
          wide={wide}
        >
          <ReaderToolbar
            tutorialKey={tutorialKey}
            tutorialTitle={definition.title}
            basePath={definition.basePath}
            pageId={pageId}
            interactiveBlocks={interactiveBlocks}
            prevPageId={prev?.id ?? null}
            nextPageId={next?.id ?? null}
            index={index}
            chapterBadges={outlineChapterBadges}
            compactOutline={compactOutline}
          />

          <div
            className={`tutorial-reader space-y-5 ${wide ? "reader-wide" : ""}`}
            data-reader-scale
          >
            <header className="space-y-2">
              <h1 className="break-words font-display text-xl tracking-tight">
                {page.title}
              </h1>
              {page.subtitle ? (
                <p className="text-sm leading-6 text-muted">{page.subtitle}</p>
              ) : null}
            </header>

            <QuestionIndex blocks={interactiveBlocks} />

            {page.intro && page.intro.length > 0 ? (
              <div className="rounded-card border border-line bg-surface px-4 py-3">
                <RichParagraph tokens={page.intro} />
              </div>
            ) : null}

            <details className="rounded-card border border-line bg-surface px-4 py-3 text-xs leading-5 text-subtle">
              <summary className="cursor-pointer select-none text-muted hover:text-ink">
                学习数据与来源
              </summary>
              <div className="mt-2 space-y-1">
                <p className="num">
                  {page.blocks.length} 块 · {questionCountLabel}
                  {argumentBlockCount > 0
                    ? ` · ${argumentBlockCount} 互动`
                    : ""}{" "}
                  · 快照 {formatFetchedAt(index.fetchedAt)}
                </p>

                {pageCoverage.length > 0 ? (
                  <div
                    data-source-coverage
                    className="space-y-1 border-t border-line pt-2"
                  >
                    <p className="num">
                      本页原稿{" "}
                      {pageCoverage
                        .map((entry) => `p.${entry.printedPage}`)
                        .join("、")}{" "}
                      · 共 {coverageExamples} 例 · 已导入{" "}
                      <span className="text-ink">{coverageImported}</span>
                      {coverageDeferred > 0
                        ? ` · 未导入 ${coverageDeferred}`
                        : ""}
                      {coverageNeedsReview > 0
                        ? ` · 待复核 ${coverageNeedsReview}`
                        : ""}
                    </p>
                    {uncoveredItems.length > 0 ? (
                      <details>
                        <summary className="cursor-pointer select-none text-muted hover:text-ink">
                          未导入 / 待复核 {uncoveredItems.length} 例（保留原稿页）
                        </summary>
                        <ul className="mt-1 space-y-1">
                          {uncoveredItems.map((item) => (
                            <li
                              key={`${item.printedPage}-${item.label}-${item.title}`}
                              className="flex flex-wrap items-baseline gap-x-1"
                            >
                              <span className="num text-ink">
                                p.{item.printedPage} {item.label}
                              </span>
                              <span className="text-muted">{item.title}</span>
                              <span className="text-subtle">
                                （
                                {item.reason ??
                                  (item.status === "needs-review"
                                    ? "印刷解析与复算冲突，待复核"
                                    : "未导入")}
                                ）
                              </span>
                              <SourceJump
                                source={`原稿 p.${item.printedPage}`}
                              />
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                ) : null}

                {overall && overall.accuracy !== null && overall.target !== null ? (
                  <p
                    className="text-muted"
                    title={`缺口 ${overall.gap === null ? "—" : overall.gap.toFixed(1)}pt · 快照 ${new Date(overall.capturedAt).toISOString()}`}
                  >
                    <span className="text-ink">来源：最新报告快照</span> ·{" "}
                    {definition.moduleName} n=
                    <span className="num">{overall.n ?? "—"}</span> ·{" "}
                    <span className="num text-ink">
                      {overall.accuracy.toFixed(1)}%
                    </span>{" "}
                    · 目标{" "}
                    <span className="num">
                      {Math.round(overall.target)}%
                    </span>{" "}
                    · 活跃错题{" "}
                    <span className="num text-negative">
                      {overall.activeWrong}
                    </span>
                  </p>
                ) : overall ? (
                  <p className="text-muted">
                    暂无报告数据（最新快照未含{definition.moduleName}正确率，不显示假数字）。
                  </p>
                ) : definition.moduleName ? (
                  <p className="text-muted">
                    报告数据暂不可用（数据库不可用时不显示假数字）。
                  </p>
                ) : (
                  <p className="text-muted">
                    申论不适用行测报告口径；参考答案数与同源组见作答页，不计算正确率。
                  </p>
                )}

                {chapterBadges.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {chapterBadges.map((badge) => (
                      <span
                        key={badge.path}
                        title={`${badge.path} · 缺口 ${badge.gap?.toFixed(1) ?? "—"}pt`}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted"
                      >
                        <span className="text-ink">
                          {badge.path.split(" > ").at(-1)}
                        </span>
                        <span className="num">
                          n={badge.n} · {badge.accuracy?.toFixed(1)}% · 目标{" "}
                          {Math.round(badge.target ?? 0)}%
                        </span>
                        {definition.moduleName ? (
                          <Link
                            href={moduleKeypointHref(
                              definition.moduleName,
                              badge.path,
                            )}
                            prefetch={false}
                            data-keypoint-practice
                            className="tap-control ml-0.5 inline-flex items-center text-accent hover:underline"
                          >
                            练这个考点
                          </Link>
                        ) : null}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </details>

            {sectionNavItems.length > 0 ? (
              <nav
                aria-label={page.sectionNav?.title ?? "本页导航"}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-line py-2 text-xs 2xl:hidden"
              >
                <span className="text-subtle">
                  {page.sectionNav?.title ?? "本页导航"}
                </span>
                {sectionNavItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#tutorial-block-${item.targetBlockId}`}
                    className="tap-control inline-flex items-center text-muted underline decoration-line underline-offset-4 hover:text-accent"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            ) : null}

            {visibleBlocks.map((block) => (
              <BlockRenderer
                key={block.id}
                block={block}
                tutorialKey={tutorialKey}
                pdfPageGroup={pdfPageGroup}
                guided={guided}
              />
            ))}

            <footer className="border-t border-line pt-3 text-xs leading-5 text-subtle">
              内容来源：{definition.sourceLabel}
            </footer>
          </div>
        </ReaderShell>
        </ReaderUiPreferencesProvider>
      </TutorialProgressProvider>
    </div>
  );
}
