import { emptyProgress } from "./tutorial-learning-progress.ts";
import {
  DAY_MS,
  TUTORIAL_REVIEW_INTERVAL_DAYS,
  type ContinuePage,
  type ContinueTarget,
  type PageInteractionIndexItem,
  type PageLearningSummary,
  type PageQuestionIndexSummary,
  type QuestionIndexStatus,
  type TutorialAttempt,
  type TutorialBlockRef,
  type TutorialErrorTag,
  type TutorialInteractiveBlockType,
  type TutorialLearningBlock,
  type TutorialLearningCatalog,
  type TutorialLearningStats,
  type TutorialLearningTutorial,
  type TutorialProgress,
  type TutorialReviewCollection,
  type TutorialReviewItem,
  type TutorialReviewKind,
} from "./tutorial-learning-types.ts";

export function isInteractiveBlockType(
  type: string,
): type is TutorialInteractiveBlockType {
  return (
    type === "example-reveal" ||
    type === "argument-structure" ||
    type === "argument-sort" ||
    type === "step-drill" ||
    type === "calc-input"
  );
}

export function flattenTutorialBlocks(
  tutorial: TutorialLearningTutorial,
): TutorialBlockRef[] {
  return tutorial.pages.flatMap((page) =>
    page.blocks.map((block) => ({
      ...block,
      tutorialKey: tutorial.tutorialKey,
      tutorialTitle: tutorial.title,
      basePath: tutorial.basePath,
      pageId: page.pageId,
      pageTitle: page.title,
      pageNumber: page.pageNumber,
    })),
  );
}

export function latestAttempt(
  progress: TutorialProgress,
  blockId: string,
): TutorialAttempt | null {
  const list = progress.attempts[blockId];
  if (!list || list.length === 0) return null;
  return list[list.length - 1] ?? null;
}

export function reviewDueAt(
  attempts: readonly TutorialAttempt[],
): number | null {
  if (attempts.length === 0) return null;
  const last = attempts[attempts.length - 1];
  if (!last) return null;
  if (!last.correct) return last.at;

  let streak = 1;
  for (let index = attempts.length - 2; index >= 0; index -= 1) {
    if (attempts[index]?.correct !== true) break;
    streak += 1;
    if (streak >= 3) break;
  }
  const days =
    streak >= 3
      ? TUTORIAL_REVIEW_INTERVAL_DAYS[2]
      : streak === 2
        ? TUTORIAL_REVIEW_INTERVAL_DAYS[1]
        : TUTORIAL_REVIEW_INTERVAL_DAYS[0];
  return last.at + days * DAY_MS;
}

export function isReviewDue(dueAt: number | null, now: number): boolean {
  return dueAt !== null && Number.isFinite(dueAt) && dueAt <= now;
}

export function resolveContinuePage(
  tutorial: TutorialLearningTutorial,
  progress: TutorialProgress,
): ContinuePage | null {
  const byId = new Map(tutorial.pages.map((page) => [page.pageId, page]));
  if (progress.lastPageId) {
    const page = byId.get(progress.lastPageId);
    if (page) {
      return {
        pageId: page.pageId,
        pageTitle: page.title,
        pageNumber: page.pageNumber,
        fallback: false,
      };
    }
  }
  const fallbackPage =
    (tutorial.defaultPageId ? byId.get(tutorial.defaultPageId) : undefined) ??
    tutorial.pages[0];
  if (!fallbackPage) return null;
  return {
    pageId: fallbackPage.pageId,
    pageTitle: fallbackPage.title,
    pageNumber: fallbackPage.pageNumber,
    fallback: Boolean(progress.lastPageId),
  };
}

function maxPageReadAt(
  tutorial: TutorialLearningTutorial,
  progress: TutorialProgress,
): number | null {
  let latest: number | null = null;
  for (const page of tutorial.pages) {
    const readAt = progress.pages[page.pageId]?.readAt;
    if (readAt !== undefined && (latest === null || readAt > latest)) {
      latest = readAt;
    }
  }
  return latest;
}

