import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import {
  readShenlunBankPaper,
  readShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank-io";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import {
  ShenlunDrillsView,
  type AuditDrillQuestion,
  type AuditSpecialMode,
  type AuditWordBand,
  type DrillTab,
  type SavedEssayOutlineDraft,
} from "@/components/shenlun/drills/shenlun-drills-view";
import type {
  GongwenFormatDrillItem,
  GongwenFormatElementKey,
  PointHuntCandidate,
  PointHuntDrillQuestion,
} from "@/components/shenlun/drills/shenlun-extra-drills";
import { withLearningReader } from "@/lib/learning-db";
import { resolveShenlunWordLimit } from "@/lib/shenlun-small-checks";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import {
  isShenlunShortReviewTitle,
  isShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "专项微训 · 申论工坊",
  description:
    "6 大主动产出式微训：30 秒审题秒判、44 题完整自然段找点剔噪、56 组大白话→规范词主动压字、18 道真题公文格式排雷、17 道大作文立意校验与病文升格改写。",
};

export const instant = false;

const ROLE_ZH: Record<string, string> = {
  measure: "做法举措",
  effect: "成效结果",
  problem: "核心问题",
  cause: "原因症结",
  meaning: "本质内涵",
  view: "观点表态",
  background: "背景铺垫",
  example: "细碎举例",
  process: "筹备过程",
  other: "修饰语境",
};

/** 18 道已校核官方公文真题的权威格式规则（严格核对题干原词与官方/粉笔题库采分点） */
const OFFICIAL_GONGWEN_FORMAT_RULES: Readonly<
  Record<
    string,
    {
      genre: string;
      requiredElements: readonly GongwenFormatElementKey[];
      explanation: string;
      lessonHref: string;
    }
  >
