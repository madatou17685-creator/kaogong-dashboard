import assert from "node:assert/strict";
import test from "node:test";
import { INK_DEFAULT_COLOR } from "./ink.ts";
import {
  INK_COLOR_PRESETS,
  INK_DEFAULT_COLOR_ID,
  adaptStrokeColorForTheme,
  isInkColorId,
  resolveInkPresetHex,
  sanitizeInkColorId,
} from "./ink-colors.ts";

test("颜色预设应包含 6 种唯一 ID 与标签", () => {
  assert.equal(INK_COLOR_PRESETS.length, 6);
  const ids = new Set(INK_COLOR_PRESETS.map((p) => p.id));
  const labels = new Set(INK_COLOR_PRESETS.map((p) => p.label));
  assert.equal(ids.size, 6);
  assert.equal(labels.size, 6);
});

test("sanitizeInkColorId 对合法 ID 原样返回，非法值回退默认", () => {
  for (const preset of INK_COLOR_PRESETS) {
    assert.equal(isInkColorId(preset.id), true);
    assert.equal(sanitizeInkColorId(preset.id), preset.id);
  }
  assert.equal(isInkColorId("unknown"), false);
  assert.equal(sanitizeInkColorId("unknown"), INK_DEFAULT_COLOR_ID);
  assert.equal(sanitizeInkColorId(null), INK_DEFAULT_COLOR_ID);
  assert.equal(sanitizeInkColorId(123), INK_DEFAULT_COLOR_ID);
});

test("resolveInkPresetHex 解析固定十六进制预设", () => {
  assert.equal(resolveInkPresetHex("crimson"), "#E06356");
  assert.equal(resolveInkPresetHex("brass"), "#D6A63E");
  assert.equal(resolveInkPresetHex("pine"), "#4CA87B");
  assert.equal(resolveInkPresetHex("violet"), "#A986DF");
});

test("resolveInkPresetHex 解析 CSS 变量预设（含 rgb() 转换与空值回退）", () => {
  const vars: Record<string, string> = {
    "--annotation-ink": "#8fb6c6",
    "--ink": "rgb(237, 231, 216)",
  };
  const readVar = (name: string) => vars[name] ?? "";

  assert.equal(resolveInkPresetHex("default", readVar), "#8fb6c6");
  assert.equal(resolveInkPresetHex("ink", readVar), "#ede7d8");

  assert.equal(resolveInkPresetHex("default", () => ""), INK_DEFAULT_COLOR);
  assert.equal(resolveInkPresetHex("ink"), INK_DEFAULT_COLOR);
});

test("adaptStrokeColorForTheme 在深浅主题切换时自动映射语义墨色并保留彩色笔迹", () => {
  assert.equal(adaptStrokeColorForTheme("#1e1b3a", true), "#faf4e8");
  assert.equal(adaptStrokeColorForTheme("#bd3c2f", true), "#ff9486");
  assert.equal(adaptStrokeColorForTheme("#faf4e8", false), "#1e1b3a");
  assert.equal(adaptStrokeColorForTheme("#ff9486", false), "#bd3c2f");
  assert.equal(adaptStrokeColorForTheme("#4CA87B", true), "#4ca87b");
});