export function buildTutorialStats(
  tutorial: TutorialLearningTutorial,
  progress: TutorialProgress,
  now: number = Date.now(),
): TutorialLearningStats {
  const blocks = flattenTutorialBlocks(tutorial);
  const exampleBlocks = blocks.filter(
    (block) => block.type === "example-reveal",
  );
  const interactiveBlocks = blocks.filter((block) =>
    isInteractiveBlockType(block.type),
  );
  const answeredExamples = exampleBlocks.filter(
    (block) => (progress.attempts[block.id]?.length ?? 0) > 0,
  ).length;
  const firstTrackedExamples = exampleBlocks.filter((block) => {
    if (progress.firstAttemptUntraceable?.[block.id] === true) return false;
    const first = progress.attempts[block.id]?.[0];
    return first !== undefined && first.attempt === 1;
  });
  const firstAttemptCorrectExamples = firstTrackedExamples.filter(
    (block) => progress.attempts[block.id]?.[0]?.correct === true,
  ).length;
  const firstAttemptSamples = firstTrackedExamples.length;
  const latestCorrectExamples = exampleBlocks.filter(
    (block) => latestAttempt(progress, block.id)?.correct === true,
  ).length;
  const latestWrongCount = interactiveBlocks.filter(
    (block) => latestAttempt(progress, block.id)?.correct === false,
  ).length;
  const usesReviewSchedule = tutorial.moduleName !== null;
  let reviewCount = 0;
  let scheduledReviewCount = 0;
  if (usesReviewSchedule) {
    for (const block of interactiveBlocks) {
      const dueAt = reviewDueAt(progress.attempts[block.id] ?? []);
      if (dueAt === null) continue;
      if (isReviewDue(dueAt, now)) reviewCount += 1;
      else scheduledReviewCount += 1;
    }
  } else {
    reviewCount = latestWrongCount;
  }
  const continued = resolveContinuePage(tutorial, progress);
  const catalogPageIds = new Set(tutorial.pages.map((page) => page.pageId));
  let readPages = 0;
  let orphanReadPages = 0;
  for (const pageId of Object.keys(progress.pages)) {
    if (catalogPageIds.has(pageId)) readPages += 1;
    else orphanReadPages += 1;
  }
  const lastVisitedAt =
    progress.lastVisitedAt ?? maxPageReadAt(tutorial, progress);
  const hasPageActivity = Boolean(
    progress.lastPageId ||
      readPages > 0 ||
      Object.keys(progress.answers).length > 0 ||
      Object.keys(progress.attempts).length > 0,
  );
  const hasActivity = Boolean(
    hasPageActivity ||
      progress.bookmarks.length > 0 ||
      progress.favorites.length > 0 ||
      Object.keys(progress.notes).length > 0,
  );
  const recentAccuracy =
    answeredExamples > 0 ? latestCorrectExamples / answeredExamples : null;
  const firstAttemptAccuracy =
    firstAttemptSamples > 0
      ? firstAttemptCorrectExamples / firstAttemptSamples
      : null;

  return {
    readPages,
    orphanReadPages,
    answeredExamples,
    firstAttemptCorrectExamples,
    firstAttemptSamples,
    latestCorrectExamples,
    firstAttemptAccuracy,
    recentAccuracy,
    accuracy: recentAccuracy,
    reviewCount,
    scheduledReviewCount,
    latestWrongCount,
    lastPageId: continued?.pageId ?? null,
    lastPageTitle: continued?.pageTitle ?? null,
    lastPageNumber: continued?.pageNumber ?? null,
    lastVisitedAt,
    lastPageFallback: continued?.fallback ?? false,
    hasActivity,
    hasPageActivity,
  };
}

export function selectContinueTarget(
  catalog: TutorialLearningCatalog,
  progressByKey: Record<string, TutorialProgress>,
): ContinueTarget | null {
  const available = catalog.tutorials.filter(
    (tutorial) => tutorial.available && tutorial.pages.length > 0,
  );
  if (available.length === 0) return null;

  const candidates = available.map((tutorial) => {
    const progress = progressByKey[tutorial.tutorialKey] ?? emptyProgress();
    return {
      tutorial,
      progress,
      stats: buildTutorialStats(tutorial, progress),
      continued: resolveContinuePage(tutorial, progress),
    };
  });

  const withActivity = candidates.filter((item) => item.stats.hasPageActivity);
  const chosen =
    withActivity.length > 0
      ? withActivity.reduce((best, item) =>
          (item.stats.lastVisitedAt ?? 0) > (best.stats.lastVisitedAt ?? 0)
            ? item
            : best,
        )
      : candidates[0];
  if (!chosen?.continued) return null;

  return {
    tutorialKey: chosen.tutorial.tutorialKey,
    tutorialTitle: chosen.tutorial.title,
    pageId: chosen.continued.pageId,
    pageTitle: chosen.continued.pageTitle,
    pageNumber: chosen.continued.pageNumber,
    isContinue: chosen.stats.hasPageActivity,
    lastVisitedAt: chosen.stats.lastVisitedAt,
    fallback: chosen.continued.fallback,
  };
}

