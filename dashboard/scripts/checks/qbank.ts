/**
 * QB — 独立题库（/qbank）内容、防剧透、定位与组件规范门禁
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import {
  TUXING_QBANK_CATEGORY_SET,
  analyzeMaterialLocatorMatches,
  listActiveQbankDefinitions,
  loadAllReadyQbankSets,
  loadQbankManifest,
  qbankContentDir,
  validateQbankBank,
} from "@kg/qbank";
import type { CheckGroup, CheckResult } from "./types.ts";

function ok(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(detail: string, repro: string): CheckResult {
  return { ok: false, detail, repro };
}

export const qbankGroup: CheckGroup = {
  prefix: "QB",
  label: "独立题库内容与防剧透门禁",
  checks: [
    {
      id: "QB-01",
      name: "全部激活题库通过 validateQbankBank 强门禁校验",
      run: async () => {
        const defs = listActiveQbankDefinitions();
        const details: string[] = [];
        const errors: string[] = [];
        for (const def of defs) {
          const report = validateQbankBank(def.bankKey);
          if (!report.ok) {
            errors.push(
              `${def.bankKey}(${report.issues.length} 错: ${report.issues[0]?.code})`,
            );
          } else {
            details.push(
              `${def.bankKey}=${report.readySets}套/${report.readyQuestions}题/${report.assetCount}图`,
            );
          }
        }
        return errors.length === 0
          ? ok(details.join("；"))
          : fail(errors.join("；"), "npm run qbank:verify");
      },
    },
    {
      id: "QB-02",
      name: "ziliaofenxi-600 全量 600 题定位高亮命中率 100% 且「其他」分类 < 2%",
      run: async () => {
        const manifest = loadQbankManifest("ziliaofenxi-600");
        if (!manifest) {
          return fail("缺少 ziliaofenxi-600 manifest.json", "npm run qbank:verify");
        }
        const otherCount =
          manifest.categoryCounts.find((c) => c.category === "其他")?.count ?? 0;
        const otherPct = (otherCount / Math.max(1, manifest.readyQuestionCount)) * 100;

        const sets = loadAllReadyQbankSets("ziliaofenxi-600");
        let textHits = 0;
        let blockHits = 0;
        let missed = 0;
        for (const s of sets) {
          for (const m of s.materials) {
            for (const q of m.questions) {
              const res = analyzeMaterialLocatorMatches(
                m.blocks,
                m.locators.filter((l) => l.questionNo === q.questionNo),
              );
              if (res.kind === "text") textHits += 1;
              else if (res.kind === "block") blockHits += 1;
              else missed += 1;
            }
          }
        }

        const detail = `定位命中=${textHits + blockHits}/600（原文 ${textHits} + 图表块 ${blockHits}，失配 ${missed}）；其他=${otherCount}题（${otherPct.toFixed(1)}%）`;
        return missed === 0 && otherPct < 2
          ? ok(detail)
          : fail(detail, "npm run qbank:verify");
      },
    },
    {
      id: "QB-03",
      name: "qbank 组件零 transition-all 且零直接调用 /api/learning",
      run: async () => {
        const dir = path.join(PROJECT_ROOT, "apps/web/src/components/qbank");
        const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/u.test(f));
        const badTransition: string[] = [];
        const badApi: string[] = [];
        for (const f of files) {
          const text = readFileSync(path.join(dir, f), "utf8");
          if (/\btransition-all\b/u.test(text)) badTransition.push(f);
          if (/["']\/api\/learning["']/u.test(text)) badApi.push(f);
        }
        if (badTransition.length === 0 && badApi.length === 0) {
          return ok(`扫描 ${files.length} 个 qbank 组件：0 transition-all / 0 越界写 /api/learning`);
        }
        return fail(
          `transition-all=[${badTransition.join(",")}], api/learning=[${badApi.join(",")}]`,
          "grep -rn 'transition-all\\|/api/learning' apps/web/src/components/qbank",
        );
      },
    },
    {
      id: "QB-04",
      name: "tuxing-700 全量 35 套 / 700 题（0 pending）、分类合规、零虚假正确率且资产图 ≤ 200KB",
      run: async () => {
        const manifest = loadQbankManifest("tuxing-700");
        if (!manifest) {
          return fail("缺少 tuxing-700 manifest.json", "npm run qbank:build:tx700 -- --skip-pdf");
        }
        const pendingSets = manifest.sets.filter((s) => s.status !== "ready").length;
        if (
          manifest.readySetCount !== 35 ||
          manifest.readyQuestionCount !== 700 ||
          pendingSets > 0
        ) {
          return fail(
            `未达到全量完结基线: ${manifest.readySetCount} 套 / ${manifest.readyQuestionCount} 题（pending ${pendingSets} 套）`,
            "npm run qbank:build:tx700 -- --skip-pdf",
          );
        }
        const sets = loadAllReadyQbankSets("tuxing-700");
        let fakeAcc = 0;
        let badCat = 0;
        for (const s of sets) {
          for (const m of s.materials) {
            for (const q of m.questions) {
              if (q.referenceAccuracy !== undefined) fakeAcc += 1;
              if (!TUXING_QBANK_CATEGORY_SET.has(q.category)) badCat += 1;
            }
          }
        }
        const dir = qbankContentDir("tuxing-700");
        let oversized = 0;
        if (dir) {
          const assetsDir = path.join(dir, "assets");
          for (const f of readdirSync(assetsDir)) {
            if (f.startsWith(".")) continue;
            if (statSync(path.join(assetsDir, f)).size > 200 * 1024) {
              oversized += 1;
            }
          }
        }
        const detail = `tuxing-700=${manifest.readySetCount}套/${manifest.readyQuestionCount}题；虚假正确率=${fakeAcc}；越界分类=${badCat}；超200KB=${oversized}`;
        return fakeAcc === 0 && badCat === 0 && oversized === 0
          ? ok(detail)
          : fail(detail, "npm run qbank:verify");
      },
    },
  ],
};
