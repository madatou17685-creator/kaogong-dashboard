import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import {
  emptyCourseLearningSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
  type ShenlunQuestionStage,
} from "@kg/db";
import {
  SHENLUN_METHOD_COURSE_KEY,
  getShenlunMethodLesson,
  resolveShenlunMethodSlug,
} from "@kg/tutorial/shenlun-method";
import { readShenlunBankManifest } from "@kg/tutorial/shenlun-bank-io";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";
import { withLearningReader } from "@/lib/learning-db";
import { ShenlunMethodLessonView } from "@/components/shenlun/method/method-lesson-view";

export const instant = false;

function emptyLearningSnapshot() {
  return emptyCourseLearningSnapshot(SHENLUN_METHOD_COURSE_KEY);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pageId: string }>;
}): Promise<Metadata> {
  const { pageId } = await params;
  const resolved = resolveShenlunMethodSlug(pageId);
  const lesson = resolved ? getShenlunMethodLesson(resolved) : null;
  return {
    title: lesson
      ? `${lesson.code} ${lesson.title} · 申论方法手册`
      : "申论方法手册",
    description: lesson?.summary,
  };
}

export default async function ShenlunMethodPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  await io();
  const { pageId } = await params;

  const resolvedSlug = resolveShenlunMethodSlug(pageId);
  if (!resolvedSlug) notFound();
  if (resolvedSlug !== pageId) {
    redirect(`/shenlun/method/${resolvedSlug}`);
  }

  const lesson = getShenlunMethodLesson(resolvedSlug);
  if (!lesson) notFound();

  const manifest = readShenlunBankManifest().data;
  const expectedItemCounts = manifest
    ? buildShenlunExpectedItemCounts(manifest)
    : undefined;

  const { learningSnapshot, questionStages } = withLearningReader(
    (db) => {
      const snap = getCourseLearningSnapshot(db, SHENLUN_METHOD_COURSE_KEY);
      const ov = getShenlunOverviewSnapshot(db, { expectedItemCounts });
      const stages: Record<string, ShenlunQuestionStage> = {};
      for (const q of lesson.relatedQuestions) {
        const st = ov.questions[q.questionKey]?.stage;
        if (st) stages[q.questionKey] = st;
      }
      return { learningSnapshot: snap, questionStages: stages };
    },
    {
      learningSnapshot: emptyLearningSnapshot(),
      questionStages: {} as Record<string, ShenlunQuestionStage>,
    },
  );

  return (
    <ShenlunMethodLessonView
      lesson={lesson}
      initialSnapshot={learningSnapshot}
      questionStages={questionStages}
    />
  );
}
