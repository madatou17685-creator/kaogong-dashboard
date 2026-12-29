import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import {
  emptyCourseLearningSnapshot,
  getCourseLearningSnapshot,
  listShenlunErrorArchive,
  type LessonStatus,
} from "@kg/db";
import {
  SHENLUN_CURRICULUM_COURSE_KEY,
  SHENLUN_LESSONS,
  SHENLUN_TRACKS,
  getLessonBlueprintPriority,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
  type ShenlunExamBlueprint,
} from "@kg/tutorial/shenlun-curriculum";
import { getExamPreset } from "@kg/db/exam-presets";
import { Panel } from "@/components/panel";
import { EmptyState, Skeleton } from "@/components/states";
import {
  ShenlunHomeView,
  type ShenlunHomeLessonRow,
} from "@/components/shenlun/shenlun-home-view";
import {
  readCachedShenlunOverviewSnapshot,
  withLearningReader,
} from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { resolveActiveExamBlueprintId } from "@/lib/shenlun-province-pref";
import { buildShenlunErrorCauseProfile } from "@/lib/shenlun-review-helpers";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "申论工坊 · 题型精学",
  description:
    "按考场题型分 6 篇 15 讲范例驱动精学：先看 1–2 道真题逐刀演示，再做全新真题自由划线与 25 格仿练，直连 61 道全真题双栏考场实战。",
};

async function ShenlunHomeContent() {
  await io();
  const { manifest, error } = await loadShenlunManifest();

  if (!manifest) {
    return (
      <Panel title="申论题库未就绪">
        <EmptyState
          title="还没有可练习的申论题"
          description={
            <span>
              {error ?? "题库未构建。"}
              <br />
              运行{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-xs text-ink">
                {SHENLUN_BANK_BUILD_COMMAND}
              </code>
              ，然后刷新本页。
            </span>
          }
        />
      </Panel>
    );
  }

  const expectedItemCounts = buildShenlunExpectedItemCounts(manifest);
  const overview = readCachedShenlunOverviewSnapshot(expectedItemCounts);

  const { courseSnapshot, errorItems } = withLearningReader(
    (db) => ({
      courseSnapshot: getCourseLearningSnapshot(
        db,
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
      errorItems: listShenlunErrorArchive(db),
    }),
    {
      courseSnapshot: emptyCourseLearningSnapshot(
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
      errorItems: [],
    },
  );

  const errorProfile = buildShenlunErrorCauseProfile(errorItems, 12);
  const rawBlueprintId = resolveActiveExamBlueprintId();
  const shenlunBlueprint: ShenlunExamBlueprint | null =
    rawBlueprintId === "jiangsu-a" ||
    rawBlueprintId === "zhejiang-a" ||
    rawBlueprintId === "guangdong"
      ? rawBlueprintId
      : null;
  const activePresetLabel = rawBlueprintId
    ? (getExamPreset(rawBlueprintId)?.shortLabel ?? null)
    : null;

  const lessonRows: ShenlunHomeLessonRow[] = SHENLUN_LESSONS.map((lesson) => {
    const status = resolveCurriculumLessonStatus(
      courseSnapshot.lessons,
      lesson.slug,
    ) as LessonStatus;
    const bookmarked = courseSnapshot.lessons[lesson.slug]?.bookmarked ?? false;
    const guidedState =
      courseSnapshot.questions[guidedExampleQuestionId(lesson.slug)];
    const guidedDone =
      Boolean(guidedState?.currentCorrect) || status === "mastered";
    const guidedHasDraft =
      !guidedDone && (guidedState?.draftPayload?.trim().length ?? 0) > 0;
    const bankDone = lesson.practiceKeys.filter(
      (qk) => (overview.questions[qk]?.submittedCount ?? 0) > 0,
    ).length;

    return {
      slug: lesson.slug,
      order: lesson.order,
      code: lesson.code,
      trackId: lesson.trackId,
      title: lesson.title,
      subtitle: lesson.subtitle,
      mantra: lesson.mantra,
      durationMin: lesson.durationMin,
      status,
      bookmarked,
      guidedDone,
      guidedHasDraft,
      bankDone,
      bankTotal: lesson.practiceKeys.length,
      practiceKeys: lesson.practiceKeys,
      priority: getLessonBlueprintPriority(lesson, shenlunBlueprint),
    };
  });

  return (
    <ShenlunHomeView
      manifest={manifest}
      overview={overview}
      tracks={SHENLUN_TRACKS}
      lessonRows={lessonRows}
      errorProfile={errorProfile}
      activePresetId={rawBlueprintId}
      activePresetLabel={activePresetLabel}
    />
  );
}

function ShenlunHomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-32 rounded-card" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-24 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-72 rounded-card" />
    </div>
  );
}

export default function ShenlunHomeRoute() {
  return (
    <Suspense fallback={<ShenlunHomeSkeleton />}>
      <ShenlunHomeContent />
    </Suspense>
  );
}
