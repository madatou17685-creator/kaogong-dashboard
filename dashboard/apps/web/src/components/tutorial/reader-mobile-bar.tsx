"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ListChecks,
  ListTree,
} from "lucide-react";
import type { TutorialIndex } from "@kg/tutorial";
import type { OutlineChapterBadge } from "@/components/tutorial/outline";
import { MobileOutlineDrawer } from "@/components/tutorial/mobile-outline-drawer";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import {
  summarizePageQuestions,
  type TutorialLearningBlock,
} from "@/lib/tutorial-learning";

/**
 * 移动阅读底栏（M35.4）
 *
 * <lg 固定底部 4 个 48px：目录、答题卡（未答/错计数）、上一页、下一页。
 * - safe-area 由外层 padding 处理；正文由 reader.css 的 .reader-mobile-pad 让位。
 * - 禅模式由 [data-reader-chrome] 隐藏；批注编辑由 html[data-annotation-editing] 隐藏。
 * - 答题卡按钮派发事件，由 QuestionIndex 展开并滚动。
 */
export function ReaderMobileBar({
  index,
  currentPageId,
  basePath,
  prevPageId,
  nextPageId,
  chapterBadges = {},
  interactiveBlocks,
  compactOutline = false,
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  prevPageId: string | null;
  nextPageId: string | null;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  interactiveBlocks: TutorialLearningBlock[];
  compactOutline?: boolean;
}) {
  const { ready, progress } = useTutorialProgress();
  const summary = useMemo(
    () => summarizePageQuestions(interactiveBlocks, progress),
    [interactiveBlocks, progress],
  );

  const practiceTotal = summary.total + summary.interactionTotal;
  const practiceUnanswered =
    summary.unanswered + (summary.interactionTotal - summary.interactionAnswered);
  const practiceWrong = summary.wrong + summary.interactionWrong;

  const indexLabel = !ready
    ? "答题卡"
    : practiceTotal === 0
      ? "答题卡，无题"
      : `答题卡，未答 ${practiceUnanswered} 题，错 ${practiceWrong} 题`;

  const itemClass =
    "inline-flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[2px] text-muted hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const labelClass = "text-2xs leading-none";
  const countClass = "num text-2xs leading-none text-subtle";

  return (
    <nav
      data-reader-mobile-bar
      data-reader-chrome
      aria-label="阅读页底部操作"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid h-16 grid-cols-4 items-center gap-1 px-2">
        <MobileOutlineDrawer
          index={index}
          currentPageId={currentPageId}
          basePath={basePath}
          chapterBadges={chapterBadges}
          compactOutline={compactOutline}
          triggerLabel="打开教程目录"
          triggerClassName={itemClass}
          triggerContent={
            <>
              <ListTree className="size-4" aria-hidden />
              <span className={labelClass}>目录</span>
            </>
          }
        />

        <button
          type="button"
          data-mobile-answer-index
          onClick={() => {
            window.dispatchEvent(new CustomEvent("kg:open-question-index"));
          }}
          aria-label={indexLabel}
          disabled={!ready || practiceTotal === 0}
          className={itemClass}
        >
          <ListChecks className="size-4" aria-hidden />
          <span className={labelClass}>答题卡</span>
          {ready && practiceTotal > 0 ? (
            <span className={countClass}>
              未答 <span className="num">{practiceUnanswered}</span> · 错{" "}
              <span className="num">{practiceWrong}</span>
            </span>
          ) : null}
        </button>

        {prevPageId ? (
          <Link
            href={`${basePath}/${prevPageId}`}
            aria-label="上一页"
            className={itemClass}
          >
            <ChevronLeft className="size-4" aria-hidden />
            <span className={labelClass}>上一页</span>
          </Link>
        ) : (
          <button
            type="button"
            disabled
            aria-label="上一页"
            className={itemClass}
          >
            <ChevronLeft className="size-4" aria-hidden />
            <span className={labelClass}>上一页</span>
          </button>
        )}

        {nextPageId ? (
          <Link
            href={`${basePath}/${nextPageId}`}
            aria-label="下一页"
            className={itemClass}
          >
            <ChevronRight className="size-4" aria-hidden />
            <span className={labelClass}>下一页</span>
          </Link>
        ) : (
          <button
            type="button"
            disabled
            aria-label="下一页"
            className={itemClass}
          >
            <ChevronRight className="size-4" aria-hidden />
            <span className={labelClass}>下一页</span>
          </button>
        )}
      </div>
    </nav>
  );
}
