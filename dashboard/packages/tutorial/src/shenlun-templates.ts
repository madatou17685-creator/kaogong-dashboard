/**
 * 申论大作文 · 模板工坊数据（M27）
 *
 * 口径：
 *  - 模板是「骨架 + 槽位 + 规则」，不是整篇范文；
 *  - 只做 4 个题型变体：单主题 / 双主题 AB / 双主题 ABC / 多主题；
 *  - 每个变体支持 3 种文体：议论文 / 策论文 / 政论文；
 *  - 句式只引用句库类别，不复制整段；模板不保证得分，只保证不跑题、有话说。
 */
import type {
  ShenlunSentenceCategory,
  ShenlunSentenceTheme,
} from "./shenlun-sentences.ts";

export const SHENLUN_TEMPLATE_THEME_TYPES = [
  "单主题",
  "双主题 AB",
  "双主题 ABC",
  "多主题",
] as const;
export type ShenlunTemplateThemeType =
  (typeof SHENLUN_TEMPLATE_THEME_TYPES)[number];

export const SHENLUN_TEMPLATE_GENRES = [
  "议论文",
  "策论文",
  "政论文",
] as const;
export type ShenlunTemplateGenre = (typeof SHENLUN_TEMPLATE_GENRES)[number];

export const SHENLUN_TEMPLATE_FIELD_IDS = [
  "title",
  "thesis",
  "point-1",
  "point-2",
  "point-3",
  "opening",
  "ending",
] as const;
export type ShenlunTemplateFieldId =
  (typeof SHENLUN_TEMPLATE_FIELD_IDS)[number];

export interface ShenlunTemplateField {
  id: ShenlunTemplateFieldId;
  label: string;
  required: boolean;
  formula: string;
  hint: string;
  example: string;
  sentenceCategories: readonly ShenlunSentenceCategory[];
  sentenceThemes?: readonly ShenlunSentenceTheme[];
}

export interface ShenlunTemplateExamples {
  title: string;
  thesis: string;
  points: readonly [string, string, string];
}

export interface ShenlunTemplate {
  templateId: string;
  name: string;
  themeType: ShenlunTemplateThemeType;
  summary: string;
  bestFor: string;
  fields: readonly ShenlunTemplateField[];
  /** 按文体给出三条分论点句式；每个数组恰好 3 条 */
  pointPatterns: Record<
    ShenlunTemplateGenre,
    readonly [string, string, string]
  >;
  examples: ShenlunTemplateExamples;
  checks: readonly string[];
  sourceNote: string;
}

const TITLE_FIELD = (formula: string, example: string): ShenlunTemplateField => ({
  id: "title",
  label: "标题",
  required: true,
  formula,
  hint: "标题 = 总论点 = 开头最后一句 = 对策 + 影响；题干关键词别丢。",
  example,
  sentenceCategories: ["标题"],
});

const THESIS_FIELD = (
  formula: string,
  example: string,
): ShenlunTemplateField => ({
  id: "thesis",
  label: "总论点",
  required: true,
  formula,
  hint: "一句话说清「谁通过什么，达到什么」；与标题同义，不另起炉灶。",
  example,
  sentenceCategories: ["影响", "过渡"],
});

const POINT_FIELD = (
  index: 1 | 2 | 3,
  example: string,
): ShenlunTemplateField => ({
  id: `point-${index}`,
  label: `分论点 ${index}`,
  required: true,
  formula: "按所选文体的句式填写；三条必须同一层、同一套包装。",
  hint: "分论点不是材料话题的并排；每条都要是总论点的必要条件。",
  example,
  sentenceCategories: ["分论点"],
});

const OPENING_FIELD = (formula: string, example: string): ShenlunTemplateField => ({
  id: "opening",
  label: "开头（可选）",
  required: false,
  formula,
  hint: "名言 → 背景 / 影响 → 过渡 → 总论点；写不顺时先保证总论点出现。",
  example,
  sentenceCategories: ["开头", "过渡"],
});

const ENDING_FIELD = (formula: string, example: string): ShenlunTemplateField => ({
  id: "ending",
  label: "结尾（可选）",
  required: false,
  formula,
  hint: "名言 / 回扣 → 影响 → 展望；最后一句回到标题里的词。",
  example,
  sentenceCategories: ["结尾"],
});

