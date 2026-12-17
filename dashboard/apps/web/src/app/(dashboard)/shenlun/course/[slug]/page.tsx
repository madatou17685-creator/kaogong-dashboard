import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import {
  emptyCourseLearningSnapshot,
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
  type ShenlunQuestionStage,
} from "@kg/db";
import {
  SHENLUN_COURSE_KEY,
  getShenlunCourseLesson,
  resolveShenlunLessonStatus,
} from "@kg/tutorial/shenlun-course";
import { ShenlunCourseLessonView } from "@/components/shenlun/course/shenlun-course-lesson-view";
import { withLearningReader } from "@/lib/learning-db";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lesson = getShenlunCourseLesson(slug);
  if (!lesson) return { title: "申论课程" };
  return {
    title: `${lesson.title} · 申论工坊`,
    description: lesson.mantra,
  };
}

export default async function ShenlunCourseLessonRoute({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await io();
  const { slug } = await params;
  const lesson = getShenlunCourseLesson(slug);
  if (!lesson) {
    notFound();
  }

  const { manifest } = await loadShenlunManifest();
  const expectedItemCounts = manifest
    ? buildShenlunExpectedItemCounts(manifest)
    : undefined;

  const { courseSnapshot, overview } = withLearningReader(
    (db) => ({
      courseSnapshot: getCourseLearningSnapshot(db, SHENLUN_COURSE_KEY),
      overview: getShenlunOverviewSnapshot(db, { expectedItemCounts }),
    }),
    {
      courseSnapshot: emptyCourseLearningSnapshot(SHENLUN_COURSE_KEY),
      overview: emptyShenlunOverviewSnapshot(),
    },
  );

  const practiceQuestions = manifest
    ? lesson.practiceKeys
        .map((key) => manifest.questions.find((q) => q.questionKey === key))
        .filter((q): q is NonNullable<typeof q> => q !== undefined)
    : [];

  const questionStages: Record<string, ShenlunQuestionStage> = {};
  for (const [k, v] of Object.entries(overview.questions)) {
    questionStages[k] = v.stage;
  }

  const initialStatus = resolveShenlunLessonStatus(
    courseSnapshot.lessons,
    lesson.slug,
  );

  return (
    <ShenlunCourseLessonView
      lesson={lesson}
      initialStatus={initialStatus}
      practiceQuestions={practiceQuestions}
      questionStages={questionStages}
    />
  );
}
