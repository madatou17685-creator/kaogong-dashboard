import assert from "node:assert/strict";
import test from "node:test";
import {
  findOptionSpillover,
  validatePage,
  type TutorialBuildConfig,
} from "./tutorial-build.ts";

test("q158 选项 A 粘入下一题「小汪/遗产」的 A 项：能抓出 A", () => {
  const dirty =
    "为了携带种子、土壤等种植必需品上天，飞船需要减少其他载荷以满足发射要求，这可能影响其他科学实验的安排。A.即使能领到遗产，小汪依旧会坚定自己的意愿，继续考公。";
  assert.equal(findOptionSpillover(dirty), "A");
});

test("q167 选项 B 粘入下一题「细菌/免疫系统」的 B 项：能抓出 B", () => {
  const dirty =
    "铅金属熔点低又易铸造成型，拿来做水管极为合适，也可以用来制作生活中各种方便实用的合金工具。B.人体的免疫系统可以清除入侵的细菌，细菌繁殖数量超过了免疫系统承载";
  assert.equal(findOptionSpillover(dirty), "B");
});

test("正常选项文本不误报", () => {
  assert.equal(
    findOptionSpillover(
      "维生素A含量较高，但这只是营养描述，不是下一题的选项标记。",
    ),
    null,
  );
  assert.equal(
    findOptionSpillover("这种材料质量较轻，可支撑自身重量 200 倍的物体。"),
    null,
  );
  assert.equal(
    findOptionSpillover("A、B 至少有一个为真。"),
    null,
  );
});

test("validatePage 会把串题记为构建问题", () => {
  const page = {
    id: "lunzheng-c3-p16",
    nodeId: "lunzheng-lunzheng-c3-p16",
    title: "test",
    subtitle: "test",
    accessLevel: "free",
    accessible: true,
    intro: [{ text: "intro" }],
    sectionNav: { title: "nav", items: [] },
    blocks: [
      {
        id: "lunzheng-c3-p16-q158",
        type: "example-reveal",
        stem: [{ text: "stem" }],
        options: [
          {
            key: "A",
            text: [{ text: "干净的前半句。A.下一题选项" }],
          },
        ],
        answer: "A",
        analysis: [[{ text: "analysis" }]],
        answerVerified: true,
      },
    ],
  };
  const config = {
    contentDir: "/tmp",
    idPattern: /^lunzheng-c3-p16$/u,
    plan: [],
    meta: {
      id: 1,
      tutorialKey: "lunzheng/x",
      title: "",
      subtitle: null,
      description: "",
      categoryCode: "lunzheng",
    },
    sourceLabel: "",
    manifestTutorialKey: "lunzheng/x",
    defaultPageId: "lunzheng-c3-p16",
    pageNumbers: new Set<number>(),
    idHint: "lunzheng-c3-p16",
    tutorialKey: "lunzheng",
  } as TutorialBuildConfig;
  const problems = validatePage(
    page as never,
    "lunzheng-c3-p16.json",
    config,
    "/tmp",
  );
  assert.ok(
    problems.some((problem) => problem.includes("疑似串题")),
    problems.join("\n"),
  );
});
