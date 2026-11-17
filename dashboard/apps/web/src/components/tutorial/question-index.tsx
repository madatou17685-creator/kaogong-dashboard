"use client";

import { useEffect, useMemo, useState } from "react";
import { scrollIntoViewSafe } from "@/lib/motion";
import { ChevronDown, Star } from "lucide-react";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import {
  formatDurationMs,
  summarizePageLearning,
  summarizePageQuestions,
  type QuestionIndexStatus,
  type TutorialLearningBlock,
} from "@/lib/tutorial-learning";
import { cn } from "@/lib/cn";

/**
 * 页内答题卡（M34.3）
 *
 * - 只列 `example-reveal`；argument-structure / argument-sort 作为互动块
 *   单独计数，不混入题目卡。
 * - 状态取当前 answers：未做 / 正确 / 错误；收藏单独星标。
 * - 筛选：全部 / 未做 / 错题；计数与 summarizePageLearning 的 example 口径一致。
 * - 点击 chip 滚动到 block 并聚焦；不改题序、不改 block id。
 * - 移动端默认折叠，≥sm 常显。
 */

type QuestionFilter = "all" | "unanswered" | "wrong";

const FILTERS: Array<{ id: QuestionFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "unanswered", label: "未做" },
  { id: "wrong", label: "错题" },
];

function statusClass(status: QuestionIndexStatus): string {
  if (status === "correct") {
    return "border-positive/40 bg-positive/10 text-positive";
  }
  if (status === "wrong") {
    return "border-negative/40 bg-negative/10 text-negative";
  }
  return "border-line bg-surface-2 text-muted hover:border-accent/40 hover:text-ink";
}

