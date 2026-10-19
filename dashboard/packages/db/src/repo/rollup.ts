/**
 * daily_rollup 全量重算（T2.1）
 *
 * 归日口径（D6）：
 *   date(updated_time / 1000, 'unixepoch', '+8 hours')
 *
 * updated_time 是唯一可用的时间戳：
 *   - status=1：基本等于完成时间；
 *   - status=0：最后更新时间，不是完成时间。
 * 跨天做的卷子只能记在完成/最后更新那天；UI 必须标注。
 *
 * 本文件是**写路径**，只能由 apps/collector 调用。apps/web 走 openReader()。
 *
 * 为什么全量重算而不是增量：
 *   375 场、最多 98 个日行，成本可忽略；全量 DELETE + INSERT 在单事务里
 *   天然幂等，也能自动清掉「sessions 被删/改期」留下的旧日期。
 *   唯一会变化的是 recomputed_at，验收比较时必须排除它。
 *
 * minutes 口径（D7）：
 *   只存 elapsed_time 的已知值，不用 preset_time 或题数估算。
 *   当天没有任何 elapsed_time>0 的场次时，seconds_known / minutes 写 NULL，
 *   不写 0；timed_sessions 记录有多少场有耗时，供 UI 显示「126/151 场有耗时」。
 */
import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "../db.ts";
import { MODULE_ORDER } from "./errors.ts";

/**
 * by_module JSON 的固定 key 顺序：复用错题模块顺序（政治/常识/言语/数量/判断/资料）。
 *
 * 为什么固定：JSON.stringify 保留插入顺序；固定顺序后同一批 sessions
 * 重算两次得到完全相同的字符串，方便 EXCEPT/diff 对账。
 * 若未来报告树新增第七个一级模块，会追加在已知模块之后并排序，
 * 由 M2 检查报警，而不是静默丢弃。
 */
const ROLLUP_MODULE_ORDER = MODULE_ORDER.filter(
  (name) => name !== "非行测考试大纲的题目",
);

export interface DailyRollupRow {
  date: string;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
  minutes: number | null;
  by_module: string | null;
  recomputed_at: number;
  seconds_known: number | null;
  timed_sessions: number;
}

export interface RollupResult {
  days: number;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
  secondsKnown: number;
  timedSessions: number;
  recomputedAt: number;
}

export interface DailyRollupTimingInput {
  seconds: number;
  timedSessions: number;
}

export interface DailyRollupTiming {
  /** timed_sessions=0 时为 null，不写 0 */
  secondsKnown: number | null;
  /** timed_sessions=0 时为 null；否则四舍五入到分钟 */
  minutes: number | null;
}

/** 纯函数：日汇总的 minutes/secondsKnown 语义（T2.1 / D22） */
export function deriveDailyRollupTiming(
  input: DailyRollupTimingInput,
): DailyRollupTiming {
  if (input.timedSessions <= 0) {
    return { secondsKnown: null, minutes: null };
  }
  const secondsKnown = input.seconds;
  return {
    secondsKnown,
    minutes: Math.round(secondsKnown / 60),
  };
}

export interface DailyRollupInputRow extends DailyRollupTimingInput {
  date: string;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
}

export type DailyRollupDerivedRow = DailyRollupInputRow & DailyRollupTiming;

/** 纯函数：批量派生日汇总；空数组返回空数组 */
export function aggregateDailyRollup(
  rows: readonly DailyRollupInputRow[],
): DailyRollupDerivedRow[] {
  return rows.map((row) => ({
    ...row,
    ...deriveDailyRollupTiming(row),
  }));
}

interface SessionDayAgg {
  date: string;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
  seconds: number;
  timed_sessions: number;
}

interface ModuleDayAgg {
  date: string;
  module: string;
  q: number;
  c: number;
}

interface ModuleCounts {
  q: number;
  c: number;
}

const SESSION_DAY_SQL = `
  SELECT date(updated_time / 1000, 'unixepoch', '+8 hours') AS date,
         COUNT(*) AS sessions,
         SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed,
         COALESCE(SUM(answer_count), 0) AS answered,
         COALESCE(SUM(correct_count), 0) AS correct,
         COALESCE(SUM(elapsed_time), 0) AS seconds,
         SUM(CASE WHEN elapsed_time > 0 THEN 1 ELSE 0 END) AS timed_sessions
    FROM sessions
   WHERE updated_time IS NOT NULL
   GROUP BY date
   ORDER BY date
`;

