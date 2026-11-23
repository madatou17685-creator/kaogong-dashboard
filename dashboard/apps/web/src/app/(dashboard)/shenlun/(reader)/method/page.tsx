import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
  type CourseLearningSnapshot,
} from "@kg/db";
import { SHENLUN_METHOD_COURSE_KEY } from "@kg/tutorial/shenlun-method";
import { withLearningReader } from "@/lib/learning-db";
import { ShenlunMethodHomeView } from "@/components/shenlun/method/method-home-view";

export const metadata: Metadata = {
  title: "方法手册 · 申论",
  description:
    "江浙申论实战方法手册 2.0：4 篇 14 节 + 5 栏考场速查卡，覆盖材料解剖、红笔压字 Diff、公文版式与大作文五维透视。",
};

export const instant = false;

function emptyLearningSnapshot(): CourseLearningSnapshot {
  return {
    courseKey: SHENLUN_METHOD_COURSE_KEY,
    lastLessonId: null,
    lastVisitedAt: null,
    lessons: {},
    questions: {},
    notes: {},
    annotations: {},
    drillRuns: [],
  };
}

export default async function ShenlunMethodRoute() {
  await io();

  const { learningSnapshot, shenlunOverview } = withLearningReader(
    (db) => ({
      learningSnapshot: getCourseLearningSnapshot(db, SHENLUN_METHOD_COURSE_KEY),
      shenlunOverview: getShenlunOverviewSnapshot(db),
    }),
    {
      learningSnapshot: emptyLearningSnapshot(),
      shenlunOverview: emptyShenlunOverviewSnapshot(),
    },
  );

  return (
    <ShenlunMethodHomeView
      learningSnapshot={learningSnapshot}
      shenlunOverview={shenlunOverview}
    />
  );
}
