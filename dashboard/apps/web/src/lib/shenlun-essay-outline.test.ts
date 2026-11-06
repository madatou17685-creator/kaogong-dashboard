import test from "node:test";
import assert from "node:assert/strict";
import {
  clearShenlunEssayOutline,
  countFilledShenlunEssayOutlines,
  createEmptyShenlunEssayOutlineStore,
  isShenlunEssayOutlineFilled,
  parseShenlunEssayOutlineStore,
  readShenlunEssayOutline,
  serializeShenlunEssayOutlineStore,
  updateShenlunEssayOutline,
} from "./shenlun-essay-outline.ts";

test("坏数据 / 旧版本 / 空值一律回退为空 store", () => {
  for (const raw of [
    null,
    "",
    "not json",
    "[]",
    JSON.stringify({ schemaVersion: 2, outlines: {} }),
    JSON.stringify({ schemaVersion: 1, outlines: [] }),
  ]) {
    assert.deepEqual(
      parseShenlunEssayOutlineStore(raw),
      createEmptyShenlunEssayOutlineStore(),
    );
  }
});

test("写入 / 读取 / 清空：按 questionKey 隔离", () => {
  let store = createEmptyShenlunEssayOutlineStore();
  store = updateShenlunEssayOutline(
    store,
    "jiangsu-a-2025/q4",
    {
      themeType: "单主题多维度",
      title: "以文化创新创造，激活新质生产力动能",
      thesis: "唯有激发文化创新创造活力，方能赋能新质生产力。",
      points: ["资源活化", "融合创新", "机制创新"],
    },
    100,
  );
  store = updateShenlunEssayOutline(
    store,
    "jiangsu-a-2024/q4",
    { title: "以书香涵养人生" },
    200,
  );

  const first = readShenlunEssayOutline(store, "jiangsu-a-2025/q4");
  assert.ok(first);
  assert.equal(first.themeType, "单主题多维度");
  assert.equal(first.points[2], "机制创新");
  assert.equal(first.updatedAt, 100);

  const second = readShenlunEssayOutline(store, "jiangsu-a-2024/q4");
  assert.ok(second);
  assert.equal(second.title, "以书香涵养人生");
  assert.equal(second.themeType, "");
  assert.deepEqual(second.points, ["", "", ""]);

  store = clearShenlunEssayOutline(store, "jiangsu-a-2025/q4");
  assert.equal(readShenlunEssayOutline(store, "jiangsu-a-2025/q4"), null);
  assert.ok(readShenlunEssayOutline(store, "jiangsu-a-2024/q4"));
});

test("部分更新不覆盖其他字段", () => {
  let store = createEmptyShenlunEssayOutlineStore();
  store = updateShenlunEssayOutline(store, "q4", {
    themeType: "双主题 ABC",
    title: "标题",
    thesis: "总论点",
    points: ["一", "二", "三"],
  });
  store = updateShenlunEssayOutline(store, "q4", { thesis: "新总论点" });
  const outline = readShenlunEssayOutline(store, "q4");
  assert.ok(outline);
  assert.equal(outline.themeType, "双主题 ABC");
  assert.equal(outline.title, "标题");
  assert.equal(outline.thesis, "新总论点");
  assert.deepEqual(outline.points, ["一", "二", "三"]);
});

test("filled：五个字段全非空才算已填", () => {
  let store = createEmptyShenlunEssayOutlineStore();
  store = updateShenlunEssayOutline(store, "q4", {
    themeType: "单主题",
    title: "标题",
    thesis: "总论点",
    points: ["一", "二", ""],
  });
  assert.equal(
    isShenlunEssayOutlineFilled(readShenlunEssayOutline(store, "q4")),
    false,
  );
  store = updateShenlunEssayOutline(store, "q4", {
    points: ["一", "二", "三"],
  });
  assert.equal(
    isShenlunEssayOutlineFilled(readShenlunEssayOutline(store, "q4")),
    true,
  );
});

test("countFilled 只数指定题目", () => {
  let store = createEmptyShenlunEssayOutlineStore();
  for (const key of ["a", "b"]) {
    store = updateShenlunEssayOutline(store, key, {
      themeType: "单主题",
      title: "标题",
      thesis: "总论点",
      points: ["一", "二", "三"],
    });
  }
  assert.equal(countFilledShenlunEssayOutlines(store, ["a", "b", "c"]), 2);
});

test("序列化后可原样读回", () => {
  let store = createEmptyShenlunEssayOutlineStore();
  store = updateShenlunEssayOutline(store, "q4", {
    themeType: "多主题",
    title: "标题",
    thesis: "总论点",
    points: ["一", "二", "三"],
  });
  const parsed = parseShenlunEssayOutlineStore(
    serializeShenlunEssayOutlineStore(store),
  );
  assert.deepEqual(parsed, store);
});
