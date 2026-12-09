import { safeErrorMessage } from "@/lib/api-body";
import {
  clampPracticeSize,
  type PracticeExamScope,
  type PracticeMode,
} from "@/lib/practice-engine";
import { buildPracticeQueue } from "@/lib/queries/tutorial-practice";

const NO_STORE = { "Cache-Control": "no-store" };

const VALID_MODES = new Set<PracticeMode>([
  "due",
  "recognize",
  "weak",
  "timed",
  "error-tag",
]);
const VALID_SCOPES = new Set<PracticeExamScope>(["all", "only", "exclude"]);

/**
 * 按需组卷只读 API（绝不触发空 learning.db 创建，绝不一次返回全站 1,425 题）
 * GET /api/practice/queue?mode=due&course=all&size=10&onlyFourOption=1
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const rawMode = url.searchParams.get("mode") ?? "due";
    if (!VALID_MODES.has(rawMode as PracticeMode)) {
      return Response.json(
        { error: `不支持的刷题模式：${rawMode}` },
        { status: 400, headers: NO_STORE },
      );
    }

    const mode = rawMode as PracticeMode;
    const rawCourse = url.searchParams.get("course")?.trim() || "all";
    const chapterTitle = url.searchParams.get("chapter")?.trim() || null;
    const errorTag = url.searchParams.get("errorTag")?.trim() || null;
    const onlyFourOption =
      url.searchParams.get("onlyFourOption") === "1" ||
      url.searchParams.get("onlyFourOption") === "true";
    const includeScheduled =
      url.searchParams.get("includeScheduled") === "1" ||
      url.searchParams.get("includeScheduled") === "true";
    const favoritesOnly =
      url.searchParams.get("favoritesOnly") === "1" ||
      url.searchParams.get("favoritesOnly") === "true";
    const size = clampPracticeSize(url.searchParams.get("size"), 10);
    const rawScope = url.searchParams.get("examScope")?.trim() ?? "all";
    const examScope: PracticeExamScope = VALID_SCOPES.has(
      rawScope as PracticeExamScope,
    )
      ? (rawScope as PracticeExamScope)
      : "all";
    const examTag = url.searchParams.get("examTag")?.trim() || null;
    const rawExamYear = url.searchParams.get("examYear");
    const parsedExamYear = rawExamYear ? Number(rawExamYear) : NaN;
    const examYear =
      Number.isInteger(parsedExamYear) && parsedExamYear >= 2000
        ? parsedExamYear
        : null;
    const rawSeed = url.searchParams.get("seed");
    const parsedSeed = rawSeed ? Number(rawSeed) : NaN;
    const seed = Number.isFinite(parsedSeed) ? parsedSeed : Date.now();
    const keypointPath = url.searchParams.get("keypointPath")?.trim() || null;

    const { items, poolTotal, notes } = buildPracticeQueue({
      mode,
      courseKey: rawCourse,
      chapterTitle,
      errorTag,
      onlyFourOption,
      includeScheduled,
      favoritesOnly,
      examScope,
      examTag,
      examYear,
      keypointPath,
      size,
      seed,
    });

    return Response.json(
      {
        mode,
        courseKey: rawCourse,
        poolTotal,
        items,
        notes,
        generatedAt: Date.now(),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return Response.json(
      { error: safeErrorMessage(error, "组卷失败，请稍后重试") },
      { status: 500, headers: NO_STORE },
    );
  }
}
