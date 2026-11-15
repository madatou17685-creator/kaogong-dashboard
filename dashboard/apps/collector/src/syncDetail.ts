/**
 * 拉取逐题作答明细（T1.5）
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 两阶段写入（为什么这里只发 125 次请求）
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `detail.userAnswers` **没有正确性字段**（实测全字段无 correct / isCorrect /
 * answerStatus）。逐题对错只能来自 `report.answers`，而 report 在 T1.4 阶段
 * 就会被 applyReport 写入 `answers` 表的**行骨架**：
 *
 *   阶段 1（T1.4 applyReport）：question_id / correct / answer_status
 *                              → 151 场 × 全部题 = 4109 行
 *                              → 26 场真题在这一步就齐了，永不拉 detail
 *   阶段 2（T1.5 syncDetail） ：time_sec / flag / choice / question_index
 *                              → 只 UPDATE 125 场练习，不增删一行
 *
 * 所以「125 次请求」成立的前提是 T1.4 已经把骨架写好了。
 * 若骨架缺失（answers 表里没有该场），本模块会标 invalid 并提示重跑 --reports。
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 三项不可简化的口径
 * ═══════════════════════════════════════════════════════════════════════════
 *
 *  A. 行集 = report.answers 的**全集**（练习 1224 + 真题 2885 = 4109）。
 *     detail.userAnswers 只含「已作答」的 988 条，用它会丢掉 236 条
 *     status=10 的未作答记录，直接破坏完成度口径。
 *
 *  B. question_index **只从 detail 取**，取不到写 NULL。
 *     禁止用 report.answers 的数组下标冒充（那个顺序无接口契约保证）。
 *
 *  C. correct **只认 report.answers**；status=10（未作答）写 correct=0，
 *     与 report.correctCount 口径一致。原值保留在 answer_status。
 *
 * 事务边界：单场一个事务（UPDATE answers + detail_fetched_at），
 * 崩溃最多丢 1 场。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  applyDetailAnswers,
  listPendingDetails,
  markDetailFailure,
  markDetailFetched,
  markDetailsNotApplicable,
  withTransaction,
} from "@kg/db";
import type { ApplyDetailResult, DetailAnswerEntry, PendingDetailRow } from "@kg/db";
import { AuthError, getExerciseDetail } from "@kg/fenbi";
import { guardDetailPayload } from "./payload-guards.ts";

export type DetailOutcome = "ok" | "absent" | "invalid" | "error" | "skipped";

export interface SyncDetailOptions {
  /** 只拉这些 exerciseId（覆盖一切筛选） */
  ids?: number[];
  /** 忽略断点，重拉全部 status=1 且非真题的会话 */
  force?: boolean;
  verbose?: boolean;
  /** 增量模式：额外命中「updated_time > fetched_at」、要求骨架已就绪、时钟兜底 */
  incremental?: boolean;
  /** 本轮最多处理几场（undefined = 不限） */
  limit?: number;
  /** 本次运行的基准时间（每次运行算一次） */
  now?: number;
}

export interface SyncDetailFailure {
  exerciseId: number;
  outcome: DetailOutcome;
  message: string;
}

export interface SyncDetailResult {
  ok: boolean;
  status: "ok" | "partial" | "auth_error" | "failed";
  requests: number;
  okCount: number;
  absentCount: number;
  invalidCount: number;
  errorCount: number;
  skippedCount: number;
  /** 本轮被标为 not_applicable 的真题数 */
  notApplicableCount: number;
  /** 因缺 answers 骨架而跳过的场次数（前置条件未满足，不是接口故障） */
  missingSkeletonCount: number;
  /** 因预算上限而未处理、留给下次的场次数 */
  remaining: number;
  /** 被 UPDATE 的行数合计 */
  updatedRows: number;
  /** 其中 time_sec > 0 的条数 */
  timedRows: number;
  /** detail 里出现但 answers 没有的题号合计（正常应为 0） */
  orphanEntries: number;
  failures: SyncDetailFailure[];
  error: string | null;
}

/** detail 响应里本任务关心的字段 */
export interface DetailPayload {
  id: number;
  status?: number;
  userAnswers?: Record<string, DetailAnswerEntry> | null;
}