export const SHENLUN_TEMPLATES: readonly ShenlunTemplate[] = [
  {
    templateId: "single-argument",
    name: "单主题 · 议论文",
    themeType: "单主题",
    summary: "一个核心词，拆三个维度；三条都写「对策 + 影响」。",
    bestFor:
      "2021 江苏实干、2022 江苏新职业、2025 江苏文化创新；2024–2026 广东（科技自立自强 / 创新 / 绿色发展 / 百千万工程 / 绿美广东）",
    fields: [
      TITLE_FIELD(
        "以【A】为【基 / 钥 / 笔】，【动词】【影响】",
        "以资源活化固本，让文化创新有根可依",
      ),
      THESIS_FIELD(
        "【对策】+【影响】，与标题同义",
        "唯有激发文化创新创造活力，方能赋能新质生产力、助力奋进新征程",
      ),
      POINT_FIELD(1, "以资源活化固本，让文化创新有根可依。"),
      POINT_FIELD(2, "以融合创新强筋，让新质生产力有势可乘。"),
      POINT_FIELD(3, "以机制创新聚力，让创造活力有渠可泄。"),
      OPENING_FIELD(
        "名言 + 背景 / 影响 + 过渡 + 总论点",
        "“惟创新者进。”当前，文化创新与产业升级同频共振；唯有激发创造活力，方能赋能新质生产力。",
      ),
      ENDING_FIELD(
        "名言 / 回扣标题 + 影响 + 展望",
        "“等闲识得东风面。”让资源活起来、业态新起来、机制顺起来，方能在中国式现代化征程上行稳致远。",
      ),
    ],
    pointPatterns: {
      议论文: [
        "【总论点】，需在【维度 1】上【下功夫】，【影响 1】。",
        "【总论点】，需在【维度 2】上【谋突破】，【影响 2】。",
        "【总论点】，需在【维度 3】上【见真章】，【影响 3】。",
      ],
      策论文: [
        "【总论点】，需【对策 1】。",
        "【总论点】，需【对策 2】。",
        "【总论点】，需【对策 3】。",
      ],
      政论文: [
        "【总论点】，有利于【影响 1】。",
        "【总论点】，有利于【影响 2】。",
        "【总论点】，有利于【影响 3】。",
      ],
    },
    examples: {
      title: "以资源活化固本，让文化创新有根可依",
      thesis:
        "唯有激发文化创新创造活力，方能赋能新质生产力、助力奋进新征程",
      points: [
        "以资源活化固本，让文化创新有根可依。",
        "以融合创新强筋，让新质生产力有势可乘。",
        "以机制创新聚力，让创造活力有渠可泄。",
      ],
    },
    checks: [
      "三个维度是不是同一层？不要一个写资源、一个写国家、一个写个人。",
      "标题和总论点是否都含题干主题词？",
      "每条分论点有没有材料依据？",
    ],
    sourceNote: "据袁东专项班笔记「单主题」与 2025 江苏 A Q4 整理。",
  },
  {
    templateId: "dual-ab",
    name: "双主题 AB · 议论文",
    themeType: "双主题 AB",
    summary: "A、B 互相作用；三条写 A→B、B→A、A+B。",
    bestFor: "2023 传统文化 + 青春、2024 全民阅读 + 人生 / 未来",
    fields: [
      TITLE_FIELD(
        "【A】为根，【B】为翼，共赴【影响】",
        "汲古润今，让青春在时代征程上绽放",
      ),
      THESIS_FIELD(
        "【A】与【B】相辅相成，才能【影响】",
        "从传统文化中汲取营养，在时代征程上绽放青春",
      ),
      POINT_FIELD(1, "传统文化为青春立根铸魂。"),
      POINT_FIELD(2, "青春为传统文化注入时代活力。"),
      POINT_FIELD(3, "古为今用，在创造性转化中实现双向奔赴。"),
      OPENING_FIELD(
        "名言 + 解释 A/B + 过渡 + 总论点",
        "“问渠那得清如许？”传统文化是源头活水，青春是奔涌浪花；二者相遇，才能彼此成就。",
      ),
      ENDING_FIELD(
        "名言 / 回扣 + 影响 + 展望",
        "“长风破浪会有时。”让传统与青春双向奔赴，方能让文化根脉在时代征程上生生不息。",
      ),
    ],
    pointPatterns: {
      议论文: [
        "【A】为【B】立根铸魂。",
        "【B】为【A】注入时代活力。",
        "【A】与【B】双向奔赴，才能【影响】。",
      ],
      策论文: [
        "以【A】...，夯实【B】的根基。",
        "以【B】...，激活【A】的活力。",
        "【A】与【B】协同发力，才能【影响】。",
      ],
      政论文: [
        "【A】让【B】...。",
        "【B】让【A】...。",
        "【A】与【B】共同...。",
      ],
    },
    examples: {
      title: "汲古润今，让青春在时代征程上绽放",
      thesis: "从传统文化中汲取营养，在时代征程上绽放青春",
      points: [
        "传统文化为青春立根铸魂。",
        "青春为传统文化注入时代活力。",
        "古为今用，在创造性转化中实现双向奔赴。",
      ],
    },
    checks: [
      "三条是否真的写了 A→B、B→A、A+B？不要三条都写 A。",
      "A/B 是否都是题干原词？不要换成近义词。",
      "第三层有没有写出互动机制，而不是重复前两段？",
    ],
    sourceNote: "据袁东专项班笔记「双主题 AB」与 2023 江苏 A Q4 整理。",
  },
  {
    templateId: "dual-abc",
    name: "双主题 ABC · 议论文",
    themeType: "双主题 ABC",
    summary: "A、B 是手段，C 是落点；三条写 A→C、B→C、A+B→C。",
    bestFor: "2026 品牌 + 标准 → 中国式现代化；轻车 + 壮马 → 执法工作",
    fields: [
      TITLE_FIELD(
        "抓实【A】与【B】双轮驱动，做强【C】发展支撑",
        "以标准筑基，以品牌扬帆，推动中国式现代化行稳致远",
      ),
      THESIS_FIELD(
        "以【A】、以【B】，推动【C】",
        "以标准筑基、以品牌扬帆，推动高质量发展，方能为中国式现代化积蓄产业动能",
      ),
      POINT_FIELD(1, "以标准筑基，锻造产业升级的“硬支撑”。"),
      POINT_FIELD(2, "以品牌提质，打造国际竞争的“金名片”。"),
      POINT_FIELD(3, "以标准与品牌协同，架起连接世界的“桥梁”。"),
      OPENING_FIELD(
        "名言 + 解释 A/B + 点明 C + 总论点",
        "“工欲善其事，必先利其器。”标准是技术的语言，品牌是市场的名片；二者协同，才能推动中国式现代化。",
      ),
      ENDING_FIELD(
        "名言 / 回扣 + 影响 + 展望",
        "“潮平两岸阔。”标准筑牢根基，品牌扬起风帆，高质量发展这艘巨轮才能行稳致远。",
      ),
    ],
    pointPatterns: {
      议论文: [
        "以【A】筑基，推动【C】。",
        "以【B】赋能，推动【C】。",
        "【A】与【B】协同，推动【C】。",
      ],
      策论文: [
        "以【A】...，夯实【C】的基础。",
        "以【B】...，增强【C】的动能。",
        "【A】与【B】协同发力，才能【C】。",
      ],
      政论文: [
        "【A】是【C】的“硬支撑”。",
        "【B】是【C】的“金名片”。",
        "【A】与【B】共同为【C】蓄势。",
      ],
    },
    examples: {
      title: "以标准筑基，以品牌扬帆，谱写中国式现代化新篇",
      thesis:
        "以标准筑基、以品牌扬帆，推动高质量发展，方能为中国式现代化积蓄产业动能",
      points: [
        "以标准筑基，锻造产业升级的“硬支撑”。",
        "以品牌提质，打造国际竞争的“金名片”。",
        "以标准与品牌协同，架起连接世界的“桥梁”。",
      ],
    },
    checks: [
      "C 是不是题干指定的落点？题干给「执法工作」就不能写成「基层治理」。",
      "三条是否都回到了 C，而不是只写 A、B？",
      "第三层有没有写 A 与 B 如何互相支撑？",
    ],
    sourceNote: "据袁东专项班笔记「双主题 ABC」与 2026 江苏 A Q4 整理。",
  },
  {
    templateId: "multi-argument",
    name: "多主题 · 议论文",
    themeType: "多主题",
    summary: "三个概念按题干关系组合；每条一个概念，不平均分配。",
    bestFor: "心路 / 辛路 / 新路；梦想 / 创新 / 实干",
    fields: [
      TITLE_FIELD(
        "贯通【A】、【B】、【C】协同链条，筑牢【D】发展支撑",
        "心路·辛路·新路",
      ),
      THESIS_FIELD(
        "只有【A】、【B】、【C】协同，才能【影响】",
        "只有从心出发、从辛出发、从新出发，才能吹响乡村振兴集结号",
      ),
      POINT_FIELD(1, "实现乡村振兴，需要从心出发，凝聚人心，畅通心路。"),
      POINT_FIELD(2, "实现乡村振兴，需要从辛出发，不畏艰辛，走稳辛路。"),
      POINT_FIELD(3, "实现乡村振兴，需要从新出发，创新方法，铺好新路。"),
      OPENING_FIELD(
        "名言 + 解释三个词 + 过渡 + 总论点",
        "“路虽远，行则将至。”心路是民心，辛路是艰辛，新路是创新；三者贯通，才能抵达乡村振兴的远方。",
      ),
      ENDING_FIELD(
        "名言 / 回扣 + 影响 + 展望",
        "“追风赶月莫停留。”畅通心路、走稳辛路、铺好新路，方能让乡村在时代征程上焕发新生。",
      ),
    ],
    pointPatterns: {
      议论文: [
        "实现【D】，需要从【A】出发，【解释 A】，【影响 A】。",
        "实现【D】，需要从【B】出发，【解释 B】，【影响 B】。",
        "实现【D】，需要从【C】出发，【解释 C】，【影响 C】。",
      ],
      策论文: [
        "实现【D】，需要在【A】上【下功夫】。",
        "实现【D】，需要在【B】上【谋突破】。",
        "实现【D】，需要在【C】上【见真章】。",
      ],
      政论文: [
        "【A】是实现【D】的【...】。",
        "【B】是实现【D】的【...】。",
        "【C】是实现【D】的【...】。",
      ],
    },
    examples: {
      title: "心路·辛路·新路",
      thesis:
        "只有从心出发、从辛出发、从新出发，才能吹响乡村振兴集结号",
      points: [
        "实现乡村振兴，需要从心出发，凝聚人心，畅通心路。",
        "实现乡村振兴，需要从辛出发，不畏艰辛，走稳辛路。",
        "实现乡村振兴，需要从新出发，创新方法，铺好新路。",
      ],
    },
    checks: [
      "三个词是不是题干原词？比喻词有没有先解释再展开？",
      "三条是不是同一层？不要一条写个人、一条写国家。",
      "如果题干有四个词，是否合并了其中两个，而不是硬写四段？",
    ],
    sourceNote: "据袁东专项班笔记「多主题」与 2023 吉林乙卷整理。",
  },
];

export function getShenlunTemplate(
  templateId: string,
): ShenlunTemplate | null {
  return (
    SHENLUN_TEMPLATES.find((template) => template.templateId === templateId) ??
    null
  );
}

export function isShenlunTemplateThemeType(
  value: string,
): value is ShenlunTemplateThemeType {
  return (SHENLUN_TEMPLATE_THEME_TYPES as readonly string[]).includes(value);
}

/** 大作文主题类型（含「单主题多维度」）→ 内置骨架 id；未知返回 null。 */
export function shenlunTemplateIdForThemeType(
  themeType: string,
): string | null {
  const map: Record<string, string> = {
    单主题: "single-argument",
    单主题多维度: "single-argument",
    "双主题 AB": "dual-ab",
    "双主题 ABC": "dual-abc",
    多主题: "multi-argument",
  };
  return map[themeType] ?? null;
}

export function isShenlunTemplateGenre(
  value: string,
): value is ShenlunTemplateGenre {
  return (SHENLUN_TEMPLATE_GENRES as readonly string[]).includes(value);
}