/**
 * 模块拆分只认 depth=0（D3/D19）。
 *
 * session_keypoints 没有逐考点 answer_count，所以 by_module 只能存
 * 卷面题量 q 与正确数 c，不能存 answered。depth>0 的节点会交叉重叠
 * （实测父节点 < 子节点之和），禁止在这里聚合。
 */
const MODULE_DAY_SQL = `
  SELECT date(s.updated_time / 1000, 'unixepoch', '+8 hours') AS date,
         k.name AS module,
         COALESCE(SUM(k.question_count), 0) AS q,
         COALESCE(SUM(k.correct_count), 0) AS c
    FROM session_keypoints k
    JOIN sessions s ON s.exercise_id = k.session_id
   WHERE k.depth = 0
     AND s.status = 1
     AND s.updated_time IS NOT NULL
   GROUP BY date, k.name
   ORDER BY date, k.name
`;

function querySessionDays(db: DatabaseSync): SessionDayAgg[] {
  return db.prepare(SESSION_DAY_SQL).all() as unknown as SessionDayAgg[];
}

function queryModuleDays(db: DatabaseSync): ModuleDayAgg[] {
  return db.prepare(MODULE_DAY_SQL).all() as unknown as ModuleDayAgg[];
}

function orderedModuleNames(counts: Map<string, ModuleCounts>): string[] {
  const known: string[] = [];
  for (const name of ROLLUP_MODULE_ORDER) {
    if (counts.has(name)) known.push(name);
  }
  const unknown = [...counts.keys()].filter((name) => !known.includes(name)).sort();
  return [...known, ...unknown];
}

/**
 * 全量重算 daily_rollup（单事务）。
 *
 * 调用方：apps/collector 在 --rollup、以及 --history / --reports / --details /
 * --incremental 写事务提交之后调用。不要把它塞进采集的同一事务：
 * 重算失败不应回滚已写入的采集数据。
 */
export function recomputeDailyRollup(
  db: DatabaseSync,
  now: number = Date.now(),
): RollupResult {
  const sessionDays = querySessionDays(db);
  const moduleDays = queryModuleDays(db);

  const modulesByDate = new Map<string, Map<string, ModuleCounts>>();
  for (const row of moduleDays) {
    let byModule = modulesByDate.get(row.date);
    if (!byModule) {
      byModule = new Map<string, ModuleCounts>();
      modulesByDate.set(row.date, byModule);
    }
    byModule.set(row.module, { q: row.q, c: row.c });
  }

  return withTransaction(db, () => {
    db.exec("DELETE FROM daily_rollup");

    const insert = db.prepare(`
      INSERT INTO daily_rollup (
        date, sessions, completed, answered, correct, minutes,
        by_module, recomputed_at, seconds_known, timed_sessions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let sessions = 0;
    let completed = 0;
    let answered = 0;
    let correct = 0;
    let secondsKnown = 0;
    let timedSessions = 0;

    for (const row of sessionDays) {
      const timed = Number(row.timed_sessions ?? 0);
      const timing = deriveDailyRollupTiming({
        seconds: Number(row.seconds ?? 0),
        timedSessions: timed,
      });
      const knownSeconds = timing.secondsKnown;
      const minutes = timing.minutes;

      let byModuleJson: string | null = null;
      const byModule = modulesByDate.get(row.date);
      if (byModule && byModule.size > 0) {
        const obj: Record<string, ModuleCounts> = {};
        for (const name of orderedModuleNames(byModule)) {
          const counts = byModule.get(name);
          if (!counts) continue;
          obj[name] = { q: counts.q, c: counts.c };
        }
        byModuleJson = JSON.stringify(obj);
      }

      insert.run(
        row.date,
        row.sessions,
        row.completed,
        row.answered,
        row.correct,
        minutes,
        byModuleJson,
        now,
        knownSeconds,
        timed,
      );

      sessions += Number(row.sessions);
      completed += Number(row.completed);
      answered += Number(row.answered);
      correct += Number(row.correct);
      if (knownSeconds !== null) secondsKnown += knownSeconds;
      timedSessions += timed;
    }

    return {
      days: sessionDays.length,
      sessions,
      completed,
      answered,
      correct,
      secondsKnown,
      timedSessions,
      recomputedAt: now,
    };
  });
}

/** 读取日汇总（apps/web 与 verify 用；按日期升序） */
export function getDailyRollup(db: DatabaseSync): DailyRollupRow[] {
  return db
    .prepare(
      `SELECT date, sessions, completed, answered, correct, minutes,
              by_module, recomputed_at, seconds_known, timed_sessions
         FROM daily_rollup
        ORDER BY date`,
    )
    .all() as unknown as DailyRollupRow[];
}