> = {
  "jiangsu-a-2018/q3": {
    genre: "感谢信（全格式）",
    requiredElements: ["title", "salutation", "signature", "date"],
    explanation:
      "正式书信类且指向具体受文医院（W市第一人民医院）：居中标题（不加书名号）+ 顶格称谓 + 右下角先署名后日期，四要素写齐。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  "jiangsu-a-2022/q3": {
    genre: "招新宣传单（全格式）",
    requiredElements: ["title", "salutation", "signature", "date"],
    explanation:
      "面向特定群体（从事新职业的工友们）公开发布的招新宣传单：居中标题 + 顶格称谓 + 右下角发文单位（W市总工会）与成文日期，四要素齐备。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  "zhejiang-a-2023/q1": {
    genre: "线上座谈会即席口头发言（仅称谓/开场问候）",
    requiredElements: ["salutation"],
    explanation:
      "题干明确问「你会说些什么？把你要说的话写下来」，属于现场即席口头总结发言：有开场称谓/致谢与结尾口语号召即可，不写红头标题，绝不写右下角落款与日期。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  "zhejiang-a-2026/q1": {
    genre: "政务简报（给定标题 · 仅标题）",
    requiredElements: ["title"],
    explanation:
      "题干已明确给出标题「‘缺电大省’不再缺电 电力结构面貌一新」，简报只需居中书写给定标题，正文按“蝶变轨迹 + 现今电力结构概况”展开，无称谓与落款日期。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "zhejiang-a-2026/q2": {
    genre: "新闻短评（自拟标题 · 仅标题）",
    requiredElements: ["title"],
    explanation:
      "浙江 600 字新闻短评只需一行观点鲜明的自拟居中标题，绝不写称谓与落款日期；正文须去掉“1.2.3.”硬编号，自然段叙议结合。",
    lessonHref: "/shenlun/learn/sl-15-zhejiang-short-review",
  },
  "zhejiang-a-2025/q1": {
    genre: "报刊专版献策约稿（仅标题）",
    requiredElements: ["title"],
    explanation:
      "《J县晚报》专版约稿属于报刊文章：写居中标题即可，无称谓与落款日期；正文开头简述调研痛点，主体分条献策，结尾简短收束。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "zhejiang-a-2025/q2": {
    genre: "新闻短评（自拟标题 · 仅标题）",
    requiredElements: ["title"],
    explanation:
      "600 字新闻短评仅需居中自拟标题，不写称谓与落款；正文紧扣“服务型制造的浙江实践”夹叙夹议成篇。",
    lessonHref: "/shenlun/learn/sl-15-zhejiang-short-review",
  },
  "zhejiang-a-2024/q1": {
    genre: "新闻微评论（≤200字 · 仅标题）",
    requiredElements: ["title"],
    explanation:
      "200 字以内微评论仅写极简居中短标题（也可视格数紧扣观点），不写称谓与落款；正文高度浓缩“概括现象 + 亮明评价 + 简练收口”。",
    lessonHref: "/shenlun/learn/sl-15-zhejiang-short-review",
  },
  "zhejiang-a-2024/q2": {
    genre: "政务公众号文章（给定标题 · 仅标题）",
    requiredElements: ["title"],
    explanation:
      "题干已给定推文标题「一起来见证Z省数字与乡村的精彩蝶变」，公众号推介文仅写居中标题，不用公文称谓与红头落款，重在场景化导语与硬核成果展示。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "zhejiang-a-2023/q2": {
    genre: "配发新闻短评（自拟标题 · 仅标题）",
    requiredElements: ["title"],
    explanation:
      "报刊配发短评仅需一行居中自拟标题，不写称谓与落款日期；正文围绕新闻报道先亮态度、再分维度展开评论、结尾升华。",
    lessonHref: "/shenlun/learn/sl-15-zhejiang-short-review",
  },
  "jiangsu-a-2025/q3": {
    genre: "新闻简讯（仅标题）",
    requiredElements: ["title"],
    explanation:
      "新闻简讯是精炼消息报道：只需居中写新闻标题，正文“导语（时间地点主体）+ 核心亮点 + 意义收束”，不写称谓，无落款日期。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "jiangsu-a-2023/q3": {
    genre: "微视频作品征集启事（仅标题 · 无称谓）",
    requiredElements: ["title"],
    explanation:
      "面向不特定社会公众的征集启事绝不加顶格称谓！本题题干重在实用要素齐全（350字），居中标题 + 导语 + 主办单位/时间/对象/作品要求/投稿方式分条写清即可（主办单位已在第一条列明，可不另占落款行）。",
    lessonHref: "/shenlun/learn/sl-12-gongwen-format",
  },
  "jiangsu-a-2020/q3": {
    genre: "主题展览内容提纲（仅标题）",
    requiredElements: ["title"],
    explanation:
      "提纲、要点类重在干货分层：仅写居中标题（如“小巷总理”在基层），无称谓无落款，正文用前置提炼词分板块呈现。",
    lessonHref: "/shenlun/learn/sl-13-gongwen-structure",
  },
  "jiangsu-a-2017/q1": {
    genre: "活动评选工作方案（仅标题）",
    requiredElements: ["title"],
    explanation:
      "工作方案类应用文重在可执行条块（组织者、评选范围及条件、评选模式）：只需居中标题，不写称谓与落款日期。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "guangdong-xianzhen-2025/q2": {
    genre: "调研报告局部「主要内容」（免头尾）",
    requiredElements: [],
    explanation:
      "题干明确只要求拟写报告中“存在问题”和“对策建议”两部分的【主要内容】且限 300 字：触发省格开关，免标题、免称谓、免落款日期，直入“存在问题 / 对策建议”一一对应。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "guangdong-xianzhen-2024/q2": {
    genre: "调研汇报「主要内容」（免头尾）",
    requiredElements: [],
    explanation:
      "题干明确要求「草拟汇报的主要内容（不超过 300 字）」：属于局部节选，免标题/称谓/落款日期，把全部字数留给“问题 + 针对性对策建议”。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "jiangsu-a-2024/q3": {
    genre: "评委点评「主要内容」（免头尾）",
    requiredElements: [],
    explanation:
      "题干要求「草拟点评的主要内容（350 字左右）」：看到“主要内容”即省格免头尾，直接按“一、成果亮点 二、活动特色 三、问题及建议”分条作答。",
    lessonHref: "/shenlun/learn/sl-14-gongwen-matrix",
  },
  "jiangsu-a-2021/q3": {
    genre: "活动落实思路（非完整公文 · 免头尾）",
    requiredElements: [],
    explanation:
      "题干落脚在「谈谈你开展这项活动的思路」而非拟写完整红头文件：不写标题、称谓与落款，直接紧扣“保持特色、创新形式、扩大影响、做出品牌”四条分点落实。",
    lessonHref: "/shenlun/learn/sl-13-gongwen-structure",
  },
};

