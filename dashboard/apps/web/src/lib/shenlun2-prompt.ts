import type { ShenlunMaterial } from "@kg/tutorial";
import {
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  type ShenlunUnifiedQuestionProjection,
} from "./shenlun2-types.ts";

export type ShenlunAiPromptStyle = "standard" | "upgrade";

const MAX_MATERIAL_CHARS = 12_000;
const MAX_REFERENCE_TOTAL_CHARS = 6_500;

function selectPromptMaterials(
  question: ShenlunUnifiedQuestionProjection,
  explicit?: readonly ShenlunMaterial[],
): readonly ShenlunMaterial[] {
  if (explicit && explicit.length > 0) return explicit;
  const scopedIds =
    !question.isEssay &&
    question.methodModel &&
    question.methodModel.model.audit.expected.scopeMaterialIds.length > 0
      ? question.methodModel.model.audit.expected.scopeMaterialIds
      : question.questionMaterialIds;
  if (question.isEssay || scopedIds.length === 0) {
    return question.paperMaterials;
  }
  const idSet = new Set(scopedIds);
  const filtered = question.paperMaterials.filter((m) =>
    idSet.has(m.materialId),
  );
  return filtered.length > 0 ? filtered : question.paperMaterials;
}

/**
 * 外部 AI 精批 Prompt 构建器（纯本地拼装，零模型调用）
 *
 * 将真实考情、题干、给定资料原文、作答要求、考生作答、参考答案与采分点结构化打包，
 * 供一键复制到外部 AI（Gemini / Claude / ChatGPT 等）做深度批改与升格。
 */
