"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  ClipboardList,
  NotebookPen,
  Star,
} from "lucide-react";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import {
  TUTORIAL_ERROR_TAGS,
  filterReviewItemsByErrorTag,
  formatReviewDueLabel,
  formatReviewScheduledLabel,
  formatTutorialTime,
  type TutorialErrorTag,
  type TutorialLearningCatalog,
  type TutorialReviewCollection,
  type TutorialReviewItem,
  type TutorialReviewKind,
} from "@/lib/tutorial-learning";
import { cn } from "@/lib/cn";

const TABS: Array<{ kind: TutorialReviewKind; label: string }> = [
  { kind: "pending", label: "待复习" },
  { kind: "scheduled", label: "已排期" },
  { kind: "favorite", label: "收藏题目" },
  { kind: "note", label: "我的笔记" },
  { kind: "bookmark", label: "页面书签" },
];

const EMPTY_TEXT: Record<TutorialReviewKind, string> = {
  pending:
    "今天没有到期复习：答错的题会立即到期，答对后按 3/7/14 天排期。",
  scheduled: "没有已排期的题：答对后才会进入下次复习日期。",
  favorite: "还没有收藏题目。在题卡右上角点星标即可收藏。",
  note: "还没有笔记。题卡右上角的笔记按钮和普通内容块都可以写。",
  bookmark: "还没有页面书签。阅读页工具条的「书签」会出现在这里。",
};

function typeLabel(type: string | null): string {
  if (type === "example-reveal") return "例题";
  if (type === "argument-structure") return "结构拆解";
  if (type === "argument-sort") return "分类互动";
  if (type === "step-drill") return "分步推演";
  if (type === "calc-input") return "估算填空";
  return type ?? "互动块";
}

function tabCount(
  kind: TutorialReviewKind,
  review: TutorialReviewCollection,
  tutorialFilter: string,
): number {
  const matches = (item: TutorialReviewItem): boolean =>
    tutorialFilter === "all" || item.tutorialKey === tutorialFilter;
  return (
    reviewItems(kind, review).filter(matches).length +
    review.orphan.filter((item) => item.kind === kind && matches(item)).length
  );
}

function reviewItems(
  kind: TutorialReviewKind,
  review: TutorialReviewCollection,
): TutorialReviewItem[] {
  if (kind === "pending") return review.due;
  if (kind === "scheduled") return review.scheduled;
  if (kind === "favorite") return review.favorites;
  if (kind === "note") return review.notes;
  return review.bookmarks;
}

