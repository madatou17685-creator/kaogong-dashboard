import test from "node:test";
import assert from "node:assert/strict";
import { getTutorialCheatsheet } from "./tutorial-cheatsheet.ts";

test("11 门行测核心课程速查表全部存在且每节非空", () => {
  const keys = [
    "xingshi",
    "lunzheng",
    "yanyu",
    "tuxing",
    "ziliaofenxi",
    "shuliang",
    "dingyi",
    "yituowu",
    "leibi",
    "ketui",
    "shutui",
  ];
  for (const key of keys) {
    const sections = getTutorialCheatsheet(key);
    assert.ok(sections.length > 0, `${key} 速查表为空`);
    for (const section of sections) {
      assert.ok(section.id.length > 0);
      assert.ok(section.title.length > 0);
      assert.ok(section.rows.length > 0, `${key}.${section.id} rows 为空`);
      for (const row of section.rows) {
        assert.ok(row.left.trim().length > 0, `${key}.${section.id} left 为空`);
        assert.ok(row.right.trim().length > 0, `${key}.${section.id} right 为空`);
      }
    }
  }
});

test("tuxing 速查：保持 7 节结构", () => {
  const sections = getTutorialCheatsheet("tuxing");
  assert.equal(sections.length, 7);
});

test("ziliaofenxi 教研公式回归锁：比重差 / 平均数增长率 / 化除为乘 / 百分点", () => {
  const sections = getTutorialCheatsheet("ziliaofenxi");
  const allRows = sections.flatMap((s) => s.rows);

  const ratioDiff = allRows.find((r) => r.left === "两期比重差");
  assert.ok(ratioDiff);
  assert.match(ratioDiff.right, /\(1 \+ a\)/);

  const avgGrowth = allRows.find((r) => r.left === "平均数增长率");
  assert.ok(avgGrowth);
  assert.match(avgGrowth.right, /÷ \(1 \+ 份数增速 b\)/);

  const baseFormula = allRows.find((r) => r.left.includes("求基期"));
  assert.ok(baseFormula);
  assert.match(baseFormula.right, /现期 × \(1 ∓ r\)/);

  const pctTrap = allRows.find((r) => r.left === "百分点 vs 百分比");
  assert.ok(pctTrap);
  assert.match(pctTrap.right, /两百分数做差用百分点/);
});

test("shuliang 与 dingyi 速查包含核心高频章节", () => {
  const shuliang = getTutorialCheatsheet("shuliang");
  assert.ok(shuliang.length >= 3);
  const dingyi = getTutorialCheatsheet("dingyi");
  assert.ok(dingyi.length >= 3);
  const dingyiText = dingyi
    .flatMap((s) => s.rows)
    .map((r) => `${r.left}:${r.right}`)
    .join("\n");
  for (const leaf of ["主客体", "大前提", "方式目的", "原因结果", "拆词", "多定义"]) {
    assert.ok(dingyiText.includes(leaf), `dingyi 速查缺少 ${leaf}`);
  }
  const leibi = getTutorialCheatsheet("leibi");
  assert.equal(leibi.length, 4);
  const leibiText = leibi
    .flatMap((s) => s.rows)
    .map((r) => `${r.left}:${r.right}`)
    .join("\n");
  for (const kw of ["先横后纵", "二级五维", "种属", "同字不同义", "比喻象征"]) {
    assert.ok(leibiText.includes(kw), `leibi 速查缺少 ${kw}`);
  }
  const ketui = getTutorialCheatsheet("ketui");
  assert.equal(ketui.length, 4);
  const ketuiText = ketui
    .flatMap((s) => s.rows)
    .map((r) => `${r.left}:${r.right}`)
    .join("\n");
  for (const kw of ["ρ液>ρ物", "左零右火上接地", "凸低为脊", "暖空气轻在上"]) {
    assert.ok(ketuiText.includes(kw), `ketui 速查缺少 ${kw}`);
  }
  const shutui = getTutorialCheatsheet("shutui");
  assert.equal(shutui.length, 4);
  const shutuiText = shutui
    .flatMap((s) => s.rows)
    .map((r) => `${r.left}:${r.right}`)
    .join("\n");
  for (const kw of ["1–20 的平方", "分子−分母", "1/a=a⁻¹", "3 的倍数"]) {
    assert.ok(shutuiText.includes(kw), `shutui 速查缺少 ${kw}`);
  }
});

test("未知教程速查返回空数组", () => {
  assert.deepEqual(getTutorialCheatsheet("not-a-tutorial"), []);
});
