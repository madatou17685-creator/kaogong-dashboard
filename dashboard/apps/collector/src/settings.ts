#!/usr/bin/env node
/**
 * 设置写入器（T4.9）
 *
 * 为什么单独一个进程：AGENTS §2.3 规定 apps/web 只读、只有 apps/collector
 * 能写库。Web 的 Server Action 校验参数后 spawn 本文件，通过 stdin 传 JSON，
 * stdout 只输出一行 JSON 结果；不把 writer 暴露成 HTTP 接口。
 *
 * 支持：
 *   { action: "updateBlueprint", modules: [{module, questionCount, targetAccuracy}] }
 *   { action: "updateExamDate", examDate: "YYYY-MM-DD" | null }
 *
 * 本文件**不信任** action 传来的值，重新做完整校验；单事务写
 * blueprints.exam_date + blueprint_modules，写完再 loadActiveBlueprint 复核。
 *
 * 手工测试：
 *   echo '{"action":"updateExamDate","examDate":"2026-12-06"}' | npm run settings
 */
import { existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import {
  applyExamPreset,
  dbPath,
  getExamPreset,
  isValidExamDate,
  loadActiveBlueprint,
  openWriter,
  validateBlueprintEdit,
  withTransaction,
} from "@kg/db";
import type {
  BlueprintEditError,
  BlueprintEditInput,
} from "@kg/db";
import {
  beginRun,
  findRunningWrite,
  finishRun,
  LOCK_STALE_MS,
  withHeartbeat,
} from "./run-lock.ts";

interface RawPayload {
  action?: unknown;
  examDate?: unknown;
  modules?: unknown;
  presetId?: unknown;
}

interface RawModule {
  module?: unknown;
  questionCount?: unknown;
  targetAccuracy?: unknown;
}

interface WriterOk {
  ok: true;
  action: string;
  blueprintId: number;
  moduleCount: number;
  examDate: string | null;
}

interface WriterFail {
  ok: false;
  errors: BlueprintEditError[];
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function normalizeExamDate(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === null || value === undefined) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false };
  const trimmed = value.trim();
  return { ok: true, value: trimmed === "" ? null : trimmed };
}

function fail(message: string, module = "form"): WriterFail {
  return {
    ok: false,
    errors: [{ module, field: "form", message }],
  };
}

const MAX_STDIN_BYTES = 64 * 1024;

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of process.stdin) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_STDIN_BYTES) {
      throw new Error(`请求体过大（超过 ${MAX_STDIN_BYTES} 字节）`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function updateBlueprint(
  db: DatabaseSync,
  payload: RawPayload,
): WriterOk | WriterFail {
  const blueprint = loadActiveBlueprint(db);
  if (!Array.isArray(payload.modules)) {
    return fail("modules 必须是数组");
  }

  for (const raw of payload.modules) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return fail("modules 项格式无效");
    }
  }

  const input: BlueprintEditInput[] = payload.modules.map((raw) => {
    const row = raw as RawModule;
    return {
      module: typeof row.module === "string" ? row.module.trim() : "",
      questionCount: toNumber(row.questionCount),
      targetAccuracy: toNumber(row.targetAccuracy),
    };
  });

  const errors = validateBlueprintEdit(
    {
      totalQuestions: blueprint.totalQuestions,
      modules: blueprint.modules.map((module) => ({
        module: module.module,
        parentModule: module.parentModule,
        questionCount: module.questionCount,
        targetAccuracy: module.targetAccuracy,
      })),
    },
    input,
  );
  if (errors.length > 0) return { ok: false, errors };

  const byModule = new Map(input.map((row) => [row.module, row]));

  withTransaction(db, () => {
    for (const module of blueprint.modules) {
      const row = byModule.get(module.module);
      if (!row || row.questionCount === null || row.targetAccuracy === null) {
        throw new Error(`模块 ${module.module} 缺少合法输入`);
      }
      const result = db
        .prepare(
          `UPDATE blueprint_modules
              SET question_count = ?, target_accuracy = ?
            WHERE blueprint_id = ? AND module = ?`,
        )
        .run(
          row.questionCount,
          row.targetAccuracy,
          blueprint.id,
          module.module,
        );
      if (Number(result.changes) !== 1) {
        throw new Error(`模块 ${module.module} 更新失败（changes=${result.changes}）`);
      }
    }

    // 写完再用同一个 loader 复核；失败会抛出并触发事务回滚。
    const next = loadActiveBlueprint(db);
    if (next.totalQuestions !== blueprint.totalQuestions) {
      throw new Error("复核失败：total_questions 发生变化");
    }
    if (next.modules.length !== blueprint.modules.length) {
      throw new Error("复核失败：模块行数发生变化");
    }
  });

  const next = loadActiveBlueprint(db);
  return {
    ok: true,
    action: "updateBlueprint",
    blueprintId: next.id,
    moduleCount: next.modules.length,
    examDate: next.examDate,
  };
}

