import type { Metadata } from "next";
import { io } from "next/cache";
import { PracticeHub } from "@/components/tutorial/workbench/practice-hub";
import type { PracticeExamScope, PracticeMode } from "@/lib/practice-engine";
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
const SCOPES = new Set<PracticeExamScope>(["all", "only", "exclude"]);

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
  const initialMode: PracticeMode =
    rawMode && MODES.has(rawMode as PracticeMode)
      ? (rawMode as PracticeMode)
      : homeData.totalDue > 0
        ? "due"
        : "recognize";

  const rawCourse = readString(params.course);
  const validCourse =
    rawCourse && homeData.courses.some((c) => c.courseKey === rawCourse)
      ? rawCourse
      : "all";

  const initialErrorTag = readString(params.errorTag);
  const initialFavoritesOnly = readString(params.favorites) === "1";
  const rawScope = readString(params.examScope);
  const initialExamScope: PracticeExamScope =
    rawScope && SCOPES.has(rawScope as PracticeExamScope)
      ? (rawScope as PracticeExamScope)
      : "all";
  const initialExamTag = readString(params.examTag);
  const rawExamYear = readString(params.examYear);
  const parsedExamYear = rawExamYear ? Number(rawExamYear) : NaN;
  const initialExamYear =
    Number.isInteger(parsedExamYear) && parsedExamYear >= 2000
      ? parsedExamYear
      : null;

  // 只要 URL 明确带了 mode/course/errorTag/favorites/examScope/examTag/examYear 参数，首屏自动抽第一组题开练
  const autoStart = Boolean(
    rawMode ||
      rawCourse ||
      initialErrorTag ||
      initialFavoritesOnly ||
      rawScope ||
      initialExamTag ||
      initialExamYear,
  );

  return (
    <PracticeHub
      homeData={homeData}
      initialMode={initialMode}
      initialCourse={validCourse}
      initialErrorTag={initialErrorTag}
      initialFavoritesOnly={initialFavoritesOnly}
      initialExamScope={initialExamScope}
      initialExamTag={initialExamTag}
      initialExamYear={initialExamYear}
      autoStart={autoStart}
    />
  );
}
