"use client";

import Link from "next/link";
import { scrollIntoViewSafe } from "@/lib/motion";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type {
  RawShenlunPracticeBlock,
  ShenlunBankSource,
  ShenlunMaterial,
  ShenlunResolvedPaperProvenance,
} from "@kg/tutorial";
import { ShenlunPracticeCard } from "@/components/tutorial/shenlun-practice-card";
import { ShenlunMaterialPanel } from "@/components/shenlun/hub-material-panel";
import {
  ShenlunPaperProvenanceBadges,
  ShenlunProvenanceBadge,
  formatShenlunPaperSourceLine,
} from "@/components/shenlun/shenlun-provenance";
import { useShenlunAnnotations } from "@/components/shenlun/use-shenlun-annotations";
import { useShenlunPaperSessions } from "@/components/shenlun/use-shenlun-paper-session";
import { useShenlunQueue } from "@/components/shenlun/use-shenlun-queue";
import { formatShenlunPaperElapsed } from "@/lib/shenlun-paper-session";
import { cn } from "@/lib/cn";
import {
  resolveShenlunEvidenceVisibility,
  type ShenlunStageChange,
  type ShenlunWritingStage,
} from "@/lib/shenlun-review-layout";
import { resolveShenlunMaterialLocate } from "@/lib/shenlun-answer-layout";

export interface ShenlunBankNeighborsView {
  previousQuestionId: string | null;
  nextQuestionId: string | null;
  index: number;
  total: number;
}

const ORDINALS = ["一", "二", "三", "四", "五", "六"];
const DESKTOP_MATERIAL_QUERY = "(min-width: 1280px)";