export function buildShenlunAiGradingPrompt(input: {
  question: ShenlunUnifiedQuestionProjection;
  answerText: string;
  inputMedium: "keyboard" | "paper";
  charCount: number;
  gridCells: number;
  style: ShenlunAiPromptStyle;
  outlineSummary?: string | null;
  materials?: readonly ShenlunMaterial[];
}): string {
  const { question, answerText, inputMedium, charCount, gridCells, style } =
    input;
  const isGuangdong = question.province === "guangdong";
  const isGdShishi = isGuangdong && question.paperId.includes("shishi");
  const isGdXianzhen = isGuangdong && question.paperId.includes("xianzhen");
  const isGdPartialGongwen =
    isGuangdong &&
    question.questionType === "公文写作" &&
    /主要内容|两部分.*内容/u.test(question.prompt);

  const examLabel =
    question.province === "zhejiang-a"
      ? "浙江省考申论 A 卷"
      : isGdXianzhen
        ? "广东省考申论县镇卷"
        : isGuangdong
          ? "广东省考申论省市卷"
          : "江苏省考申论 A 卷";
  const standardNote = isGdShishi
    ? "广东省考省市卷真实阅卷标准（紧扣产业科技创新、科研成果转化与绿色高质量发展主线，重问题与对策一一对应、规范表达、精准压字）"
    : isGdXianzhen
      ? "广东省考县镇卷真实阅卷标准（紧扣“百千万工程”、乡村产业振兴、绿美广东与基层治理实务，重问题与对策落地、局部公文免头尾、实干策论）"
      : isGuangdong
        ? "广东省考真实阅卷标准（重材料要点全覆盖、问题与对策一一对应、规范表达、紧扣广东实践）"
        : question.province === "zhejiang-a"
          ? "浙江省考 A 卷真实阅卷标准（重Q2短评叙议结合与600字密度、Q3 50分大作文立意高度与材料转化，反空洞套话）"
          : "江苏省考 A 卷真实阅卷标准（重Q1-Q3 20分小题“一段话/规范公文”精准压字、Q4 40分大作文扣材说理，反空洞套话）";
  const tierScopeLabel = isGuangdong
    ? "广东省考"
    : question.province === "zhejiang-a"
      ? "浙江省考"
      : "江苏省考";
  const subType = question.isShortReview
    ? "公文写作（新闻短评 / 微评论）"
    : question.isEssay
      ? "大作文（申发论述）"
      : question.questionType;

  const lines: string[] = [];
  lines.push(
    `请你担任「${examLabel}」资深申论阅卷组长，按${standardNote}，对我的以下作答进行${
      style === "upgrade" ? "深度提档精批与高分升格改写" : "逐项客观精批"
    }。`,
  );
  lines.push("");
  lines.push("## 一、题目信息");
  lines.push(`- 试卷：${question.paperTitle}（${question.year}）`);
  lines.push(
    `- 题型：${subType}｜分值：${question.maxScore ?? "未知"} 分｜字数要求：${question.wordLimit?.label ?? "见题干"}`,
  );
  lines.push(`- 题干：${question.prompt}`);
  if (question.requirements.length > 0) {
    lines.push(`- 作答要求：${question.requirements.join("；")}`);
  }

  const promptMaterials = selectPromptMaterials(question, input.materials);
  if (promptMaterials.length > 0) {
    lines.push("");
    lines.push(
      "### 给定资料原文（请对照材料核验是否脱离材料或遗漏隐含要点）",
    );
    let totalChars = 0;
    let truncated = false;
    for (const mat of promptMaterials) {
      if (truncated) break;
      const heading = `${mat.label}${mat.title ? ` · ${mat.title}` : ""}`;
      lines.push("");
      lines.push(`#### ${heading}`);
      for (const para of mat.paragraphs) {
        if (totalChars + para.text.length > MAX_MATERIAL_CHARS) {
          truncated = true;
          break;
        }
        lines.push(para.text);
        totalChars += para.text.length;
      }
    }
    if (truncated) {
      lines.push("……（给定资料较长，后续段落已安全截断）");
    }
  }

  lines.push("");
  lines.push("## 二、我的作答");
  if (inputMedium === "paper" && answerText.trim().length === 0) {
    lines.push(
      `（本题为纸笔手写作答，约 ${charCount} 字；请在下方粘贴我的手写照片或 OCR 文本后再批改）`,
    );
    if (input.outlineSummary) {
      lines.push("");
      lines.push("### 我的立意与提纲");
      lines.push(input.outlineSummary);
    }
  } else {
    lines.push(
      `（实际字数：${charCount} 字${gridCells > 0 ? ` / 约占 ${gridCells} 格` : ""}）`,
    );
    if (input.outlineSummary) {
      lines.push("");
      lines.push("### 我的立意与提纲");
      lines.push(input.outlineSummary);
    }
    lines.push("");
    lines.push(answerText.trim());
  }

  lines.push("");
  lines.push("## 三、参考采分点与范文依据（仅供比对，不必拘泥字面重合）");
  if (question.points.length > 0) {
    for (const [idx, point] of question.points.entries()) {
      const evidenceQuotes = point.materialEvidence
        .slice(0, 2)
        .map((e) => `「${e.quote}」`)
        .join(" / ");
      lines.push(
        `${idx + 1}. [${point.pointId}] ${point.label}${evidenceQuotes ? ` —— 材料依据：${evidenceQuotes}` : ""}`,
      );
    }
  }
  if (question.isEssay && question.essayCriteria.length > 0) {
    lines.push("");
    lines.push("### 大作文 5 维评分维度（供逐项诊断）");
    for (const [idx, c] of question.essayCriteria.entries()) {
      lines.push(
        `${idx + 1}. [${c.criterionId}] ${c.label}：${c.description}`,
      );
    }
  }
  if (question.essayDrill) {
    lines.push(`- 主题类型：${question.essayDrill.themeType}`);
    lines.push(`- 参考立意：${question.essayDrill.referenceThesis}`);
    lines.push(
      `- 参考分论点：${question.essayDrill.referencePoints.map((p) => p.text).join(" ｜ ")}`,
    );
  }
  if (question.references.length > 0) {
    let usedRefChars = 0;
    for (const [idx, ref] of question.references.entries()) {
      const body = ref.answerText.trim();
      if (!body) continue;
      if (usedRefChars > 0 && usedRefChars + body.length > MAX_REFERENCE_TOTAL_CHARS) {
        break;
      }
      lines.push("");
      lines.push(`### 参考答案 ${idx + 1}（${ref.organization}）`);
      lines.push(body);
      usedRefChars += body.length;
    }
  }

  lines.push("");
  lines.push("## 四、请按以下结构输出批改结果（融合白鹭小题 + 袁东大作文双师阅卷口径）");
  if (question.isEssay) {
    lines.push(
      `1. **立意与档位预判（袁东四档跑题红线）**：明确判断标题与开头尾句总论点是否紧扣题干原词、是否符合「标题=总论点=对策+影响」公式，给出${tierScopeLabel}预估档位（一/二/三/四类文）及核心依据。`,
    );
    lines.push(
      "2. **总分论点逻辑诊断与 200×5/200×6 结构配重**：检查分论点是否清晰同层（议论文「总+对策+影响」/策论文/政论文统一）、开头是否控制在 6–8 行、段尾是否变式回扣分论点。",
    );
    lines.push(
      "3. **论证深度与白鹭病文体检**：核查说理议论是否占 5–8 成（严查通篇纯对策罗列或名词堆砌），评估「要素论证 + 事例改写与类比推理 + 哲学原理/管理效应理证」是否扎实。",
    );
    if (isGdShishi) {
      lines.push(
        "4. **广东省市卷专项校验**：核查字数是否写足 1000 字左右，是否兼顾政论高度与策论落地，是否紧扣产业科技创新/成果转化/绿色高质量发展材料实证。",
      );
    } else if (isGdXianzhen) {
      lines.push(
        "4. **广东县镇卷专项校验**：核查字数是否紧贴 800–1000 字要求，是否突出“百千万工程”/乡村产业振兴/绿美广东与民生福祉，警惕用宏观空话代替基层实干论证。",
      );
    } else if (question.province === "zhejiang-a") {
      lines.push(
        "4. **浙江 A 50 分大作文专项校验**：核查是否写足 1000–1200 字区间，思辨厚度与材料深层结合是否撑得起 50 分半壁江山。",
      );
    } else {
      lines.push(
        "4. **江苏 A 40 分大作文专项校验**：核查是否贴合 1000 字左右要求，以及是否在有限篇幅内做到扣题精准、不空喊口号。",
      );
    }
    const lastIdx = 5;
    lines.push(
      style === "upgrade"
        ? `${lastIdx}. **升格示范**：保留我的核心立意，按袁东「标题+四步开头+三法论证」并融入一条白鹭哲学原理或管理效应，重点重写「标题 + 开头段 + 最弱的一个分论点主体段」，展示如何升格至${tierScopeLabel}一类文。`
        : `${lastIdx}. **最优先的 3 条修改清单**：按提分性价比排序，给出可直接动笔修改的具体指令。`,
    );
  } else if (question.isShortReview) {
    lines.push(
      "1. **短评文体与破题诊断**：是否做到开篇亮明观点、去死板编号、夹叙夹议、有新闻评论的锐度与温度，还是写成了普通归纳概括。",
    );
    lines.push(
      "2. **采分点逐条核验**：用 ✅覆盖 / ⚠️不精准 / ❌遗漏 逐条对照，并指出我漏掉的要点应如何融入评论段落。",
    );
    lines.push(
      "3. **删冗压字与金句打磨**：标出可以压缩的废话，给出精准控制在字数红线内的改写建议。",
    );
    if (style === "upgrade") {
      lines.push(
        "4. **高分改写示范**：在保留我主线的基础上，输出一版严格符合字数限制、符合浙江短评高分风格的标准改写稿。",
      );
    }
  } else {
    lines.push(
      "1. **白鹭审题与采分点逐条核验**：用 ✅覆盖 / ⚠️表述不准 / ❌遗漏 逐条核对，明确指出是否漏掉信号词/首尾句原词、或把「做法/背景」错写成「成效」。",
    );
    if (isGdPartialGongwen) {
      lines.push(
        "2. **局部公文格式与双板块诊断**：本题为广东「主要内容类」局部公文（免称谓、落款与日期），如我误加头尾浪费格子须直接扣点警示；重点核查「问题定性＋对策建议」两板块是否均衡（问题简、对策详）、条理清晰。",
      );
    } else if (isGuangdong && question.questionType === "提出对策") {
      lines.push(
        "2. **白鹭对策四口诀与问题与对策一一对应诊断**：核查问题与对策篇幅比是否接近 1:2~1:3（问题简写避原因危害）、是否照抄材料已有对策并“围点打援”补足细节，严查「问题与对策两张皮」或漏核销问题。",
      );
    } else if (question.questionType === "综合分析") {
      lines.push(
        "2. **白鹭 3W「中好坏策」顺序诊断**：检查是否先就近解释本质（中），再按「好→坏→策」依序展开，是否犯了在 How 环节乱编半页对策或 200 字内强行分段的错误。",
      );
    } else {
      lines.push(
        "2. **白鹭就近合并、前置提炼与格式诊断**：评价是否做到就近合并、前置提炼词是否源于首尾/原词（非生造词），以及公文分段五把钥匙或一段话格式是否到位。",
      );
    }
    if (isGuangdong && question.questionType === "归纳概括") {
      lines.push(
        "3. **200 字极限删冗压字**：严格按广东 Q1 ≤200 字红线，指出哪些空帽总起句或案例过程描写占格子不给分，并示范如何转化为精炼规范词。",
      );
    } else {
      lines.push(
        "3. **逐句删冗压字**：指出哪些表述占格子不给分，如何把大白话替换为申论规范词。",
      );
    }
    lines.push(
      style === "upgrade"
        ? "4. **高分定稿示范**：在保留我原有思路的基础上，输出一版严格不超过字数上限、带前置提炼词且要点全覆盖的高分定稿（附最终字数）。"
        : "4. **二稿修改清单**：给出 3 条最关键的改稿动作。",
    );
  }

  // 五、结构化回填区块（供本地申论工坊自动解析入库）
  const allowedStatuses = question.isEssay
    ? `"strong" | "adequate" | "needs-work"`
    : `"covered" | "partial" | "missed"`;
  const allowedItemIds = question.isEssay
    ? question.essayCriteria.map((c) => `${c.criterionId}(${c.label})`)
    : question.points.map((p) => `${p.pointId}(${p.label})`);
  const causeGuide = SHENLUN_UNIFIED_ERROR_CAUSES.map(
    (c) => `${c}:${SHENLUN_ERROR_CAUSE_META[c].shortLabel}`,
  ).join("、");

  lines.push("");
  lines.push("## 五、请在正文批改末尾附带如下结构化 JSON 代码块（便于本机一键入库）");
  lines.push(
    `说明：先完成上面清晰易读的中文批改，最后单列一个 \`\`\`shenlun-grading-json 代码块；请严格依据答卷内容与采分点独立打分定档，不要参考下方占位结构；status 仅限 ${allowedStatuses}；errorCauses 仅限 [${causeGuide}]。`,
  );
  if (allowedItemIds.length > 0) {
    lines.push(`待评项 ID 列表：${allowedItemIds.join("；")}`);
  }
  lines.push("```shenlun-grading-json");
  lines.push(
    JSON.stringify(
      {
        estimatedScore: null,
        maxScore: question.maxScore ?? (question.isEssay ? 40 : 20),
        tier: question.isEssay ? "<按实际质量填写一类/二类上/二类下/三类/四类>" : "<按实际得分填写优秀/良好/合格/待提升>",
        summary: "<一句话概括核心得分点与最大短板>",
        topActions: ["<优先修改动作1>", "<优先修改动作2>", "<优先修改动作3>"],
        items: (question.isEssay
          ? question.essayCriteria.slice(0, 1).map((c) => ({
              itemId: c.criterionId,
              status: "<strong|adequate|needs-work>",
              errorCauses: [],
              note: "<简要点评>",
            }))
          : question.points.slice(0, 1).map((p) => ({
              itemId: p.pointId,
              status: "<covered|partial|missed>",
              errorCauses: [],
              note: "<简要点评>",
            }))),
      },
      null,
      2,
    ),
  );
  lines.push("```");

  return lines.join("\n");
}
