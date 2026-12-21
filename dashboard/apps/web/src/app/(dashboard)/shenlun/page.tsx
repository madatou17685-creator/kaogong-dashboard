import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyCourseLearningSnapshot,
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
  type LessonStatus,
} from "@kg/db";
import {
  SHENLUN_CURRICULUM_COURSE_KEY,
  SHENLUN_LESSONS,
  SHENLUN_TRACKS,
  getLessonBlueprintPriority,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
} from "@kg/tutorial/shenlun-curriculum";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import {
  ShenlunHomeView,
  type ShenlunHomeLessonRow,
} from "@/components/shenlun/shenlun-home-view";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { resolveActiveExamBlueprintId } from "@/lib/shenlun-province-pref";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "申论工坊 · 题型精学",
  description:
    "按考场题型分 6 篇 15 讲范例驱动精学：先看 1–2 道真题逐刀演示，再做全新真题自由划线与 25 格仿练，直连 61 道全真题双栏考场实战。",
};

export const instant = false;

export default async function ShenlunHomeRoute() {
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

  const { overview, courseSnapshot } = withLearningReader(
    (db) => {
      const ov = getShenlunOverviewSnapshot(db, { expectedItemCounts });
      const snap = getCourseLearningSnapshot(db, SHENLUN_CURRICULUM_COURSE_KEY);
      return { overview: ov, courseSnapshot: snap };
    },
    {
      overview: emptyShenlunOverviewSnapshot(),
      courseSnapshot: emptyCourseLearningSnapshot(
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
    },
  );

  const rawBlueprintId = resolveActiveExamBlueprintId();
  const activeBlueprintId =
    rawBlueprintId === "jiangsu-a" ||
    rawBlueprintId === "zhejiang-a" ||
    rawBlueprintId === "guangdong"
      ? rawBlueprintId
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
      status,
      bookmarked,
      guidedDone,
      guidedHasDraft,
      bankDone,
      bankTotal: lesson.practiceKeys.length,
      practiceKeys: lesson.practiceKeys,
      priority: getLessonBlueprintPriority(lesson, activeBlueprintId),
    };
  });

  return (
    <ShenlunHomeView
      manifest={manifest}
      overview={overview}
      tracks={SHENLUN_TRACKS}
      lessonRows={lessonRows}
      lastLessonId={courseSnapshot.lastLessonId}
      activeBlueprintId={activeBlueprintId}
    />
  );
}
