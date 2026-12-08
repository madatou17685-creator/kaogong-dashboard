import test from "node:test";
import assert from "node:assert/strict";
import { getShenlunProvinceGuide } from "./shenlun-province-guide.ts";
import { readShenlunBankManifest } from "./shenlun-bank-io.ts";

const manifest = readShenlunBankManifest();
const jiangsu = getShenlunProvinceGuide("jiangsu-a");
const zhejiang = getShenlunProvinceGuide("zhejiang-a");
const guangdong = getShenlunProvinceGuide("guangdong");

test("江苏、浙江与广东考情卡均已存在", () => {
  assert.ok(manifest.data, manifest.error ?? "题库 manifest 未构建");
  assert.ok(jiangsu, "江苏考情卡未定义");
  assert.ok(zhejiang, "浙江考情卡未定义");
  assert.ok(guangdong, "广东考情卡未定义");
});

test("江苏考情卡：2017–2026 十卷 28 题与 manifest 完全一致", () => {
  assert.ok(manifest.data && jiangsu);
  const papers = manifest.data.papers.filter(
    (paper) => paper.province === "jiangsu-a",
  );
  const questions = manifest.data.questions.filter(
    (question) => question.province === "jiangsu-a",
  );
  assert.deepEqual(
    [...new Set(papers.map((paper) => paper.year))].sort((a, b) => a - b),
    [...jiangsu.years].sort((a, b) => a - b),
  );
  assert.equal(jiangsu.papers, papers.length);
  assert.equal(jiangsu.questions, questions.length);
  assert.equal(jiangsu.questionsPerPaper, 4);
  for (const paper of papers.filter((item) => item.complete)) {
    const scores = paper.questionKeys.map((key) => {
      const question = manifest.data?.questions.find(
        (item) => item.questionKey === key,
      );
      return question?.maxScore ?? 0;
    });
    assert.deepEqual(scores, [...jiangsu.scoreSplit]);
    assert.equal(
      scores.reduce((sum, score) => sum + score, 0),
      jiangsu.totalScore,
    );
  }
  const counts = manifest.data.counts.byProvince["jiangsu-a"].byQuestionType;
  const actual = jiangsu.questionTypes.map((item) => ({
    type: item.type,
    count: counts[item.type] ?? 0,
  }));
  assert.deepEqual(actual, [...jiangsu.questionTypes]);
  const matCounts = papers.map((p) => p.materialCount);
  assert.equal(Math.min(...matCounts), jiangsu.materialRange.min);
  assert.equal(Math.max(...matCounts), jiangsu.materialRange.max);
  assert.ok(jiangsu.dataNote.includes("n=28"));
  assert.equal(jiangsu.essay.questionId, "q4");
  assert.equal(jiangsu.essay.score, 40);
});

test("年份 / 卷数 / 题量 / 每卷题数与真实 manifest 一致", () => {
  assert.ok(manifest.data && zhejiang);
  const papers = manifest.data.papers.filter(
    (paper) => paper.province === "zhejiang-a",
  );
  const questions = manifest.data.questions.filter(
    (question) => question.province === "zhejiang-a",
  );
  assert.deepEqual(
    [...new Set(papers.map((paper) => paper.year))].sort((a, b) => a - b),
    [...zhejiang.years].sort((a, b) => a - b),
  );
  assert.equal(zhejiang.papers, papers.length);
  assert.equal(zhejiang.questions, questions.length);
  assert.equal(zhejiang.questionsPerPaper, 3);
  assert.equal(
    papers.every(
      (paper) => paper.questionKeys.length === zhejiang.questionsPerPaper,
    ),
    true,
  );
  assert.deepEqual(zhejiang.missingYears, [2022]);
  assert.equal(papers.some((paper) => paper.year === 2022), false);
  assert.ok(zhejiang.missingYearNote.includes("不补造"));
});

test("分值结构 20 / 30 / 50，每卷合计 100", () => {
  assert.ok(manifest.data && zhejiang);
  for (const paper of manifest.data.papers.filter(
    (item) => item.province === "zhejiang-a",
  )) {
    const scores = paper.questionKeys.map((key) => {
      const question = manifest.data?.questions.find(
        (item) => item.questionKey === key,
      );
      return question?.maxScore ?? 0;
    });
    assert.deepEqual(
      scores,
      [...zhejiang.scoreSplit],
      `${paper.paperId} 分值不是 20/30/50`,
    );
    assert.equal(
      scores.reduce((sum, score) => sum + score, 0),
      zhejiang.totalScore,
    );
  }
});

