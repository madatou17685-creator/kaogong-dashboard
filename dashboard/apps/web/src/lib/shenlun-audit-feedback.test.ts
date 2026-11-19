import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compareShenlunAuditField,
  formatShenlunMaterialScope,
  parseShenlunMaterialOrdinals,
} from "./shenlun-audit-feedback.ts";

const Q1_2025 = {
  questionType: "归纳概括",
  object: "文化创意与地方旅游深度融合的成效",
  scopeMaterialIds: ["m1", "m2", "m3", "m4"],
  answerForm: "one-paragraph" as const,
};
const Q2_2023 = {
  questionType: "综合分析",
  object: "“父母在，不远游，游必有方”的当代内涵（结合资料 5 事例）",
  scopeMaterialIds: ["m5"],
  answerForm: "free" as const,
};
const Q3_2025 = {
  questionType: "公文写作",
  object: "扬州市第三届大运河青年文创产业合作大会简讯（标题＋导语＋三亮点＋意义）",
  scopeMaterialIds: ["m6"],
  answerForm: "official-doc" as const,
};

const META = { maxScore: 20, wordLimitLabel: "不超过300字" };

test("审题对照：材料序号支持范围、顿号与中文数字", () => {
  assert.deepEqual([...parseShenlunMaterialOrdinals("资料 1–4")].sort(), [
    1, 2, 3, 4,
  ]);
  assert.deepEqual([...parseShenlunMaterialOrdinals("材料1、2、3")].sort(), [
    1, 2, 3,
  ]);
  assert.deepEqual([...parseShenlunMaterialOrdinals("资料五")], [5]);
  assert.equal(formatShenlunMaterialScope(["m1", "m2", "m3"]), "资料 1–3");
  assert.equal(formatShenlunMaterialScope(["m5"]), "资料 5");
});

test("审题对照：2023 Q2 不再套用 2025 Q1 的对象与范围", () => {
  const object = compareShenlunAuditField(
    "object",
    "“父母在，不远游，游必有方”的当代内涵",
    Q2_2023,
    META,
  );
  assert.equal(object.status, "match");
  assert.match(object.note, /父母在/);
  const scope = compareShenlunAuditField("scope", "资料 5", Q2_2023, META);
  assert.equal(scope.status, "match");
  const wrongScope = compareShenlunAuditField(
    "scope",
    "资料 1–4",
    Q2_2023,
    META,
  );
  assert.equal(wrongScope.status, "off");
  assert.match(wrongScope.note, /资料 5/);
  assert.doesNotMatch(wrongScope.note, /资料 1–4；资料 5–7/);
});

test("审题对照：2025 Q1 自身仍然判断正确", () => {
  assert.equal(
    compareShenlunAuditField(
      "object",
      "文化创意与地方旅游融合的成效",
      Q1_2025,
      { maxScore: 20, wordLimitLabel: "不超过250字" },
    ).status,
    "match",
  );
  assert.equal(
    compareShenlunAuditField("scope", "资料 1–4", Q1_2025, META).status,
    "match",
  );
  assert.equal(
    compareShenlunAuditField("wordLimit", "250 字", Q1_2025, {
      maxScore: 20,
      wordLimitLabel: "不超过250字",
    }).status,
    "match",
  );
});

test("审题对照：2025 Q3 公文文种与 300 字不再误判", () => {
  assert.equal(
    compareShenlunAuditField("form", "简讯", Q3_2025, {
      maxScore: 20,
      wordLimitLabel: "350字左右",
    }).status,
    "match",
  );
  assert.equal(
    compareShenlunAuditField("wordLimit", "350 字", Q3_2025, {
      maxScore: 20,
      wordLimitLabel: "350字左右",
    }).status,
    "match",
  );
  assert.equal(
    compareShenlunAuditField("wordLimit", "250 字", Q3_2025, {
      maxScore: 20,
      wordLimitLabel: "350字左右",
    }).status,
    "off",
  );
});

test("审题对照：空值、错对象与多读范围都有明确反馈", () => {
  assert.equal(
    compareShenlunAuditField("object", "  ", Q1_2025, META).status,
    "empty",
  );
  assert.equal(
    compareShenlunAuditField("object", "孝道", Q2_2023, META).status,
    "off",
  );
  const extra = compareShenlunAuditField(
    "scope",
    "资料 1–5",
    Q1_2025,
    META,
  );
  assert.equal(extra.status, "close");
  assert.match(extra.note, /多读/);
});
