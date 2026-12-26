/**
 * RPT — 报告口径（9 条）
 *
 * 来源：ke/api/v3/user/analysis（账号当前选择考试：国考-行政执法类）
 * 这 9 条是**唯一**依赖网络的断言组。其余组全部只读本地库。
 */
import type { CheckGroup } from "./types.ts";

/** 可直接粘贴执行的复现命令（RPT 组共用；失败时输出） */
const REPRO_USER =
  'node --experimental-strip-types --input-type=module -e "import {getUserInfo} from \'./packages/fenbi/src/index.ts\';console.log(JSON.stringify(await getUserInfo(),null,2))"';

const REPRO_REPORT =
  'node --experimental-strip-types --input-type=module -e "import {getReport} from \'./packages/fenbi/src/index.ts\';const r=(await getReport()).tikuReport;console.log(JSON.stringify({forecastScore:r.forecastScore,answerCount:r.answerCount,correctCount:r.correctCount,exerciseCount:r.exerciseCount,exerciseDay:r.exerciseDay,scoreRankIndex:r.scoreRankIndex,totalUserCount:r.totalUserCount,userQuiz:r.userQuiz?.name,coverageAnswered:(r.keypoints??[]).reduce((s,k)=>s+(k.answerCount??0),0),coverageTotal:(r.keypoints??[]).reduce((s,k)=>s+(k.questionCount??0),0)},null,2))"';