function subscribeDesktopMaterial(callback: () => void): () => void {
  const media = window.matchMedia(DESKTOP_MATERIAL_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getDesktopMaterialSnapshot(): boolean {
  return window.matchMedia(DESKTOP_MATERIAL_QUERY).matches;
}

function getDesktopMaterialServerSnapshot(): boolean {
  return false;
}

function originLabel(source: ShenlunBankSource): string {
  return source.answerOrigin === "public-analysis"
    ? "网络公开解析 · 非粉笔官方"
    : "粉笔题库";
}

function OriginBadge({ source }: { source: ShenlunBankSource }) {
  return (
    <span
      data-shenlun-origin={source.answerOrigin}
      className={cn(
        "rounded-md border px-1.5 py-0.5 text-2xs",
        source.answerOrigin === "public-analysis"
          ? "border-line text-ink"
          : "border-line text-subtle",
      )}
    >
      {originLabel(source)}
    </span>
  );
}

/**
 * 一站式作答页外壳（M22.2 / M24.1 / M24.2）
 *
 * 桌面 ≥1280：左侧 sticky 材料栏 + 右侧作答卡。
 * <1280 或专注模式：材料栏不渲染，材料收进底部抽屉。
 * 写作期不向材料栏传证据；提交后才高亮，并由 practice card 上报 stage。
 */
export function HubAnswerWorkspace({
  block,
  year,
  provinceLabel,
  source,
  answerNote,
  paperMaterials,
  neighbors,
  materialMode = "inline",
  fromPaper = false,
  fromBank = false,
  fromQueue = false,
  bankHref = null,
  originSuffix = "",
  provenance = null,
}: {
  block: RawShenlunPracticeBlock;
  year: number;
  /** 当前题所属省份标签，如「江苏 A」「浙江 A」。 */
  provinceLabel: string;
  source: ShenlunBankSource;
  answerNote: string | null;
  paperMaterials: readonly ShenlunMaterial[];
  neighbors: ShenlunBankNeighborsView;
  materialMode?: "link" | "inline";
  /** 从整卷会话进入；保留 ?from=paper，并显示会话条。 */
  fromPaper?: boolean;
  /** 从题库进入；提供回题库链接与筛选后缀。 */
  fromBank?: boolean;
  /** 从连续训练队列进入；显示队列条并用队列下一题。 */
  fromQueue?: boolean;
  bankHref?: string | null;
  /** 题库来源的 query 后缀（含 ?），用于上一题/下一题保留筛选。 */
  originSuffix?: string;
  /** 卷级展示来源；旧 manifest 没有 provenance 时为 null。 */
  provenance?: ShenlunResolvedPaperProvenance | null;
}) {
  const [open, setOpen] = useState(false);
  const isDesktop = useSyncExternalStore(
    subscribeDesktopMaterial,
    getDesktopMaterialSnapshot,
    getDesktopMaterialServerSnapshot,
  );
  const isEssay =
    block.rubric.reviewMode === "essay" || (block.maxScore ?? 0) >= 40;
  const [focusMode, setFocusMode] = useState(isEssay);
  const [stage, setStage] = useState<ShenlunWritingStage>("write");
  const { ready: sessionReady, sessions, touch } = useShenlunPaperSessions();
  const queue = useShenlunQueue();
  const annotationController = useShenlunAnnotations(
    `${block.paperId}/${block.questionId}`,
  );
  const activePaperSession = sessions.active[block.paperId] ?? null;
  const inPaperSession = fromPaper || activePaperSession !== null;
  const paperLinkSuffix = inPaperSession ? "?from=paper" : "";
  const navSuffix = fromBank ? originSuffix : paperLinkSuffix;
  const currentQuestionKey = `${block.paperId}/${block.questionId}`;
  const queueItems = queue.queue?.items ?? [];
  const queueIndex = queueItems.indexOf(currentQuestionKey);
  const queueActive = fromQueue && queue.queue !== null && queueIndex >= 0;
  const queueQuestionHref = (questionKey: string): string => {
    const [paperId, questionId] = questionKey.split("/");
    return `/shenlun/q/${paperId}/${questionId}?from=queue`;
  };
  const queuePrevious = queueActive ? queueItems[queueIndex - 1] ?? null : null;
  const queueNext = queueActive ? queueItems[queueIndex + 1] ?? null : null;
  const previousHref = queueActive
    ? queuePrevious
      ? queueQuestionHref(queuePrevious)
      : null
    : neighbors.previousQuestionId
      ? `/shenlun/q/${block.paperId}/${neighbors.previousQuestionId}${navSuffix}`
      : null;
  const nextHref = queueActive
    ? queueNext
      ? queueQuestionHref(queueNext)
      : null
    : neighbors.nextQuestionId
      ? `/shenlun/q/${block.paperId}/${neighbors.nextQuestionId}${navSuffix}`
      : null;
  const [sessionNow, setSessionNow] = useState(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const pendingLocateRef = useRef<string | null>(null);
  const wasOpenRef = useRef(false);

  const basePath = `/shenlun/q/${block.paperId}/${block.questionId}`;
  const allEvidenceParagraphIds = useMemo(
    () =>
      block.rubric.points.flatMap((point) =>
        point.materialEvidence.map((evidence) => evidence.paragraphId),
      ),
    [block.rubric.points],
  );
  const visibleEvidenceParagraphIds = useMemo(
    () =>
      resolveShenlunEvidenceVisibility({
        stage,
        evidenceParagraphIds: allEvidenceParagraphIds,
      }),
    [allEvidenceParagraphIds, stage],
  );
  const questionMaterialIds = block.materials.map(
    (material) => material.materialId,
  );
  const showAside = isDesktop && !focusMode;
  const showBottomBar = !isDesktop || stage === "review";

  useEffect(() => {
    if (!activePaperSession) return;
    setSessionNow(Date.now());
    const timer = window.setInterval(() => setSessionNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activePaperSession?.sessionId]);

  useEffect(() => {
    setFocusMode(isEssay);
  }, [block.paperId, block.questionId, isEssay]);

  useEffect(() => {
    if (showAside) setOpen(false);
  }, [showAside]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeRef.current?.focus();
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const root = panelRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.getClientRects().length > 0 ||
          element === document.activeElement,
      );
      if (focusables.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      if (!root.contains(current) || current === root) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey) {
        if (current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const handleStageChange = useCallback((change: ShenlunStageChange) => {
    setStage(change.stage);
  }, []);

  const handleSubmitted = useCallback(() => {
    touch(block.paperId, block.questionId);
  }, [block.paperId, block.questionId, touch]);

  const scrollToParagraph = useCallback((paragraphId: string) => {
    if (paragraphId.length === 0) return;
    const target = document.getElementById(`shenlun-paragraph-${paragraphId}`);
    if (!target) return;
    scrollIntoViewSafe(target, { block: "center" });
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    window.requestAnimationFrame(() =>
      target.focus({ preventScroll: true }),
    );
  }, []);

  const handleLocateMaterial = useCallback(
    (paragraphId: string) => {
      const resolved = resolveShenlunMaterialLocate({
        drawerAvailable: !showAside,
        paragraphId,
      });
      if (resolved.kind === "open-drawer") {
        if (open) {
          scrollToParagraph(resolved.paragraphId);
          return;
        }
        pendingLocateRef.current = resolved.paragraphId;
        setOpen(true);
        return;
      }
      scrollToParagraph(resolved.paragraphId);
    },
    [open, scrollToParagraph, showAside],
  );

  useEffect(() => {
    if (!open) return;
    const paragraphId = pendingLocateRef.current;
    if (!paragraphId) return;
    pendingLocateRef.current = null;
    const timer = window.setTimeout(
      () => scrollToParagraph(paragraphId),
      40,
    );
    return () => window.clearTimeout(timer);
  }, [open, scrollToParagraph]);

  const focusReviewAction = useCallback((selector: string) => {
    const target = document.querySelector<HTMLButtonElement>(selector);
    if (!target) {
      scrollIntoViewSafe(document.getElementById("shenlun-review-actions"), {
        block: "start",
      });
      return;
    }
    scrollIntoViewSafe(target, { block: "center" });
    target.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className="pb-10"
      style={
        showBottomBar
          ? {
              paddingBottom:
                "calc(6rem + env(safe-area-inset-bottom, 0px))",
              scrollPaddingBottom:
                "calc(6rem + env(safe-area-inset-bottom, 0px))",
            }
          : undefined
      }
    >
      {sessionReady && (activePaperSession || fromPaper) ? (
        <div
          data-shenlun-paper-session-bar
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-card border border-accent/30 bg-accent/5 px-3 py-2 text-xs"
        >
          <span className="text-muted">
            {activePaperSession ? (
              <>
                整卷会话 · 第{" "}
                <span className="num text-ink">
                  {neighbors.index}/{neighbors.total}
                </span>{" "}
                题 · 已用时{" "}
                <span data-shenlun-paper-elapsed className="num text-ink">
                  {formatShenlunPaperElapsed(
                    activePaperSession.startedAt,
                    sessionNow > 0 ? sessionNow : activePaperSession.startedAt,
                  )}
                </span>
              </>
            ) : (
              "整卷会话 · 未开始"
            )}
          </span>
          <Link
            href={`/shenlun/papers/${block.paperId}`}
            prefetch={false}
            className="tap-control inline-flex items-center text-xs text-accent underline decoration-line underline-offset-4 hover:text-ink"
          >
            整卷概览
          </Link>
        </div>
      ) : null}
      {queueActive && queue.queue ? (
        <div
          data-shenlun-queue-bar
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-3 py-2 text-2xs"
        >
          <span className="text-muted">
            连续训练{" "}
            <b className="num text-ink">
              {queueIndex + 1}/{queue.queue.items.length}
            </b>{" "}
            题
            {queue.queue.label ? (
              <span className="ml-2 text-subtle">{queue.queue.label}</span>
            ) : null}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {previousHref ? (
              <Link
                href={previousHref}
                prefetch={false}
                data-shenlun-queue-prev
                className="tap-control text-accent underline decoration-line underline-offset-4 hover:text-ink"
              >
                上一题
              </Link>
            ) : null}
            {nextHref ? (
              <Link
                href={nextHref}
                prefetch={false}
                data-shenlun-queue-next
                className="tap-control text-accent underline decoration-line underline-offset-4 hover:text-ink"
              >
                下一题
              </Link>
            ) : (
              <Link
                href="/shenlun/review?tab=weak"
                prefetch={false}
                onClick={queue.clear}
                className="tap-control text-accent underline decoration-line underline-offset-4 hover:text-ink"
              >
                完成队列
              </Link>
            )}
            <button
              type="button"
              onClick={queue.clear}
              data-shenlun-queue-end
              className="tap-control text-subtle underline decoration-line underline-offset-4 hover:text-ink"
            >
              结束
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {fromBank && bankHref ? (
              <Link
                href={bankHref}
                prefetch={false}
                data-shenlun-back-bank
                className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
              >
                <ChevronLeft className="size-3" aria-hidden />
                回题库
              </Link>
            ) : null}
            <Link
              href={`/shenlun/papers/${block.paperId}`}
              prefetch={false}
              className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
            >
              <ChevronLeft className="size-3" aria-hidden />
              {block.paperTitle}
            </Link>
          </div>
          <div className="mt-1 min-w-0">
            <h1 className="break-words text-base font-semibold text-ink">
              {block.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">
                {year} {provinceLabel} · 第
                {ORDINALS[block.ordinal - 1] ?? block.ordinal}题
              </span>
              <span className="text-xs text-subtle">
                {block.questionType}
              </span>
              <span className="num text-xs text-muted">
                {block.maxScore ?? "—"} 分
              </span>
              <span className="num text-xs text-muted">
                {block.wordLimit?.label ?? "—"}
              </span>
              <OriginBadge source={source} />
              <span className="num text-2xs text-subtle">
                {neighbors.index}/{neighbors.total}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!showAside ? (
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              data-shenlun-material-trigger
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              看材料
            </button>
          ) : null}
          {previousHref ? (
            <Link
              href={previousHref}
              prefetch={false}
              className="tap-control inline-flex min-h-9 items-center gap-0.5 rounded-lg border border-line px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
            >
              <ChevronLeft className="size-3" aria-hidden />
              上一题
            </Link>
          ) : (
            <span className="inline-flex min-h-9 items-center rounded-lg border border-line px-2.5 text-xs text-subtle opacity-50">
              上一题
            </span>
          )}
          {nextHref ? (
            <Link
              href={nextHref}
              prefetch={false}
              className="tap-control inline-flex min-h-9 items-center gap-0.5 rounded-lg border border-line px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
            >
              下一题
              <ChevronRight className="size-3" aria-hidden />
            </Link>
          ) : (
            <span className="inline-flex min-h-9 items-center rounded-lg border border-line px-2.5 text-xs text-subtle opacity-50">
              下一题
            </span>
          )}
        </div>
      </div>

      <div
        className={cn(
          "mt-4 grid gap-4",
          showAside
            ? "grid-cols-[minmax(0,380px)_minmax(0,1fr)]"
            : "grid-cols-1",
        )}
      >
        {showAside ? (
          <aside aria-label="给定资料">
            <div className="sticky top-16 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-card border border-line bg-surface p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">给定资料</h2>
                <span className="text-2xs text-subtle">
                  {block.rubric.reviewMode === "essay"
                    ? `作文题 · 全卷 ${paperMaterials.length} 份`
                    : `本题 ${questionMaterialIds.length} 份 · 全卷 ${paperMaterials.length} 份`}
                </span>
              </div>
              <ShenlunMaterialPanel
                materials={paperMaterials}
                questionMaterialIds={questionMaterialIds}
                evidenceParagraphIds={visibleEvidenceParagraphIds}
                showAll={block.rubric.reviewMode === "essay"}
                showEvidenceLegend={stage === "review"}
                annotationController={annotationController}
                annotationPresentation="anchored"
              />
            </div>
          </aside>
        ) : null}

        <div className="min-w-0 space-y-4">
          <ShenlunPracticeCard
            block={block}
            tutorialKey="shenlun"
            basePath={basePath}
            materialMode={materialMode}
            focusEnabled
            focusMode={focusMode}
            onToggleFocusMode={() => setFocusMode((value) => !value)}
            onStageChange={handleStageChange}
            onLocateMaterial={handleLocateMaterial}
            onSubmitted={handleSubmitted}
            referenceYear={year}
            answerOrigin={source.answerOrigin}
          />

          <section className="rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">
                参考答案说明（解析）
              </h2>
              <span className="text-2xs text-subtle">
                据参考答案整理，非官方评分标准
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p className="text-xs leading-5 text-subtle">
                {formatShenlunPaperSourceLine({
                  year,
                  provinceLabel,
                  paperTitle: block.paperTitle,
                  sourceQuestionLabel: source.sourceQuestionLabel,
                  volume: source.volume,
                  sourceKind: provenance?.sourceKind ?? null,
                })}
              </p>
              <ShenlunPaperProvenanceBadges
                sourceKind={provenance?.sourceKind ?? null}
                answerSourceKind={provenance?.answerSourceKind ?? null}
              />
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              答案：{originLabel(source)}
            </p>
            {provenance?.notes ? (
              <p className="mt-1 text-2xs leading-5 text-subtle">
                {provenance.notes}
              </p>
            ) : null}
            {source.answerOriginNote ? (
              <p className="mt-1 text-xs leading-5 text-muted">
                {source.answerOriginNote}
              </p>
            ) : null}
            {stage === "review" ? (
              answerNote ? (
                <details className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2">
                  <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
                    展开参考答案解析与点评
                  </summary>
                  <pre className="mt-2 max-h-[28rem] overflow-y-auto whitespace-pre-wrap font-sans text-[12px] leading-6 text-muted">
                    {answerNote}
                  </pre>
                </details>
              ) : (
                <p className="mt-3 text-xs text-subtle">
                  本题暂无结构点评。
                </p>
              )
            ) : (
              <p className="mt-3 text-xs text-subtle">
                提交后显示参考答案解析与点评。
              </p>
            )}
          </section>
        </div>
      </div>

      {showBottomBar ? (
        <div
          data-shenlun-sticky-bar
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 px-3 pt-2 backdrop-blur"
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.5rem)",
          }}
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            {stage === "write" ? (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line bg-surface-2 px-2 text-xs text-muted hover:text-ink"
              >
                材料
              </button>
            ) : null}
            {previousHref ? (
              <Link
                href={previousHref}
                prefetch={false}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-0.5 rounded-lg border border-line bg-surface-2 px-2 text-xs text-muted hover:text-ink"
              >
                <ChevronLeft className="size-3" aria-hidden />
                上一题
              </Link>
            ) : (
              <span className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line bg-surface-2 px-2 text-xs text-subtle opacity-50">
                上一题
              </span>
            )}
            {nextHref ? (
              <Link
                href={nextHref}
                prefetch={false}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-0.5 rounded-lg border border-line bg-surface-2 px-2 text-xs text-muted hover:text-ink"
              >
                下一题
                <ChevronRight className="size-3" aria-hidden />
              </Link>
            ) : queueActive ? (
              <Link
                href="/shenlun/review?tab=weak"
                prefetch={false}
                onClick={queue.clear}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-0.5 rounded-lg border border-accent/40 bg-accent/10 px-2 text-xs text-accent"
              >
                完成队列
              </Link>
            ) : fromBank && bankHref ? (
              <Link
                href={bankHref}
                prefetch={false}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-0.5 rounded-lg border border-accent/40 bg-accent/10 px-2 text-xs text-accent"
              >
                回题库
              </Link>
            ) : (
              <Link
                href={`/shenlun/papers/${block.paperId}`}
                prefetch={false}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-0.5 rounded-lg border border-accent/40 bg-accent/10 px-2 text-xs text-accent"
              >
                回整卷
              </Link>
            )}
            {stage === "review" ? (
              <>
                <button
                  type="button"
                  onClick={() => focusReviewAction("[data-shenlun-rewrite]")}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-accent/40 bg-accent/10 px-2 text-xs text-accent"
                >
                  改写
                </button>
                <button
                  type="button"
                  onClick={() => focusReviewAction("[data-shenlun-retest]")}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-line bg-surface-2 px-2 text-xs text-muted hover:text-ink"
                >
                  重做
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shenlun-material-title"
            tabIndex={-1}
            data-shenlun-material-dialog
            className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-xl border-t border-line bg-canvas"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2
                id="shenlun-material-title"
                className="text-sm font-semibold text-ink"
              >
                给定资料
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭材料"
                className="inline-flex size-8 items-center justify-center rounded-card text-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <ShenlunMaterialPanel
                materials={paperMaterials}
                questionMaterialIds={questionMaterialIds}
                evidenceParagraphIds={visibleEvidenceParagraphIds}
                showAll={block.rubric.reviewMode === "essay"}
                showEvidenceLegend={stage === "review"}
                annotationController={annotationController}
                annotationPresentation="bottom"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