function buildVariedContextSelection(
  candidates: ReadonlyArray<{
    candidateId: string;
    materialId: string;
    paragraphId: string;
    quote: string;
    role: string;
    pointId: string | null;
    trap: string | null;
    note: string;
  }>,
  paragraphLookup: ReadonlyMap<
    string,
    { materialLabel: string; text: string }
  >,
  seed: number,
): PointHuntCandidate[] {
  const allPoints = candidates.filter(
    (c) => c.pointId !== null && c.trap === null,
  );
  const allTraps = candidates.filter(
    (c) => c.trap !== null || c.pointId === null,
  );
  // 打破“恒 3 对 2 错”的猜题模式：按题目哈希动态决定采分点（2–4）与干扰项（1–3）数量
  const targetPointCount = Math.min(allPoints.length, 2 + (seed % 3)); // 2, 3, or 4
  const targetTrapCount = Math.min(allTraps.length, 1 + ((seed + 1) % 3)); // 1, 2, or 3

  const pickedPoints = allPoints.slice(0, Math.max(1, targetPointCount));
  const pickedTraps = allTraps.slice(0, Math.max(1, targetTrapCount));

  const merged: PointHuntCandidate[] = [...pickedPoints, ...pickedTraps].map(
    (c) => {
      const para = paragraphLookup.get(`${c.materialId}::${c.paragraphId}`);
      return {
        id: c.candidateId,
        quote: c.quote,
        materialLabel: para?.materialLabel ?? `材料 ${c.materialId.toUpperCase()}`,
        paragraphText: para?.text ?? c.quote,
        isPoint: c.pointId !== null && c.trap === null,
        roleLabel: ROLE_ZH[c.role] ?? c.role,
        note: c.note,
      };
    },
  );

  return merged.sort((a, b) => {
    const ha =
      (a.id.charCodeAt(a.id.length - 1) * 7 + a.quote.length + seed) % 19;
    const hb =
      (b.id.charCodeAt(b.id.length - 1) * 7 + b.quote.length + seed) % 19;
    return ha - hb || a.id.localeCompare(b.id);
  });
}

function resolveWordBand(
  wordLimit: { min: number | null; max: number | null; label: string } | null,
): AuditWordBand {
  const resolved = resolveShenlunWordLimit(wordLimit);
  const target = resolved.target ?? resolved.max ?? 300;
  if (target <= 210) return "≤200字·极致压缩";
  if (target >= 400) return "≥400字·分层/成篇";
  return "250–350字·常规分条";
}

function resolveSpecialMode(params: {
  questionType: string;
  prompt: string;
  requirements: readonly string[];
}): AuditSpecialMode {
  const combined = `${params.prompt} ${params.requirements.join(" ")}`;
  if (/用一段话|一段话/u.test(combined)) {
    return "一段话高密（不分条）";
  }
  if (/主要内容|谈谈.*思路|要点/u.test(combined) && params.questionType === "公文写作") {
    return "局部内容（免头尾）";
  }
  if (
    /存在问题|存在的问题|主要问题|先指出.*问题|概括问题/u.test(combined) &&
    /对策|建议|措施/u.test(combined)
  ) {
    return "先写问题再写对策";
  }
  return "常规分条/标准成篇";
}