/**
 * 校验 detail 结构（invalid 判定）。
 *
 * 注意：`userAnswers` **允许为空对象**（6 场练习 answerCount=0，
 * 全部题都是 status=10，detail 里一条都没有）。空对象不是错误。
 */
export function validateDetail(
  detail: DetailPayload,
  expectedId: number,
): { valid: true } | { valid: false; reason: string } {
  if (detail.id !== expectedId) {
    return { valid: false, reason: `id 不匹配（期望 ${expectedId}，实际 ${detail.id}）` };
  }
  const ua = detail.userAnswers;
  if (ua !== null && ua !== undefined && typeof ua !== "object") {
    return { valid: false, reason: `userAnswers 不是对象（${typeof ua}）` };
  }
  return { valid: true };
}

/** 把 userAnswers 对象扁平成数组 */
export function flattenUserAnswers(
  userAnswers: Record<string, DetailAnswerEntry> | null | undefined,
): DetailAnswerEntry[] {
  if (!userAnswers) return [];
  return Object.values(userAnswers);
}

/** 该场的 `answer_count` 与 `answers` 骨架行数（单次查询；0 行 = 阶段 1 未跑） */
function readDetailContext(
  db: DatabaseSync,
  exerciseId: number,
): { answerCount: number; existingRows: number } {
  const row = db
    .prepare(
      `SELECT s.answer_count AS ac,
              (SELECT COUNT(*) FROM answers a WHERE a.session_id = s.exercise_id) AS n
         FROM sessions s
        WHERE s.exercise_id = ?`,
    )
    .get(exerciseId) as { ac: number | null; n: number } | undefined;
  return { answerCount: row?.ac ?? 0, existingRows: row?.n ?? 0 };
}

/**
 * 拉取并落库逐题明细。
 */
