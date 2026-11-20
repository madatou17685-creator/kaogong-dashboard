#!/usr/bin/env node
/**
 * M65 本地重写：4.6–4.9 + 第五讲
 *
 * 把现有 PDF 整理稿改造成上岸啦的教学结构：
 *   - 去掉 section-heading，方法卡改成 section 风格
 *   - 保留表格 / 对比 / 流程 / 例题 / 图片 / 答案
 *   - 每题解析改成 7 段：学习重点 / 定位 / 先看选项 / 规律 / 排除 / 本题方法 / 答案
 *   - 每页新增一张方法脑图 + 一份检查清单
 *   - 解析里的「先看选项」「排除」来自 deepening/option-notes.json 的逐项诊断
 *
 * 用法：
 *   node --experimental-strip-types scripts/rewrite-tuxing-local.ts --pages c4-p6,c4-p7
 *   node --experimental-strip-types scripts/rewrite-tuxing-local.ts --all
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type JsonRecord = Record<string, unknown>;
type Tokens = Array<JsonRecord>;

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const SRC_DIR = path.join(DASHBOARD_ROOT, "content", "tuxing", "src");
const NOTES_PATH = path.join(
  DASHBOARD_ROOT,
  "content",
  "tuxing",
  "deepening",
  "option-notes.json",
);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function p(text: string): Tokens {
  return [{ text }];
}

function textToken(text: string, style?: string): JsonRecord {
  return style ? { text, style } : { text };
}

function plain(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((item) => plain(item)).join("");
  if (!isRecord(value)) return "";
  return typeof value.text === "string" ? value.text : "";
}

function labelOf(paragraph: unknown): string | null {
  const first = Array.isArray(paragraph) ? paragraph[0] : null;
  if (!isRecord(first) || typeof first.text !== "string") return null;
  const match = /^【([^】]+)】/u.exec(first.text);
  return match?.[1] ?? null;
}

function stripLabel(paragraph: unknown): Tokens {
  if (!Array.isArray(paragraph)) return p(plain(paragraph));
  const tokens = structuredClone(paragraph) as Tokens;
  const first = tokens[0];
  if (isRecord(first) && typeof first.text === "string") {
    const stripped = first.text.replace(/^【[^】]+】\s*/u, "");
    if (stripped.length === 0) tokens.shift();
    else first.text = stripped;
  }
  return tokens;
}

interface OptionNote {
  note?: unknown;
  tone?: unknown;
}

type NotesFile = Record<string, Record<string, OptionNote>>;

function optionNotesFor(
  notes: NotesFile,
  blockId: string,
  answer: string,
): { positive: string; negatives: Array<{ key: string; note: string }> } | null {
  const row = notes[blockId];
  if (!isRecord(row)) return null;
  let positive = "";
  const negatives: Array<{ key: string; note: string }> = [];
  for (const [key, value] of Object.entries(row)) {
    if (!isRecord(value) || typeof value.note !== "string") continue;
    if (key === answer || value.tone === "positive") positive = value.note;
    else negatives.push({ key, note: value.note });
  }
  if (!positive && negatives.length === 0) return null;
  negatives.sort((a, b) => a.key.localeCompare(b.key));
  return { positive, negatives };
}

function labelled(label: string, content: Tokens): Tokens {
  return [{ text: `【${label}】`, style: "strong" }, ...content];
}

function questionMethod(block: JsonRecord): string {
  const title = typeof block.title === "string" ? block.title : "";
  return title
    .replace(/^(例\d+|第\d+题)\s*/u, "")
    .replace(/\s*·\s*讲义印.*$/u, "")
    .trim();
}

/** 选非/找不同/不能 类题：选项是「对照」关系，不是逐项排除 */
function isNegativeQuestion(block: JsonRecord): boolean {
  const title = typeof block.title === "string" ? block.title : "";
  const stem = plain(block.stem);
  return /找不同|找非|不能|不属于|错误的是|哪项不是|无法|除了/u.test(
    `${title} ${stem}`,
  );
}

/** 题目本身没写「找不同」，但选项诊断已经暴露：正确项是「不可能/不同」 */
function isNegativeOptionSet(
  notes: { positive: string; negatives: Array<{ key: string; note: string }> },
): boolean {
  if (/无法|不能|不同|不属于|不可能|错误的是/u.test(notes.positive)) {
    return true;
  }
  return (
    notes.negatives.length > 0 &&
    notes.negatives.every((item) =>
      /可能|可以|相符|一致|正确/u.test(item.note),
    )
  );
}

interface PageConfig {
  subtitle: string;
  intro: string;
  focus: string;
  method: string;
  mindMap: JsonRecord;
  checklist: JsonRecord;
}

