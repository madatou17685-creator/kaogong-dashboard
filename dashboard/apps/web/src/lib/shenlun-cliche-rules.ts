/**
 * 申论反套壳、空话对策与越权规则唯一事实源（Single Source of Truth）。
 * 供小题实时体检、大作文形式体检、10 分钟立意训与课节带练统一复用，杜绝规则漂移。
 */

export interface ClicheRule {
  id: string;
  re: RegExp;
  label: string;
}

export const ESSAY_CLICHE_RULES: readonly ClicheRule[] = [
  { id: "bi-huijiu", re: /以[^，。！？；\n\s]{1,10}为笔.{0,8}绘就/u, label: "以…为笔绘就…" },
  { id: "bi-only", re: /以[^，。！？；\n\s]{1,8}为笔/u, label: "以…为笔" },
  { id: "dajuan", re: /答好[^，。！？；\n\s]{1,12}答卷/u, label: "答好…答卷" },
  { id: "weilai", re: /共创美好未来/u, label: "共创美好未来" },
  { id: "xinpian", re: /谱写[^，。！？；\n\s]{0,10}新篇/u, label: "谱写…新篇" },
  { id: "huajuan", re: /绘就[^，。！？；\n\s]{0,12}(?:壮美|美好|时代|新)?画卷/u, label: "绘就…画卷" },
  {
    id: "wanjinyou-quote",
    re: /雄关漫道真如铁|扬帆起航正当时|追风赶月莫停留/u,
    label: "万金油过渡套句",
  },
];

export function detectEssayCliches(text: string): string[] {
  const hits: string[] = [];
  for (const rule of ESSAY_CLICHE_RULES) {
    if (rule.re.test(text)) {
      // 命中「以…为笔绘就…」时不再重复报「以…为笔」与「绘就…画卷」
      if (
        (rule.id === "bi-only" || rule.id === "huajuan") &&
        hits.includes("以…为笔绘就…")
      ) {
        continue;
      }
      hits.push(rule.label);
    }
  }
  return hits;
}

export function hasEssayCliche(text: string): boolean {
  return ESSAY_CLICHE_RULES.some((rule) => rule.re.test(text));
}

export const HOLLOW_COUNTERMEASURE_PHRASES = [
  "加强顶层设计",
  "完善体制机制",
  "深化改革攻坚",
  "加强宣传引导",
  "加大宣传力度",
  "提高思想认识",
  "强化思想认识",
  "强化组织领导",
  "加强组织领导",
  "完善监督机制",
  "加大监督力度",
  "加大投入力度",
  "加大资金投入",
  "高度重视",
  "营造良好氛围",
  "齐抓共管",
  "形成工作合力",
  "严厉打击",
  "建立长效机制",
  "完善相关制度",
  "加强人才引进",
  "提升服务水平",
] as const;

/**
 * 泛化套话变体词干规则（严格限定只抓空泛修饰词 + 泛词，绝不误伤如「完善冷链物流体系」「建立健全知识产权保护机制」等具象实策）。
 */
export const HOLLOW_COUNTERMEASURE_PATTERNS: ReadonlyArray<{
  re: RegExp;
  label: string;
}> = [
  {
    re: /完善(?:相关|有关|配套|综合|工作|管理|监督|长效)?制度体系/u,
    label: "完善制度体系",
  },
  {
    re: /建立健全(?:相关|有关|工作|管理|监督)?长效机制/u,
    label: "建立健全长效机制",
  },
  {
    re: /建立健全(?:相关|有关|配套|综合|工作)?(?:体制机制|制度体系)/u,
    label: "建立健全制度/体制机制",
  },
  {
    re: /健全(?:相关|有关|工作|管理|监督)?(?:长效机制|体制机制)/u,
    label: "健全长效/体制机制",
  },
  {
    re: /(?:强化|加强)(?:统筹协调|部门联动|宣传教育)(?=[，。；\n]|$)/u,
    label: "空泛加强统筹/宣传",
  },
];

export function detectHollowCountermeasures(text: string): string[] {
  const compact = text.replace(/\s+/gu, "");
  const hits: string[] = [];
  const seen = new Set<string>();
  for (const phrase of HOLLOW_COUNTERMEASURE_PHRASES) {
    if (compact.includes(phrase) && !seen.has(phrase)) {
      seen.add(phrase);
      hits.push(phrase);
    }
  }
  for (const pat of HOLLOW_COUNTERMEASURE_PATTERNS) {
    const match = pat.re.exec(compact);
    if (match) {
      const label = match[0];
      if (!hits.some((h) => h.includes(label) || label.includes(h))) {
        hits.push(pat.label);
      }
    }
  }
  return hits;
}

/**
 * 申论提出对策越权 / 超纲红线正则：
 * 覆盖国家立法/修法、中央/国务院发文、无限财政兜底、一刀切关停、越权免征国税、跨级撤职处分、基层司法/没收财产等。
 */
export const OVERREACH_COUNTERMEASURE_RE =
  /修订(?:国家)?[^，。！？；\n]{0,12}法|修改(?:宪法|法律|刑法|民法|[^，。！？；\n]{0,12}法)|全国统一立法|出台国家(?:级)?法律|(?:由|建议|要求)?(?:国务院|中央政府|全国人大)[^，。！？；\n]{0,12}(?:出台|取消|修改|统一|废除)|无限(?:度)?(?:财政)?兜底|财政全面兜底|强行吊销|强制关停所有|全部关停|一刀切关停|强制(?:要求)?(?:所有|全部)?[^，。！？；\n]{0,12}(?:辞职|创业|停业|搬迁|关停)|直接判刑|立即逮捕|(?:直接|全面|一律)?(?:免除|免征|取消)(?:企业|所有|全部)?(?:增值税|企业所得税|个人所得税|国家税费|全部税费)|(?:直接|立即|就地)(?:撤职处分|撤职|开除公职)|(?:直接|强行|立即)?没收(?:全部|个人|企业)?财产/u;

export function detectCountermeasureOverreach(text: string): string | null {
  const m = OVERREACH_COUNTERMEASURE_RE.exec(text);
  return m ? m[0] : null;
}