export function QuestionIndex({
  blocks,
}: {
  blocks: TutorialLearningBlock[];
}) {
  const { ready, progress } = useTutorialProgress();
  const summary = useMemo(
    () => summarizePageQuestions(blocks, progress),
    [blocks, progress],
  );
  const learning = useMemo(
    () => summarizePageLearning(blocks, progress),
    [blocks, progress],
  );
  const [filter, setFilter] = useState<QuestionFilter>("all");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const openFromBar = () => {
      setOpen(true);
      window.requestAnimationFrame(() => {
        scrollIntoViewSafe(document.getElementById("tutorial-question-index"), {
          block: "start",
        });
      });
    };
    window.addEventListener("kg:open-question-index", openFromBar);
    return () =>
      window.removeEventListener("kg:open-question-index", openFromBar);
  }, []);

  const practiceTotal = summary.total + summary.interactionTotal;
  const practiceAnswered = summary.answered + summary.interactionAnswered;
  const practiceUnanswered =
    summary.unanswered + (summary.interactionTotal - summary.interactionAnswered);
  const practiceWrong = summary.wrong + summary.interactionWrong;

  if (!ready || practiceTotal === 0) return null;

  const counts: Record<QuestionFilter, number> = {
    all: practiceTotal,
    unanswered: practiceUnanswered,
    wrong: practiceWrong,
  };
  const matchesFilter = (status: QuestionIndexStatus): boolean => {
    if (filter === "unanswered") return status === "unanswered";
    if (filter === "wrong") return status === "wrong";
    return true;
  };
  const visible = summary.items.filter((item) => matchesFilter(item.status));
  const visibleInteractions = summary.interactions.filter((item) =>
    matchesFilter(item.status),
  );

  const jump = (blockId: string) => {
    const target = document.getElementById(`tutorial-block-${blockId}`);
    if (!target) return;
    scrollIntoViewSafe(target, { block: "start" });
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    target.focus({ preventScroll: true });
  };

  return (
    <section
      id="tutorial-question-index"
      data-question-index
      aria-label="本页答题卡"
      className="scroll-mt-40 rounded-card border border-line bg-surface px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-muted">
          <span className="font-medium text-ink">答题卡</span>
          <span className="mx-1.5 text-subtle">·</span>
          <span className="num">
            已答 {practiceAnswered}/{practiceTotal}
          </span>
          <span className="mx-1.5 text-subtle">·</span>
          <span className="num">
            例题 {summary.answered}/{summary.total}
          </span>
          {summary.interactionTotal > 0 ? (
            <>
              <span className="mx-1.5 text-subtle">·</span>
              <span className="num">
                互动 {summary.interactionAnswered}/{summary.interactionTotal}
              </span>
            </>
          ) : null}
          {practiceWrong > 0 ? (
            <>
              <span className="mx-1.5 text-subtle">·</span>
              <span className="num text-negative">错 {practiceWrong}</span>
            </>
          ) : null}
          {learning.timedAttempts > 0 ? (
            <>
              <span className="mx-1.5 text-subtle">·</span>
              <span className="num" data-page-duration>
                本页用时 {formatDurationMs(learning.totalDurationMs)}
              </span>
            </>
          ) : null}
        </p>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="tutorial-question-index-panel"
          className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-2xs text-muted hover:bg-surface-2 hover:text-ink sm:hidden"
        >
          {open ? "收起" : "展开"}
          <ChevronDown
            className={cn("size-3 transition-transform motion-reduce:transition-none", open ? "rotate-180" : "")}
            aria-hidden
          />
        </button>
      </div>

      <div
        id="tutorial-question-index-panel"
        className={cn("mt-2", open ? "block" : "hidden sm:block")}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((entry) => {
            const active = entry.id === filter;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setFilter(entry.id)}
                aria-pressed={active}
                data-question-index-filter={entry.id}
                className={cn(
                  "rounded-md border px-2 py-1 text-2xs",
                  active
                    ? "border-accent/40 bg-accent/10 text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {entry.label}
                <span className="ml-1 num">{counts[entry.id]}</span>
              </button>
            );
          })}
        </div>

        {visible.length === 0 && visibleInteractions.length === 0 ? (
          <p className="mt-2 text-2xs text-subtle">
            {filter === "wrong"
              ? "当前没有错题；历史答题记录仍保留在复习中心。"
              : "没有符合条件的题目。"}
          </p>
        ) : (
          <>
            {visible.length > 0 ? (
              <ol className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5">
                {visible.map((item) => (
                  <li key={item.blockId}>
                    <button
                      type="button"
                      onClick={() => jump(item.blockId)}
                      data-question-index-item={item.status}
                      data-block-id={item.blockId}
                      title={item.title ?? item.blockId}
                      aria-label={`第 ${item.ordinal} 题，${
                        item.status === "correct"
                          ? "已答对"
                          : item.status === "wrong"
                            ? "已答错"
                            : "未做"
                      }`}
                      className={cn(
                        "relative inline-flex h-8 w-full items-center justify-center rounded-md border text-xs font-medium num",
                        statusClass(item.status),
                      )}
                    >
                      {item.ordinal}
                      {item.favorite ? (
                        <Star
                          className="absolute -right-0.5 -top-0.5 size-3 fill-warning text-warning"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}

            {visibleInteractions.length > 0 ? (
              <div className="mt-3">
                <p className="text-2xs text-subtle">互动</p>
                <ol className="mt-1.5 flex flex-wrap gap-1.5">
                  {visibleInteractions.map((item) => (
                    <li key={item.blockId}>
                      <button
                        type="button"
                        onClick={() => jump(item.blockId)}
                        data-question-index-item={item.status}
                        data-interaction-kind={item.blockType}
                        data-block-id={item.blockId}
                        title={item.title ?? item.blockId}
                        aria-label={`${item.label} ${item.ordinal}，${
                          item.status === "correct"
                            ? "已答对"
                            : item.status === "wrong"
                              ? "已答错"
                              : "未做"
                        }`}
                        className={cn(
                          "relative inline-flex h-8 items-center justify-center rounded-md border px-2 text-2xs font-medium",
                          statusClass(item.status),
                        )}
                      >
                        {item.label}
                        {item.ordinal}
                        {item.favorite ? (
                          <Star
                            className="absolute -right-0.5 -top-0.5 size-3 fill-warning text-warning"
                            aria-hidden
                          />
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