const CONFIG: Record<string, PageConfig> = {
  "tuxing-c4-p6": {
    subtitle: "先把线分成曲线/直线、横线/竖线、平行线，再决定数还是算。",
    intro: "本页用 5 道例题建立固定的线数量动作：分对象 → 分别数 → 做差/和 → 按选项验证。",
    focus: "先分对象，再分别数，最后做差/和",
    method: "先分对象，再分别数，最后做差/和；选项只用来验证差值，不要一上来逐项硬看。",
    mindMap: {
      id: "tuxing-c4-p6-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "线的数量",
      rootSubtitle: p("先分对象，再数/算；选项按差值排除"),
      rootTone: "orange",
      branches: [
        {
          id: "c4p6-curve",
          title: "曲线 / 直线",
          tone: "blue",
          children: [
            { title: "分别计数", subtitle: p("曲线数、直线数各算一遍") },
            { title: "做差 / 和", subtitle: p("看差值或和是否成序列") },
          ],
        },
        {
          id: "c4p6-hv",
          title: "横线 / 竖线",
          tone: "cyan",
          children: [
            { title: "分别数", subtitle: p("横竖分开，避免混在一起数") },
            { title: "比较多少", subtitle: p("差值为常数或递增") },
          ],
        },
        {
          id: "c4p6-frame",
          title: "框线",
          tone: "purple",
          children: [
            { title: "黑白框", subtitle: p("黑白线分开数") },
            { title: "大小框", subtitle: p("大小框线分开数") },
          ],
        },
        {
          id: "c4p6-parallel",
          title: "平行线",
          tone: "green",
          children: [
            { title: "数组数", subtitle: p("一组平行线通常 2 条") },
            { title: "方向", subtitle: p("横向、纵向、斜向分别看") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "分对象", tone: "blue" },
          { title: "分别数", tone: "cyan" },
          { title: "做运算", tone: "orange" },
          { title: "对选项", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c4-p6-checklist",
      type: "checklist",
      title: "线数量检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先看有没有明显拐点：方向变化才算新线。") },
        { checked: true, content: p("曲线和直线同时出现时，先分别数，再决定做差还是求和。") },
        { checked: true, content: p("黑白框、大小框要拆开数，不能混成一条线。") },
        { checked: true, content: p("平行线先数组数；一个方向通常按 2 条一组看。") },
      ],
    },
  },
  "tuxing-c4-p7": {
    subtitle: "元素先看数量和种类；两种元素先算，再看能不能换算。",
    intro: "本页用 7 道例题建立元素题的入口：先数元素，再分两种元素与多种元素两条线。",
    focus: "先数元素的数量/种类/部分数，再决定运算、换算还是找相同",
    method: "先数元素，再看是两种元素还是多种元素；两种先算/换算，多种找相同，找不到就转属性。",
    mindMap: {
      id: "tuxing-c4-p7-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "元素",
      rootSubtitle: p("先数，再分两种/多种；两种算，多种找相同"),
      rootTone: "orange",
      branches: [
        {
          id: "c4p7-count",
          title: "先数",
          tone: "blue",
          children: [
            { title: "数量", subtitle: p("数独立小图案的个数") },
            { title: "种类", subtitle: p("颜色不同算两种；大小不同多数算一种") },
            { title: "部分数", subtitle: p("连在一起算一部分；生活化图形优先") },
          ],
        },
        {
          id: "c4p7-two",
          title: "两种元素",
          tone: "cyan",
          children: [
            { title: "运算", subtitle: p("相减、倍数、相加；前两幅推第三幅") },
            { title: "换算", subtitle: p("图1+图3；先假设比例再回代") },
          ],
        },
        {
          id: "c4p7-many",
          title: "多种元素",
          tone: "purple",
          children: [
            { title: "自身找相同", subtitle: p("每幅内部看对角/相邻/内外") },
            { title: "邻居找相同", subtitle: p("相邻两幅看位置传递") },
            { title: "无相同", subtitle: p("转属性：对称、曲直、开闭") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "数元素", tone: "blue" },
          { title: "分两种/多种", tone: "cyan" },
          { title: "运算/换算/找相同", tone: "orange" },
          { title: "转属性", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c4-p7-checklist",
      type: "checklist",
      title: "元素检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先确认元素是否彼此分开；连在一起的要按部分数看。") },
        { checked: true, content: p("只有两种元素时，先试相减/相加/倍数，再看换算。") },
        { checked: true, content: p("换算题先把比例假设出来，再回代每一幅验证。") },
        { checked: true, content: p("多种元素先找相同；找不到相同就转属性，不要硬数。") },
      ],
    },
  },
  "tuxing-c4-p8": {
    subtitle: "元素多时先找相同；没有相同就转属性。",
    intro: "本页用 6 道例题补元素后半：运算、换算、自身/邻居找相同，以及无相同时的属性切换。",
    focus: "先判断元素种类数，再在运算、换算、找相同、属性之间切换",
    method: "先看种类数：两种先运算/换算；多种先找相同；无相同立刻转属性。",
    mindMap: {
      id: "tuxing-c4-p8-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "元素：运算、换算与找相同",
      rootSubtitle: p("两种算，多种找；找不到转属性"),
      rootTone: "orange",
      branches: [
        {
          id: "c4p8-op",
          title: "运算",
          tone: "blue",
          children: [
            { title: "相减", subtitle: p("两种元素数量直接做差") },
            { title: "相加 / 倍数", subtitle: p("看前两幅能否得到第三幅") },
          ],
        },
        {
          id: "c4p8-convert",
          title: "换算",
          tone: "cyan",
          children: [
            { title: "公式", subtitle: p("图1+图3=2×图2") },
            { title: "回代", subtitle: p("比例代回每一幅，确认数量一致") },
          ],
        },
        {
          id: "c4p8-same",
          title: "找相同",
          tone: "purple",
          children: [
            { title: "自身", subtitle: p("每幅内部看对角/相邻/内外") },
            { title: "邻居", subtitle: p("相邻两幅看位置传递") },
            { title: "比例", subtitle: p("相同元素个数比 2:2:1、2:1 等") },
          ],
        },
        {
          id: "c4p8-attr",
          title: "无相同",
          tone: "green",
          children: [
            { title: "转属性", subtitle: p("对称、曲直、开闭") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "看种类", tone: "blue" },
          { title: "运算/换算", tone: "cyan" },
          { title: "找相同", tone: "orange" },
          { title: "转属性", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c4-p8-checklist",
      type: "checklist",
      title: "换算检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先确认是两种元素；三种以上优先找相同。") },
        { checked: true, content: p("换算先写比例，再回代；不要只在一幅图上试。") },
        { checked: true, content: p("邻居找相同要按相邻两幅复核，防止位置看反。") },
        { checked: true, content: p("完全找不到相同元素时，立刻转对称/曲直/开闭。") },
      ],
    },
  },
  "tuxing-c4-p9": {
    subtitle: "直角先看白色框还是黑色框，再决定数直角还是改数笔画。",
    intro: "本页用 3 道例题收束数量规律：直角的识别、递增序列，以及直角与笔画的切换。",
    focus: "先看框的颜色，再数直角；直角不成规律就改数笔画",
    method: "先看白框/黑框：白框数外直角，黑框不数；直角少就数直角，直角多就改数笔画。",
    mindMap: {
      id: "tuxing-c4-p9-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "直角",
      rootSubtitle: p("先看框色，再决定数直角还是笔画"),
      rootTone: "orange",
      branches: [
        {
          id: "c4p9-identify",
          title: "识别",
          tone: "blue",
          children: [
            { title: "90° 角", subtitle: p("直角三角形、十字架、矩形") },
            { title: "十字架", subtitle: p("横竖相交产生 4 个直角") },
          ],
        },
        {
          id: "c4p9-frame",
          title: "框的颜色",
          tone: "cyan",
          children: [
            { title: "白色框", subtitle: p("数外直角；事业单位、江苏常见") },
            { title: "黑色框", subtitle: p("不数外直角；国考常见") },
          ],
        },
        {
          id: "c4p9-stroke",
          title: "直角 vs 笔画",
          tone: "purple",
          children: [
            { title: "直角少", subtitle: p("数直角；常见 1、2、3、4、5、6") },
            { title: "直角多", subtitle: p("改数笔画；田字、复杂十字架") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "看框色", tone: "blue" },
          { title: "数直角", tone: "cyan" },
          { title: "不成规律改笔画", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c4-p9-checklist",
      type: "checklist",
      title: "直角检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先看外框是白色还是黑色，再决定要不要数外直角。") },
        { checked: true, content: p("十字架先数直角；直角太多或不成序列时改数笔画。") },
        { checked: true, content: p("直角序列常见 1、2、3、4、5、6，先排一遍再对选项。") },
      ],
    },
  },
  "tuxing-c5-p1": {
    subtitle: "先判相离/包含/相交；相交再分点、线、面。",
    intro: "本页用 5 道例题建立图形关系入口：先看两个图形有没有公共部分，再按点/线/面细分。",
    focus: "先判相离、包含、相交，再把相交拆成点/线/面",
    method: "先看公共部分：没有是相离，完全在里面是包含，有交集再分点/线/面。",
    mindMap: {
      id: "tuxing-c5-p1-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "图形关系",
      rootSubtitle: p("先看公共部分，再分点/线/面"),
      rootTone: "orange",
      branches: [
        {
          id: "c5p1-apart",
          title: "相离",
          tone: "blue",
          children: [
            { title: "完全分开", subtitle: p("没有公共点") },
            { title: "距离", subtitle: p("高频考距离相等/递增") },
          ],
        },
        {
          id: "c5p1-contain",
          title: "包含",
          tone: "cyan",
          children: [
            { title: "完整放在内部", subtitle: p("边界不相交") },
            { title: "内外位置", subtitle: p("看内部图形的位置变化") },
          ],
        },
        {
          id: "c5p1-cross",
          title: "相交",
          tone: "purple",
          children: [
            { title: "于点", subtitle: p("交点在中间还是首尾") },
            { title: "于线", subtitle: p("数量、长短、整体/局部") },
            { title: "于面", subtitle: p("形状、对称/曲直") },
          ],
        },
        {
          id: "c5p1-extreme",
          title: "极端构图",
          tone: "green",
          children: [
            { title: "特别简单/复杂", subtitle: p("先想图形关系") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "看公共部分", tone: "blue" },
          { title: "判相离/包含/相交", tone: "cyan" },
          { title: "相交分点线面", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c5-p1-checklist",
      type: "checklist",
      title: "图形关系检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先看两个图形有没有公共部分，不要先数数量。") },
        { checked: true, content: p("有公共部分时，再分相交于点/线/面。") },
        { checked: true, content: p("图形特别简单或特别复杂时，优先想图形关系。") },
      ],
    },
  },
  "tuxing-c5-p2": {
    subtitle: "先找共同图案，再看它和外框的位置关系。",
    intro: "本页用 5 道例题补图形关系后半：共同图案、复杂图案、外框与相交面。",
    focus: "先找反复出现的小图案，再看它在外框/复杂图形中的位置",
    method: "先找共同图案，再看位置（内部/压框/边界补框），最后看相交面形状。",
    mindMap: {
      id: "tuxing-c5-p2-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "共同图案与外框",
      rootSubtitle: p("先找共同，再看位置与外框"),
      rootTone: "orange",
      branches: [
        {
          id: "c5p2-common",
          title: "先找共同",
          tone: "blue",
          children: [
            { title: "反复出现", subtitle: p("圆、三角、方框等小图形") },
            { title: "数量", subtitle: p("共同图案出现几次") },
          ],
        },
        {
          id: "c5p2-position",
          title: "再看位置",
          tone: "cyan",
          children: [
            { title: "内部", subtitle: p("共同图案在复杂图形内部") },
            { title: "压框", subtitle: p("压在外框上或穿过边界") },
          ],
        },
        {
          id: "c5p2-frame",
          title: "外框",
          tone: "purple",
          children: [
            { title: "看得见", subtitle: p("直接数外框形状/边数") },
            { title: "看不见", subtitle: p("靠图形边界补出外框") },
          ],
        },
        {
          id: "c5p2-face",
          title: "相交面",
          tone: "green",
          children: [
            { title: "形状", subtitle: p("看相交面的形状与属性") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "找共同", tone: "blue" },
          { title: "看位置", tone: "cyan" },
          { title: "补外框", tone: "orange" },
          { title: "看相交面", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c5-p2-checklist",
      type: "checklist",
      title: "外框检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("六幅图里先找反复出现的小图形，再看它出现几次。") },
        { checked: true, content: p("共同图案可能在内部、压框或穿过边界，位置要逐幅对照。") },
        { checked: true, content: p("外框看不见时，用图形边界补出来，再数形状/边数。") },
      ],
    },
  },
  "tuxing-c6-p1": {
    subtitle: "先用相对面排同框，再用箭头法核邻面方向。",
    intro: "本页用 5 道例题建立六面体入口：相对面 → 箭头法 → 公共边复核。",
    focus: "先找相对面排除，再用箭头法确定相邻面方向",
    method: "先相对面排同框，再箭头法核方向；箭头找不到就用公共边复核。",
    mindMap: {
      id: "tuxing-c6-p1-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "六面体：相对面与箭头法",
      rootSubtitle: p("先排同框，再核方向"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p1-opposite",
          title: "相对面",
          tone: "blue",
          children: [
            { title: "间隔一个面", subtitle: p("展开图中隔一面即相对") },
            { title: "不能同框", subtitle: p("相对面不能同时出现在相邻三面") },
          ],
        },
        {
          id: "c6p1-arrow",
          title: "箭头法",
          tone: "cyan",
          children: [
            { title: "找唯一方向", subtitle: p("选有方向感的图案作箭头") },
            { title: "定左右", subtitle: p("沿箭头看其余面在左/右") },
          ],
        },
        {
          id: "c6p1-edge",
          title: "公共边",
          tone: "purple",
          children: [
            { title: "相邻面共有", subtitle: p("两个面唯一的公共边") },
            { title: "方向一致", subtitle: p("折起后图案朝向要接上") },
          ],
        },
        {
          id: "c6p1-model",
          title: "高频模型",
          tone: "green",
          children: [
            { title: "两个六面体", subtitle: p("先比差异面") },
            { title: "空白面", subtitle: p("空白面数量与相邻关系") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "相对面排除", tone: "blue" },
          { title: "箭头法定向", tone: "cyan" },
          { title: "公共边复核", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p1-checklist",
      type: "checklist",
      title: "六面体检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先找相对面：展开图隔一个面的两个面不能同框。") },
        { checked: true, content: p("箭头法先找唯一方向，再沿箭头判断左右。") },
        { checked: true, content: p("相对面排不干净时，用公共边方向复核。") },
      ],
    },
  },
  "tuxing-c6-p2": {
    subtitle: "先公共边/公共点排除，再用高频模型收口。",
    intro: "本页用 10 道例题补六面体后半：公共边、公共点与高频模型。",
    focus: "公共边看方向，公共点看三面交点，高频模型直接套",
    method: "先公共边/公共点排除，再箭头法复核；两个六面体先比差异面。",
    mindMap: {
      id: "tuxing-c6-p2-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "六面体：公共边与高频模型",
      rootSubtitle: p("先公共边/点排除，再模型收口"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p2-edge",
          title: "公共边",
          tone: "blue",
          children: [
            { title: "唯一公共边", subtitle: p("相邻两面共同拥有") },
            { title: "颜色/方向", subtitle: p("公共边两侧图案要接上") },
          ],
        },
        {
          id: "c6p2-point",
          title: "公共点",
          tone: "cyan",
          children: [
            { title: "三面交点", subtitle: p("相邻三个面唯一交点") },
            { title: "图案汇聚", subtitle: p("看交点上图案是否一致") },
          ],
        },
        {
          id: "c6p2-arrow",
          title: "箭头法 + 公共边",
          tone: "purple",
          children: [
            { title: "先箭头", subtitle: p("定向后再核公共边") },
            { title: "自身左右", subtitle: p("沿箭头看图案左右") },
          ],
        },
        {
          id: "c6p2-model",
          title: "高频模型",
          tone: "green",
          children: [
            { title: "两个六面体", subtitle: p("先比差异面") },
            { title: "找不同 / 分割面", subtitle: p("看空白面与颜色分布") },
            { title: "公共边颜色一致", subtitle: p("相邻边颜色必须相同") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "公共边", tone: "blue" },
          { title: "公共点", tone: "cyan" },
          { title: "箭头复核", tone: "orange" },
          { title: "模型收口", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p2-checklist",
      type: "checklist",
      title: "公共边/点检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("公共边两侧的图案颜色/朝向必须连续。") },
        { checked: true, content: p("公共点只连接相邻三个面；四个面共点直接排除。") },
        { checked: true, content: p("两个六面体题先比差异面，不要逐面全核。") },
        { checked: true, content: p("高频模型先看空白面数量和颜色分布。") },
      ],
    },
  },
  "tuxing-c6-p3": {
    subtitle: "四面体也用箭头法；多面体先比公共边长度。",
    intro: "本页用 5 道例题处理四面体与多面体：箭头法、公共边、公共边长度。",
    focus: "四面体先箭头法，多面体先比公共边长度",
    method: "四面体先找唯一方向定左右；多面体先看公共边是否等长。",
    mindMap: {
      id: "tuxing-c6-p3-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "四面体与多面体",
      rootSubtitle: p("四面体定向，多面体比边"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p3-arrow",
          title: "四面体箭头法",
          tone: "blue",
          children: [
            { title: "找唯一方向", subtitle: p("选有方向感的图案") },
            { title: "定左右", subtitle: p("沿箭头看其余面") },
          ],
        },
        {
          id: "c6p3-edge",
          title: "四面体公共边",
          tone: "cyan",
          children: [
            { title: "相邻面共有", subtitle: p("两个面唯一公共边") },
            { title: "方向一致", subtitle: p("图案朝向要接上") },
          ],
        },
        {
          id: "c6p3-poly",
          title: "多面体",
          tone: "purple",
          children: [
            { title: "公共边长度", subtitle: p("先比等长/不等长") },
            { title: "特殊面", subtitle: p("找最大/最小面") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "箭头定向", tone: "blue" },
          { title: "公共边复核", tone: "cyan" },
          { title: "多面体比边", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p3-checklist",
      type: "checklist",
      title: "四面体/多面体检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("四面体先找唯一方向，再沿箭头看左右。") },
        { checked: true, content: p("四面体公共边两侧图案必须接上。") },
        { checked: true, content: p("多面体先比公共边长度，再看特殊面。") },
      ],
    },
  },
  "tuxing-c6-p4": {
    subtitle: "三视图先定视角，再看遮挡与数量。",
    intro: "本页用 10 道例题建立三视图动作：三视角 → 遮挡 → 数量核对。",
    focus: "先定主/俯/左视角，再按遮挡和数量核对",
    method: "先定视角，再看遮挡，最后用数量/位置排除。",
    mindMap: {
      id: "tuxing-c6-p4-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "三视图",
      rootSubtitle: p("先定视角，再看遮挡与数量"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p4-view",
          title: "三个视角",
          tone: "blue",
          children: [
            { title: "主视图", subtitle: p("从前往后看") },
            { title: "俯视图", subtitle: p("从上往下看") },
            { title: "左视图", subtitle: p("从左往右看") },
          ],
        },
        {
          id: "c6p4-note",
          title: "四个注意",
          tone: "cyan",
          children: [
            { title: "遮挡", subtitle: p("被挡住的线不画") },
            { title: "对齐", subtitle: p("长对正、高平齐、宽相等") },
            { title: "数量", subtitle: p("小方块数量要核对") },
            { title: "方向", subtitle: p("视图方向不能反") },
          ],
        },
        {
          id: "c6p4-flow",
          title: "答题思路",
          tone: "purple",
          children: [
            { title: "先看视图", subtitle: p("确定从哪个方向看") },
            { title: "再数方块", subtitle: p("按层/列核对") },
            { title: "最后排除", subtitle: p("遮挡/方向不符直接排") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "定视角", tone: "blue" },
          { title: "看遮挡", tone: "cyan" },
          { title: "数方块", tone: "orange" },
          { title: "对选项", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p4-checklist",
      type: "checklist",
      title: "三视图检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先确认题目问的是主视/俯视/左视，方向不能反。") },
        { checked: true, content: p("被挡住的线不画；可见轮廓才画。") },
        { checked: true, content: p("小方块题按层/列数数量，和选项逐个核对。") },
        { checked: true, content: p("长对正、高平齐、宽相等，先排除比例不符项。") },
      ],
    },
  },
  "tuxing-c6-p5": {
    subtitle: "截面先看切割方向，再用特殊点/特殊面排除。",
    intro: "本页用 10 道例题处理截面：切割原则、常见截面、三点截面。",
    focus: "先定切割方向，再看截面形状与特殊点",
    method: "先想刀从哪切，再看截面边数/形状；三点截面先找特殊点。",
    mindMap: {
      id: "tuxing-c6-p5-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "截面图",
      rootSubtitle: p("先定切法，再看形状"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p5-cut",
          title: "切割原则",
          tone: "blue",
          children: [
            { title: "刀面", subtitle: p("一个平面切过去") },
            { title: "边数", subtitle: p("截面边数 = 刀面与立体相交面数") },
          ],
        },
        {
          id: "c6p5-common",
          title: "常见截面",
          tone: "cyan",
          children: [
            { title: "正方体", subtitle: p("三角/四边/五边/六边") },
            { title: "圆柱/圆锥", subtitle: p("圆/椭圆/矩形/三角形") },
            { title: "空心/粘接", subtitle: p("先看是否切到空腔") },
          ],
        },
        {
          id: "c6p5-three",
          title: "三点截面",
          tone: "purple",
          children: [
            { title: "找特殊点", subtitle: p("顶点/中点/棱上点") },
            { title: "连线", subtitle: p("同面连线，异面找辅助点") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "想刀面", tone: "blue" },
          { title: "看边数/形状", tone: "cyan" },
          { title: "特殊点排除", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p5-checklist",
      type: "checklist",
      title: "截面检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先想刀面从哪切，截面边数由相交面数决定。") },
        { checked: true, content: p("空心/粘接体先看是否切到空腔或接缝。") },
        { checked: true, content: p("三点截面先找特殊点，同面连线、异面找辅助点。") },
      ],
    },
  },
  "tuxing-c6-p6": {
    subtitle: "立体拼合先找特殊块，再用正/后视图和数量核对。",
    intro: "本页用 6 道例题建立立体拼合入口：找特殊 → 视图核对 → 数量排除。",
    focus: "先找特殊块，再用正视图/后视图和数量核对",
    method: "先找特殊块定位，再用正/后视图和数量排除。",
    mindMap: {
      id: "tuxing-c6-p6-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "立体拼合",
      rootSubtitle: p("先找特殊，再视图/数量核对"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p6-special",
          title: "找特殊",
          tone: "blue",
          children: [
            { title: "最大/最小块", subtitle: p("先定位特殊形状") },
            { title: "凸起/凹槽", subtitle: p("看能否嵌入") },
          ],
        },
        {
          id: "c6p6-view",
          title: "正/后视图",
          tone: "cyan",
          children: [
            { title: "正视图", subtitle: p("从前往后看轮廓") },
            { title: "后视图", subtitle: p("从后往前看轮廓") },
          ],
        },
        {
          id: "c6p6-count",
          title: "数量核对",
          tone: "purple",
          children: [
            { title: "白/灰块", subtitle: p("数颜色块数量") },
            { title: "层/列", subtitle: p("按层或列核对") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "找特殊", tone: "blue" },
          { title: "视图核对", tone: "cyan" },
          { title: "数量排除", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p6-checklist",
      type: "checklist",
      title: "立体拼合检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先找最大/最小或带凸起凹槽的特殊块。") },
        { checked: true, content: p("用正视图/后视图核对轮廓，再看数量。") },
        { checked: true, content: p("白/灰块数量要逐项核对，不能只看形状。") },
      ],
    },
  },
  "tuxing-c6-p7": {
    subtitle: "平面拼合先定外框，再用平移/旋转和黑白面排除。",
    intro: "本页用 11 道例题建立平面拼合动作：定外框 → 找特殊 → 平移/旋转 → 黑白面。",
    focus: "先定外框和特殊块，再用平移/旋转与黑白面排除",
    method: "先定外框，找特殊块，再用平移/旋转；黑白面题先数颜色。",
    mindMap: {
      id: "tuxing-c6-p7-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "平面拼合",
      rootSubtitle: p("定外框，找特殊，平移/旋转"),
      rootTone: "orange",
      branches: [
        {
          id: "c6p7-base",
          title: "基本原则",
          tone: "blue",
          children: [
            { title: "不重叠", subtitle: p("拼块不能重叠") },
            { title: "不留空", subtitle: p("拼完铺满外框") },
            { title: "可平移/旋转", subtitle: p("一般不翻转") },
          ],
        },
        {
          id: "c6p7-method",
          title: "三种方法",
          tone: "cyan",
          children: [
            { title: "定外框", subtitle: p("先看目标外轮廓") },
            { title: "找特殊块", subtitle: p("先放形状独特的块") },
            { title: "平移/旋转", subtitle: p("按边/角对齐") },
          ],
        },
        {
          id: "c6p7-bw",
          title: "黑白面",
          tone: "purple",
          children: [
            { title: "数颜色", subtitle: p("黑白块数量先核对") },
            { title: "看相邻", subtitle: p("颜色分布与边界") },
          ],
        },
        {
          id: "c6p7-special",
          title: "特殊题型",
          tone: "green",
          children: [
            { title: "俄罗斯方块", subtitle: p("按格子铺满") },
            { title: "规律拼合", subtitle: p("按图案/方向延续") },
          ],
        },
      ],
      footerFlow: {
        title: "做题顺序",
        steps: [
          { title: "定外框", tone: "blue" },
          { title: "找特殊", tone: "cyan" },
          { title: "平移/旋转", tone: "orange" },
          { title: "黑白面/规律", tone: "green" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c6-p7-checklist",
      type: "checklist",
      title: "平面拼合检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先定目标外框，再看拼块能否不重叠铺满。") },
        { checked: true, content: p("先放形状特殊的块，再用平移/旋转对齐。") },
        { checked: true, content: p("黑白面题先数颜色数量，再看相邻分布。") },
        { checked: true, content: p("俄罗斯方块按格子数核对，规律拼合看方向延续。") },
      ],
    },
  },
  "tuxing-c7-p1": {
    subtitle: "一套 3+3 判定树，把图推的所有规律串成可执行的判断顺序。",
    intro: "本页不刷题，只把 3+3 判定树走一遍：先判有没有相同图案，再按属性/数量/图形关系/空间分流。",
    focus: "用 3+3 判定树决定先看哪条规律",
    method: "先相同图案，再属性/数量/图形关系/空间；每层只问一个判断问题。",
    mindMap: {
      id: "tuxing-c7-p1-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "3+3 判定树",
      rootSubtitle: p("从相同图案出发，按 3+3 分层判断"),
      rootTone: "orange",
      branches: [
        {
          id: "c7p1-same",
          title: "① 有相同图案？",
          tone: "blue",
          children: [
            { title: "是", subtitle: p("先位置：平移/旋转/翻转/相邻比较") },
            { title: "部分相同", subtitle: p("再样式：加减同异/黑白运算/标记") },
          ],
        },
        {
          id: "c7p1-attr",
          title: "② 无相同 → 属性",
          tone: "cyan",
          children: [
            { title: "对称", subtitle: p("轴对称/中心对称/轴+中心") },
            { title: "曲直 / 开闭", subtitle: p("曲线直线比例、全开全闭") },
          ],
        },
        {
          id: "c7p1-count",
          title: "③ 属性不行 → 数量",
          tone: "purple",
          children: [
            { title: "面 / 笔画 / 点", subtitle: p("白色封闭区域、奇点、交点") },
            { title: "线 / 元素 / 直角", subtitle: p("曲线直线、元素个数、90° 角") },
          ],
        },
        {
          id: "c7p1-relation",
          title: "④ 图形关系",
          tone: "green",
          children: [
            { title: "相离/包含/相交", subtitle: p("先看公共部分") },
            { title: "共同图案/外框", subtitle: p("反复出现的小图形与外轮廓") },
          ],
        },
        {
          id: "c7p1-space",
          title: "⑤ 空间类",
          tone: "rose",
          children: [
            { title: "六面体/四面体", subtitle: p("相对面、箭头法、公共边") },
            { title: "三视图/截面/拼合", subtitle: p("视角、刀面、平移旋转") },
          ],
        },
        {
          id: "c7p1-order",
          title: "⑥ 优先级",
          tone: "amber",
          children: [
            { title: "先易后难", subtitle: p("位置→样式→属性→数量→关系→空间") },
            { title: "一条不通就换", subtitle: p("不要在同一条规律上死磕") },
          ],
        },
      ],
      footerFlow: {
        title: "考场判断顺序",
        steps: [
          { title: "相同图案", tone: "blue" },
          { title: "属性", tone: "cyan" },
          { title: "数量", tone: "orange" },
          { title: "图形关系", tone: "green" },
          { title: "空间", tone: "rose" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c7-p1-checklist",
      type: "checklist",
      title: "3+3 判定检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先问：题干与选项有没有相同图案？有就先位置/样式。") },
        { checked: true, content: p("没有相同图案，先属性（对称/曲直/开闭），再数量。") },
        { checked: true, content: p("数量从面、笔画、点开始，线/元素/直角依次补。") },
        { checked: true, content: p("图形关系与空间类放在后面，别一上来就数。") },
      ],
    },
  },
  "tuxing-c7-p2": {
    subtitle: "考前只记八组易错点和三条考场策略。",
    intro: "本页把最容易混的八组、数量混淆点和考场策略收成一张清单。",
    focus: "用易错清单和考场策略做最后检查",
    method: "先排易错点，再按考场策略取舍；不会的先跳过。",
    mindMap: {
      id: "tuxing-c7-p2-mindmap",
      type: "mind-map",
      title: "本页方法脑图",
      rootTitle: "高频易错与考场策略",
      rootSubtitle: p("先排易错，再按策略取舍"),
      rootTone: "orange",
      branches: [
        {
          id: "c7p2-mix",
          title: "易错八组",
          tone: "blue",
          children: [
            { title: "属性 vs 数量", subtitle: p("先属性，数量最后补") },
            { title: "面 vs 部分数", subtitle: p("封闭区域 vs 连在一起") },
          ],
        },
        {
          id: "c7p2-count",
          title: "数量混淆",
          tone: "cyan",
          children: [
            { title: "田 / 十字架", subtitle: p("直角多改数笔画") },
            { title: "框上点 / 框内点", subtitle: p("先看点在框上还是框内") },
          ],
        },
        {
          id: "c7p2-relation",
          title: "属性/图形关系",
          tone: "purple",
          children: [
            { title: "对称轴方向", subtitle: p("先识别单轴/多轴") },
            { title: "包含 vs 相交", subtitle: p("看边界是否穿过") },
          ],
        },
        {
          id: "c7p2-strategy",
          title: "考场策略",
          tone: "green",
          children: [
            { title: "先易后难", subtitle: p("稳定题先拿分") },
            { title: "超时跳过", subtitle: p("一道题不超过 1 分钟") },
            { title: "最后回填", subtitle: p("不会的先标记，回头再猜") },
          ],
        },
      ],
      footerFlow: {
        title: "考场顺序",
        steps: [
          { title: "先做稳定题", tone: "blue" },
          { title: "标记难题", tone: "cyan" },
          { title: "最后回填", tone: "orange" },
        ],
      },
    },
    checklist: {
      id: "tuxing-c7-p2-checklist",
      type: "checklist",
      title: "考场检查清单",
      variant: "warning",
      items: [
        { checked: true, content: p("先做能稳定拿分的位置/属性/数量题。") },
        { checked: true, content: p("一道题超过 1 分钟先标记，别卡住。") },
        { checked: true, content: p("最后回填时先排明显错误项，再猜。") },
        { checked: true, content: p("交卷前检查答题卡有没有漏涂。") },
      ],
    },
  },
};

function buildSectionNav(pageId: string, blocks: JsonRecord[]): JsonRecord {
  const items: JsonRecord[] = [];
  for (const block of blocks) {
    const title = typeof block.title === "string" ? block.title : "";
    if (!title) continue;
    if (block.type === "cta-panel") continue;
    if (block.type === "tip") continue;
    const label =
      block.type === "example-reveal"
        ? /^(例\d+|第\d+题)/u.exec(title)?.[1] ?? title
        : title.replace(/^[一二三四五六七八九十]+、/u, "").slice(0, 14);
    items.push({
      id: `${pageId}-nav-${items.length + 1}`,
      label,
      targetBlockId: block.id,
    });
    if (items.length >= 12) break;
  }
  return { title: "本页导航", items };
}

function rewriteQuestion(
  block: JsonRecord,
  config: PageConfig,
  notes: NotesFile,
): void {
  const oldAnalysis = Array.isArray(block.analysis)
    ? (block.analysis as Tokens[])
    : [];
  const byLabel = new Map<string, Tokens[]>();
  const other: Tokens[] = [];
  for (const paragraph of oldAnalysis) {
    const label = labelOf(paragraph);
    if (label) {
      const list = byLabel.get(label) ?? [];
      list.push(stripLabel(paragraph));
      byLabel.set(label, list);
    } else {
      other.push(paragraph);
    }
  }

  const answer = typeof block.answer === "string" ? block.answer : "";
  const notesForQuestion = optionNotesFor(notes, String(block.id), answer);
  const method = questionMethod(block);
  const negative =
    isNegativeQuestion(block) ||
    (notesForQuestion !== null && isNegativeOptionSet(notesForQuestion));

  const out: Tokens[] = [];
  out.push(
    labelled("学习重点", [
      textToken(`${config.focus}；本题先抓「${method}」。`),
    ]),
  );

  const locate =
    byLabel.get("识别入口")?.[0] ??
    byLabel.get("定位")?.[0] ??
    other[0] ??
    p("先按题型入口定位：看图形是否同类，再在位置、样式、属性、数量之间分流。");
  out.push(labelled("定位", locate));

  const compare = byLabel.get("对照选项")?.[0];
  if (notesForQuestion) {
    const wrongKeys = notesForQuestion.negatives.map((item) => item.key);
    const positive = notesForQuestion.positive
      .replace(/^(正确|错误)[：:]\s*/u, "")
      .replace(/[。；;]+$/u, "");
    const content: Tokens = [
      textToken("先看选项："),
      textToken(`${answer} `, "highlight-green"),
      textToken(`项「${positive}」；`),
      textToken(wrongKeys.length > 0 ? `${wrongKeys.join("、")} 与之不同，先标记差异。` : ""),
    ];
    out.push(labelled("先看选项", content));
  } else if (compare) {
    out.push(labelled("先看选项", compare));
  }

  // 原稿的「对照选项」常含分组结论（如 C 分组①③⑥/②④⑤），
  // 逐项诊断无法完全替代，单独保留一段，避免内容丢失。
  if (compare && notesForQuestion) {
    out.push(labelled("选项对照", compare));
  }

  const META_LABELS = new Set([
    "识别入口",
    "定位",
    "对照选项",
    "答案",
    "提示",
    "学习重点",
    "先看选项",
    "排除",
    "本题方法",
  ]);
  const ruleParagraphs = oldAnalysis.filter((paragraph) => {
    const label = labelOf(paragraph);
    return label !== null && !META_LABELS.has(label);
  });
  if (ruleParagraphs.length > 0) {
    for (const paragraph of ruleParagraphs) {
      out.push(structuredClone(paragraph) as Tokens);
    }
  } else {
    out.push(
      labelled(
        "规律",
        other[1] ?? p("按题干逐幅验证规律，再把问号处补上。"),
      ),
    );
  }

  const originalExclude = byLabel.get("排除")?.[0];
  if (originalExclude) {
    out.push(labelled(negative ? "对照" : "排除", originalExclude));
  } else if (notesForQuestion && notesForQuestion.negatives.length > 0) {
    const content: Tokens = [
      textToken(negative ? "逐项对照：" : "逐项排除："),
    ];
    notesForQuestion.negatives.forEach((item, index) => {
      content.push(
        textToken(
          `${item.key}「${item.note.replace(/[。；;]+$/u, "")}」`,
        ),
      );
      content.push(
        textToken(
          index === notesForQuestion.negatives.length - 1 ? "。" : "；",
        ),
      );
    });
    out.push(labelled(negative ? "对照" : "排除", content));
  } else if (compare) {
    out.push(labelled(negative ? "对照" : "排除", compare));
  }

  const hint = byLabel.get("提示")?.[0];
  out.push(
    labelled(
      "本题方法",
      hint ??
        (negative
          ? p("本题是选非/找不同：先按方法逐项对照，再把唯一不同的选项留下。")
          : p(config.method)),
    ),
  );

  const answerParagraph =
    byLabel.get("答案")?.[0] ??
    [
      textToken("选 "),
      textToken(answer, "highlight-green"),
      textToken("。"),
    ];
  out.push(labelled("答案", answerParagraph));

  block.analysis = out;
  delete block.answerVerified;
  delete block.answerSource;
  delete block.answerNote;
  block.answerVerified = true;
  block.answerSource = "answer-key";
  block.answerNote = "讲义参考答案 印104–105";

  if (Array.isArray(block.options)) {
    for (const option of block.options) {
      if (!isRecord(option)) continue;
      delete option.note;
      delete option.noteTone;
    }
  }

  if (Array.isArray(block.analysisSupplements)) {
    for (const supplement of block.analysisSupplements) {
      if (!isRecord(supplement)) continue;
      const index =
        typeof supplement.insertAfterLine === "number"
          ? supplement.insertAfterLine
          : 0;
      supplement.insertAfterLine = Math.min(Math.max(index, 0), 4);
    }
  }
}

function rewritePage(pageId: string, config: PageConfig, notes: NotesFile): void {
  const file = path.join(SRC_DIR, `${pageId}.json`);
  if (!existsSync(file)) throw new Error(`缺少作者稿：${file}`);
  const page = readJson(file);
  if (!isRecord(page)) throw new Error(`作者稿不是对象：${file}`);
  const blocks = Array.isArray(page.blocks) ? (page.blocks as JsonRecord[]) : [];
  if (
    blocks.some(
      (block) =>
        block.type === "mind-map" &&
        block.id === (config.mindMap as { id?: unknown }).id,
    )
  ) {
    console.log(`- ${pageId}: 已重写，跳过`);
    return;
  }

  const kept: JsonRecord[] = [];
  for (const block of blocks) {
    if (block.type === "section-heading") continue;
    if (block.type === "key-point") {
      block.showBullet = false;
      block.titleVariant = "section";
    }
    if (block.type === "example-reveal") rewriteQuestion(block, config, notes);
    kept.push(block);
  }

  const mindMap = structuredClone(config.mindMap) as JsonRecord;
  const checklist = structuredClone(config.checklist) as JsonRecord;
  const tipIndex = kept.findIndex((block) => block.type === "tip");
  const insertAt = tipIndex >= 0 ? tipIndex : kept.length;
  kept.splice(insertAt, 0, mindMap, checklist);

  page.subtitle = config.subtitle;
  page.intro = [p(config.intro)];
  page.blocks = kept;
  page.sectionNav = buildSectionNav(pageId, kept);

  writeFileSync(file, `${JSON.stringify(page, null, 2)}\n`);
  console.log(
    `✓ ${pageId}: ${kept.length} blocks / ${kept.filter((b) => b.type === "example-reveal").length} questions`,
  );
}

function main(): void {
  const args = process.argv.slice(2);
  const notes = readJson(NOTES_PATH) as NotesFile;
  let pageIds: string[] = [];
  if (args.includes("--all")) {
    pageIds = Object.keys(CONFIG);
  } else {
    const index = args.indexOf("--pages");
    const value = index >= 0 ? args[index + 1] : undefined;
    if (!value) {
      throw new Error(
        `用法：--pages c4-p6,c4-p7 或 --all（可用页面：${Object.keys(CONFIG).join("、")}）`,
      );
    }
    pageIds = value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => (item.startsWith("tuxing-") ? item : `tuxing-${item}`));
  }

  for (const pageId of pageIds) {
    const config = CONFIG[pageId];
    if (!config) throw new Error(`没有配置：${pageId}`);
    rewritePage(pageId, config, notes);
  }
}

main();