export function filterReviewItemsByErrorTag<
  T extends Pick<TutorialReviewItem, "errorTags">,
>(items: readonly T[], tag: TutorialErrorTag | "all"): T[] {
  if (tag === "all") return [...items];
  return items.filter((item) => item.errorTags.includes(tag));
}

function orphanItem(
  kind: TutorialReviewKind,
  tutorial: TutorialLearningTutorial,
  orphanId: string,
  extra: Partial<TutorialReviewItem> = {},
): TutorialReviewItem {
  return {
    kind,
    tutorialKey: tutorial.tutorialKey,
    tutorialTitle: tutorial.title,
    pageId: null,
    pageTitle: null,
    pageNumber: null,
    blockId: null,
    blockTitle: null,
    blockType: null,
    source: null,
    attemptCount: 0,
    lastAttemptAt: null,
    dueAt: null,
    errorTags: [],
    noteText: null,
    updatedAt: null,
    href: null,
    orphanId,
    ...extra,
  };
}

function sortByDueAt(items: TutorialReviewItem[]): TutorialReviewItem[] {
  return items.sort(
    (left, right) =>
      (left.dueAt ?? 0) - (right.dueAt ?? 0) ||
      left.tutorialKey.localeCompare(right.tutorialKey) ||
      (left.blockId ?? "").localeCompare(right.blockId ?? ""),
  );
}

