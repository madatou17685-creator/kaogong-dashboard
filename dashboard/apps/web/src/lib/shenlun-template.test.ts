import test from "node:test";
import assert from "node:assert/strict";
import { getShenlunTemplate } from "@kg/tutorial/shenlun-templates";
import {
  analyzeShenlunTemplateDraft,
  createEmptyShenlunTemplateStore,
  createShenlunTemplateDraft,
  deleteShenlunSavedTemplate,
  incrementShenlunTemplateUsage,
  parseShenlunTemplateStore,
  saveShenlunTemplate,
  serializeShenlunTemplateStore,
  shenlunTemplateDraftKey,
  shenlunTemplateDraftToOutline,
  upsertShenlunTemplateDraft,
} from "./shenlun-template.ts";

const TEMPLATE = getShenlunTemplate("single-argument")!;

function filledDraft() {
  const draft = createShenlunTemplateDraft(TEMPLATE, "jiangsu-a-2025/q4", 1);
  return {
    ...draft,
    values: {
      title: "以文化创新创造，激活新质生产力动能",
      thesis: "唯有激发文化创新创造活力，方能赋能新质生产力。",
      "point-1": "以资源活化固本，让文化创新有根可依。",
      "point-2": "以融合创新强筋，让新质生产力有势可乘。",
      "point-3": "以机制创新聚力，让创造活力有渠可泄。",
    },
    bases: ["m7-p2", "m7-p3", "m7-p4"] as [string, string, string],
  };
}

test("坏数据 / 旧版本回退空 store", () => {
  for (const raw of [null, "", "not json", "[]", '{"schemaVersion":2}']) {
    assert.deepEqual(
      parseShenlunTemplateStore(raw),
      createEmptyShenlunTemplateStore(),
    );
  }
});

test("保存 / 更新 / 删除 / 使用次数", () => {
  let store = createEmptyShenlunTemplateStore();
  const draft = filledDraft();
  store = upsertShenlunTemplateDraft(store, draft, 10);
  assert.ok(
    store.drafts[shenlunTemplateDraftKey(TEMPLATE.templateId, draft.questionKey)],
  );

  const saved = saveShenlunTemplate(store, draft, "我的单主题模板", {
    id: "user-1",
    now: 20,
  });
  store = saved.store;
  assert.equal(store.saved.length, 1);
  assert.equal(store.saved[0]?.name, "我的单主题模板");
  assert.equal(store.saved[0]?.useCount, 0);

  store = incrementShenlunTemplateUsage(store, "user-1");
  assert.equal(store.saved[0]?.useCount, 1);

  const updated = saveShenlunTemplate(store, draft, "我的单主题模板 v2", {
    id: "user-1",
    now: 30,
  });
  store = updated.store;
  assert.equal(store.saved.length, 1);
  assert.equal(store.saved[0]?.name, "我的单主题模板 v2");
  assert.equal(store.saved[0]?.useCount, 1);
  assert.equal(store.saved[0]?.createdAt, 20);

  store = deleteShenlunSavedTemplate(store, "user-1");
  assert.equal(store.saved.length, 0);
});

test("序列化后可原样读回", () => {
  let store = createEmptyShenlunTemplateStore();
  const saved = saveShenlunTemplate(store, filledDraft(), "模板 A", {
    id: "user-1",
    now: 20,
  });
  store = saved.store;
  assert.deepEqual(
    parseShenlunTemplateStore(serializeShenlunTemplateStore(store)),
    store,
  );
});

test("分析：空模板列出缺失项", () => {
  const draft = createShenlunTemplateDraft(TEMPLATE, "jiangsu-a-2025/q4");
  const analysis = analyzeShenlunTemplateDraft({ template: TEMPLATE, draft });
  assert.equal(analysis.requiredTotal, 5);
  assert.equal(analysis.requiredFilled, 0);
  assert.equal(analysis.complete, false);
  assert.equal(analysis.missingLabels.length, 5);
  assert.ok(analysis.warnings.length > 0);
});

test("分析：填完 + 关键词覆盖 + 材料依据 = 无警告", () => {
  const analysis = analyzeShenlunTemplateDraft({
    template: TEMPLATE,
    draft: filledDraft(),
    keywords: ["文化创新", "新质生产力"],
  });
  assert.equal(analysis.complete, true);
  assert.deepEqual(analysis.keywordMissing, []);
  assert.deepEqual(analysis.duplicatePointPairs, []);
  assert.equal(analysis.mixedPackaging, false);
  assert.deepEqual(analysis.basisMissing, []);
  assert.deepEqual(analysis.warnings, []);
});

test("分析：关键词里的「/」按两个词分别检查", () => {
  const draft = filledDraft();
  draft.values.title = "以书香涵养人生 以阅读照亮未来";
  draft.values.thesis = "诗书满腹方能拓展人生，全民阅读才能引领未来。";
  const analysis = analyzeShenlunTemplateDraft({
    template: TEMPLATE,
    draft,
    keywords: ["全民阅读", "人生 / 未来"],
  });
  assert.deepEqual(analysis.keywordMissing, []);
});

test("分析：关键词缺失 / 分论点重复 / 包装混用 / 缺材料依据", () => {
  const draft = filledDraft();
  draft.values.title = "以文化创新为笔，绘就新篇";
  draft.values.thesis = "唯有激发文化创新创造活力，方能推动高质量发展。";
  draft.values["point-1"] = "以资源活化固本，需在资源上下功夫。";
  draft.values["point-2"] = "以资源活化固本，需在资源上下功夫。";
  draft.values["point-3"] = "以机制创新聚力，需在机制上谋突破。";
  draft.bases = ["", "", ""];
  const analysis = analyzeShenlunTemplateDraft({
    template: TEMPLATE,
    draft,
    keywords: ["新质生产力"],
  });
  assert.deepEqual(analysis.keywordMissing, ["新质生产力"]);
  assert.ok(analysis.duplicatePointPairs.length >= 1);
  assert.equal(analysis.mixedPackaging, true);
  assert.deepEqual(analysis.basisMissing, [1, 2, 3]);
  assert.ok(analysis.warnings.some((warning) => warning.includes("关键词")));
  assert.ok(analysis.warnings.some((warning) => warning.includes("重复")));
  assert.ok(analysis.warnings.some((warning) => warning.includes("包装")));
  assert.ok(analysis.warnings.some((warning) => warning.includes("材料依据")));
});

test("模板草稿转提纲：只带标题/总论点/3 分论点", () => {
  const outline = shenlunTemplateDraftToOutline(TEMPLATE, filledDraft());
  assert.equal(outline.themeType, "单主题");
  assert.equal(outline.title, "以文化创新创造，激活新质生产力动能");
  assert.equal(outline.points[2], "以机制创新聚力，让创造活力有渠可泄。");
  assert.deepEqual(outline.bases, ["m7-p2", "m7-p3", "m7-p4"]);
});
