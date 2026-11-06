import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_CATEGORIES,
  SHENLUN_SENTENCE_THEMES,
  filterShenlunSentences,
} from "./shenlun-sentences.ts";

test("句库：至少 50 条、id 唯一、字段完整", () => {
  assert.ok(SHENLUN_SENTENCES.length >= 50);
  assert.equal(
    new Set(SHENLUN_SENTENCES.map((sentence) => sentence.id)).size,
    SHENLUN_SENTENCES.length,
  );
  for (const sentence of SHENLUN_SENTENCES) {
    assert.ok(sentence.text.trim().length > 0, `${sentence.id} 缺正文`);
    assert.ok(sentence.usage.trim().length > 0, `${sentence.id} 缺用法`);
    assert.ok(sentence.source.trim().length > 0, `${sentence.id} 缺来源`);
    assert.ok(
      SHENLUN_SENTENCE_CATEGORIES.includes(sentence.category),
      `${sentence.id} 类别非法`,
    );
    assert.ok(sentence.themes.length > 0, `${sentence.id} 缺主题`);
    for (const theme of sentence.themes) {
      assert.ok(
        SHENLUN_SENTENCE_THEMES.includes(theme),
        `${sentence.id} 主题非法：${theme}`,
      );
    }
  }
});

test("每个类别至少 5 条，每个主题至少 1 条", () => {
  for (const category of SHENLUN_SENTENCE_CATEGORIES) {
    const count = SHENLUN_SENTENCES.filter(
      (sentence) => sentence.category === category,
    ).length;
    assert.ok(count >= 5, `${category} 只有 ${count} 条`);
  }
  for (const theme of SHENLUN_SENTENCE_THEMES) {
    const count = SHENLUN_SENTENCES.filter((sentence) =>
      sentence.themes.includes(theme),
    ).length;
    assert.ok(count >= 1, `${theme} 主题没有句子`);
  }
});

test("搜索：正文 / 用法 / 主题都可命中", () => {
  const byText = filterShenlunSentences({ query: "压舱石" });
  assert.ok(byText.length >= 1);
  assert.ok(byText.every((sentence) => sentence.text.includes("压舱石")));

  const byUsage = filterShenlunSentences({ query: "只举未证" });
  assert.ok(byUsage.length >= 1);

  const byTheme = filterShenlunSentences({ theme: "生态" });
  assert.ok(byTheme.length >= 1);
  assert.ok(
    byTheme.every((sentence) => sentence.themes.includes("生态")),
  );
});

test("筛选：类别 + 主题 + 搜索交集", () => {
  const result = filterShenlunSentences({
    category: "分论点",
    theme: "民生",
    query: "",
  });
  assert.ok(result.length >= 1);
  assert.ok(
    result.every(
      (sentence) =>
        sentence.category === "分论点" && sentence.themes.includes("民生"),
    ),
  );

  const empty = filterShenlunSentences({ query: "不存在的句子xyz" });
  assert.equal(empty.length, 0);
});