test("题型分布与短评统计和真实 manifest 一致", () => {
  assert.ok(manifest.data && zhejiang);
  const counts = manifest.data.counts.byProvince["zhejiang-a"].byQuestionType;
  const actual = zhejiang.questionTypes.map((item) => ({
    type: item.type,
    count: counts[item.type] ?? 0,
  }));
  assert.deepEqual(actual, [...zhejiang.questionTypes]);
  assert.equal(
    zhejiang.questionTypes.reduce((sum, item) => sum + item.count, 0),
    zhejiang.questions,
  );
  const titles = manifest.data.questions
    .filter((question) => question.province === "zhejiang-a")
    .map((question) => question.title);
  const shortReview = titles.filter(
    (title) => title.includes("短评") || title.includes("微评论"),
  ).length;
  assert.equal(zhejiang.shortReview.count, shortReview);
  assert.equal(zhejiang.shortReview.sampleSize, zhejiang.questions);
  assert.ok(zhejiang.shortReview.note.includes("n=15"));
});

test("材料份数随卷变化，不写死固定值", () => {
  assert.ok(manifest.data && zhejiang);
  const counts = manifest.data.papers
    .filter((paper) => paper.province === "zhejiang-a")
    .map((paper) => paper.materialCount);
  assert.equal(Math.min(...counts), zhejiang.materialRange.min);
  assert.equal(Math.max(...counts), zhejiang.materialRange.max);
  assert.ok(zhejiang.materialRange.note.includes("随卷变化"));
});

test("大作文 Q3 / 50 分 / 1000–1200 字，复习建议不是官方要求", () => {
  assert.ok(manifest.data && zhejiang);
  const essay = manifest.data.questions.find(
    (question) => question.questionKey === "zhejiang-a-2026/q3",
  );
  assert.ok(essay);
  assert.equal(essay.questionType, "综合写作");
  assert.equal(essay.maxScore, zhejiang.essay.score);
  assert.equal(essay.wordLimitLabel, "1000-1200字");
  assert.equal(zhejiang.essay.questionId, "q3");
  assert.equal(zhejiang.essay.ordinal, 3);
  assert.ok(zhejiang.essay.wordLimitNote.includes("1000~1200字"));
  assert.ok(zhejiang.reviewSteps.length > 0);
  assert.ok(zhejiang.dataNote.includes("n=15"));
  assert.ok(zhejiang.comparison.some((item) => item.includes("江苏")));
});

test("广东考情卡：2024–2026 六卷（省市/县镇）18 题与 manifest 完全一致", () => {
  assert.ok(manifest.data && guangdong);
  const papers = manifest.data.papers.filter(
    (paper) => paper.province === "guangdong",
  );
  const questions = manifest.data.questions.filter(
    (question) => question.province === "guangdong",
  );
  assert.deepEqual(
    [...new Set(papers.map((paper) => paper.year))].sort((a, b) => a - b),
    [...guangdong.years].sort((a, b) => a - b),
  );
  assert.equal(guangdong.papers, papers.length);
  assert.equal(guangdong.questions, questions.length);
  assert.equal(guangdong.questionsPerPaper, 3);
  assert.equal(
    papers.every((paper) => paper.questionKeys.length === guangdong.questionsPerPaper),
    true,
  );
  assert.deepEqual(guangdong.missingYears, []);

  for (const paper of papers) {
    const scores = paper.questionKeys.map((key) => {
      const question = manifest.data?.questions.find(
        (item) => item.questionKey === key,
      );
      return question?.maxScore ?? 0;
    });
    assert.deepEqual(scores, [...guangdong.scoreSplit]);
    assert.equal(
      scores.reduce((sum, score) => sum + score, 0),
      guangdong.totalScore,
    );
  }

  const counts = manifest.data.counts.byProvince.guangdong.byQuestionType;
  const actual = guangdong.questionTypes.map((item) => ({
    type: item.type,
    count: counts[item.type] ?? 0,
  }));
  assert.deepEqual(actual, [...guangdong.questionTypes]);
  assert.equal(
    guangdong.questionTypes.reduce((sum, item) => sum + item.count, 0),
    guangdong.questions,
  );
  assert.equal(guangdong.shortReview.count, 0);
  assert.equal(guangdong.shortReview.sampleSize, guangdong.questions);
  assert.ok(guangdong.dataNote.includes("n=18"));
  assert.equal(guangdong.essay.questionId, "q3");
  assert.equal(guangdong.essay.score, 50);
});
