import type { ShenlunMaterial } from "@kg/tutorial";
import {
  SHENLUN_ERROR_CAUSE_META,
  getShenlunErrorCausesForScope,
  type ShenlunUnifiedQuestionProjection,
} from "./shenlun2-types.ts";

export type ShenlunAiPromptStyle = "standard" | "upgrade" | "revision-audit";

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
  previousAnswerText?: string | null;
  previousCharCount?: number | null;
  previousGridCells?: number | null;
  missedPointTargets?: readonly string[] | null;
}): string {
  const { question, answerText, inputMedium, charCount, gridCells, style } =
    input;
  const isRevisionAudit = style === "revision-audit";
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
      isRevisionAudit
        ? "一稿 vs 二稿对比精批与改稿进化评估"
        : style === "upgrade"
          ? "深度提档精批与高分升格改写"
          : "逐项客观精批"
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
  if (isRevisionAudit && input.previousAnswerText !== undefined && input.previousAnswerText !== null) {
    const prevText = input.previousAnswerText.trim();
    const prevChars =
      typeof input.previousCharCount === "number"
        ? input.previousCharCount
        : prevText.replace(/\s+/gu, "").length;
    const prevCells =
      typeof input.previousGridCells === "number" && input.previousGridCells > 0
        ? input.previousGridCells
        : prevChars;
    const charDelta = charCount - prevChars;
    const cellDelta = gridCells - prevCells;
    const deltaText = `${charDelta >= 0 ? `+${charDelta}` : charDelta} 字${
      gridCells > 0 || prevCells > 0
        ? ` / ${cellDelta >= 0 ? `+${cellDelta}` : cellDelta} 格`
        : ""
    }`;

    lines.push("## 二、一稿 vs 二稿对照与精修目标");
    if (input.missedPointTargets && input.missedPointTargets.length > 0) {
      lines.push("### 本次改稿重点漏点目标（请逐项核查二稿是否实质补齐）");
      input.missedPointTargets.forEach((t, idx) => {
        lines.push(`${idx + 1}. ${t}`);
      });
      lines.push("");
    }
    lines.push(
      `### 一稿原文（${prevChars} 字${prevCells > 0 ? ` / 约占 ${prevCells} 格` : ""}）`,
    );
    lines.push(prevText || "（一稿为纸笔手写作答，未录入电子稿）");
    lines.push("");
    lines.push(
      `### 二稿新稿（${charCount} 字${gridCells > 0 ? ` / 约占 ${gridCells} 格` : ""}，较一稿变化：${deltaText}）`,
    );
    if (input.outlineSummary) {
      lines.push("#### 立意与提纲");
      lines.push(input.outlineSummary);
    }
    lines.push(
      inputMedium === "paper" && answerText.trim().length === 0
        ? `（二稿为纸笔手写作答，约 ${charCount} 字；请在下方粘贴照片或 OCR 文本后再比对）`
        : answerText.trim(),
    );
  } else {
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
  }

  lines.push("");
  lines.push("## 三、参考采分点与范文依据（仅供比对，不必拘泥字面重合）");
  if (!question.isEssay && question.points.length > 0) {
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
  if (question.isEssay) {
    if (question.points.length > 0) {
      lines.push("### 参考立意与常见论证角度（仅作内容比对，不必与参考立意完全相同，请勿当作 JSON itemId）");
      for (const [idx, point] of question.points.entries()) {
        const evidenceQuotes = point.materialEvidence
          .slice(0, 2)
          .map((e) => `「${e.quote}」`)
          .join(" / ");
        lines.push(
          `${idx + 1}. ${point.label}${evidenceQuotes ? `（材料线索：${evidenceQuotes}）` : ""}`,
        );
      }
    }
    if (question.essayCriteria.length > 0) {
      lines.push("");
      lines.push("### 大作文 5 维评分维度（供逐项诊断与 JSON 回填）");
      for (const [idx, c] of question.essayCriteria.entries()) {
        lines.push(
          `${idx + 1}. [${c.criterionId}] ${c.label}：${c.description}`,
        );
      }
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
  lines.push("## 四、请按真实省考阅卷官口径输出批改结果");
  if (isRevisionAudit) {
    lines.push(
      "1. **漏点实质补齐核验（严防表面换词未改实质）**：逐条对照上方一稿漏点目标与参考采分点，明确标注 ✅二稿已实质补齐 / ⚠️仅换措辞或沾边 / ❌仍遗漏，并指出具体新增得分句。",
    );
    lines.push(
      "2. **压字刀法与防误删校验**：评估二稿删掉的内容是不是水词与过程铺垫，是否误删了一稿原本已经命中的得分实词，检查物理占格是否稳妥压回字数红线内。",
    );
    lines.push(
      "3. **表达规范度与档位进化评估**：对比一稿与二稿的语言密度、前置提炼词/结构逻辑与阅卷估分变化（如预估提升几分或能否升档），诚实给出退步或副作用警示。",
    );
    lines.push(
      "4. **终稿微调 3 条指令**：按提分 ROI 排序，给出定稿前最值得动刀的 3 处精准修改建议。",
    );
  } else if (question.isEssay) {
    const is50Pt = (question.maxScore ?? 40) >= 50;
    const scoreBandText = is50Pt
      ? `${tierScopeLabel} 50 分档位（一类 41–50 / 二类 31–40 / 三类 20–30 / 四类 0–19）`
      : `${tierScopeLabel} 40 分档位（一类 33–40 / 二类 25–32 / 三类 16–24 / 四类 0–15）`;
    lines.push(
      `> 阅卷硬扣分红线：无标题扣 2 分；字数不足每少 50 字扣 1 分，明显低于下限（如 1000 字题少于 800 字）直接降入四类；大段照抄给定资料降三/四类；双主题立意漏掉一端最高三类；编造违背给定资料的事实或生硬套用陈词滥调（「以…为笔绘就画卷」「雄关漫道」等）酌情降档。`,
    );
    lines.push(
      `1. **立意与档位预判**：按${scoreBandText}独立定档估分。重点判断总论点是否紧扣题干核心关系（双主题须兼顾两端）、立意是否清晰深刻且契合材料主旨；允许自然多样的好标题与结构，不机械强求固定标题句式。`,
    );
    lines.push(
      "2. **总分论点逻辑诊断与篇章配重**：检查分论点是否真正支撑总论点、彼此维度是否独立不交叉、层级是否清晰（并列/递进皆可，切忌同义反复或与总论点断层），核查开头能否 3–4 句干净亮明观点、结尾能否收束回扣主旨。",
    );
    lines.push(
      "3. **论证深度、材料转化与文风体检**：核查论据与说理是否结合紧密（严查「以例代议」、流水账复述给定资料、口号排比堆砌，以及在议论文中通篇纯对策罗列）；评价是否把材料个案抽象为公共治理机理、是否拓展了可核实的现实案例或政策逻辑。",
    );
    if (isGdShishi) {
      lines.push(
        "4. **广东省市卷专项校验**：核查字数是否写足 1000 字左右，是否兼顾政论高度与务实落点，是否紧扣产业科技创新、成果转化与绿色高质量发展等材料主线。",
      );
    } else if (isGdXianzhen) {
      lines.push(
        "4. **广东县镇卷专项校验**：核查字数是否紧贴 800–1000 字要求，是否突出“百千万工程”、乡村产业振兴、绿美广东与基层民生实干，警惕用宏观空话替代基层落点。",
      );
    } else if (question.province === "zhejiang-a") {
      lines.push(
        "4. **浙江 A 50 分大作文专项校验**：核查是否写足 1000–1200 字区间，思辨厚度、辩证视角与材料深层转化是否撑得起 50 分半壁江山。",
      );
    } else {
      lines.push(
        "4. **江苏 A 40 分大作文专项校验**：核查是否贴合 1000 字左右要求，以及是否在紧凑篇幅内做到紧扣题干核心词、言之有物、不空喊口号。",
      );
    }
    const lastIdx = 5;
    lines.push(
      style === "upgrade"
        ? `${lastIdx}. **高分升格示范**：保留我的核心立意，重点重写「标题 + 开头段 + 最薄弱的一个分论点主体段」（语言克制平实、有理有据，严禁套用空洞排比或八股陈词），展示如何升格至${tierScopeLabel}一类文。`
        : `${lastIdx}. **最优先的 3 条修改清单**：按提分性价比排序，给出二稿可直接动笔修改的具体指令。`,
    );
  } else if (question.isShortReview) {
    lines.push(
      "1. **短评文体与破题诊断**：是否做到开篇亮明观点、去死板序号、夹叙夹议、有新闻评论的锐度与温度，还是写成了普通归纳概括。",
    );
    lines.push(
      "2. **采分点逐条核验**：用 ✅覆盖 / ⚠️表述不精准 / ❌遗漏 逐条对照（同义规范表达即算命中，不死抠字面），并指出漏掉的要点应如何自然融入评论段落。",
    );
    lines.push(
      "3. **删冗压字与语言打磨**：标出占格不给分的废话与口语表达，给出精准控制在字数红线内的改写建议。",
    );
    if (style === "upgrade") {
      lines.push(
        "4. **高分改写示范**：在保留我主线的基础上，输出一版严格符合字数限制、符合浙江短评高分风格的标准改写稿。",
      );
    }
  } else {
    lines.push(
      "1. **审题与采分点逐条核验（踩点给分，同义即中）**：用 ✅覆盖 / ⚠️表述不准 / ❌遗漏 逐条核对；重点核查是否漏掉隐含采分点、是否混淆「做法/背景」与「成效/原因」。",
    );
    if (isGdPartialGongwen) {
      lines.push(
        "2. **局部公文格式与双板块诊断**：本题为广东「主要内容类」局部公文（免称谓、落款与日期），如误加头尾浪费格子须扣点警示；重点核查「问题定性＋对策建议」两板块是否均衡（问题简、对策详）、条理清晰。",
      );
    } else if (question.questionType === "公文写作") {
      lines.push(
        "2. **公文格式（2–4 分）与受众语境逻辑（2–4 分）诊断**：核查标题/称谓/落款/日期是否符合该文种与题干限定（不缺项、不画蛇添足），检查行文口吻是否贴合发稿身份与受众对象、结构是否层次分明。",
      );
    } else if (question.questionType === "提出对策") {
      lines.push(
        "2. **对策有效性（针对性/可行性/可操作性）与问题与对策一一对应诊断**：核查是否写清主体/手段/落点、问题与对策是否逐一核销（问题简写、对策详写，比例接近 1:2~1:3），严查空泛口号、越权自创或「问题与对策两张皮」。",
      );
    } else if (question.questionType === "综合分析") {
      lines.push(
        "2. **综合分析逻辑链诊断（解释/表态—多维展开—收束落点）**：检查是否先精准界定本质或亮明态度，再依据材料辩证展开影响/原因/对比，最后自然收束，避免脱离材料过度发散或强行编造半页对策。",
      );
    } else {
      lines.push(
        "2. **分类归并、前置提炼与形式要求诊断**：评价分类维度是否清晰不交叉、前置概括词是否准确源自材料原意（非生造虚词），以及「一段话」或分条格式要求是否严格落实。",
      );
    }
    if (isGuangdong && question.questionType === "归纳概括") {
      lines.push(
        "3. **200 字极限删冗压字**：严格按广东 Q1 ≤200 字红线，指出哪些空帽总起句或案例过程描写占格子不给分，并示范如何转化为精炼规范词。",
      );
    } else {
      lines.push(
        "3. **逐句删冗压字**：指出哪些表述占格子不给分，如何把大白话替换为精炼的申论规范词。",
      );
    }
    lines.push(
      style === "upgrade"
        ? "4. **高分定稿示范**：在保留我原有思路的基础上，输出一版严格不超过字数上限、要点全覆盖的高分定稿（附实测去空白字数）。"
        : "4. **二稿修改清单**：给出 3 条最关键、可直接动笔改稿的动作。",
    );
  }

  // 五、结构化回填区块（供本地申论工坊自动解析入库）
  const allowedStatuses = question.isEssay
    ? `"strong" | "adequate" | "needs-work"`
    : `"covered" | "partial" | "missed"`;
  const targetItems = question.isEssay
    ? question.essayCriteria.map((c) => ({ id: c.criterionId, label: c.label }))
    : question.points.map((p) => ({ id: p.pointId, label: p.label }));
  const allowedItemIds = targetItems.map((it) => `${it.id}(${it.label})`);
  const scopedCauses = getShenlunErrorCausesForScope(question.isEssay);
  const causeGuide = scopedCauses
    .map((c) => `${c}:${SHENLUN_ERROR_CAUSE_META[c].shortLabel}`)
    .join("、");

  lines.push("");
  lines.push("## 五、请在正文批改末尾附带如下结构化 JSON 代码块（便于本机一键入库）");
  lines.push(
    `说明：先完成上面清晰易读的中文批改，最后单列一个 \`\`\`shenlun-grading-json 代码块；**items 数组必须完整包含下方全部 ${targetItems.length} 个待评项 ID（不得遗漏，不得自造 ID）**；请严格依据答卷质量独立打分定档；status 仅限 ${allowedStatuses}；errorCauses 仅限 [${causeGuide}]。`,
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
        tier: question.isEssay
          ? "<按实际质量填写一类/二类上/二类下/三类/四类>"
          : "<按实际得分填写优秀/良好/合格/待提升>",
        summary: "<一句话概括核心得分点与最大短板>",
        topActions: [
          "<优先修改动作1>",
          "<优先修改动作2>",
          "<优先修改动作3>",
        ],
        items: targetItems.map((it) => ({
          itemId: it.id,
          status: question.isEssay
            ? "<strong|adequate|needs-work>"
            : "<covered|partial|missed>",
          errorCauses: [],
          note: "<简要点评>",
        })),
      },
      null,
      2,
    ),
  );
  lines.push("```");

  return lines.join("\n");
}
