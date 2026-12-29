/**
 * 申论按题本地词根匹配 Top N 素材推荐器（跃迁 #5）
 *
 * 结合 TF-IDF 稀有词根加权（题干权重 3.0 / 材料权重 1.0）+ 领域标签匹配 + 题型偏好，
 * 纯本地计算零外部 API，为大作文与小题在侧栏置顶最贴题 Top 8 素材武器卡。
 */
import type {
  ArsenalDomain,
  ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal-meta";

export interface RankedArsenalMatch {
  card: ShenlunArsenalCard;
  score: number;
  matchedTerms: string[];
}

export interface ArsenalSmartMatchResult {
  matchedDomains: ArsenalDomain[];
  topCards: RankedArsenalMatch[];
  restCards: RankedArsenalMatch[];
}

const MATCH_STOP_BIGRAMS = new Set([
  "我们", "他们", "自己", "这个", "那个", "一些", "很多", "根据", "资料",
  "材料", "结合", "给定", "要求", "写作", "作文", "问题", "方面", "工作",
  "进行", "开展", "推动", "推进", "加强", "提高", "提升", "实现", "促进",
  "发展", "建设", "服务", "管理", "机制", "体系", "模式", "能力", "水平",
  "需要", "可以", "应该", "必须", "以及", "通过", "围绕", "以上", "以下",
  "字数", "左右", "不超过", "题目", "自拟", "语言", "流畅", "全面", "准确",
  "条理", "清晰", "结构", "合理", "观点", "鲜明", "分析", "概括", "对策",
  "公文", "短评", "文章", "理解", "感悟", "谈谈", "撰写", "拟定", "草拟",
  "其中", "一个", "相关", "主要", "重要", "不断", "进一步", "有效", "切实",
]);

export function inferArsenalContextDomains(contextHint: string): ArsenalDomain[] {
  const domains: ArsenalDomain[] = [];
  if (/科技|创新|数字|智|AI|新质|产业升级|制造|数据|电力|电网|算力/u.test(contextHint)) {
    domains.push("科技创新");
  }
  if (/基层|社区|治理|网格|群众|调解|街道|窗口/u.test(contextHint)) {
    domains.push("基层治理");
  }
  if (/乡村|农村|农业|三农|百千万|县镇|农民|村/u.test(contextHint)) {
    domains.push("产业发展与乡村振兴");
  }
  if (/生态|绿色|环保|碳|绿美|山水|新能源|低碳|光伏/u.test(contextHint)) {
    domains.push("生态绿色");
  }
  if (/执法|法治|营商|监管|市场|行政|信用/u.test(contextHint)) {
    domains.push("行政执法");
  }
  if (/文化|文旅|非遗|历史|精神|书香|阅读|红楼|诗词/u.test(contextHint)) {
    domains.push("文化建设");
  }
  if (/青年|实干|干部|青春|奋斗|担当|人才/u.test(contextHint)) {
    domains.push("青年实干");
  }
  if (/民生|就业|养老|社保|教育|医疗|幸福|共富/u.test(contextHint)) {
    domains.push("政治民生");
  }
  return domains;
}

function extractBigramCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const clean = text
    .normalize("NFKC")
    .split(/[^\p{Script=Han}a-zA-Z0-9]+/u)
    .filter((seg) => seg.length >= 2);
  for (const seg of clean) {
    for (let i = 0; i <= seg.length - 2; i += 1) {
      const g = seg.slice(i, i + 2);
      if (MATCH_STOP_BIGRAMS.has(g)) continue;
      if (/^\d+$/u.test(g)) continue;
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
  }
  return counts;
}

export function rankArsenalCardsForContext(
  cards: readonly ShenlunArsenalCard[],
  input: {
    promptText: string;
    materialText?: string;
    isEssay: boolean;
    topN?: number;
  },
): ArsenalSmartMatchResult {
  const { promptText, materialText = "", isEssay, topN = 8 } = input;
  const scopedMaterial = materialText.slice(0, 4000);
  const combinedHint = `${promptText} ${scopedMaterial.slice(0, 1200)}`;
  const matchedDomains = inferArsenalContextDomains(combinedHint);
  const domainSet = new Set(matchedDomains);
  const isGongwenContext =
    /公文|短评|简讯|简报|倡议|启事|发言|汇报|报告|通知|提纲|方案|宣传|约稿|点评/u.test(
      promptText,
    );

  // 构建查询词根权重表（题干权重 3.0，材料权重 1.0，材料频次做 log 阻尼）
  const promptCounts = extractBigramCounts(promptText);
  const materialCounts = extractBigramCounts(scopedMaterial);
  const queryWeights = new Map<string, number>();
  for (const [g, c] of promptCounts.entries()) {
    queryWeights.set(g, (queryWeights.get(g) ?? 0) + Math.min(3, c) * 3.0);
  }
  for (const [g, c] of materialCounts.entries()) {
    queryWeights.set(g, (queryWeights.get(g) ?? 0) + Math.log1p(c) * 1.0);
  }

  // 构建卡片文本及文档频次（DF）用于简易 IDF 加权
  const cardTextBigrams = cards.map((card) => {
    const text = [card.title, card.mantra, card.body, card.domain, ...card.tags].join(" ");
    return { card, grams: extractBigramCounts(text) };
  });
  const docFreq = new Map<string, number>();
  for (const { grams } of cardTextBigrams) {
    for (const g of grams.keys()) {
      docFreq.set(g, (docFreq.get(g) ?? 0) + 1);
    }
  }
  const totalDocs = Math.max(1, cards.length);

  const ranked: RankedArsenalMatch[] = [];
  for (const { card, grams } of cardTextBigrams) {
    let score = 0;
    const hitTerms: Array<{ term: string; w: number }> = [];

    for (const [g, qWeight] of queryWeights.entries()) {
      const df = docFreq.get(g) ?? 0;
      if (df === 0) continue;
      if (!grams.has(g)) continue;
      const idf = Math.log((totalDocs + 1) / (df + 1)) + 1;
      const contrib = qWeight * idf;
      score += contrib;
      hitTerms.push({ term: g, w: contrib });
    }

    const hitDomain = domainSet.has(card.domain);
    if (hitDomain) {
      score += isEssay ? 8 : 6;
    }

    if (isEssay) {
      if (card.category === "case-quote" && card.srsEligible) score += 6;
      else if (card.category === "theory-effect") score += 4.5;
      else if (card.category === "case-quote") score += 3;
    } else {
      if (card.category === "phrase-convert" && hitDomain) score += 7;
      else if (isGongwenContext && card.domain === "应用文") score += 6.5;
      else if (card.category === "paragraph-compress") score += 3.5;
      else if (card.category === "phrase-convert") score += 2.5;
    }

    if (hitTerms.length === 0 && !hitDomain && !(isGongwenContext && card.domain === "应用文")) {
      continue;
    }

    hitTerms.sort((a, b) => b.w - a.w);
    ranked.push({
      card,
      score: Math.round(score * 100) / 100,
      matchedTerms: hitTerms.slice(0, 4).map((h) => h.term),
    });
  }

  ranked.sort((a, b) => b.score - a.score || a.card.id.localeCompare(b.card.id));

  return {
    matchedDomains,
    topCards: ranked.slice(0, topN),
    restCards: ranked.slice(topN),
  };
}