export async function syncDetail(
  db: DatabaseSync,
  options: SyncDetailOptions = {},
): Promise<SyncDetailResult> {
  const result: SyncDetailResult = {
    ok: true,
    status: "ok",
    requests: 0,
    okCount: 0,
    absentCount: 0,
    invalidCount: 0,
    errorCount: 0,
    skippedCount: 0,
    notApplicableCount: 0,
    missingSkeletonCount: 0,
    remaining: 0,
    updatedRows: 0,
    timedRows: 0,
    orphanEntries: 0,
    failures: [],
    error: null,
  };

  // ── 0. 先把真题标成 not_applicable（修正 A）──────────────────────────
  result.notApplicableCount = withTransaction(db, () => markDetailsNotApplicable(db));

  // ── 1. 选目标 ─────────────────────────────────────────────────────────
  let targets: PendingDetailRow[];
  if (options.ids && options.ids.length > 0) {
    const stmt = db.prepare(
      "SELECT exercise_id, name, sheet_type, status FROM sessions WHERE exercise_id = ?",
    );
    targets = [];
    for (const id of options.ids) {
      const row = stmt.get(id) as unknown as PendingDetailRow | undefined;
      if (!row) {
        result.absentCount += 1;
        result.failures.push({
          exerciseId: id,
          outcome: "absent",
          message: "不在 sessions 中，不建行",
        });
        continue;
      }
      if (row.status !== 1) {
        result.skippedCount += 1;
        result.failures.push({
          exerciseId: id,
          outcome: "skipped",
          message: "未完成（status=0），跳过",
        });
        continue;
      }
      if (row.sheet_type === 1 || row.sheet_type === 2) {
        result.skippedCount += 1;
        result.failures.push({
          exerciseId: id,
          outcome: "skipped",
          message: "真题/模考，detail 不适用（对错已在 report.answers）",
        });
        continue;
      }
      targets.push(row);
    }
  } else {
    targets = listPendingDetails(db, {
      force: options.force,
      incremental: options.incremental,
      limit: options.limit,
      now: options.now,
    });

    if (options.limit !== undefined && targets.length >= options.limit) {
      const all = listPendingDetails(db, {
        force: options.force,
        incremental: options.incremental,
        now: options.now,
      });
      result.remaining = Math.max(0, all.length - targets.length);
    }
  }

  // ── 2. 逐场串行（请求经 @kg/fenbi 的 150ms 串行队列）──────────────────
  for (const [index, target] of targets.entries()) {
    const id = target.exercise_id;

    // 骨架缺失说明 T1.4 没跑或该场被清过。这是**前置条件未满足**，
    // 不是接口返回结构坏了，所以单独计 skipped、**不写 detail_status**
    // （避免污染失败计数、也避免这张卷子在补好骨架前被标成 invalid 挡住重试）。
    const context = readDetailContext(db, id);
    if (context.existingRows === 0) {
      result.skippedCount += 1;
      result.missingSkeletonCount += 1;
      result.failures.push({
        exerciseId: id,
        outcome: "skipped",
        message: "answers 无骨架行（前置条件未满足）",
      });
      continue;
    }

    result.requests += 1;

    try {
      const detail = await getExerciseDetail(id);
      if (!detail) {
        // absent：接口**显式**返回 {code:1, data:null}。HTTP 200 空 body 已在
        // http.ts 归为 retryable，走下面的 catch → error 分支。
        withTransaction(db, () => markDetailFailure(db, id, "absent", "接口返回 data:null"));
        result.absentCount += 1;
        result.failures.push({ exerciseId: id, outcome: "absent", message: "接口返回 data:null" });
        continue;
      }

      const payload = detail as unknown as DetailPayload;
      const validation = validateDetail(payload, id);
      if (!validation.valid) {
        withTransaction(db, () => markDetailFailure(db, id, "invalid", validation.reason));
        result.invalidCount += 1;
        result.failures.push({
          exerciseId: id,
          outcome: "invalid",
          message: validation.reason,
        });
        continue;
      }

      const entries = flattenUserAnswers(payload.userAnswers);

      // ── 完整性闸门（M36.4）：条目数对不上 answer_count 时整场 invalid ──────
      // 规则顺序见 guardDetailPayload：answerCount=0 先放行（合法空练习），
      // 其余情况 entries 为空或少于 answer_count 都拒绝写库、不写 detail_fetched_at。
      const shape = guardDetailPayload(payload, context);
      if (!shape.ok) {
        withTransaction(db, () => markDetailFailure(db, id, "invalid", shape.reason));
        result.invalidCount += 1;
        result.failures.push({ exerciseId: id, outcome: "invalid", message: shape.reason });
        if (options.verbose) console.log(`  ✗ ${id}: invalid — ${shape.reason}`);
        continue;
      }
      if (context.answerCount > 0 && entries.length > context.answerCount) {
        console.warn(
          `⚠ ${id}: userAnswers 条数 ${entries.length} > answer_count ${context.answerCount}（含空作答记录），按 ${entries.length} 计`,
        );
      }

      const applied: ApplyDetailResult = withTransaction(db, () => {
        const r = applyDetailAnswers(db, id, entries);
        markDetailFetched(db, id);
        return r;
      });

      result.okCount += 1;
      result.updatedRows += applied.updated;
      result.timedRows += applied.timedRows;
      result.orphanEntries += applied.orphanEntries;

      if (options.verbose) {
        console.log(
          `  ✓ ${id}: updated=${applied.updated} timed=${applied.timedRows} ` +
            `detail=${entries.length} orphan=${applied.orphanEntries}`,
        );
      }
      if (!options.verbose && (index + 1) % 20 === 0) {
        console.log(`  ... ${index + 1}/${targets.length}`);
      }
    } catch (e) {
      if (e instanceof AuthError) {
        result.ok = false;
        result.status = "auth_error";
        result.error = e.message;
        return result;
      }
      const msg = e instanceof Error ? e.message : String(e);
      withTransaction(db, () => markDetailFailure(db, id, "error", msg));
      result.errorCount += 1;
      result.failures.push({ exerciseId: id, outcome: "error", message: msg });
      if (options.verbose) console.log(`  ✗ ${id}: error — ${msg.slice(0, 80)}`);
    }
  }

  if (result.absentCount + result.invalidCount + result.errorCount > 0) {
    result.status = result.okCount > 0 ? "partial" : "failed";
    result.ok = false;
  }

  return result;
}

/** 生成 sync_runs.error 摘要：最多 20 条 + 总数 */
export function summarizeDetailFailures(
  failures: readonly SyncDetailFailure[],
): string | null {
  if (failures.length === 0) return null;
  const head = failures
    .slice(0, 20)
    .map((f) => `${f.exerciseId}:${f.outcome}(${f.message.slice(0, 60)})`)
    .join("; ");
  const rest = failures.length - 20;
  return rest > 0 ? `${head}; …(+${rest})` : head;
}
