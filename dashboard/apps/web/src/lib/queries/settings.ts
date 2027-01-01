import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { getExamPreset, loadActiveBlueprint, resolveExamPresetByName } from "@kg/db";
import type { BlueprintFormRow } from "@/components/blueprint-form";
import { readTopbarMeta } from "@/lib/queries/meta";
import { readEffectiveExamPrefs } from "@/lib/queries/user-exam-prefs";

const DATA_WRITE_MODES = [
  "history",
  "session_report",
  "session_detail",
  "report_snapshot",
  "wrong_questions",
  "incremental",
] as const;

const MODE_PLACEHOLDERS = DATA_WRITE_MODES.map(() => "?").join(", ");

export interface SyncRunView {
  id: number;
  mode: string;
  status: string;
  startedAt: number | null;
  finishedAt: number | null;
  requests: number;
  failed: number;
  error: string | null;
}

export interface SettingsPageData {
  hasFenbiDb: boolean;
  blueprint: {
    id: number;
    name: string;
    examDate: string | null;
    totalQuestions: number;
    durationMin: number | null;
    modules: BlueprintFormRow[];
  };
  sync: {
    dataAsOf: number | null;
    dataAsOfSource: "sync_runs" | "report_snapshots" | "none";
    reportSnapshotAt: number | null;
    rollupAt: number | null;
    lastRun: SyncRunView | null;
    lastDataWrite: SyncRunView | null;
    pendingReport: number;
    pendingDetail: number;
    activeWrong: number;
  };
}

interface SyncRunDbRow {
  id: number;
  mode: string;
  status: string;
  started_at: number | null;
  finished_at: number | null;
  requests: number;
  failed: number;
  error: string | null;
}

function toRun(row: SyncRunDbRow | undefined): SyncRunView | null {
  if (!row) return null;
  return {
    id: row.id,
    mode: row.mode,
    status: row.status,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    requests: row.requests,
    failed: row.failed,
    error: row.error,
  };
}

/**
 * T4.9 设置页取数。
 *
 * 同步状态只读：最近 run、上次成功数据写入（排除 rollup）、待处理 report/detail、
 * dataAsOf。待处理条件与 apps/collector/src/index.ts collectStatus 完全一致；
 * 改一处必须同步改另一处。
 */
export function readSettings(db: DatabaseSync): SettingsPageData {
  const blueprint = loadActiveBlueprint(db);
  const meta = readTopbarMeta(db);
  const now = Date.now();
  const guard = now + 86_400_000;

  const lastRow = db
    .prepare(
      `SELECT id, mode, status, started_at, finished_at, requests, failed, error
         FROM sync_runs
        WHERE mode != 'settings'
        ORDER BY id DESC LIMIT 1`,
    )
    .get() as unknown as SyncRunDbRow | undefined;

  const lastDataRow = db
    .prepare(
      `SELECT id, mode, status, started_at, finished_at, requests, failed, error
         FROM sync_runs
        WHERE status = 'ok'
          AND mode IN (${MODE_PLACEHOLDERS})
          AND finished_at IS NOT NULL
        ORDER BY finished_at DESC, id DESC LIMIT 1`,
    )
    .get(...DATA_WRITE_MODES) as unknown as SyncRunDbRow | undefined;

  const pendingReport = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM sessions
          WHERE status = 1
            AND (report_fetched_at IS NULL OR updated_time > report_fetched_at OR report_fetched_at > ?)
            AND (report_status IS NULL OR report_status NOT IN ('absent'))
            AND report_attempts < 3`,
      )
      .get(guard) as unknown as { n: number }
  ).n;

  const pendingDetail = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM sessions
          WHERE status = 1
            AND sheet_type NOT IN (1, 2)
            AND report_fetched_at IS NOT NULL
            AND (detail_fetched_at IS NULL OR updated_time > detail_fetched_at OR detail_fetched_at > ?)
            AND (detail_status IS NULL OR detail_status NOT IN ('absent', 'not_applicable'))
            AND detail_attempts < 3`,
      )
      .get(guard) as unknown as { n: number }
  ).n;

  const activeWrong = (
    db
      .prepare("SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NULL")
      .get() as unknown as { n: number }
  ).n;

  return {
    hasFenbiDb: true,
    blueprint: {
      id: blueprint.id,
      name: blueprint.name,
      examDate: blueprint.examDate,
      totalQuestions: blueprint.totalQuestions,
      durationMin: blueprint.durationMin,
      modules: blueprint.modules.map((module) => ({
        module: module.module,
        parentModule: module.parentModule,
        questionCount: module.questionCount,
        targetAccuracy: module.targetAccuracy,
        sortOrder: module.sortOrder,
        note: module.note,
      })),
    },
    sync: {
      dataAsOf: meta.dataAsOf,
      dataAsOfSource: meta.dataAsOfSource,
      reportSnapshotAt: meta.reportSnapshotAt,
      rollupAt: meta.rollupAt,
      lastRun: toRun(lastRow),
      lastDataWrite: toRun(lastDataRow),
      pendingReport: Number(pendingReport),
      pendingDetail: Number(pendingDetail),
      activeWrong: Number(activeWrong),
    },
  };
}

/**
 * 冷启动（无 fenbi.db 或未初始化粉笔库）时的设置页取数：
 * 从 learning.db `user_exam_prefs`（或默认考情预设）构造完整可读考情，不阻断设置页。
 */
export function readLocalOnlySettings(): SettingsPageData {
  const effective = readEffectiveExamPrefs();
  const preset =
    getExamPreset(effective.presetId) ?? resolveExamPresetByName(null);

  return {
    hasFenbiDb: false,
    blueprint: {
      id: 0,
      name: preset.name,
      examDate: effective.examDate,
      totalQuestions: preset.totalQuestions,
      durationMin: preset.examMinutes,
      modules: preset.modules.map((module) => ({
        module: module.module,
        parentModule: module.parentModule,
        questionCount: module.questionCount,
        targetAccuracy: module.targetAccuracy,
        sortOrder: module.sortOrder,
        note: module.note,
      })),
    },
    sync: {
      dataAsOf: null,
      dataAsOfSource: "none",
      reportSnapshotAt: null,
      rollupAt: null,
      lastRun: null,
      lastDataWrite: null,
      pendingReport: 0,
      pendingDetail: 0,
      activeWrong: 0,
    },
  };
}
