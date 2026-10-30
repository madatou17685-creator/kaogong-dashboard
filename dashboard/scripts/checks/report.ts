/**
 * RPT — 报告口径（9 条）
 *
 * 来源：ke/api/v3/user/analysis（账号当前选择考试：国考-行政执法类）
 * 这 9 条是**唯一**依赖网络的断言组。其余组全部只读本地库。
 */
import { BASELINE, near } from "./types.ts";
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
      name: "预测分",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        return {
          ok: near(r.data.forecastScore, BASELINE.forecastScore, 0.01),
          detail: `实际 ${r.data.forecastScore?.toFixed(4)} / 期望 ${BASELINE.forecastScore.toFixed(4)}`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-03",
      name: "累计答题",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        return {
          ok: r.data.answerCount === BASELINE.answerCount,
          detail: `实际 ${r.data.answerCount} / 期望 ${BASELINE.answerCount}`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-04",
      name: "累计正确",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        return {
          ok: r.data.correctCount === BASELINE.correctCount,
          detail: `实际 ${r.data.correctCount} / 期望 ${BASELINE.correctCount}`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-05",
      name: "练习套数",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        return {
          ok: r.data.exerciseCount === BASELINE.exerciseCount,
          detail: `实际 ${r.data.exerciseCount} / 期望 ${BASELINE.exerciseCount}`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-06",
      name: "学习天数",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        return {
          ok: r.data.exerciseDay === BASELINE.exerciseDay,
          detail: `实际 ${r.data.exerciseDay} / 期望 ${BASELINE.exerciseDay}`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-07",
      name: "排名百分位",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        const rank = r.data.scoreRankIndex;
        const users = r.data.totalUserCount;
        const pct = rank !== undefined && users ? (rank / users) * 100 : NaN;
        return {
          ok: near(
            pct,
            BASELINE.rankPercentile,
            BASELINE.liveRankPercentileTolerancePt,
          ),
          detail:
            `实际 ${rank}/${users} = ${Number.isNaN(pct) ? "-" : pct.toFixed(4)}% / ` +
            `期望 ${BASELINE.rankPercentile.toFixed(4)}% ±${BASELINE.liveRankPercentileTolerancePt}pt` +
            `（江苏A live 池随全站增长，只做量级校验；本地快照由 SNP-04 精确校验）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-08",
      name: "报告口径",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        return {
          ok: r.data.userQuiz?.name === "江苏省考（A类）",
          detail: `实际 ${r.data.userQuiz?.name ?? "-"}（目标考试：2026-12-06 江苏省考 A 类）`,
          repro: REPRO_REPORT,
        };
      },
    },
    {
      id: "RPT-09",
      name: "大纲覆盖合计",
      run: async () => {
        const r = await fetchTikuReport();
        if (!r.ok) return r.result;
        let answered = 0;
        let total = 0;
        for (const kp of r.data.keypoints ?? []) {
          answered += kp.answerCount ?? 0;
          total += kp.questionCount ?? 0;
        }

        /**
         * RPT-09 是 live API 检查，题库总量会随粉笔加题增长：
         *  - 已答 1811 精确（江苏A 快照）；
         *  - 题库总量只设下限（只增不减），抓解析回归（0 / 取错字段 / 大幅缩水），
         *    不追每日新增。
         * DB 快照 30,510 仍由 snapshot.ts / metrics.ts 精确校验；
         * UI 的覆盖率分母保持 30,510，不随 live 总量变化。
         */
        const answeredOk = answered === BASELINE.coverageAnswered;
        const totalOk = total >= BASELINE.coverageTotal;
        const drift = total - BASELINE.coverageTotal;

        return {
          ok: answeredOk && totalOk,
          detail:
            `实际 ${answered}/${total} / 期望 ${BASELINE.coverageAnswered}/≥${BASELINE.coverageTotal}` +
            (drift > 0 ? `（题库较基线 +${drift}，外部漂移）` : ""),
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