export const reportGroup: CheckGroup = {
  prefix: "RPT",
  label: "报告口径（网络）",
  checks: [
    {
      id: "RPT-01",
      name: "账号 Cookie 有效",
      run: async () => {
        const { getUserInfo } = await import("../../packages/fenbi/src/index.ts");
        try {
          const user = await getUserInfo();
          return {
            ok: Boolean(user?.id),
            detail: `userId=${user?.id ?? "-"}`,
            repro: REPRO_USER,
          };
        } catch (e) {
          return {
            ok: false,
            detail: e instanceof Error ? e.message : String(e),
            repro: REPRO_USER,
          };
        }
      },
    },
    {
      id: "RPT-02",
      name: "预测分（0–100 + 与快照 ±5pt）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const snap = await latestSnapshot();
        if (!snap || snap.forecast_score === null) {
          return {
            ok: false,
            detail: "无本地快照，无法做量级对照（先跑 npm run sync -- --report-snapshot）",
            repro: "npm run sync -- --report-snapshot",
          };
        }
        const actual = r.data.forecastScore;
        const diff =
          typeof actual === "number" ? Math.abs(actual - snap.forecast_score) : NaN;
        // M39: exact → live invariant。预测分会随作答增长，不锁 68.2950；
        // 只要求 0–100 且与本地快照同量级（±5pt，与 RPT-07 的池漂移容差一致）。
        return {
          ok:
            typeof actual === "number" &&
            Number.isFinite(actual) &&
            actual >= 0 &&
            actual <= 100 &&
            Number.isFinite(diff) &&
            diff <= 5,
          detail:
            `实际 ${actual?.toFixed(4) ?? "-"} / 快照 ${snap.forecast_score.toFixed(4)}` +
            `（差 ${Number.isFinite(diff) ? diff.toFixed(4) : "-"}pt，容差 5pt）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-03",
      name: "累计答题（answer >= correct > 0）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const answered = r.data.answerCount;
        const correct = r.data.correctCount;
        // M39: exact → invariant。数据每天增长，锁 3230 必然漂移；
        // 结构事实是「答过题，且正确数不超过作答数」。
        return {
          ok:
            typeof answered === "number" &&
            typeof correct === "number" &&
            answered >= correct &&
            correct > 0,
          detail: `答题 ${answered ?? "-"} / 正确 ${correct ?? "-"}（要求 answer >= correct > 0）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-04",
      name: "累计正确（0 < correct <= answer）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const answered = r.data.answerCount;
        const correct = r.data.correctCount;
        // M39: exact → invariant。正确数随作答增长，锁 2305 会漂移。
        return {
          ok:
            typeof correct === "number" &&
            typeof answered === "number" &&
            correct > 0 &&
            correct <= answered,
          detail: `正确 ${correct ?? "-"} / 答题 ${answered ?? "-"}（要求 0 < correct <= answer）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-05",
      name: "练习套数（> 0）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const n = r.data.exerciseCount;
        // M39: exact → invariant。套数只增不减，不锁 225。
        return {
          ok: typeof n === "number" && n > 0,
          detail: `实际 ${n ?? "-"}（要求 > 0）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-06",
      name: "学习天数（1 <= day <= 会话跨度+1）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const day = r.data.exerciseDay;
        const span = await sessionSpanDays();
        if (span === null) {
          return {
            ok: false,
            detail: "无法读取 sessions 起始日，不能做跨度上限校验",
            repro: "npm run sync -- --history",
          };
        }
        // M39: exact → invariant。学习天数随使用增长，锁 59 会漂移；
        // 上限用 DB 里最早会话到今天的跨度 +1。
        return {
          ok:
            typeof day === "number" &&
            day > 0 &&
            day <= span + 1,
          detail:
            `实际 ${day ?? "-"} 天 / 会话跨度 ${span} 天（上限 ${span + 1}）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-07",
      name: "排名百分位（0–100 + 与快照 ±5pt）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const rank = r.data.scoreRankIndex;
        const users = r.data.totalUserCount;
        const pct = rank !== undefined && users ? (rank / users) * 100 : NaN;
        const snap = await latestSnapshot();
        const snapPct =
          snap && snap.score_rank !== null && snap.total_users
            ? (snap.score_rank / snap.total_users) * 100
            : null;
        if (snapPct === null) {
          return {
            ok: false,
            detail: "无本地快照排名，无法做量级对照",
            repro: REPRO_REPORT,
          };
        }
        const diff = Number.isFinite(pct) ? Math.abs(pct - snapPct) : NaN;
        // M39: exact → live invariant。江苏A live 池随全站增长，名次/总人数同步漂移；
        // 锁 27.9016% 会天天红，改为 0–100 且与快照差 <= 5pt。
        return {
          ok:
            Number.isFinite(pct) &&
            pct >= 0 &&
            pct <= 100 &&
            Number.isFinite(diff) &&
            diff <= 5,
          detail:
            `实际 ${rank}/${users} = ${Number.isFinite(pct) ? pct.toFixed(4) : "-"}% / ` +
            `快照 ${snapPct.toFixed(4)}%（差 ${Number.isFinite(diff) ? diff.toFixed(4) : "-"}pt，容差 5pt）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-08",
      name: "报告口径与最新本地快照一致（支持 4 考情预设独立切换）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const snap = await latestSnapshot();
        const active = await activeBlueprintName();
        if (!snap?.quiz_name) {
          return {
            ok: false,
            detail: "无本地快照 quiz_name，无法核对报告口径",
            repro: "npm run sync -- --report-snapshot",
          };
        }
        const liveQuiz = r.data.userQuiz?.name?.trim() ?? "";
        return {
          ok: liveQuiz.length > 0 && liveQuiz === snap.quiz_name,
          detail: `报告 ${liveQuiz || "-"} / 快照 ${snap.quiz_name}（当前本地预设：${active ?? "-"}）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-09",
      name: "大纲覆盖（0 < answered <= bank，0 < coverage < 1）",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        let answered = 0;
        let bank = 0;
        for (const kp of r.data.keypoints ?? []) {
          answered += kp.answerCount ?? 0;
          bank += kp.questionCount ?? 0;
        }
        const coverage = bank > 0 ? answered / bank : null;
        const outside = (r.data.answerCount ?? 0) - answered;
        // M39: exact → live invariant。题库与作答都会增长；
        // 保留「大纲内有作答、覆盖未满、大纲外不为负」三条结构事实。
        return {
          ok:
            answered > 0 &&
            bank > 0 &&
            answered <= bank &&
            coverage !== null &&
            coverage > 0 &&
            coverage < 1 &&
            outside >= 0,
          detail:
            `大纲内 ${answered}/${bank}=${coverage === null ? "-" : (coverage * 100).toFixed(2)}%; ` +
            `大纲外 ${outside}（报告累计 ${r.data.answerCount ?? "-"}）`,
          repro: REPRO_REPORT,
        };
      },
    },
  ],
};

// ---------------------------------------------------------------------------
// 共享：拉一次 tikuReport（9 条断言共用，避免重复请求）
// ---------------------------------------------------------------------------

interface TikuReportData {
  forecastScore?: number;
  answerCount?: number;
  correctCount?: number;
  exerciseCount?: number;
  exerciseDay?: number;
  scoreRankIndex?: number;
  totalUserCount?: number;
  userQuiz?: { name?: string } | null;
  keypoints?: readonly { answerCount?: number; questionCount?: number }[] | null;
}

type ReportFetch =
  | { ok: true; data: TikuReportData }
  | { ok: false; result: { ok: false; detail: string; repro: string } };

let cached: ReportFetch | null = null;

interface SnapshotRank {
  quiz_name: string | null;
  forecast_score: number | null;
  score_rank: number | null;
  total_users: number | null;
}

async function latestSnapshot(): Promise<SnapshotRank | null> {
  const { openReadOnlyDb } = await import("./types.ts");
  const { db } = await openReadOnlyDb();
  if (!db) return null;
  try {
    const row = db
      .prepare(
        `SELECT quiz_name, forecast_score, score_rank, total_users
           FROM report_snapshots
          ORDER BY captured_at DESC, id DESC
          LIMIT 1`,
      )
      .get();
    return (row as SnapshotRank | undefined) ?? null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function sessionSpanDays(): Promise<number | null> {
  const { openReadOnlyDb } = await import("./types.ts");
  const { db } = await openReadOnlyDb();
  if (!db) return null;
  try {
    const row = db
      .prepare(
        `SELECT MIN(date(updated_time / 1000, 'unixepoch', '+8 hours')) AS first_day
           FROM sessions`,
      )
      .get() as { first_day: string | null } | undefined;
    const first = row?.first_day;
    if (!first) return null;
    const { todayShanghai } = await import("../../packages/db/src/index.ts");
    const span = Math.round(
      (Date.parse(`${todayShanghai()}T00:00:00Z`) -
        Date.parse(`${first}T00:00:00Z`)) /
        86_400_000,
    );
    return Number.isFinite(span) ? span : null;
  } finally {
    db.close();
  }
}

async function activeBlueprintName(): Promise<string | null> {
  const { openReadOnlyDb } = await import("./types.ts");
  const { db } = await openReadOnlyDb();
  if (!db) return null;
  try {
    const { loadActiveBlueprint } = await import(
      "../../packages/db/src/index.ts"
    );
    return loadActiveBlueprint(db).name;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function fetchTikuReport(): Promise<ReportFetch> {
  if (cached) return cached;
  const { getReport } = await import("../../packages/fenbi/src/index.ts");
  try {
    const payload = await getReport();
    const r = payload?.tikuReport;
    if (!r) {
      cached = {
        ok: false,
        result: {
          ok: false,
          detail: "tikuReport 为空",
          repro: REPRO_USER,
        },
      };
    } else {
      cached = { ok: true, data: r as TikuReportData };
    }
  } catch (e) {
    cached = {
      ok: false,
      result: {
        ok: false,
        detail: e instanceof Error ? e.message : String(e),
        repro: REPRO_REPORT,
      },
    };
  }
  return cached;
}