export function buildReviewCollection(
  catalog: TutorialLearningCatalog,
  progressByKey: Record<string, TutorialProgress>,
  now: number = Date.now(),
): TutorialReviewCollection {
  const collection: TutorialReviewCollection = {
    due: [],
    scheduled: [],
    pending: [],
    favorites: [],
    notes: [],
    bookmarks: [],
    orphan: [],
    totalDue: 0,
    totalScheduled: 0,
    totalPending: 0,
  };

  for (const tutorial of catalog.tutorials) {
    if (!tutorial.available || tutorial.pages.length === 0) continue;
    const progress = progressByKey[tutorial.tutorialKey] ?? emptyProgress();
    const blocks = flattenTutorialBlocks(tutorial);
    const blockById = new Map(blocks.map((block) => [block.id, block]));
    const pageById = new Map(tutorial.pages.map((page) => [page.pageId, page]));
    const usesReviewSchedule = tutorial.moduleName !== null;

    for (const blockId of Object.keys(progress.attempts)) {
      if (blockById.has(blockId)) continue;
      if (usesReviewSchedule) {
        const dueAt = reviewDueAt(progress.attempts[blockId] ?? []);
        if (!isReviewDue(dueAt, now)) continue;
        collection.orphan.push(
          orphanItem("pending", tutorial, blockId, {
            dueAt,
            errorTags: [...(progress.errorTags[blockId]?.tags ?? [])],
          }),
        );
      } else {
        if (latestAttempt(progress, blockId)?.correct !== false) continue;
        collection.orphan.push(
          orphanItem("pending", tutorial, blockId, {
            errorTags: [...(progress.errorTags[blockId]?.tags ?? [])],
          }),
        );
      }
    }

    for (const block of blocks) {
      if (!isInteractiveBlockType(block.type)) continue;
      const attempts = progress.attempts[block.id] ?? [];
      const latest = latestAttempt(progress, block.id);
      if (usesReviewSchedule) {
        const dueAt = reviewDueAt(attempts);
        if (dueAt === null) continue;
        const due = isReviewDue(dueAt, now);
        const item: TutorialReviewItem = {
          kind: due ? "pending" : "scheduled",
          tutorialKey: tutorial.tutorialKey,
          tutorialTitle: tutorial.title,
          pageId: block.pageId,
          pageTitle: block.pageTitle,
          pageNumber: block.pageNumber,
          blockId: block.id,
          blockTitle: block.title ?? block.id,
          blockType: block.type,
          source: block.source ?? null,
          attemptCount: attempts.length,
          lastAttemptAt: latest?.at ?? null,
          dueAt,
          errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
          noteText: null,
          updatedAt: null,
          href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
          orphanId: null,
        };
        if (due) collection.due.push(item);
        else collection.scheduled.push(item);
        continue;
      }
      if (latest?.correct !== false) continue;
      collection.due.push({
        kind: "pending",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: block.pageId,
        pageTitle: block.pageTitle,
        pageNumber: block.pageNumber,
        blockId: block.id,
        blockTitle: block.title ?? block.id,
        blockType: block.type,
        source: block.source ?? null,
        attemptCount: attempts.length,
        lastAttemptAt: latest.at,
        dueAt: null,
        errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
        noteText: null,
        updatedAt: null,
        href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
        orphanId: null,
      });
    }

    for (const blockId of progress.favorites) {
      const block = blockById.get(blockId);
      if (!block) {
        collection.orphan.push(orphanItem("favorite", tutorial, blockId));
        continue;
      }
      const attempts = progress.attempts[blockId] ?? [];
      const latest = latestAttempt(progress, blockId);
      collection.favorites.push({
        kind: "favorite",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: block.pageId,
        pageTitle: block.pageTitle,
        pageNumber: block.pageNumber,
        blockId: block.id,
        blockTitle: block.title ?? block.id,
        blockType: block.type,
        source: block.source ?? null,
        attemptCount: attempts.length,
        lastAttemptAt: latest?.at ?? null,
        dueAt: null,
        errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
        noteText: null,
        updatedAt: null,
        href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
        orphanId: null,
      });
    }

    for (const [blockId, note] of Object.entries(progress.notes)) {
      const block = blockById.get(blockId);
      if (!block) {
        collection.orphan.push(
          orphanItem("note", tutorial, blockId, {
            noteText: note.text,
            updatedAt: note.updatedAt,
          }),
        );
        continue;
      }
      collection.notes.push({
        kind: "note",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: block.pageId,
        pageTitle: block.pageTitle,
        pageNumber: block.pageNumber,
        blockId: block.id,
        blockTitle: block.title ?? block.id,
        blockType: block.type,
        source: block.source ?? null,
        attemptCount: (progress.attempts[block.id] ?? []).length,
        lastAttemptAt: latestAttempt(progress, block.id)?.at ?? null,
        dueAt: null,
        errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
        noteText: note.text,
        updatedAt: note.updatedAt,
        href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
        orphanId: null,
      });
    }

    for (const pageId of progress.bookmarks) {
      const page = pageById.get(pageId);
      if (!page) {
        collection.orphan.push(orphanItem("bookmark", tutorial, pageId));
        continue;
      }
      collection.bookmarks.push({
        kind: "bookmark",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: page.pageId,
        pageTitle: page.title,
        pageNumber: page.pageNumber,
        blockId: null,
        blockTitle: null,
        blockType: null,
        source: null,
        attemptCount: 0,
        lastAttemptAt: null,
        dueAt: null,
        errorTags: [],
        noteText: null,
        updatedAt: null,
        href: `${tutorial.basePath}/${page.pageId}`,
        orphanId: null,
      });
    }
  }

  sortByDueAt(collection.due);
  sortByDueAt(collection.scheduled);
  collection.pending = collection.due;
  collection.totalDue =
    collection.due.length +
    collection.orphan.filter((item) => item.kind === "pending").length;
  collection.totalScheduled = collection.scheduled.length;
  collection.totalPending = collection.totalDue;
  return collection;
}

