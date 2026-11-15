/**
 * 拉取单场 report（T1.4）
 *
 * 口径（不可简化）：
 *  1. 断点判据只有 `report_fetched_at IS NOT NULL`。
 *     禁止用 score != 0 / question_count > 0 判断 ——
 *     id=2600372547 的 answerCount=0、score=0 是合法真值；
 *     26 套真题里也只有 25 套 score != 0。
 *  2. 单场一个事务：业务字段 + chapters + keypoints + report_fetched_at 一起提交。
 *     崩溃最多丢 1 场，不会出现「chapters 写了一半」的半成品。
 *  3. paperId = 0 → NULL（125 场练习用 0 占位）。
 *  4. difficulty 一律 round 到 1 位小数。
 *  5. chapters[].name 为 NULL 时，只有「长度相等 + 逐项 questionCount 相等」
 *     才用 keypoints[i].name 兜底；否则存 NULL、name_source='missing'。
 *  6. 失败四分类：ok / absent / invalid / error；AuthError 立即中止整批。
 *  7. status=0 的会话**不写任何字段**（用户还没做完，写 absent 会让它
 *     做完后被选择器永久跳过）。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  applyReport,
  listPendingReports,
  markReportFailure,
  withTransaction,
} from "@kg/db";
import type { ApplyReportResult, PendingReportRow, ReportPayload } from "@kg/db";
import { InvalidReportError } from "@kg/db";
import { AuthError, getExerciseReport } from "@kg/fenbi";
import { guardReportPayload } from "./payload-guards.ts";

export type ReportOutcome = "ok" | "absent" | "invalid" | "error" | "skipped_incomplete";

export interface SyncSessionOptions {
  /** 只拉这些 exerciseId（覆盖一切筛选） */
  ids?: number[];
  /** 忽略断点，重拉 status=1 的全部会话 */
  force?: boolean;
  /** 打印每场进度 */
  verbose?: boolean;
  /** 增量模式：额外命中「updated_time > fetched_at」与时钟异常兜底 */
  incremental?: boolean;
  /** 本轮最多处理几场（undefined = 不限） */
  limit?: number;
  /** 本次运行的基准时间（每次运行算一次，避免长跑漂移） */
  now?: number;
}

export interface SyncSessionFailure {
  exerciseId: number;
  outcome: ReportOutcome;
  message: string;
}

export interface SyncSessionResult {
  ok: boolean;
  /** ok / partial / auth_error / failed */
  status: "ok" | "partial" | "auth_error" | "failed";
  /** 实际发出的逻辑请求数（不含重试） */
  requests: number;
  okCount: number;
  absentCount: number;
  invalidCount: number;
  errorCount: number;
  /** status=0 被跳过的场次数 */
  skippedCount: number;
  /** 因预算上限而未处理、留给下次的场次数 */
  remaining: number;
  /** 失败明细（用于 sync_runs.error 摘要） */
  failures: SyncSessionFailure[];
  /** 成功写入的场次统计 */
  applied: Array<{ exerciseId: number } & ApplyReportResult>;
  error: string | null;
}

/**
 * report 结构校验（invalid 判定）。
 *
 * 实测 151/151 全部通过；这里纯属防御 —— 接口改版时宁可标 invalid
 * 让整场不写，也不要把错位数据写进库。
 */
export function validateReport(
  report: ReportPayload,
  expectedId: number,
): { valid: true } | { valid: false; reason: string } {
  if (report.exerciseId !== expectedId) {
    return { valid: false, reason: `exerciseId 不匹配（期望 ${expectedId}，实际 ${report.exerciseId}）` };
  }
  if (!Array.isArray(report.chapters)) {
    return { valid: false, reason: "chapters 不是数组" };
  }
  if (!Array.isArray(report.keypoints)) {
    return { valid: false, reason: "keypoints 不是数组" };
  }
  if (typeof report.questionCount !== "number") {
    return { valid: false, reason: `questionCount 不是数字（${typeof report.questionCount}）` };
  }
  if (typeof report.answerCount !== "number") {
    return { valid: false, reason: `answerCount 不是数字（${typeof report.answerCount}）` };
  }
  return { valid: true };
}