function updateExamDate(
  db: DatabaseSync,
  payload: RawPayload,
): WriterOk | WriterFail {
  const blueprint = loadActiveBlueprint(db);
  const parsedDate = normalizeExamDate(payload.examDate);
  if (!parsedDate.ok || !isValidExamDate(parsedDate.value)) {
    return {
      ok: false,
      errors: [
        {
          module: "考期",
          field: "examDate",
          message: "考期必须是 YYYY-MM-DD，或留空表示未设置",
        },
      ],
    };
  }
  const examDate = parsedDate.value;

  withTransaction(db, () => {
    const result = db
      .prepare(
        `UPDATE blueprints
            SET exam_date = ?
          WHERE id = ? AND is_active = 1`,
      )
      .run(examDate, blueprint.id);
    if (Number(result.changes) !== 1) {
      throw new Error(`考期更新失败（changes=${result.changes}）`);
    }
  });

  return {
    ok: true,
    action: "updateExamDate",
    blueprintId: blueprint.id,
    moduleCount: blueprint.modules.length,
    examDate,
  };
}

function runApplyPreset(
  db: DatabaseSync,
  payload: RawPayload,
): WriterOk | WriterFail {
  const presetId =
    typeof payload.presetId === "string" ? payload.presetId.trim() : "";
  const preset = getExamPreset(presetId);
  if (!preset) {
    return fail(`未知考情预设：${presetId || "(空)"}`);
  }

  const applied = applyExamPreset(db, preset.id);
  const next = loadActiveBlueprint(db);
  return {
    ok: true,
    action: "applyPreset",
    blueprintId: applied.blueprintId,
    moduleCount: applied.moduleCount,
    examDate: next.examDate,
  };
}

function emit(result: WriterOk | WriterFail, exitCode?: number): void {
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exitCode = exitCode ?? (result.ok ? 0 : 1);
}

async function main(): Promise<void> {
  if (!existsSync(dbPath())) {
    emit(fail(`数据库不存在：${dbPath()}；先跑 npm run db:migrate`));
    return;
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(await readStdin()) as unknown;
  } catch (error) {
    emit(
      fail(
        error instanceof Error && error.message.includes("请求体过大")
          ? error.message
          : "请求不是合法 JSON",
      ),
    );
    return;
  }

  if (
    typeof parsedRaw !== "object" ||
    parsedRaw === null ||
    Array.isArray(parsedRaw)
  ) {
    emit(fail("请求必须为 JSON 对象"));
    return;
  }
  const payload = parsedRaw as RawPayload;

  const db = openWriter();
  let activeRunId: number | null = null;
  let closed = false;
  const closeDbOnce = (): void => {
    if (closed) return;
    closed = true;
    db.close();
  };
  const onSigterm = (): void => {
    if (activeRunId !== null && !closed) {
      try {
        finishRun(
          db,
          activeRunId,
          "failed",
          0,
          1,
          "settings writer terminated (SIGTERM)",
        );
      } catch {
        // 信号退出前尽力释放锁
      }
    }
    closeDbOnce();
    process.exit(143);
  };
  process.once("SIGTERM", onSigterm);

  try {
    // settings 也是写命令：与采集共用同一把锁。
    // web 端是同步等待子进程的（10s 超时），所以**不排队**：
    // 拿不到锁就用结构化错误快速返回，退出码 0，让 web 显示「稍后再试」。
    const runId = beginRun(db, "settings");
    activeRunId = runId;
    const blockedBy = findRunningWrite(db, Date.now(), runId, LOCK_STALE_MS);
    if (blockedBy !== null) {
      const message = `上一轮写任务仍在运行（sync_runs.id=${blockedBy}），本次跳过`;
      finishRun(db, runId, "locked", 0, 0, message);
      activeRunId = null;
      emit(fail("采集正在进行，请稍后再试"), 0);
      return;
    }

    let result: WriterOk | WriterFail;
    try {
      result = await withHeartbeat(db, runId, async () => {
        if (payload.action === "updateBlueprint") {
          return updateBlueprint(db, payload);
        }
        if (payload.action === "updateExamDate") {
          return updateExamDate(db, payload);
        }
        if (payload.action === "applyPreset") {
          return runApplyPreset(db, payload);
        }
        return fail(`未知 action：${String(payload.action)}`);
      });
    } catch (e) {
      finishRun(
        db,
        runId,
        "failed",
        0,
        1,
        e instanceof Error ? e.message : String(e),
      );
      activeRunId = null;
      throw e;
    }

    finishRun(
      db,
      runId,
      result.ok ? "ok" : "failed",
      0,
      result.ok ? 0 : 1,
      result.ok
        ? null
        : result.errors.map((item) => item.message).join("；").slice(0, 500),
    );
    activeRunId = null;
    emit(result);
  } finally {
    process.off("SIGTERM", onSigterm);
    closeDbOnce();
  }
}

try {
  await main();
} catch (e) {
  emit(fail(e instanceof Error ? e.message : String(e)));
}