export function summarizePageLearning(
  blocks: readonly TutorialLearningBlock[],
  progress: TutorialProgress,
): PageLearningSummary {
  const interactive = blocks.filter((block) =>
    isInteractiveBlockType(block.type),
  );
  const examples = interactive.filter(
    (block) => block.type === "example-reveal",
  );
  const answered = interactive.filter(
    (block) => block.id in progress.answers,
  ).length;
  const wrong = interactive.filter(
    (block) => latestAttempt(progress, block.id)?.correct === false,
  ).length;
  const exampleAnswered = examples.filter(
    (block) => block.id in progress.answers,
  ).length;
  const exampleWrong = examples.filter(
    (block) => progress.answers[block.id]?.correct === false,
  ).length;
  let timedAttempts = 0;
  let totalDurationMs = 0;
  for (const block of interactive) {
    for (const attempt of progress.attempts[block.id] ?? []) {
      if (attempt.durationMs === undefined) continue;
      timedAttempts += 1;
      totalDurationMs += attempt.durationMs;
    }
  }
  return {
    total: interactive.length,
    answered,
    pending: interactive.length - answered,
    wrong,
    nextBlockId:
      interactive.find((block) => !(block.id in progress.answers))?.id ?? null,
    exampleTotal: examples.length,
    exampleAnswered,
    exampleWrong,
    timedAttempts,
    totalDurationMs,
  };
}

function interactionLabel(type: TutorialInteractiveBlockType): string {
  if (type === "step-drill") return "推演";
  if (type === "calc-input") return "估算";
  if (type === "argument-structure") return "结构";
  if (type === "argument-sort") return "归类";
  return "互动";
}

export function summarizePageQuestions(
  blocks: readonly TutorialLearningBlock[],
  progress: TutorialProgress,
): PageQuestionIndexSummary {
  const examples = blocks.filter((block) => block.type === "example-reveal");
  const items = examples.map((block, index) => {
    const answer = progress.answers[block.id];
    const status: QuestionIndexStatus =
      answer === undefined ? "unanswered" : answer.correct ? "correct" : "wrong";
    return {
      blockId: block.id,
      title: block.title ?? null,
      ordinal: index + 1,
      status,
      favorite: progress.favorites.includes(block.id),
    };
  });
  const interactions: PageInteractionIndexItem[] = [];
  const ordinalByType = new Map<TutorialInteractiveBlockType, number>();
  for (const block of blocks) {
    const type = block.type;
    if (!isInteractiveBlockType(type) || type === "example-reveal") continue;
    const answer = progress.answers[block.id];
    const status: QuestionIndexStatus =
      answer === undefined ? "unanswered" : answer.correct ? "correct" : "wrong";
    const ordinal = (ordinalByType.get(type) ?? 0) + 1;
    ordinalByType.set(type, ordinal);
    interactions.push({
      blockId: block.id,
      title: block.title ?? null,
      blockType: type,
      label: interactionLabel(type),
      ordinal,
      status,
      favorite: progress.favorites.includes(block.id),
    });
  }

  return {
    total: items.length,
    answered: items.filter((item) => item.status !== "unanswered").length,
    unanswered: items.filter((item) => item.status === "unanswered").length,
    wrong: items.filter((item) => item.status === "wrong").length,
    items,
    interactions,
    interactionTotal: interactions.length,
    interactionAnswered: interactions.filter(
      (item) => item.status !== "unanswered",
    ).length,
    interactionWrong: interactions.filter((item) => item.status === "wrong")
      .length,
  };
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) {
    return "—";
  }
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} 分` : `${minutes} 分 ${rest} 秒`;
}

const SHANGHAI_TIME_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const SHANGHAI_DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatTutorialTime(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = SHANGHAI_TIME_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

function shanghaiDayIndex(timestamp: number): number | null {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  const parts = SHANGHAI_DAY_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  if (year <= 0 || month <= 0 || day <= 0) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

export function formatReviewDueLabel(dueAt: number, now: number): string {
  const dueDay = shanghaiDayIndex(dueAt);
  const nowDay = shanghaiDayIndex(now);
  if (dueDay === null || nowDay === null) return "到期：时间未知";
  const overdueDays = nowDay - dueDay;
  return overdueDays <= 0 ? "到期：今天" : `到期：已逾期 ${overdueDays} 天`;
}

export function formatReviewScheduledLabel(
  dueAt: number,
  now: number,
): string {
  const dueDay = shanghaiDayIndex(dueAt);
  const nowDay = shanghaiDayIndex(now);
  if (dueDay === null || nowDay === null) return "下次：时间未知";
  const days = dueDay - nowDay;
  return days <= 0 ? "下次：今天" : `下次：${days} 天后`;
}
