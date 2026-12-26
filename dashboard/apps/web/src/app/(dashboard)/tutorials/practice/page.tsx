import type { Metadata } from "next";
import { io } from "next/cache";
import { PracticeHub } from "@/components/tutorial/workbench/practice-hub";
import type { PracticeMode } from "@/lib/practice-engine";
import { loadPracticeHomeData } from "@/lib/queries/tutorial-practice";

export const metadata: Metadata = {
  title: "统一刷题引擎 · 教程",
};

export const instant = false;

const MODES = new Set<PracticeMode>([
  "due",
  "recognize",
  "weak",
  "timed",
  "error-tag",
]);

function readString(v: string | string[] | undefined): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

export default async function TutorialPracticePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, homeData] = await Promise.all([
    searchParams,
    Promise.resolve(loadPracticeHomeData()),
  ]);

  const rawMode = readString(params.mode);
  const normalizedMode =
    rawMode === "quiz" ? "timed" : rawMode === "review" ? "due" : rawMode;
  const initialMode: PracticeMode =
    normalizedMode && MODES.has(normalizedMode as PracticeMode)
      ? (normalizedMode as PracticeMode)
      : homeData.totalDue > 0
        ? "due"
        : "recognize";

  const rawCourse = readString(params.course);
  const validCourse =
    rawCourse === "all" || rawCourse === "exam"
      ? rawCourse
      : rawCourse && homeData.courses.some((c) => c.courseKey === rawCourse)
        ? rawCourse
        : "exam";

  const rawChapter = readString(params.chapter);
  const validChapter =
    rawChapter &&
    validCourse !== "all" &&
    validCourse !== "exam" &&
    homeData.courses
      .find((c) => c.courseKey === validCourse)
      ?.chapters.some((ch) => ch.title === rawChapter)
      ? rawChapter
      : null;

  const initialErrorTag = readString(params.errorTag);
  const initialFavoritesOnly = readString(params.favorites) === "1";

  // 只要 URL 明确带了 mode/course/chapter/errorTag/favorites 参数，首屏自动抽第一组题开练
  const autoStart = Boolean(
    rawMode || rawCourse || validChapter || initialErrorTag || initialFavoritesOnly,
  );

  return (
    <PracticeHub
      homeData={homeData}
      initialMode={initialMode}
      initialCourse={validCourse}
      initialChapter={validChapter}
      initialErrorTag={initialErrorTag}
      initialFavoritesOnly={initialFavoritesOnly}
      autoStart={autoStart}
    />
  );
}
