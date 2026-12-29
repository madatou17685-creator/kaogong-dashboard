import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  resolveKeypointTutorialLink,
  resolveModuleTutorialLink,
  resolveModuleTutorialLinks,
} from "./keypoint-links.ts";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

function loadManifestPages(courseKey: string): Set<string> {
  const file = path.join(DASHBOARD_ROOT, "content", courseKey, "manifest.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as { pages: string[] };
  return new Set(raw.pages);
}

test("resolveModuleTutorialLink 覆盖全部主要模块且不误标", () => {
  assert.equal(resolveModuleTutorialLink("资料分析")?.href, "/tutorials/ziliaofenxi");
  assert.equal(resolveModuleTutorialLink("言语理解与表达")?.href, "/tutorials/yanyu");
  assert.equal(resolveModuleTutorialLink("数量关系")?.href, "/tutorials/shuliang");
  assert.equal(resolveModuleTutorialLink("判断推理")?.href, "/tutorials/panduan");
  assert.equal(resolveModuleTutorialLink("申论")?.href, "/shenlun");
  assert.equal(resolveModuleTutorialLink("常识判断"), null);
});

test("resolveModuleTutorialLinks 为广东/江苏考情补齐子科快捷入口", () => {
  assert.deepEqual(
    resolveModuleTutorialLinks("数量关系", "guangdong").map((l) => l.courseKey),
    ["shuliang", "shutui"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("判断推理", "guangdong").map((l) => l.courseKey),
    ["panduan", "tuxing", "ketui"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("数量关系", "jiangsu-a").map((l) => l.courseKey),
    ["shuliang", "shutui"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("判断推理", "jiangsu-a").map((l) => l.courseKey),
    ["panduan", "tuxing"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("数量关系", "zhejiang-a").map((l) => l.courseKey),
    ["shuliang"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("判断推理", "guokao").map((l) => l.courseKey),
    ["panduan", "tuxing"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("数量关系", "yunnan").map((l) => l.courseKey),
    ["shuliang"],
  );
  assert.deepEqual(
    resolveModuleTutorialLinks("判断推理", "yunnan").map((l) => l.courseKey),
    ["panduan", "tuxing"],
  );
  assert.deepEqual(resolveModuleTutorialLinks("常识判断", "guangdong"), []);
});

test("resolveKeypointTutorialLink 精准落到真实存在的方法页", () => {
  const cases: Array<[string, string, string]> = [
    ["资料分析 > 增长率 > 混合增长率", "ziliaofenxi", "zlx-c5-p1"],
    ["资料分析 > 基期与现期 > 基期计算", "ziliaofenxi", "zlx-c3-p1"],
    ["资料分析 > 基期与现期 > 基期和差", "ziliaofenxi", "zlx-c3-p1"],
    ["资料分析 > 基期与现期 > 间隔基期", "ziliaofenxi", "zlx-c3-p1"],
    ["资料分析 > 增长量 > 增长量计算", "ziliaofenxi", "zlx-c3-p3"],
    ["资料分析 > 增长量 > 年均增长量", "ziliaofenxi", "zlx-c7-p3"],
    ["资料分析 > 增长率 > 年均增长率", "ziliaofenxi", "zlx-c7-p4"],
    ["资料分析 > 比重问题 > 基期比重", "ziliaofenxi", "zlx-c4-p2"],
    ["资料分析 > 比重问题 > 两期比重", "ziliaofenxi", "zlx-c4-p3"],
    ["资料分析 > 平均数问题 > 现期平均数", "ziliaofenxi", "zlx-c7-p1"],
    ["资料分析 > 倍数与比值相关 > 基期倍数", "ziliaofenxi", "zlx-c7-p2"],
    ["资料分析 > 统计图", "ziliaofenxi", "zlx-c6-p3"],
    ["资料分析 > 综合分析", "ziliaofenxi", "zlx-c8-p1"],
    ["言语理解与表达 > 片段阅读 > 中心理解题 > 关联词-转折", "yanyu", "yanyu-c4-p1"],
    ["判断推理 > 图形推理 > 位置规律 > 位置规律-旋转", "tuxing", "tuxing-c1-p6"],
    ["判断推理 > 图形推理 > 空间类 > 空间类-立体拼合", "tuxing", "tuxing-c6-p6"],
    ["判断推理 > 图形推理 > 空间类 > 空间类-空间重构-四面体", "tuxing", "tuxing-c6-p3"],
    ["判断推理 > 图形推理 > 空间类 > 空间类-多面体折叠", "tuxing", "tuxing-c6-p3"],
    ["判断推理 > 图形推理 > 特殊规律 > 特殊规律-平面拼合", "tuxing", "tuxing-c6-p7"],
    ["判断推理 > 图形推理 > 黑白块类", "tuxing", "tuxing-c1-p4"],
    ["判断推理 > 图形推理 > 文字/字母/数字类", "tuxing", "tuxing-c4-p2"],
    ["判断推理 > 图形推理 > 数量规律 > 数量规律-复合", "tuxing", "tuxing-c4-p9"],
    ["判断推理 > 图形推理 > 样式规律 > 样式规律-遍历", "tuxing", "tuxing-c2-p1"],
    ["判断推理 > 逻辑判断 > 翻译推理", "panduan", "panduan-c1-p1"],
    ["判断推理 > 逻辑判断 > 加强题型 > 搭桥", "panduan", "panduan-c2-p1"],
    ["数量关系 > 数学运算 > 工程问题", "shuliang", "shuliang-c3-p1"],
    ["数量关系 > 数学运算 > 容斥原理问题 > 两集合", "shuliang", "shuliang-c2-p4"],
    ["数量关系 > 数学运算 > 行程问题 > 相遇追及", "shuliang", "shuliang-c4-p2"],
    ["数量关系 > 数学运算 > 几何问题 > 几何公式类-立体图形", "shuliang", "shuliang-c6-p3"],
    ["判断推理 > 定义判断 > 单定义 > 主客体", "panduan", "panduan-c4-p1"],
    ["判断推理 > 定义判断 > 单定义 > 方式目的", "panduan", "panduan-c4-p1"],
    ["判断推理 > 定义判断 > 单定义 > 原因结果", "panduan", "panduan-c4-p1"],
    ["判断推理 > 定义判断 > 单定义 > 单定义-其他句式", "panduan", "panduan-c4-p2"],
    ["判断推理 > 定义判断 > 单定义 > 拆词", "panduan", "panduan-c4-p1"],
    ["判断推理 > 定义判断 > 单定义 > 故事类", "panduan", "panduan-c4-p2"],
    ["判断推理 > 定义判断 > 多定义 > 常规问法", "panduan", "panduan-c4-p3"],
    ["判断推理 > 定义判断 > 多定义 > 特殊问法", "panduan", "panduan-c4-p3"],
    ["判断推理 > 类比推理", "panduan", "panduan-c5-p1"],
    ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-全同关系", "panduan", "panduan-c5-p1"],
    ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-并列关系", "panduan", "panduan-c5-p1"],
    ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-包容关系", "panduan", "panduan-c5-p1"],
    ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-交叉关系", "panduan", "panduan-c5-p1"],
    ["判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-对应关系", "panduan", "panduan-c5-p2"],
    ["判断推理 > 类比推理 > 拆分思维", "panduan", "panduan-c5-p3"],
    ["判断推理 > 类比推理 > 语义关系 > 语义关系-近义关系", "panduan", "panduan-c5-p5"],
    ["判断推理 > 类比推理 > 语义关系 > 语义关系-反义关系", "panduan", "panduan-c5-p5"],
    ["判断推理 > 类比推理 > 语法关系", "panduan", "panduan-c5-p5"],
    ["判断推理 > 类比推理 > 语义关系 > 语义关系-比喻象征义", "panduan", "panduan-c5-p6"],
    ["判断推理 > 类比推理 > 语义关系 > 语义-其他", "panduan", "panduan-c5-p6"],
    ["判断推理 > 科学推理", "ketui", "ketui-c1-p1"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 运动图像", "ketui", "ketui-c2-p1"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 受力分析", "ketui", "ketui-c2-p2"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 浮力", "ketui", "ketui-c2-p3"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 简单机械", "ketui", "ketui-c2-p4"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 光现象", "ketui", "ketui-c3-p1"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 热现象", "ketui", "ketui-c3-p2"],
    ["判断推理 > 科学推理 > 科学推理-物理 > 家庭电路", "ketui", "ketui-c3-p3"],
    ["判断推理 > 科学推理 > 科学推理-化学 > 物质的性质", "ketui", "ketui-c4-p1"],
    ["判断推理 > 科学推理 > 科学推理-化学 > 水和溶液", "ketui", "ketui-c4-p2"],
    ["判断推理 > 科学推理 > 科学推理-生物 > 光合与呼吸", "ketui", "ketui-c5-p1"],
    ["判断推理 > 科学推理 > 科学推理-生物 > 生态系统", "ketui", "ketui-c5-p2"],
    ["判断推理 > 科学推理 > 科学推理-地理 > 地形地貌", "ketui", "ketui-c6-p1"],
    ["判断推理 > 科学推理 > 科学推理-地理 > 气候与气象", "ketui", "ketui-c6-p2"],
    ["数量关系 > 数字推理", "shutui", "shutui-c1-p1"],
    ["数量关系 > 数字推理 > 基础数列", "shutui", "shutui-c1-p2"],
    ["数量关系 > 数字推理 > 多级数列", "shutui", "shutui-c2-p1"],
    ["数量关系 > 数字推理 > 作商数列", "shutui", "shutui-c2-p2"],
    ["数量关系 > 数字推理 > 作和作积数列", "shutui", "shutui-c2-p2"],
    ["数量关系 > 数字推理 > 递推数列", "shutui", "shutui-c2-p3"],
    ["数量关系 > 数字推理 > 幂次数列", "shutui", "shutui-c2-p4"],
    ["数量关系 > 数字推理 > 多重数列", "shutui", "shutui-c3-p1"],
    ["数量关系 > 数字推理 > 分数数列", "shutui", "shutui-c3-p3"],
    ["数量关系 > 数字推理 > 机械划分", "shutui", "shutui-c3-p5"],
    ["数量关系 > 数字推理 > 图形数阵", "shutui", "shutui-c4-p1"],
    ["数量关系 > 数字推理 > 因数分解数列", "shutui", "shutui-c4-p2"],
    ["数量关系 > 数字推理 > 数字推理-其他", "shutui", "shutui-c4-p2"],
  ];

  const cache = new Map<string, Set<string>>();
  for (const [kpPath, expectedCourse, expectedPage] of cases) {
    const target = resolveKeypointTutorialLink(kpPath);
    assert.ok(target, `未能匹配考点: ${kpPath}`);
    assert.equal(target.courseKey, expectedCourse);
    assert.equal(target.pageId, expectedPage);

    let pages = cache.get(expectedCourse);
    if (!pages) {
      pages = loadManifestPages(expectedCourse);
      cache.set(expectedCourse, pages);
    }
    assert.ok(
      pages.has(expectedPage),
      `生成的页面 ${expectedPage} 不存在于 ${expectedCourse}/manifest.json`,
    );
    assert.ok(
      existsSync(
        path.join(DASHBOARD_ROOT, "content", expectedCourse, "pages", `${expectedPage}.json`),
      ),
      `页面 JSON 不存在: ${expectedPage}.json`,
    );
  }
});

test("尚未上线专项教程的分支（常识）不误导去图形推理", () => {
  assert.equal(resolveKeypointTutorialLink("常识判断 > 法律"), null);
});

test("组合排列考点精准跳转到判断推理第 6 篇一拖五课程页", () => {
  const target = resolveKeypointTutorialLink("判断推理 > 逻辑判断 > 组合排列-材料");
  assert.ok(target);
  assert.equal(target.courseKey, "panduan");
  assert.equal(target.pageId, "panduan-c6-p1");
});

test("定义判断未命中叶子表时兜底跳转到判断推理第 4 篇首讲", () => {
  const target = resolveKeypointTutorialLink("判断推理 > 定义判断 > 未知新子类");
  assert.ok(target);
  assert.equal(target.courseKey, "panduan");
  assert.equal(target.pageId, "panduan-c4-p1");
});
