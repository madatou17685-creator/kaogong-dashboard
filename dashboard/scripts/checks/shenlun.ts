/**
 * SLN 组：申论内容与学习数据（M18.1）
 *
 * SLN-01～11 只在有真实本机内容时运行；内容缺失时统一 skip（不是 pass）。
 * SLN-12 是纯函数测试，始终运行。
 *
 * 只读：不写库、不发网络、不改内容。
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  SHENLUN_PAGE_IDS,
  SHENLUN_QUESTION_TYPES,
  aggregateTutorialCounts,
  buildShenlunPages,
  computeShenlunContentCounts,
  computeShenlunQuestionHash,
  findShenlunPlaceholders,
  findShenlunQuoteMatches,
  getTutorialDefinition,
  isBlockOfType,
  loadTutorialIndex,
  loadTutorialPage,
  parseShenlunPaper,
  resolveShenlunQuote,
  tutorialContentDir,
} from "@kg/tutorial";
import type { RawPage, ShenlunPaper } from "@kg/tutorial";
import type { CheckGroup, CheckResult } from "./types.ts";
import {
  SHENLUN_ATTEMPT_LIMIT,
  appendShenlunAttempt,
  buildShenlunStats,
  canCompareShenlunAttempts,
  compareShenlunAttempts,
  emptyShenlunProgress,
  latestShenlunAttempt,
  parseShenlunProgress,
  setShenlunPointReview,
  shenlunQuestionKey,
  type ShenlunAttempt,
  type ShenlunPaperMeta,
  type ShenlunPointReview,
} from "../../apps/web/src/lib/shenlun-learning.ts";

const DEFINITION = getTutorialDefinition("shenlun");
const CONTENT_DIR = DEFINITION
  ? tutorialContentDir(DEFINITION)
  : path.join(process.cwd(), "content", "shenlun");
const PAPER_PATH = path.join(CONTENT_DIR, "src", "paper.json");
const SOURCE_PATH = path.join(CONTENT_DIR, "source.json");
const INVENTORY_PATH = path.join(CONTENT_DIR, "question-inventory.json");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson(file: string): unknown | null {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function sha256File(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

interface LoadedPaper {
  paper: ShenlunPaper;
  raw: unknown;
}

function loadPaper(): { loaded: LoadedPaper | null; errors: string[] } {
  if (!existsSync(PAPER_PATH)) {
    return { loaded: null, errors: [] };
  }
  const raw = readJson(PAPER_PATH);
  if (raw === null) {
    return { loaded: null, errors: ["paper.json 不是合法 JSON"] };
  }
  const parsed = parseShenlunPaper(raw);
  if (!parsed.ok || !parsed.paper) {
    return { loaded: null, errors: parsed.errors };
  }
  return { loaded: { paper: parsed.paper, raw }, errors: [] };
}

function skipContent(): CheckResult {
  return {
    ok: true,
    skipped: true,
    detail:
      "skip: 申论内容未导入（运行 npm run tutorial:build:shenlun；缺 paper.json 时构建器会给出中文引导）",
  };
}

function failPaper(errors: string[]): CheckResult {
  return {
    ok: false,
    detail: `paper.json 校验失败：${errors.slice(0, 3).join("；")}${errors.length > 3 ? `（共 ${errors.length} 项）` : ""}`,
    repro: "npm run tutorial:build:shenlun",
  };
}

function withPaper(
  run: (loaded: LoadedPaper) => CheckResult,
): () => Promise<CheckResult> {
  return async (): Promise<CheckResult> => {
    const { loaded, errors } = loadPaper();
    if (errors.length > 0) return failPaper(errors);
    if (!loaded) return skipContent();
    return run(loaded);
  };
}

function readInventory(): Record<string, unknown> | null {
  const raw = readJson(INVENTORY_PATH);
  return isRecord(raw) ? raw : null;
}

function inventoryTotals(
  inventory: Record<string, unknown>,
): Record<string, unknown> | null {
  return isRecord(inventory.totals) ? inventory.totals : null;
}

function questionInventory(
  inventory: Record<string, unknown> | null,
  questionId: string,
): Record<string, unknown> | null {
  if (!inventory || !Array.isArray(inventory.questions)) return null;
  for (const item of inventory.questions) {
    if (isRecord(item) && item.questionId === questionId) return item;
  }
  return null;
}

function collectIds(paper: ShenlunPaper): {
  ids: Map<string, string>;
  duplicates: string[];
} {
  const ids = new Map<string, string>();
  const duplicates: string[] = [];
  const add = (id: string, kind: string): void => {
    if (ids.has(id)) {
      duplicates.push(`${kind} 重复 id：${id}`);
      return;
    }
    ids.set(id, kind);
  };
  for (const material of paper.materials) {
    add(material.materialId, "material");
    for (const paragraph of material.paragraphs) {
      add(paragraph.paragraphId, "paragraph");
    }
  }
  for (const question of paper.questions) {
    add(question.questionId, "question");
    for (const reference of question.references) {
      add(reference.referenceId, "reference");
    }
    for (const point of question.rubric.points) {
      add(point.pointId, "point");
    }
  }
  for (const page of buildShenlunPages(paper)) {
    add(page.id, "page");
    for (const block of page.blocks) add(block.id, "block");
  }
  return { ids, duplicates };
}

function practiceBlocks(pages: RawPage[]) {
  return pages.flatMap((page) =>
    page.blocks.filter((block) =>
      isBlockOfType(block, "shenlun-practice"),
    ),
  );
}

function reviewBlocks(pages: RawPage[]) {
  return pages.flatMap((page) =>
    page.blocks.filter((block) => isBlockOfType(block, "shenlun-review")),
  );
}

// ---------------------------------------------------------------------------
// SLN-01..11
// ---------------------------------------------------------------------------

const sln01 = withPaper(({ paper }) => {
  const problems: string[] = [];
  if (paper.examType !== "江苏省考") problems.push(`examType=${paper.examType}`);
  if (paper.paperCategory !== "A类") problems.push(`paperCategory=${paper.paperCategory}`);
  if (paper.rightsConfirmed !== true) problems.push("rightsConfirmed 不是 true");
  if (paper.sourceName.trim().length === 0) problems.push("sourceName 为空");
  if (paper.rightsNote.trim().length === 0) problems.push("rightsNote 为空");

  const source = readJson(SOURCE_PATH);
  if (!isRecord(source)) {
    problems.push("缺少 source.json");
  } else {
    if (source.paperId !== paper.paperId) {
      problems.push(`source.json paperId=${String(source.paperId)} 与 paper.json 不一致`);
    }
    const files = Array.isArray(source.files) ? source.files : [];
    if (files.length === 0) problems.push("source.json.files 为空");
    for (const [index, file] of files.entries()) {
      if (!isRecord(file)) {
        problems.push(`source.json.files[${index}] 不是对象`);
        continue;
      }
      const relative = typeof file.path === "string" ? file.path : "";
      const expected = typeof file.sha256 === "string" ? file.sha256 : "";
      if (!relative) {
        problems.push(`source.json.files[${index}].path 为空`);
        continue;
      }
      const full = path.join(CONTENT_DIR, relative);
      if (!existsSync(full)) {
        problems.push(`源文件缺失：${relative}`);
        continue;
      }
      const actual = sha256File(full);
      if (actual !== expected) {
        problems.push(`${relative} sha256 不一致：${actual} != ${expected}`);
      }
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `1 卷 / ${paper.year} ${paper.examType} ${paper.paperCategory} / sourceKind=${paper.sourceKind} / 源文件 sha256 一致`
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run tutorial:build:shenlun" }
      : {}),
  };
});

const sln02 = withPaper(({ paper }) => {
  const inventory = readInventory();
  const totals = inventory ? inventoryTotals(inventory) : null;
  if (!inventory || !totals) {
    return { ok: false, detail: "缺少 question-inventory.json 或 totals" };
  }
  const counts = computeShenlunContentCounts(paper);
  const problems: string[] = [];
  const expected: Array<[string, number]> = [
    ["materials", counts.materials],
    ["questions", counts.questions],
    ["references", counts.references],
    ["rubricPoints", counts.rubricPoints],
    ["pages", counts.pages],
    ["paragraphs", counts.paragraphs],
  ];
  for (const [key, value] of expected) {
    if (totals[key] !== value) {
      problems.push(`totals.${key}=${String(totals[key])}，应为 ${value}`);
    }
  }
  if (!Array.isArray(inventory.gaps) || inventory.gaps.length !== 0) {
    problems.push("inventory.gaps 不为 0");
  }
  if (counts.pages !== counts.materials + counts.questions + 2) {
    problems.push(`P=${counts.pages} 不等于 M+Q+2`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `M=${counts.materials} Q=${counts.questions} R=${counts.references} P=${counts.pages}；缺口 0`
        : problems.join("；"),
  };
});

const sln03 = withPaper(({ paper }) => {
  const { duplicates } = collectIds(paper);
  const pages = buildShenlunPages(paper);
  const expectedPageIds = [
    SHENLUN_PAGE_IDS.overview,
    ...paper.materials.map((material) =>
      SHENLUN_PAGE_IDS.material(material.ordinal),
    ),
    ...paper.questions.map((question) =>
      SHENLUN_PAGE_IDS.practice(question.ordinal),
    ),
    SHENLUN_PAGE_IDS.review,
  ];
  const actualPageIds = pages.map((page) => page.id);
  const problems = [...duplicates];
  if (actualPageIds.join(",") !== expectedPageIds.join(",")) {
    problems.push("页面 id 顺序与 M+Q+2 计划不一致");
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${paper.materials.length + paper.questions.length + 2} 页 / ${pages.flatMap((page) => page.blocks).length} 块；material/paragraph/question/reference/point/block/page id 唯一`
        : problems.join("；"),
  };
});

const sln04 = withPaper(({ paper }) => {
  const problems: string[] = [];
  paper.materials.forEach((material, index) => {
    if (material.ordinal !== index + 1) {
      problems.push(`材料序号 ${material.ordinal}，应为 ${index + 1}`);
    }
  });
  paper.questions.forEach((question, index) => {
    if (question.ordinal !== index + 1) {
      problems.push(`${question.questionId} 序号 ${question.ordinal}，应为 ${index + 1}`);
    }
    if (!(SHENLUN_QUESTION_TYPES as readonly string[]).includes(question.questionType)) {
      problems.push(`${question.questionId} 题型非法：${question.questionType}`);
    }
    if (question.title.trim().length === 0) problems.push(`${question.questionId} title 为空`);
    if (question.prompt.trim().length === 0) problems.push(`${question.questionId} prompt 为空`);
    if (question.requirements.length === 0) {
      problems.push(`${question.questionId} requirements 为空`);
    }
    if (question.wordLimit && question.wordLimit.label.trim().length === 0) {
      problems.push(`${question.questionId} wordLimit.label 为空`);
    }
    if (question.maxScore !== null && question.maxScore <= 0) {
      problems.push(`${question.questionId} maxScore 非法`);
    }
  });
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `材料序号 1..${paper.materials.length}；题目序号 1..${paper.questions.length}；${paper.questions.length}/${paper.questions.length} 题字段完整`
        : problems.join("；"),
  };
});

const sln05 = withPaper(({ paper }) => {
  const materialById = new Map(
    paper.materials.map((material) => [material.materialId, material]),
  );
  const problems: string[] = [];
  for (const question of paper.questions) {
    for (const materialId of question.materialIds) {
      if (!materialById.has(materialId)) {
        problems.push(`${question.questionId} materialId 无法解析：${materialId}`);
      }
    }
  }
  for (const material of paper.materials) {
    if (material.paragraphs.length === 0) {
      problems.push(`${material.materialId} 段落为空`);
    }
  }

  const pages = buildShenlunPages(paper);
  const blocks = practiceBlocks(pages);
  const questionById = new Map(
    paper.questions.map((question) => [question.questionId, question]),
  );
  for (const block of blocks) {
    const question = questionById.get(block.questionId);
    if (!question) {
      problems.push(`practice block ${block.id} 的 questionId 不存在`);
      continue;
    }
    const expectedIds = question.materialIds;
    const actualIds = block.materials.map((material) => material.materialId);
    if (expectedIds.join(",") !== actualIds.join(",")) {
      problems.push(`${block.questionId} 材料快照顺序不一致`);
    }
    // 全卷材料页索引必须覆盖 paper.materials，且证据（含关联材料之外的）
    // 都能按 materialId 找到正确材料页。
    const indexById = new Map(
      block.materialIndex.map((ref) => [ref.materialId, ref]),
    );
    if (indexById.size !== paper.materials.length) {
      problems.push(
        `${block.questionId} materialIndex 覆盖 ${indexById.size}/${paper.materials.length}`,
      );
    }
    for (const material of paper.materials) {
      const ref = indexById.get(material.materialId);
      const expectedPage = SHENLUN_PAGE_IDS.material(material.ordinal);
      if (!ref) {
        problems.push(`${block.questionId} materialIndex 缺少 ${material.materialId}`);
      } else if (ref.pageId !== expectedPage) {
        problems.push(
          `${block.questionId}/${material.materialId} materialIndex.pageId=${ref.pageId}，应为 ${expectedPage}`,
        );
      }
    }
    for (const point of question.rubric.points) {
      for (const evidence of point.materialEvidence) {
        if (!indexById.has(evidence.materialId)) {
          problems.push(
            `${block.questionId}/${point.pointId} 证据材料 ${evidence.materialId} 不在 materialIndex`,
          );
        }
      }
    }
    for (const snapshot of block.materials) {
      const source = materialById.get(snapshot.materialId);
      if (!source) {
        problems.push(`${block.questionId} 快照材料不存在：${snapshot.materialId}`);
        continue;
      }
      if (snapshot.pageId !== SHENLUN_PAGE_IDS.material(source.ordinal)) {
        problems.push(`${block.questionId} 快照 pageId 不一致：${snapshot.pageId}`);
      }
      if (snapshot.paragraphs.length !== source.paragraphs.length) {
        problems.push(`${block.questionId}/${snapshot.materialId} 段落数不一致`);
        continue;
      }
      for (const [index, paragraph] of snapshot.paragraphs.entries()) {
        const origin = source.paragraphs[index];
        if (
          !origin ||
          paragraph.paragraphId !== origin.paragraphId ||
          paragraph.text !== origin.text
        ) {
          problems.push(
            `${block.questionId}/${snapshot.materialId} 第 ${index + 1} 段快照与源材料不一致`,
          );
        }
      }
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${paper.questions.length}/${paper.questions.length} 题 materialIds 可解析；${paper.materials.length}/${paper.materials.length} 材料段落非空；${blocks.length}/${paper.questions.length} 题快照与 materialIndex 一致（含跨材料证据）`
        : problems.join("；"),
  };
});

const sln06 = withPaper(({ paper }) => {
  const paragraphById = new Map(
    paper.materials.flatMap((material) =>
      material.paragraphs.map((paragraph) => [paragraph.paragraphId, paragraph] as const),
    ),
  );
  const problems: string[] = [];
  let evidenceCount = 0;
  let repeatedCount = 0;
  for (const question of paper.questions) {
    for (const point of question.rubric.points) {
      for (const evidence of point.materialEvidence) {
        evidenceCount += 1;
        const paragraph = paragraphById.get(evidence.paragraphId);
        if (!paragraph) {
          problems.push(`${point.pointId} 段落不存在：${evidence.paragraphId}`);
          continue;
        }
        const resolution = resolveShenlunQuote(
          paragraph.text,
          evidence.quote,
          evidence.occurrence,
        );
        if (!resolution.ok) {
          problems.push(`${point.pointId}/${evidence.paragraphId}: ${resolution.message}`);
        }
        if (findShenlunQuoteMatches(paragraph.text, evidence.quote).length > 1) {
          repeatedCount += 1;
        }
      }
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${paper.questions.reduce((sum, question) => sum + question.rubric.points.length, 0)} 点 / ${evidenceCount} 条证据全部连续命中；${repeatedCount} 条重复已填 occurrence`
        : problems.join("；"),
  };
});

const sln07 = withPaper(({ paper }) => {
  const problems: string[] = [];
  let reviewed = 0;
  let mappings = 0;
  for (const question of paper.questions) {
    if (question.references.length < 2) {
      problems.push(`${question.questionId} 只有 ${question.references.length} 份答案`);
    }
    const ids = new Set(question.references.map((reference) => reference.referenceId));
    for (const reference of question.references) {
      if (reference.reviewed !== true) {
        problems.push(`${reference.referenceId} reviewed 不是 true`);
      } else {
        reviewed += 1;
      }
      if (reference.organization.trim().length === 0) {
        problems.push(`${reference.referenceId} organization 为空`);
      }
      if (reference.sourceName.trim().length === 0) {
        problems.push(`${reference.referenceId} sourceName 为空`);
      }
      if (reference.answerText.trim().length === 0) {
        problems.push(`${reference.referenceId} answerText 为空`);
      }
    }
    for (const point of question.rubric.points) {
      if (point.referenceIds.length === 0) {
        problems.push(`${point.pointId} 没有答案映射`);
      }
      for (const referenceId of point.referenceIds) {
        mappings += 1;
        if (!ids.has(referenceId)) {
          problems.push(`${point.pointId} referenceId 无效：${referenceId}`);
        }
      }
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${paper.questions.length}/${paper.questions.length} 题 ≥2 份；${reviewed}/${reviewed} reviewed；${mappings} 个答案映射有效`
        : problems.join("；"),
  };
});

const sln08 = withPaper(({ paper }) => {
  const inventory = readInventory();
  const problems: string[] = [];
  const parts: string[] = [];
  let independent = 0;
  for (const question of paper.questions) {
    const groups = [
      ...new Set(
        question.references
          .map((reference) => reference.referenceGroup)
          .filter((group): group is string => typeof group === "string"),
      ),
    ];
    for (const reference of question.references) {
      if (reference.independence === "independent") {
        independent += 1;
        problems.push(`${reference.referenceId} 标 independent，需人工确认后才能声称独立`);
      }
      if (
        reference.independence === "same-source" &&
        reference.referenceGroup === null
      ) {
        problems.push(`${reference.referenceId} same-source 缺 referenceGroup`);
      }
      if (
        reference.independence === "independent" &&
        reference.referenceGroup !== null
      ) {
        problems.push(`${reference.referenceId} independent 不应归组`);
      }
    }
    parts.push(`${question.questionId} ${question.references.length}/${groups.length}`);
    const invQuestion = questionInventory(inventory, question.questionId);
    if (!invQuestion) {
      problems.push(`inventory 缺少 ${question.questionId}`);
      continue;
    }
    if (invQuestion.referenceCount !== question.references.length) {
      problems.push(
        `${question.questionId} inventory.referenceCount=${String(invQuestion.referenceCount)}`,
      );
    }
    const invGroups = Array.isArray(invQuestion.referenceGroups)
      ? invQuestion.referenceGroups
      : [];
    if (invGroups.join(",") !== groups.join(",")) {
      problems.push(`${question.questionId} inventory.referenceGroups 不一致`);
    }
  }
  const totalGroups = computeShenlunContentCounts(paper).referenceGroups;
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${parts.join("、")}；全卷 ${computeShenlunContentCounts(paper).references} 份 / ${totalGroups} 组；${independent} independent`
        : problems.join("；"),
  };
});

const sln09 = withPaper(({ paper }) => {
  const problems: string[] = [];
  let points = 0;
  let criteria = 0;
  let essayQuestions = 0;
  for (const question of paper.questions) {
    for (const point of question.rubric.points) {
      points += 1;
      if (point.materialEvidence.length === 0) {
        problems.push(`${point.pointId} 无材料证据`);
      }
      if (point.referenceIds.length === 0) {
        problems.push(`${point.pointId} 无答案映射`);
      }
    }
    if (question.rubric.reviewMode === "essay") {
      essayQuestions += 1;
      if (question.rubric.essayCriteria.length < 3) {
        problems.push(
          `${question.questionId} 大作文篇章维度少于 3 项，无法覆盖审题/结构/论证`,
        );
      }
      for (const criterion of question.rubric.essayCriteria) {
        criteria += 1;
        if (criterion.prompts.length < 2) {
          problems.push(`${criterion.criterionId} 少于 2 条可观察自检`);
        }
        if (criterion.referenceIds.length === 0) {
          problems.push(`${criterion.criterionId} 无范文映射`);
        }
      }
    }
  }

  const pages = buildShenlunPages(paper);
  const blocks = practiceBlocks(pages);
  const questionById = new Map(
    paper.questions.map((question) => [question.questionId, question]),
  );
  let hashStable = 0;
  let hashChanged = 0;
  for (const block of blocks) {
    const question = questionById.get(block.questionId);
    if (!question) continue;
    const hash = computeShenlunQuestionHash(question);
    if (block.questionHash === hash) hashStable += 1;
    else problems.push(`${block.questionId} questionHash 与 paper.json 不一致`);
    const changed = { ...question, prompt: `${question.prompt}（内容变更测试）` };
    if (computeShenlunQuestionHash(changed) !== hash) hashChanged += 1;
    else problems.push(`${block.questionId} 改题干后 questionHash 未变化`);
  }

  const reviews = reviewBlocks(pages);
  for (const block of reviews) {
    for (const question of block.questions) {
      const source = questionById.get(question.questionId);
      if (!source) continue;
      if (question.rubricVersion !== source.rubric.rubricVersion) {
        problems.push(`${question.questionId} review rubricVersion 不一致`);
      }
      if (question.questionHash !== computeShenlunQuestionHash(source)) {
        problems.push(`${question.questionId} review questionHash 不一致`);
      }
      if (question.reviewMode !== source.rubric.reviewMode) {
        problems.push(`${question.questionId} review reviewMode 不一致`);
      }
      if (question.points.length !== source.rubric.points.length) {
        problems.push(`${question.questionId} review 评分点数量不一致`);
      }
      if (
        question.essayCriteria.length !== source.rubric.essayCriteria.length
      ) {
        problems.push(`${question.questionId} review 篇章维度数量不一致`);
      }
      const sourceCriteriaIds = source.rubric.essayCriteria
        .map((criterion) => criterion.criterionId)
        .join(",");
      const reviewCriteriaIds = question.essayCriteria
        .map((criterion) => criterion.criterionId)
        .join(",");
      if (sourceCriteriaIds !== reviewCriteriaIds) {
        problems.push(`${question.questionId} review 篇章维度顺序不一致`);
      }
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${points}/${points} 内容点有证据+映射；${essayQuestions} 道大作文共 ${criteria} 个篇章维度且均有自检+范文；${hashStable}/${blocks.length} questionHash 一致；改题干后 ${hashChanged}/${blocks.length} 变化`
        : problems.join("；"),
  };
});

const sln10 = withPaper(({ paper }) => {
  const index = loadTutorialIndex(CONTENT_DIR);
  if (!index || !index.manifest) {
    return {
      ok: false,
      detail: "缺少 outline.json / manifest.json；先运行 npm run tutorial:build:shenlun",
      repro: "npm run tutorial:build:shenlun",
    };
  }
  const pages = index.pages
    .map((page) => loadTutorialPage(page.id, CONTENT_DIR))
    .filter((page): page is RawPage => page !== null);
  const counts = aggregateTutorialCounts(pages);
  const manifestCounts = {
    ...index.manifest.counts,
    pdfPages: index.manifest.counts.pdfPages ?? 0,
    shenlunMaterials: index.manifest.counts.shenlunMaterials ?? 0,
    shenlunQuestions: index.manifest.counts.shenlunQuestions ?? 0,
    shenlunReferences: index.manifest.counts.shenlunReferences ?? 0,
    shenlunRubricPoints: index.manifest.counts.shenlunRubricPoints ?? 0,
  };
  const expected = computeShenlunContentCounts(paper);
  const problems: string[] = [];
  if (counts.pages !== expected.pages) problems.push(`pages=${counts.pages}`);
  if (counts.shenlunMaterials !== expected.materials) {
    problems.push(`shenlunMaterials=${counts.shenlunMaterials ?? 0}`);
  }
  if (counts.shenlunQuestions !== expected.questions) {
    problems.push(`shenlunQuestions=${counts.shenlunQuestions ?? 0}`);
  }
  if (counts.shenlunReferences !== expected.references) {
    problems.push(`shenlunReferences=${counts.shenlunReferences ?? 0}`);
  }
  if (counts.shenlunRubricPoints !== expected.rubricPoints) {
    problems.push(`shenlunRubricPoints=${counts.shenlunRubricPoints ?? 0}`);
  }
  if (counts.questions !== 0) problems.push(`旧 questions=${counts.questions}，应为 0`);
  if (counts.unknownBlocks !== 0) problems.push(`unknownBlocks=${counts.unknownBlocks}`);
  if (manifestCounts.questions !== 0) {
    problems.push(`manifest.questions=${manifestCounts.questions}，应为 0`);
  }
  for (const key of Object.keys(counts) as Array<keyof typeof counts>) {
    if (counts[key] !== manifestCounts[key]) {
      problems.push(`${key}: 实际 ${String(counts[key])} / manifest ${String(manifestCounts[key])}`);
    }
  }
  if ((index.manifest.missingAssets ?? []).length !== 0) {
    problems.push(`missingAssets=${index.manifest.missingAssets.length}`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `pages=${counts.pages} blocks=${counts.blocks} 旧questions=0 申论题=${counts.shenlunQuestions} 答案=${counts.shenlunReferences} 点=${counts.shenlunRubricPoints}；unknown=0 missing=0`
        : problems.join("；"),
  };
});

const sln11 = withPaper(({ paper, raw }) => {
  const problems = findShenlunPlaceholders(paper);
  if (JSON.stringify(raw).includes("TEST-")) {
    problems.push("paper.json 含 TEST- 标识");
  }
  const references = paper.questions.flatMap((question) => question.references);
  const emptyAnswers = references.filter(
    (reference) => reference.answerText.trim().length === 0,
  );
  if (emptyAnswers.length > 0) {
    problems.push(`${emptyAnswers.length} 份答案为空`);
  }
  const paragraphs = paper.materials.flatMap((material) => material.paragraphs);
  const emptyParagraphs = paragraphs.filter(
    (paragraph) => paragraph.text.trim().length === 0,
  );
  if (emptyParagraphs.length > 0) {
    problems.push(`${emptyParagraphs.length} 个段落为空`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `0 处 TEST-/TODO/[待补充]；${references.length}/${references.length} 答案非空；${paragraphs.length}/${paragraphs.length} 段落非空`
        : problems.join("；"),
  };
});

// ---------------------------------------------------------------------------
// SLN-12：纯函数
// ---------------------------------------------------------------------------

function review(
  status: ShenlunPointReview["status"],
  updatedAt: number,
): ShenlunPointReview {
  return { status, cause: null, note: "", updatedAt };
}

function attempt(
  id: string,
  submittedAt: number,
  overrides: Partial<ShenlunAttempt> = {},
): ShenlunAttempt {
  return {
    attemptId: id,
    questionKey: "TEST-paper/TEST-q1",
    questionHash: "TEST-hash-v1",
    rubricVersion: "TEST-rubric-v1",
    answerText: "TEST answer",
    logicalCharacterCount: 10,
    usedCellCount: 12,
    startedAt: submittedAt - 100,
    submittedAt,
    durationSeconds: 1,
    reviews: {},
    reviewCompletedAt: null,
    ...overrides,
  };
}

const sln12 = async (): Promise<CheckResult> => {
  const problems: string[] = [];
  const expect = (condition: boolean, message: string): void => {
    if (!condition) problems.push(message);
  };

  const meta: ShenlunPaperMeta = {
    paperId: "TEST-paper",
    questions: [
      {
        questionId: "TEST-q1",
        questionHash: "TEST-hash-v1",
        rubricVersion: "TEST-rubric-v1",
        pointIds: ["TEST-p1", "TEST-p2"],
        criterionIds: [],
        referenceCount: 2,
      },
    ],
    referenceGroups: ["TEST-group"],
  };
  const key = shenlunQuestionKey("TEST-paper", "TEST-q1");

  const empty = parseShenlunProgress(null);
  const emptyStats = buildShenlunStats(meta, empty);
  expect(emptyStats.answeredQuestions === 0, "空态已作答应为 0");
  expect(emptyStats.selfCoverage === null, "空态自评覆盖应为 null");

  let progress = emptyShenlunProgress();
  const first = attempt("TEST-a1", 1_000);
  const beforeJson = JSON.stringify(progress);
  progress = appendShenlunAttempt(progress, first);
  expect(JSON.stringify(emptyShenlunProgress()) === beforeJson, "append 不应修改输入");
  expect(latestShenlunAttempt(progress, key)?.attemptId === "TEST-a1", "最新 attempt 应为 a1");

  progress = setShenlunPointReview(
    progress,
    key,
    "TEST-a1",
    "TEST-p1",
    review("partial", 2_000),
    ["TEST-p1", "TEST-p2"],
  );
  const partialStats = buildShenlunStats(meta, progress);
  expect(partialStats.reviewedQuestions === 0, "未评完不应算完成复盘");
  expect(partialStats.pendingReviewPoints === 1, "partial 应计 1 个待复盘点");

  progress = setShenlunPointReview(
    progress,
    key,
    "TEST-a1",
    "TEST-p2",
    review("covered", 3_000),
    ["TEST-p1", "TEST-p2"],
  );
  const completeStats = buildShenlunStats(meta, progress);
  expect(completeStats.reviewedQuestions === 1, "全部评点后应完成复盘");
  expect(completeStats.pendingReviewPoints === 1, "partial 仍应计 1 个待复盘点");
  expect(completeStats.selfCoverage === 0.5, "自评覆盖应为 1/2");

  const second = attempt("TEST-a2", 4_000);
  progress = appendShenlunAttempt(progress, second);
  const latestStats = buildShenlunStats(meta, progress);
  expect(latestStats.pendingReviewPoints === 0, "待复盘只取最新 attempt");
  expect(latestStats.reviewedQuestions === 0, "最新 attempt 未复盘");

  const changedHash = attempt("TEST-a3", 5_000, { questionHash: "TEST-hash-v2" });
  expect(!canCompareShenlunAttempts(first, changedHash), "不同 hash 不应可对比");
  const comparison = compareShenlunAttempts(first, changedHash, ["TEST-p1"]);
  expect(!comparison.comparable, "版本不同应返回不可对比");
  expect(
    comparison.reason === "版本不同，仅保留历史快照",
    "版本不同应保留历史快照提示",
  );

  let capped = emptyShenlunProgress();
  for (let index = 0; index < SHENLUN_ATTEMPT_LIMIT + 5; index += 1) {
    capped = appendShenlunAttempt(capped, attempt(`TEST-a${index}`, 1_000 + index));
  }
  expect(
    capped.attempts[key]?.length === SHENLUN_ATTEMPT_LIMIT,
    `attempt 上限应为 ${SHENLUN_ATTEMPT_LIMIT}`,
  );
  expect(
    capped.attempts[key]?.[0]?.attemptId === "TEST-a5",
    "超过上限应保留最新 20 条",
  );

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "已作答 / 完成复盘 / 最新 attempt 待复盘 / 版本隔离 / 20 次上限 全部符合"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "node --test apps/web/src/lib/shenlun-learning.test.ts" }
      : {}),
  };
};

// ---------------------------------------------------------------------------
// 组
// ---------------------------------------------------------------------------

export const shenlunGroup: CheckGroup = {
  prefix: "SLN",
  label: "申论（2025 江苏 A）",
  checks: [
    { id: "SLN-01", name: "单卷 / 江苏 A / 来源权利 / 源文件哈希", run: sln01 },
    { id: "SLN-02", name: "M/Q/R 与 inventory 一致、缺口 0、P=M+Q+2", run: sln02 },
    { id: "SLN-03", name: "paper/material/paragraph/question/reference/point/block/page id 唯一", run: sln03 },
    { id: "SLN-04", name: "序号连续；题型/题干/要求/字数/分值符合契约", run: sln04 },
    { id: "SLN-05", name: "materialIds 可解析；段落非空；题目页快照一致", run: sln05 },
    { id: "SLN-06", name: "quote 连续命中；重复处 occurrence 正确", run: sln06 },
    { id: "SLN-07", name: "每题 ≥2 份 reviewed 答案；referenceIds 有效", run: sln07 },
    { id: "SLN-08", name: "同源组/独立性合法；答案数/归组数正确", run: sln08 },
    { id: "SLN-09", name: "每点有证据+映射；questionHash 稳定且随内容变化", run: sln09 },
    { id: "SLN-10", name: "manifest 新计数准确；旧 questions 不受影响；unknown/missing=0", run: sln10 },
    { id: "SLN-11", name: "生产内容无 TEST-/TODO/[待补充]/空答案", run: sln11 },
    { id: "SLN-12", name: "申论统计纯函数（已作答/复盘/版本隔离/20 上限）", run: sln12 },
  ],
};
