import {
  LEARNING_SCHEMA_VERSION,
  emptyCourseLearningSnapshot,
  exportAllLearningData,
  getAllCourseSummaries,
  getCourseLearningSnapshot,
  getDueReviewQueue,
  getSuansuanStateJson,
  listMigratedStorageKeys,
} from "@kg/db";
import {
  BACKUP_MAX_JSON_BYTES,
  DEFAULT_MAX_JSON_BYTES,
  readJsonBodyWithLimit,
  safeErrorMessage,
} from "@/lib/api-body";
import {
  NO_STORE,
  asNonEmptyString,
  asOptionalString,
  isRecord,
} from "@/lib/api-params";
import { isSameOrigin } from "@/lib/same-origin";
import { withLearningReader } from "@/lib/learning-db";
import { handleLearningAction } from "./actions";

/**
 * 读取本地学习进度（learning.db，只读无副作用）：
 * - GET /api/learning?mode=summary
 * - GET /api/learning?mode=snapshot&courseKey=ziliaofenxi
 * - GET /api/learning?mode=due[&courseKey=...][&includeScheduled=1]
 * - GET /api/learning?mode=export
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const courseKey = asOptionalString(url.searchParams.get("courseKey"));
    const mode =
      asOptionalString(url.searchParams.get("mode")) ??
      (courseKey ? "snapshot" : "summary");

    if (mode === "snapshot") {
      if (!courseKey) {
        return Response.json(
          { error: "缺少 courseKey" },
          { status: 400, headers: NO_STORE },
        );
      }
      const data = withLearningReader(
        (db) => ({
          snapshot: getCourseLearningSnapshot(db, courseKey),
          migratedKeys: listMigratedStorageKeys(db),
        }),
        {
          snapshot: emptyCourseLearningSnapshot(courseKey),
          migratedKeys: [] as string[],
        },
      );
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "due") {
      const includeScheduled =
        url.searchParams.get("includeScheduled") === "1" ||
        url.searchParams.get("includeScheduled") === "true";
      const items = withLearningReader(
        (db) =>
          getDueReviewQueue(db, {
            courseKey: courseKey ?? undefined,
            includeScheduled,
          }),
        [],
      );
      return Response.json({ items }, { headers: NO_STORE });
    }

    if (mode === "suansuan") {
      const stored = withLearningReader(
        (db) => getSuansuanStateJson(db),
        null,
      );
      let state: unknown = null;
      if (stored) {
        try {
          state = JSON.parse(stored.valueJson);
        } catch {
          state = null;
        }
      }
      return Response.json(
        { state, updatedAt: stored?.updatedAt ?? null },
        { headers: NO_STORE },
      );
    }

    if (mode === "suansuan-infinite") {
      const stored = withLearningReader(
        (db) => getSuansuanStateJson(db, "infinite_v1"),
        null,
      );
      let state: unknown = null;
      if (stored) {
        try {
          state = JSON.parse(stored.valueJson);
        } catch {
          state = null;
        }
      }
      return Response.json(
        { state, updatedAt: stored?.updatedAt ?? null },
        { headers: NO_STORE },
      );
    }

    if (mode === "export") {
      const payload = withLearningReader(
        (db) => exportAllLearningData(db),
        {
          schemaVersion: 3,
          dbSchemaVersion: LEARNING_SCHEMA_VERSION,
          exportedAt: new Date().toISOString(),
          courseMeta: [],
          lessonProgress: [],
          questionStates: [],
          questionAttempts: [],
          userNotes: [],
          userAnnotations: [],
          drillRuns: [],
          suansuanRuns: [],
          suansuanState: [],
          shenlunAttempts: [],
          shenlunReviews: [],
          shenlunAiFeedback: [],
          shenlunAnnotations: [],
          shenlunPaperSessions: [],
          shenlunPrefs: [],
          shenlunEssayWork: [],
          shenlunEssayAssets: [],
          shenlunSmallWork: [],
          shenlunMicroDrills: [],
          interactiveBlockStates: [],
          qbankSessions: [],
          userExamPrefs: [],
        },
      );
      return Response.json(payload, { headers: NO_STORE });
    }

    const summary = withLearningReader(
      (db) => ({
        summaries: getAllCourseSummaries(db),
        migratedKeys: listMigratedStorageKeys(db),
      }),
      {
        summaries: {},
        migratedKeys: [] as string[],
      },
    );
    return Response.json(summary, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      { error: safeErrorMessage(error, "读取学习记录失败") },
      { status: 500, headers: NO_STORE },
    );
  }
}

/**
 * 写入本地学习记录（仅允许同源请求，只写入 data/learning.db，绝不接触 data/fenbi.db）。
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return Response.json(
      { ok: false, error: "仅允许同源请求写入学习记录" },
      { status: 403, headers: NO_STORE },
    );
  }

  const parsed = await readJsonBodyWithLimit(request, BACKUP_MAX_JSON_BYTES);
  if (!parsed.ok) {
    return Response.json(
      { ok: false, error: parsed.error },
      { status: parsed.status, headers: NO_STORE },
    );
  }
  const body = parsed.body;

  if (!isRecord(body)) {
    return Response.json(
      { ok: false, error: "请求体必须为 JSON 对象" },
      { status: 400, headers: NO_STORE },
    );
  }

  const action = asNonEmptyString(body.action);
  if (!action) {
    return Response.json(
      { ok: false, error: "缺少 action" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (
    action !== "import-backup" &&
    action !== "migrate-legacy" &&
    parsed.bytes > DEFAULT_MAX_JSON_BYTES
  ) {
    return Response.json(
      { ok: false, error: "请求体过大（上限 2MB）" },
      { status: 413, headers: NO_STORE },
    );
  }

  try {
    return handleLearningAction(action, body);
  } catch (error) {
    return Response.json(
      { ok: false, error: safeErrorMessage(error, "写入学习记录失败") },
      { status: 500, headers: NO_STORE },
    );
  }
}