/** 从 CLI 的 --ids 参数解析 id 列表 */
export function parseIds(raw: string | undefined): number[] | undefined {
  if (!raw) return undefined;
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const ids: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n) || n <= 0) {
      throw new Error(`--ids 里有非法 exerciseId：${JSON.stringify(p)}`);
    }
    ids.push(n);
  }
  return ids.length > 0 ? ids : undefined;
}

function toPayload(report: NonNullable<Awaited<ReturnType<typeof getExerciseReport>>>): ReportPayload {
  // 结构已由 validateReport 校验过；这里只做类型收窄，不做二次判断
  return report as unknown as ReportPayload;
}

/**
 * 拉取并落库。
 *
 * `db` 由调用方提供（collector 的 openWriter）。本函数内部：
 *  - 每场成功后用 withTransaction 提交（见 applyReport 注释）
 *  - 每场失败后用 withTransaction 只更新运维字段
 *  - 绝不并发：所有请求都经 @kg/fenbi 的 150ms 串行队列
 */
export async function syncSession(
  db: DatabaseSync,
  options: SyncSessionOptions = {},
): Promise<SyncSessionResult> {
  const result: SyncSessionResult = {
    ok: true,
    status: "ok",
    requests: 0,
    okCount: 0,
    absentCount: 0,
    invalidCount: 0,
    errorCount: 0,
    skippedCount: 0,
    remaining: 0,
    failures: [],
    applied: [],
    error: null,
  };

  // ── 0. 选目标 ─────────────────────────────────────────────────────────
  let targets: PendingReportRow[];

  if (options.ids && options.ids.length > 0) {
    // 显式指定：只认库里已有的行；不在库的 id 只记录、不建行
    const stmt = db.prepare(
      "SELECT exercise_id, name, status FROM sessions WHERE exercise_id = ?",
    );
    targets = [];
    for (const id of options.ids) {
      const row = stmt.get(id) as unknown as PendingReportRow | undefined;
      if (row) targets.push(row);
      else {
        result.absentCount += 1;
        result.failures.push({
          exerciseId: id,
          outcome: "absent",
          message: "不在 sessions 中（非本账号的练习 / 伪造 id），不建行",
        });
        if (options.verbose) console.log(`  - ${id}: 不在库，记为 absent（不建行）`);
      }
    }
    if (result.absentCount > 0) {
      result.status = "partial";
      result.ok = false;
    }
  } else {
    targets = listPendingReports(db, {
      force: options.force,
      incremental: options.incremental,
      limit: options.limit,
      now: options.now,
    });

    // 预算耗尽时统计「还剩多少场」：用同一套判据但不带 LIMIT 再查一次
    if (options.limit !== undefined && targets.length >= options.limit) {
      const all = listPendingReports(db, {
        force: options.force,
        incremental: options.incremental,
        now: options.now,
      });
      result.remaining = Math.max(0, all.length - targets.length);
    }
  }

  // ── 1. 逐场串行拉取 ───────────────────────────────────────────────────
  for (const [index, target] of targets.entries()) {
    const id = target.exercise_id;

    // 修正 1：未完成的会话不写任何字段。
    // 用户还没做完（status=0），接口返回空 body 是正常的；
    // 若写成 absent，这张卷子做完后会被选择器永久跳过。
    if (target.status !== 1) {
      result.skippedCount += 1;
      result.failures.push({
        exerciseId: id,
        outcome: "skipped_incomplete",
        message: "未完成（status=0），跳过，不写任何字段",
      });
      if (options.verbose) console.log(`  - ${id}: 未完成，跳过`);
      continue;
    }

    result.requests += 1;

    let report: Awaited<ReturnType<typeof getExerciseReport>>;
    try {
      report = await getExerciseReport(id);
    } catch (e) {
      // AuthError：立即中止整批，已成功的保留
      if (e instanceof AuthError) {
        result.ok = false;
        result.status = "auth_error";
        result.error = e.message;
        return result;
      }

      // 网络 / 429 / 5xx（T1.2 重试后仍失败）→ error
      const msg = e instanceof Error ? e.message : String(e);
      withTransaction(db, () => markReportFailure(db, id, "error", msg));
      result.errorCount += 1;
      result.failures.push({ exerciseId: id, outcome: "error", message: msg });
      if (options.verbose) console.log(`  ✗ ${id}: error — ${msg.slice(0, 80)}`);
      continue;
    }

    // ── 2. 分类 ─────────────────────────────────────────────────────────
    if (report === null) {
      // absent：接口**显式**返回 {code:1, data:null}。HTTP 200 空 body 已在
      // http.ts 归为 retryable，走上面的 error 分支，不会到这里。
      // 不重试，attempts 不加。
      withTransaction(db, () => markReportFailure(db, id, "absent", "接口显式返回 data:null"));
      result.absentCount += 1;
      result.failures.push({ exerciseId: id, outcome: "absent", message: "接口显式返回 data:null" });
      if (options.verbose) console.log(`  · ${id}: absent（data:null，不重试）`);
      continue;
    }

    const validation = validateReport(toPayload(report), id);
    if (!validation.valid) {
      withTransaction(db, () => markReportFailure(db, id, "invalid", validation.reason));
      result.invalidCount += 1;
      result.failures.push({ exerciseId: id, outcome: "invalid", message: validation.reason });
      if (options.verbose) console.log(`  ✗ ${id}: invalid — ${validation.reason}`);
      continue;
    }

    // ── 元素级完整性（M36.4）：`[null]` 这类残缺载荷不得写库、不得标 fetched ──
    const shape = guardReportPayload(report);
    if (!shape.ok) {
      withTransaction(db, () => markReportFailure(db, id, "invalid", shape.reason));
      result.invalidCount += 1;
      result.failures.push({ exerciseId: id, outcome: "invalid", message: shape.reason });
      if (options.verbose) console.log(`  ✗ ${id}: invalid — ${shape.reason}`);
      continue;
    }

    // ── 3. 单场一个事务 ─────────────────────────────────────────────────
    const payload = toPayload(report);
    let applied: ApplyReportResult;
    try {
      applied = withTransaction(db, () => applyReport(db, payload));
    } catch (e) {
      // 内容不自洽（如 answers 行数 != questionCount）：整场不写，走 invalid。
      // 事务已回滚，report_fetched_at 未被写入，下次重跑还能再试。
      if (e instanceof InvalidReportError) {
        withTransaction(db, () => markReportFailure(db, id, "invalid", e.message));
        result.invalidCount += 1;
        result.failures.push({ exerciseId: id, outcome: "invalid", message: e.message });
        if (options.verbose) console.log(`  ✗ ${id}: invalid — ${e.message}`);
        continue;
      }
      throw e;
    }
    result.okCount += 1;
    result.applied.push({ exerciseId: id, ...applied });
    if (options.verbose) {
      console.log(
        `  ✓ ${id}: chapters=${applied.chapters} keypoints=${applied.keypoints} ` +
          `name_source=${JSON.stringify(applied.nameSources)}`,
      );
    }

    // 进度：每 20 场打一行
    if (!options.verbose && (index + 1) % 20 === 0) {
      console.log(`  ... ${index + 1}/${targets.length}`);
    }
  }

  if (result.absentCount + result.invalidCount + result.errorCount > 0) {
    result.status = result.okCount > 0 ? "partial" : "failed";
    result.ok = false;
  }

  return result;
}

/** 生成 sync_runs.error 摘要：最多 20 条 + 总数 */
export function summarizeFailures(failures: readonly SyncSessionFailure[]): string | null {
  if (failures.length === 0) return null;
  const head = failures
    .slice(0, 20)
    .map((f) => `${f.exerciseId}:${f.outcome}(${f.message.slice(0, 60)})`)
    .join("; ");
  const rest = failures.length - 20;
  return rest > 0 ? `${head}; …(+${rest})` : head;
}