export default async function ShenlunDrillsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [sp, { manifest }] = await Promise.all([
    searchParams,
    loadShenlunManifest(),
  ]);

  const overview = withLearningReader(
    (db) => getShenlunOverviewSnapshot(db),
    emptyShenlunOverviewSnapshot(),
  );
  const rawDone = overview.prefs.drills_done;
  const doneIds = Array.isArray(rawDone)
    ? rawDone.filter((x): x is string => typeof x === "string")
    : [];
  const initialProvince: ShenlunTrackFilter = isShenlunTrackFilter(
    overview.prefs.province,
  )
    ? overview.prefs.province
    : "all";
  const rawOutlines = overview.prefs.drills_essay_outlines;
  const initialOutlineDrafts: Record<string, SavedEssayOutlineDraft> =
    rawOutlines && typeof rawOutlines === "object" && !Array.isArray(rawOutlines)
      ? (rawOutlines as Record<string, SavedEssayOutlineDraft>)
      : {};

  // 缓存整卷段落索引，供「语境找点剔噪」直接嵌入完整自然段
  const paperParagraphCache = new Map<
    string,
    Map<string, { materialLabel: string; text: string }>
  >();
  const getParagraphLookup = (paperId: string) => {
    const cached = paperParagraphCache.get(paperId);
    if (cached) return cached;
    const map = new Map<string, { materialLabel: string; text: string }>();
    const paper = readShenlunBankPaper(paperId).data;
    if (paper) {
      for (const mat of paper.materials) {
        const label = mat.label || `材料 ${mat.ordinal}`;
        for (const para of mat.paragraphs) {
          map.set(`${mat.materialId}::${para.paragraphId}`, {
            materialLabel: label,
            text: para.text,
          });
        }
      }
    }
    paperParagraphCache.set(paperId, map);
    return map;
  };

  // 1. 构建全量去重「30 秒审题秒判快训」（排除回忆重构卷与广东共享同题，覆盖三省全部 4 类小题）
  const auditQuestions: AuditDrillQuestion[] = [];
  const mmRes = readShenlunMethodModelManifest();
  const modelObjectMap = new Map<string, string>();
  if (mmRes.data) {
    for (const entry of mmRes.data.models) {
      const m = readShenlunMethodModel(entry.paperId, entry.questionId).data
        ?.model;
      if (m) {
        modelObjectMap.set(entry.questionKey, m.audit.expected.object);
      }
    }
  }

  if (manifest) {
    const smallCandidates = manifest.questions
      .filter(
        (q) =>
          q.questionType !== "综合写作" && q.paperId !== "jiangsu-a-2026",
      )
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal);

    const seenPromptSigs = new Set<string>();
    for (const q of smallCandidates) {
      const qid = q.questionKey.split("/")[1] ?? "q1";
      const full = readShenlunBankQuestion(q.paperId, qid).data?.question;
      if (!full) continue;
      // 去除广东同一年份省市/县镇共享 Q1 的重复题干（仅材料编号不同）
      const sig = full.prompt
        .replace(/材料\s*[0-9一二三四五六七八九十]+/gu, "材料X")
        .replace(/\s+/gu, "")
        .slice(0, 60);
      if (seenPromptSigs.has(sig)) continue;
      seenPromptSigs.add(sig);

      auditQuestions.push({
        questionKey: q.questionKey,
        paperId: q.paperId,
        year: q.year,
        province: q.province,
        title: q.title,
        questionType: q.questionType,
        isShortReview: isShenlunShortReviewTitle(q.title),
        prompt: full.prompt,
        requirements: full.requirements,
        wordLimit: full.wordLimit,
        expectedObject: modelObjectMap.get(q.questionKey) ?? q.title,
        expectedWordBand: resolveWordBand(full.wordLimit),
        expectedSpecialMode: resolveSpecialMode({
          questionType: q.questionType,
          prompt: full.prompt,
          requirements: full.requirements,
        }),
      });
    }
  }

  // 2. 覆盖全部 44 道句级透视模型，带入完整自然段上下文构建「语境找点剔噪」
  const pointHuntItems: PointHuntDrillQuestion[] = [];
  if (manifest && mmRes.data) {
    const qMap = new Map(manifest.questions.map((q) => [q.questionKey, q]));
    const sortedModels = [...mmRes.data.models].sort((a, b) => {
      const qa = qMap.get(a.questionKey);
      const qb = qMap.get(b.questionKey);
      // 完整真卷排在回忆重构卷之前
      const recA = a.paperId === "jiangsu-a-2026" ? 1 : 0;
      const recB = b.paperId === "jiangsu-a-2026" ? 1 : 0;
      return (
        recA - recB ||
        (qb?.year ?? 0) - (qa?.year ?? 0) ||
        a.questionKey.localeCompare(b.questionKey)
      );
    });
    for (let i = 0; i < sortedModels.length; i += 1) {
      const entry = sortedModels[i]!;
      const qMeta = qMap.get(entry.questionKey);
      if (!qMeta) continue;
      const model = readShenlunMethodModel(entry.paperId, entry.questionId).data
        ?.model;
      if (!model) continue;
      const paraLookup = getParagraphLookup(entry.paperId);
      const picked = buildVariedContextSelection(
        model.candidates,
        paraLookup,
        i + 5,
      );
      const hasPoints = picked.some((c) => c.isPoint);
      const hasTraps = picked.some((c) => !c.isPoint);
      if (!hasPoints || !hasTraps) continue;
      const [minPts, maxPts] = model.audit.expected.pointCountRange;
      const ptsHint = minPts === maxPts ? `${minPts}` : `${minPts}–${maxPts}`;
      pointHuntItems.push({
        questionKey: qMeta.questionKey,
        paperId: qMeta.paperId,
        year: qMeta.year,
        province: qMeta.province,
        title: qMeta.title,
        questionType: qMeta.questionType,
        promptSummary: `作答对象：${model.audit.expected.object}（预判 ${ptsHint} 个采分点）`,
        isRecollection: qMeta.paperId === "jiangsu-a-2026",
        candidates: picked,
      });
    }
  }

  // 3. 从真题库动态派生全部 18 道官方「公文格式排雷」真题
  const gongwenFormatItems: GongwenFormatDrillItem[] = [];
  if (manifest) {
    const gwQuestions = manifest.questions
      .filter((q) => q.questionKey in OFFICIAL_GONGWEN_FORMAT_RULES)
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal);
    for (const q of gwQuestions) {
      const rule = OFFICIAL_GONGWEN_FORMAT_RULES[q.questionKey];
      if (!rule) continue;
      const qid = q.questionKey.split("/")[1] ?? "q3";
      const full = readShenlunBankQuestion(q.paperId, qid).data?.question;
      if (!full) continue;
      gongwenFormatItems.push({
        id: `gwf:${q.questionKey}`,
        questionKey: q.questionKey,
        paperId: q.paperId,
        year: q.year,
        province: q.province,
        source: `${q.year} ${shenlunPaperProvinceDisplay(q.province, q.paperId)} ${qid.toUpperCase()}`,
        title: q.title,
        wordLimitLabel: full.wordLimit?.label ?? "见题干",
        prompt: full.prompt,
        requirements: full.requirements,
        genre: rule.genre,
        requiredElements: rule.requiredElements,
        explanation: rule.explanation,
        lessonHref: rule.lessonHref,
      });
    }
  }

  const validTabs: readonly DrillTab[] = [
    "audit-speed",
    "point-hunt",
    "compress",
    "gongwen-format",
    "essay-outline",
    "bad-essay",
  ];
  const initialTab: DrillTab =
    typeof sp.tab === "string" &&
    (validTabs as readonly string[]).includes(sp.tab)
      ? (sp.tab as DrillTab)
      : "audit-speed";

  return (
    <ShenlunDrillsView
      auditQuestions={auditQuestions}
      pointHuntItems={pointHuntItems}
      gongwenFormatItems={gongwenFormatItems}
      initialDoneIds={doneIds}
      initialTab={initialTab}
      initialProvince={initialProvince}
      initialMicroDrillsSummary={overview.microDrillsSummary}
      initialOutlineDrafts={initialOutlineDrafts}
    />
  );
}
