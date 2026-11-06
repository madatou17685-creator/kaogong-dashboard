import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_TEMPLATES,
  SHENLUN_TEMPLATE_FIELD_IDS,
  SHENLUN_TEMPLATE_GENRES,
  SHENLUN_TEMPLATE_THEME_TYPES,
  getShenlunTemplate,
  isShenlunTemplateGenre,
  isShenlunTemplateThemeType,
} from "./shenlun-templates.ts";
import { SHENLUN_SENTENCE_CATEGORIES } from "./shenlun-sentences.ts";

test("4 个模板覆盖 4 种主题类型，id 唯一", () => {
  assert.equal(SHENLUN_TEMPLATES.length, 4);
  assert.equal(
    new Set(SHENLUN_TEMPLATES.map((template) => template.templateId)).size,
    4,
  );
  assert.deepEqual(
    SHENLUN_TEMPLATES.map((template) => template.themeType),
    [...SHENLUN_TEMPLATE_THEME_TYPES],
  );
});

test("每个模板 7 个槽位，必填 5 个，三段分论点句式齐全", () => {
  for (const template of SHENLUN_TEMPLATES) {
    assert.deepEqual(
      template.fields.map((field) => field.id),
      [...SHENLUN_TEMPLATE_FIELD_IDS],
    );
    assert.equal(
      template.fields.filter((field) => field.required).length,
      5,
      `${template.templateId} 必填槽位不是 5 个`,
    );
    for (const genre of SHENLUN_TEMPLATE_GENRES) {
      const patterns = template.pointPatterns[genre];
      assert.equal(patterns.length, 3, `${template.templateId}/${genre} 不是 3 条`);
      for (const pattern of patterns) {
        assert.ok(pattern.trim().length > 0);
      }
    }
    assert.equal(template.checks.length, 3);
    assert.ok(template.summary.trim().length > 0);
    assert.ok(template.bestFor.trim().length > 0);
    assert.ok(template.sourceNote.includes("袁东"));
  }
});

test("槽位字段完整，句式类别都存在句库里", () => {
  for (const template of SHENLUN_TEMPLATES) {
    for (const field of template.fields) {
      assert.ok(field.label.trim().length > 0);
      assert.ok(field.formula.trim().length > 0);
      assert.ok(field.hint.trim().length > 0);
      assert.ok(field.example.trim().length > 0);
      assert.ok(field.sentenceCategories.length > 0);
      for (const category of field.sentenceCategories) {
        assert.ok(
          SHENLUN_SENTENCE_CATEGORIES.includes(category),
          `${template.templateId}/${field.id} 类别非法：${category}`,
        );
      }
      assert.ok(
        field.formula.length < 160,
        `${template.templateId}/${field.id} 公式太长，像整篇范文`,
      );
    }
  }
});

test("模板例子与 6 道江苏 A / 跨省例题对得上", () => {
  const single = getShenlunTemplate("single-argument");
  assert.ok(single);
  assert.ok(single.examples.title.includes("资源活化"));
  const abc = getShenlunTemplate("dual-abc");
  assert.ok(abc);
  assert.ok(abc.examples.title.includes("标准筑基"));
  const multi = getShenlunTemplate("multi-argument");
  assert.ok(multi);
  assert.equal(multi.examples.title, "心路·辛路·新路");
});

test("按 id 查找与类型守卫", () => {
  assert.equal(getShenlunTemplate("single-argument")?.themeType, "单主题");
  assert.equal(getShenlunTemplate("not-exist"), null);
  assert.equal(isShenlunTemplateThemeType("双主题 ABC"), true);
  assert.equal(isShenlunTemplateThemeType("双主题"), false);
  assert.equal(isShenlunTemplateGenre("策论文"), true);
  assert.equal(isShenlunTemplateGenre("散文"), false);
});