function ReviewItemCard({
  item,
  now,
}: {
  item: TutorialReviewItem;
  now: number;
}) {
  const isDue = item.kind === "pending";
  const isScheduled = item.kind === "scheduled";
  const dueLabel =
    item.dueAt === null
      ? null
      : isDue
        ? formatReviewDueLabel(item.dueAt, now)
        : isScheduled
          ? formatReviewScheduledLabel(item.dueAt, now)
          : null;
  const content = (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
        <span className="text-muted">{item.tutorialTitle}</span>
        {item.pageTitle ? (
          <>
            <span aria-hidden>·</span>
            <span>
              {item.pageNumber ? `第 ${item.pageNumber} 页 · ` : ""}
              {item.pageTitle}
            </span>
          </>
        ) : null}
        {item.blockType ? (
          <>
            <span aria-hidden>·</span>
            <span>{typeLabel(item.blockType)}</span>
          </>
        ) : null}
        {isDue ? (
          <span className="rounded-md border border-negative/30 bg-negative/5 px-1 text-negative">
            {dueLabel ?? "最近答错"}
          </span>
        ) : null}
        {isScheduled ? (
          <span className="rounded-md border border-line bg-surface-2 px-1 text-muted">
            {dueLabel ?? "已排期"}
          </span>
        ) : null}
        {item.kind === "favorite" ? (
          <span className="inline-flex items-center gap-0.5 text-warning">
            <Star className="size-3 fill-warning" aria-hidden />
            已收藏
          </span>
        ) : null}
        {item.kind === "bookmark" ? (
          <span className="inline-flex items-center gap-0.5 text-warning">
            <Bookmark className="size-3" aria-hidden />
            页面书签
          </span>
        ) : null}
      </div>

      <p className="mt-1 break-words text-sm font-medium text-ink">
        {item.kind === "bookmark"
          ? item.pageTitle ?? "页面"
          : item.blockTitle ?? item.blockId ?? "未命名内容"}
      </p>

      {item.source ? (
        <p className="mt-0.5 text-xs text-muted">{item.source}</p>
      ) : null}

      {isDue || isScheduled ? (
        <p className="mt-1 text-xs num text-subtle">
          尝试 {item.attemptCount} 次 · 最近作答{" "}
          {formatTutorialTime(item.lastAttemptAt)}
        </p>
      ) : null}

      {isDue || isScheduled ? (
        <p className="mt-1 flex flex-wrap items-center gap-1 text-2xs">
          <span className="text-subtle">错因</span>
          {item.errorTags.length > 0 ? (
            item.errorTags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-accent/30 bg-accent/5 px-1 text-accent"
              >
                {tag}
              </span>
            ))
          ) : (
            <span className="text-subtle">未记错因</span>
          )}
        </p>
      ) : null}

      {item.kind === "note" && item.noteText ? (
        <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-6 text-muted line-clamp-3">
          {item.noteText}
        </p>
      ) : null}

      {item.href ? (
        <span className="mt-2 inline-flex items-center gap-1 text-xs text-accent">
          回到源位置
          <ChevronRight className="size-3" aria-hidden />
        </span>
      ) : null}
    </>
  );

  if (!item.href) {
    return (
      <div className="rounded-card border border-dashed border-line bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
          <span className="text-muted">{item.tutorialTitle}</span>
          <span className="rounded-md border border-line px-1 text-subtle">
            无法定位（保留本地记录）
          </span>
        </div>
        <p className="mt-1 break-all text-xs text-muted">
          原始 id：{item.orphanId}
        </p>
        {item.noteText ? (
          <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-6 text-muted line-clamp-3">
            {item.noteText}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      prefetch={false}
      className="block rounded-card border border-line bg-surface p-3 transition-colors hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {content}
    </Link>
  );
}

export function ReviewCenter({
  catalog,
  initialTutorial = null,
  initialTab = "pending",
}: {
  catalog: TutorialLearningCatalog;
  initialTutorial?: string | null;
  initialTab?: TutorialReviewKind;
}) {
  const { ready, review } = useTutorialLearning(catalog);
  const [tab, setTab] = useState<TutorialReviewKind>(initialTab);
  const [errorTag, setErrorTag] = useState<TutorialErrorTag | "all">("all");
  const [now] = useState(() => Date.now());
  const [tutorialFilter, setTutorialFilter] = useState(() =>
    initialTutorial &&
    catalog.tutorials.some(
      (tutorial) =>
        tutorial.tutorialKey === initialTutorial && tutorial.available,
    )
      ? initialTutorial
      : "all",
  );

  const availableTutorials = useMemo(
    () => catalog.tutorials.filter((tutorial) => tutorial.available),
    [catalog],
  );

  const matchesFilter = (item: TutorialReviewItem): boolean =>
    tutorialFilter === "all" || item.tutorialKey === tutorialFilter;

  const tabItems = reviewItems(tab, review).filter(matchesFilter);
  const tabOrphans = review.orphan.filter(
    (item) => item.kind === tab && matchesFilter(item),
  );
  const showErrorFilter = tab === "pending" || tab === "scheduled";
  const activeErrorTag = showErrorFilter ? errorTag : "all";
  const visibleItems = filterReviewItemsByErrorTag(tabItems, activeErrorTag);
  const visibleOrphans = filterReviewItemsByErrorTag(
    tabOrphans,
    activeErrorTag,
  );

  const tagCounts = new Map<TutorialErrorTag, number>();
  for (const tag of TUTORIAL_ERROR_TAGS) tagCounts.set(tag, 0);
  if (showErrorFilter) {
    for (const item of [...tabItems, ...tabOrphans]) {
      for (const tag of item.errorTags) {
        if (tagCounts.has(tag)) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }
  }
  const tabItemCount = tabItems.length + tabOrphans.length;
  const filteredEmpty =
    tabItemCount > 0 && visibleItems.length + visibleOrphans.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/tutorials"
            className="tap-control inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            教程列表
          </Link>
          <h1 className="text-xl font-semibold tracking-tight">复习中心</h1>
          <p className="text-xs leading-5 text-muted">
            待复习按到期时间排序：答错立即到期，答对后 3/7/14 天再复习；
            收藏、笔记和书签只读本机进度，不上传。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor="review-tutorial-filter"
            className="text-xs text-subtle"
          >
            教程
          </label>
          <select
            id="review-tutorial-filter"
            data-review-tutorial-filter
            value={tutorialFilter}
            onChange={(event) => setTutorialFilter(event.target.value)}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <option value="all">全部教程</option>
            {availableTutorials.map((tutorial) => (
              <option key={tutorial.tutorialKey} value={tutorial.tutorialKey}>
                {tutorial.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        role="group"
        aria-label="复习分类"
        className="flex flex-wrap gap-1 border-b border-line pb-2"
      >
        {TABS.map((entry) => {
          const active = tab === entry.kind;
          return (
            <button
              key={entry.kind}
              type="button"
              data-review-tab={entry.kind}
              data-active={active ? "true" : "false"}
              aria-pressed={active}
              onClick={() => setTab(entry.kind)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs",
                active
                  ? "bg-accent/10 text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              {entry.label}
              <span
                className={cn(
                  "num",
                  active ? "text-ink" : "text-subtle",
                )}
              >
                {ready
                  ? tabCount(entry.kind, review, tutorialFilter)
                  : "—"}
              </span>
            </button>
          );
        })}
      </div>

      {ready && showErrorFilter ? (
        <div
          role="group"
          aria-label="错因筛选"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="text-2xs text-subtle">错因</span>
          <button
            type="button"
            data-review-error-tag="all"
            aria-pressed={errorTag === "all"}
            onClick={() => setErrorTag("all")}
            className={cn(
              "rounded-md border px-2 py-1 text-2xs",
              errorTag === "all"
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            全部
            <span className="ml-1 num">{tabItemCount}</span>
          </button>
          {TUTORIAL_ERROR_TAGS.map((tag) => {
            const count = tagCounts.get(tag) ?? 0;
            return (
              <button
                key={tag}
                type="button"
                data-review-error-tag={tag}
                aria-pressed={errorTag === tag}
                disabled={count === 0}
                onClick={() => setErrorTag(tag)}
                className={cn(
                  "rounded-md border px-2 py-1 text-2xs",
                  errorTag === tag
                    ? "border-accent/40 bg-accent/10 text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                  count === 0 ? "opacity-50" : "",
                )}
              >
                {tag}
                <span className="ml-1 num">{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {!ready ? (
        <div className="space-y-2">
          <div className="h-16 animate-pulse rounded-card border border-line bg-surface" />
          <div className="h-16 animate-pulse rounded-card border border-line bg-surface" />
          <p className="text-xs text-subtle">正在读取本机学习记录…</p>
        </div>
      ) : filteredEmpty ? (
        <section className="rounded-card border border-line bg-surface p-5">
          <p className="text-sm text-muted">
            当前错因筛选下没有条目。
          </p>
          <button
            type="button"
            onClick={() => setErrorTag("all")}
            className="tap-control mt-3 inline-flex items-center gap-1 text-xs text-accent"
          >
            清除错因筛选
          </button>
        </section>
      ) : visibleItems.length === 0 && visibleOrphans.length === 0 ? (
        <section className="rounded-card border border-line bg-surface p-5">
          <p className="text-sm text-muted">{EMPTY_TEXT[tab]}</p>
          <Link
            href="/tutorials"
            className="tap-control mt-3 inline-flex items-center gap-1 text-xs text-accent"
          >
            <ClipboardList className="size-3" aria-hidden />
            回到教程首页
          </Link>
        </section>
      ) : (
        <div className="space-y-2">
          {visibleItems.map((item) => (
            <ReviewItemCard
              key={`${item.kind}-${item.tutorialKey}-${item.blockId ?? item.pageId}`}
              item={item}
              now={now}
            />
          ))}

          {visibleOrphans.length > 0 ? (
            <section className="mt-4 space-y-2">
              <h2 className="text-xs font-semibold text-ink">
                无法定位（保留本地记录）
              </h2>
              <p className="text-xs leading-5 text-subtle">
                这些旧 page/block 已不在当前教程目录中；不会生成死链，也不会自动删除。
              </p>
              {visibleOrphans.map((item) => (
                <ReviewItemCard
                  key={`orphan-${item.kind}-${item.tutorialKey}-${item.orphanId}`}
                  item={item}
                  now={now}
                />
              ))}
            </section>
          ) : null}
        </div>
      )}

      <p className="border-t border-line pt-3 text-xs leading-5 text-subtle">
        <NotebookPen className="mr-1 inline size-3" aria-hidden />
        笔记与批注不会上传；跨设备恢复留到后续版本。
      </p>

      <p className="text-xs leading-5 text-subtle">
        教程错题只进本机复习队列，不写入粉笔错题库。需要看粉笔错题时，可
        <Link href="/errors" className="tap-control ml-1 inline-flex items-center text-accent hover:underline">
          打开错题本（只读）
        </Link>
        。
      </p>
    </div>
  );
}
