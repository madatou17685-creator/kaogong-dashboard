import test from "node:test";
import assert from "node:assert/strict";
import type { ShenlunBankManifestQuestion } from "@kg/tutorial/shenlun-bank-meta";
import {
  buildShenlunWorkbenchCoverage,
  buildShenlunWorkbenchCoverageMap,
} from "./shenlun-workbench-catalog.ts";

function question(
  questionKey: string,
  province: "jiangsu-a" | "zhejiang-a",
  questionType: ShenlunBankManifestQuestion["questionType"],
): ShenlunBankManifestQuestion {
  return { questionKey, province, questionType } as unknown as ShenlunBankManifestQuestion;
}

const QUESTIONS = [
  question("jiangsu-a-2024/q1", "jiangsu-a", "归纳概括"),
  question("jiangsu-a-2024/q2", "jiangsu-a", "综合分析"),
  question("jiangsu-a-2024/q3", "jiangsu-a", "公文写作"),
  question("jiangsu-a-2024/q4", "jiangsu-a", "综合写作"),
  question("zhejiang-a-2021/q1", "zhejiang-a", "归纳概括"),
  question("zhejiang-a-2021/q2", "zhejiang-a", "综合分析"),
  question("zhejiang-a-2021/q3", "zhejiang-a", "综合写作"),
] as const;

const MODELS = [
  { questionKey: "jiangsu-a-2024/q1", questionType: "归纳概括" },
  { questionKey: "jiangsu-a-2024/q2", questionType: "综合分析" },
  { questionKey: "zhejiang-a-2021/q2", questionType: "综合分析" },
] as const;

test("coverage：全部/江苏/浙江的小题、大作文与已建数", () => {
  const all = buildShenlunWorkbenchCoverage(QUESTIONS, MODELS, "all");
  assert.equal(all.totalQuestions, 7);
  assert.equal(all.smallQuestions, 5);
  assert.equal(all.essayQuestions, 2);
  assert.equal(all.modeledSmallQuestions, 3);
  assert.equal(all.unmodeledSmallQuestions, 2);
  assert.deepEqual(all.byType["归纳概括"], { total: 2, modeled: 1 });
  assert.deepEqual(all.byType["综合分析"], { total: 2, modeled: 2 });
  assert.deepEqual(all.byType["公文写作"], { total: 1, modeled: 0 });
  assert.deepEqual(all.byType["综合写作"], { total: 2, modeled: 0 });

  const jiangsu = buildShenlunWorkbenchCoverage(
    QUESTIONS,
    MODELS,
    "jiangsu-a",
  );
  assert.equal(jiangsu.totalQuestions, 4);
  assert.equal(jiangsu.smallQuestions, 3);
  assert.equal(jiangsu.essayQuestions, 1);
  assert.equal(jiangsu.modeledSmallQuestions, 2);
  assert.equal(jiangsu.unmodeledSmallQuestions, 1);

  const zhejiang = buildShenlunWorkbenchCoverage(
    QUESTIONS,
    MODELS,
    "zhejiang-a",
  );
  assert.equal(zhejiang.totalQuestions, 3);
  assert.equal(zhejiang.smallQuestions, 2);
  assert.equal(zhejiang.essayQuestions, 1);
  assert.equal(zhejiang.modeledSmallQuestions, 1);
  assert.equal(zhejiang.unmodeledSmallQuestions, 1);
});

test("coverage：map 三份结果与单省调用一致", () => {
  const map = buildShenlunWorkbenchCoverageMap(QUESTIONS, MODELS);
  assert.deepEqual(map.all, buildShenlunWorkbenchCoverage(QUESTIONS, MODELS, "all"));
  assert.deepEqual(
    map["jiangsu-a"],
    buildShenlunWorkbenchCoverage(QUESTIONS, MODELS, "jiangsu-a"),
  );
  assert.deepEqual(
    map["zhejiang-a"],
    buildShenlunWorkbenchCoverage(QUESTIONS, MODELS, "zhejiang-a"),
  );
});
