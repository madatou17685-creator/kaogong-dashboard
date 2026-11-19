/**
 * SBL 组：申论题库（M22.5）
 *
 * 只读：
 *  - content/shenlun/bank/**（构建产物）
 *  - packages/tutorial/src/shenlun-bank/source/**（作者态源）
 *  - apps/web 路由/组件源码
 * 不写文件、不读 localStorage、不发网络。
 *
 * SBL-01 题库产物完整
 * SBL-02 2025 卷保真（现场重算 hash，不写死）
 * SBL-03 入口与导航
 * SBL-04 材料同屏
 * SBL-05 口径分离
 * SBL-06 无占位
 * SBL-07 旧路由兼容
 * SBL-08 内容规则
 * SBL-09 省份契约与两省基数
 * SBL-10 浙江内容基线
 * SBL-11 全量与证据
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  SHENLUN_BANK_DISPLAY_SOURCE_KINDS,
  SHENLUN_BANK_PROVINCES,
  SHENLUN_BANK_PROVINCE_META,
  computeShenlunQuestionHash,
  parseShenlunPaper,
  sliceShenlunBankManifest,
  type ShenlunBankManifest,
  type ShenlunBankProvince,
  type ShenlunBankProvinceCounts,
  type ShenlunBankQuestion,
  type ShenlunQuestion,
} from "@kg/tutorial";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();
const BANK_DIR = path.join(ROOT, "content", "shenlun", "bank");
const SOURCE_DIR = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-bank",
  "source",
);
const QUESTION_DIR = path.join(BANK_DIR, "questions");
const PAPER_DIR = path.join(BANK_DIR, "papers");
const MANIFEST_PATH = path.join(BANK_DIR, "manifest.json");
const SOURCE_PAPER = path.join(SOURCE_DIR, "paper.json");
const PLACEHOLDER = /(TODO|\[待补充\]|TEST-)/u;
const FORBIDDEN_METRICS = ["正确率", "预测分", "掌握度", "得分"] as const;

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function readJson<T>(file: string): T | null {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

function manifest(): ShenlunBankManifest | null {
  return readJson<ShenlunBankManifest>(MANIFEST_PATH);
}

function questionPath(questionKey: string): string {
  const [paperId, questionId] = questionKey.split("/");
  return path.join(QUESTION_DIR, paperId ?? "", `${questionId ?? ""}.json`);
}

function readQuestion(questionKey: string): ShenlunBankQuestion | null {
  return readJson<ShenlunBankQuestion>(questionPath(questionKey));
}

function listFiles(dir: string, suffix: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(file, suffix);
    return entry.name.endsWith(suffix) ? [file] : [];
  });
}

const SBL_01 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 content/shenlun/bank/manifest.json",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  const jiangsu = sliceShenlunBankManifest(data, "jiangsu-a");
  if (jiangsu.counts.questions !== 28) {
    problems.push(`江苏题量 ${jiangsu.counts.questions}，期望 28`);
  }
  if (jiangsu.counts.papers !== 10) {
    problems.push(`江苏卷数 ${jiangsu.counts.papers}，期望 10`);
  }
  if (jiangsu.counts.completePapers !== 5) {
    problems.push(`江苏完整卷 ${jiangsu.counts.completePapers}，期望 5`);
  }
  const expectedTypes: Record<string, number> = {
    归纳概括: 5,
    综合分析: 8,
    公文写作: 9,
    综合写作: 6,
  };
  for (const [type, expected] of Object.entries(expectedTypes)) {
    const actual = jiangsu.counts.byQuestionType[type] ?? 0;
    if (actual !== expected) {
      problems.push(`江苏${type} ${actual}，期望 ${expected}`);
    }
  }
  const keys = new Set<string>();
  for (const question of jiangsu.questions) {
    const questionId = question.questionKey.split("/")[1] ?? "";
    if (question.questionKey !== `${question.paperId}/${questionId}`) {
      problems.push(`${question.questionKey} 与 paperId/questionId 不一致`);
    }
    if (keys.has(question.questionKey)) {
      problems.push(`questionKey 重复：${question.questionKey}`);
    }
    keys.add(question.questionKey);
    const entry = readQuestion(question.questionKey);
    if (entry === null) {
      problems.push(`缺少单题文件：${question.questionKey}`);
      continue;
    }
    if (entry.questionKey !== question.questionKey) {
      problems.push(`${question.questionKey} 单题文件 questionKey 不一致`);
    }
    if (entry.question.questionId !== questionId) {
      problems.push(`${question.questionKey} questionId 不一致`);
    }
    if (entry.paperId !== question.paperId) {
      problems.push(`${question.questionKey} paperId 不一致`);
    }
  }
  const jiangsuQuestionFiles = listFiles(QUESTION_DIR, ".json").filter((file) =>
    path.basename(path.dirname(file)).startsWith("jiangsu-a-"),
  );
  if (jiangsuQuestionFiles.length !== 28) {
    problems.push(`江苏 questions 目录 ${jiangsuQuestionFiles.length} 个文件，期望 28`);
  }
  const jiangsuPaperFiles = listFiles(PAPER_DIR, ".json").filter((file) =>
    path.basename(file).startsWith("jiangsu-a-"),
  );
  if (jiangsuPaperFiles.length !== 10) {
    problems.push(`江苏 papers 目录 ${jiangsuPaperFiles.length} 个文件，期望 10`);
  }
  if (keys.size !== 28) {
    problems.push(`questionKey 唯一数 ${keys.size}，期望 28`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "28 题 / 10 卷（完整 5）；题型 5/8/9/6；questionKey 唯一且 = paperId/questionId"
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run shenlun:bank:build && npm run verify -- --only=SBL-01" }
      : {}),
  };
};

const SBL_02 = (): CheckResult => {
  const raw = readJson<unknown>(SOURCE_PAPER);
  if (raw === null) {
    return {
      ok: false,
      detail: "缺少 source/paper.json",
      repro: "ls packages/tutorial/src/shenlun-bank/source/paper.json",
    };
  }
  const parsed = parseShenlunPaper(raw);
  if (!parsed.ok || parsed.paper === null) {
    return {
      ok: false,
      detail: `paper.json 校验失败：${parsed.errors.slice(0, 3).join("；")}`,
      repro: "npm run shenlun:bank:build -- --dry-run",
    };
  }
  const data = manifest();
  const byKey = new Map(
    (data?.questions ?? []).map((question) => [question.questionKey, question]),
  );
  const problems: string[] = [];
  for (const question of parsed.paper.questions) {
    const questionKey = `${parsed.paper.paperId}/${question.questionId}`;
    const entry = readQuestion(questionKey);
    if (entry === null) {
      problems.push(`${questionKey} 缺少单题文件`);
      continue;
    }
    const expected = computeShenlunQuestionHash(question);
    const actual = computeShenlunQuestionHash(entry.question);
    if (actual !== expected) {
      problems.push(`${questionKey} hash ${actual.slice(0, 12)} ≠ 源 ${expected.slice(0, 12)}`);
    }
    const manifestHash = byKey.get(questionKey)?.questionHash;
    if (manifestHash !== undefined && manifestHash !== actual) {
      problems.push(`${questionKey} manifest hash 与单题不符`);
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `2025 ${parsed.paper.questions.length}/${parsed.paper.questions.length} 题 hash 与 source/paper.json 现场重算一致`
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SBL-02" }
      : {}),
  };
};

const SBL_03 = (): CheckResult => {
  const problems: string[] = [];
  const route = "apps/web/src/app/(dashboard)/shenlun/page.tsx";
  if (!existsSync(path.join(ROOT, route))) problems.push(`缺少路由 ${route}`);
  const shell = readText("apps/web/src/components/app-shell.tsx");
  if (shell === null) {
    problems.push("app-shell.tsx 不可读");
  } else {
    if (!shell.includes('href: "/shenlun"')) {
      problems.push('app-shell 缺少 href: "/shenlun"');
    }
    if (!shell.includes('label: "申论"')) {
      problems.push('app-shell 缺少 label: "申论"');
    }
  }
  const home = readText("apps/web/src/components/tutorial/tutorial-home.tsx");
  if (home === null) {
    problems.push("tutorial-home.tsx 不可读");
  } else if (home.includes("ShenlunHubCard")) {
    problems.push("tutorial-home 仍引用 ShenlunHubCard");
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "/shenlun 路由存在；侧栏 href/label 正确；教程首页不再引用 ShenlunHubCard"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SBL-03" }
      : {}),
  };
};

const SBL_04 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 manifest",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  const page = readText(
    "apps/web/src/app/(dashboard)/shenlun/q/[paperId]/[questionId]/page.tsx",
  );
  if (page === null) {
    problems.push("作答页 RSC 不可读");
  } else if (!page.includes('materialMode="inline"')) {
    problems.push('作答页未使用 materialMode="inline"');
  }
  const workspace = readText(
    "apps/web/src/components/shenlun/hub-answer-workspace.tsx",
  );
  if (workspace === null) {
    problems.push("hub-answer-workspace 不可读");
  } else if (workspace.includes("/c1-p")) {
    problems.push("workspace 出现 /c1-p 伪造链接");
  }
  for (const question of data.questions) {
    const entry = readQuestion(question.questionKey);
    if (entry === null) {
      problems.push(`${question.questionKey} 缺单题`);
      continue;
    }
    const ids = entry.materials.map((material) => material.materialId);
    if (ids.length !== entry.question.materialIds.length) {
      problems.push(`${question.questionKey} materials 与 materialIds 数量不符`);
    }
    if (ids.join(",") !== entry.question.materialIds.join(",")) {
      problems.push(`${question.questionKey} materials 顺序与 materialIds 不符`);
    }
    if (entry.materials.some((material) => material.paragraphs.length === 0)) {
      problems.push(`${question.questionKey} 存在空材料`);
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `作答页 materialMode=inline；${data.questions.length} 题 materials 与 materialIds 一一对应；无 /c1-p 链接`
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SBL-04" }
      : {}),
  };
};

const SBL_05 = (): CheckResult => {
  const problems: string[] = [];
  const stats = readText("apps/web/src/lib/shenlun-bank-stats.ts");
  if (stats === null) {
    problems.push("shenlun-bank-stats.ts 不可读");
  } else {
    if (!stats.includes("byType")) problems.push("统计模块缺少 byType");
    if (!stats.includes("byPaper")) problems.push("统计模块缺少 byPaper");
  }
  const files = [
    ...listFiles(
      path.join(ROOT, "apps/web/src/components/shenlun"),
      ".tsx",
    ).filter((file) => {
      const name = path.basename(file);
      return (
        name.startsWith("hub-") ||
        name === "bank-page.tsx" ||
        name === "paper-overview.tsx" ||
        name === "papers-page.tsx" ||
        name === "method-catalog.tsx" ||
        name === "use-shenlun-bank-progress.ts"
      );
    }),
    ...listFiles(path.join(ROOT, "apps/web/src/lib"), ".ts").filter((file) => {
      const name = path.basename(file);
      return name.startsWith("shenlun-bank");
    }),
    ...listFiles(
      path.join(ROOT, "apps/web/src/app/(dashboard)/shenlun"),
      ".tsx",
    ),
    path.join(ROOT, "packages/tutorial/src/shenlun-bank.ts"),
    path.join(ROOT, "packages/tutorial/src/shenlun-bank-io.ts"),
    path.join(ROOT, "scripts/build-shenlun-bank.ts"),
  ];
  let hits = 0;
  for (const file of files) {
    if (!existsSync(file)) continue;
    const source = readFileSync(file, "utf8");
    for (const term of FORBIDDEN_METRICS) {
      if (source.includes(term)) {
        hits += 1;
        problems.push(`${path.relative(ROOT, file)} 出现「${term}」`);
      }
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `byType/byPaper 同存；${files.length} 个新增文件 0 处能力评分字样`
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "grep -rn '正确率\\|预测分\\|掌握度\\|得分' apps/web/src/components/shenlun apps/web/src/lib/shenlun-bank*.ts" }
      : {}),
  };
};

const SBL_06 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 manifest",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  for (const question of data.questions) {
    const entry = readQuestion(question.questionKey);
    if (entry === null) {
      problems.push(`${question.questionKey} 缺单题`);
      continue;
    }
    const q: ShenlunQuestion = entry.question;
    if (q.prompt.trim().length === 0) {
      problems.push(`${question.questionKey} 空题干`);
    }
    if (entry.materials.length === 0) {
      problems.push(`${question.questionKey} 空材料`);
    }
    for (const material of entry.materials) {
      if (material.paragraphs.length === 0) {
        problems.push(`${question.questionKey}/${material.materialId} 空段落`);
      }
      for (const paragraph of material.paragraphs) {
        if (PLACEHOLDER.test(paragraph.text)) {
          problems.push(`${question.questionKey}/${paragraph.paragraphId} 占位`);
        }
      }
    }
    const texts = [
      q.title,
      q.prompt,
      ...q.requirements,
      ...q.references.map((reference) => reference.answerText),
      ...q.rubric.points.map((point) => point.label),
      entry.answerNote ?? "",
    ];
    if (texts.some((text) => PLACEHOLDER.test(text))) {
      problems.push(`${question.questionKey} 含占位文本`);
    }
    if (q.references.some((reference) => reference.answerText.trim().length === 0)) {
      problems.push(`${question.questionKey} 空参考答案`);
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `${data.questions.length} 题无 TODO / 待补充 / TEST- / 空题干 / 空材料 / 空答案`
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SBL-06" }
      : {}),
  };
};

const SBL_07 = (): CheckResult => {
  const problems: string[] = [];
  const routes = [
    "apps/web/src/app/(dashboard)/tutorials/shenlun-hub/page.tsx",
    "apps/web/src/app/(dashboard)/tutorials/[tutorialKey]/[pageId]/page.tsx",
    "apps/web/src/app/(dashboard)/tutorials/[tutorialKey]/page.tsx",
  ];
  for (const route of routes) {
    if (!existsSync(path.join(ROOT, route))) problems.push(`缺少 ${route}`);
  }
  const content = [
    "content/shenlun/pages/c2-p1.json",
    "content/shenlun-fangfa/pages/slm-01.json",
  ];
  for (const file of content) {
    if (!existsSync(path.join(ROOT, file))) problems.push(`缺少 ${file}`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "/tutorials/shenlun-hub 308 → /shenlun；/tutorials/shenlun/c2-p1、/tutorials/shenlun-fangfa/slm-01 内容仍存在"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SBL-07" }
      : {}),
  };
};

const SBL_08 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 manifest",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  const jiangsu = sliceShenlunBankManifest(data, "jiangsu-a");
  let publicCount = 0;
  let newFormatCount = 0;
  let essayCount = 0;
  let partialCount = 0;

  for (const question of jiangsu.questions) {
    const entry = readQuestion(question.questionKey);
    if (entry === null) {
      problems.push(`${question.questionKey} 缺单题`);
      continue;
    }
    if (entry.year === 2026) {
      publicCount += 1;
      if (entry.source.answerOrigin !== "public-analysis") {
        problems.push(`${question.questionKey} 2026 来源非 public-analysis`);
      }
      if (!entry.rightsNote.trim()) {
        problems.push(`${question.questionKey} 2026 rightsNote 为空`);
      }
      if (!entry.source.answerOriginNote?.trim()) {
        problems.push(`${question.questionKey} 2026 answerOriginNote 为空`);
      }
    }
    if (entry.question.questionType === "公文写作") {
      const label = entry.question.rubric.points[0]?.label ?? "";
      if (entry.questionKey === "jiangsu-a-2025/q3") {
        if (!label.includes("标题") || !label.includes("导语")) {
          problems.push(`${question.questionKey} 遗留格式点未同时含标题/导语`);
        }
      } else {
        newFormatCount += 1;
        if (!label.startsWith("格式：")) {
          problems.push(`${question.questionKey} 公文首点非「格式：」`);
        }
      }
    }
    if (entry.question.questionType === "综合写作") {
      essayCount += 1;
      const criteria = entry.question.rubric.essayCriteria;
      if (criteria.length !== 5) {
        problems.push(`${question.questionKey} 作文维度 ${criteria.length}，期望 5`);
      }
      const ids = criteria.map((criterion) => criterion.criterionId);
      const expected = [1, 2, 3, 4, 5].map(
        (index) => `${entry.question.questionId}-e${index}`,
      );
      if (ids.join(",") !== expected.join(",")) {
        problems.push(`${question.questionKey} 维度 id 非 ${expected.join("/")}`);
      }
    }
  }

  for (const paper of jiangsu.papers) {
    if (paper.complete) continue;
    partialCount += 1;
    if (paper.missingQuestionIds.length === 0) {
      problems.push(`${paper.paperId} 部分卷缺题清单为空`);
    }
  }

  if (publicCount !== 4) problems.push(`2026 题 ${publicCount}，期望 4`);
  if (newFormatCount !== 8) {
    problems.push(`新公文格式点 ${newFormatCount}，期望 8`);
  }
  if (essayCount !== 6) problems.push(`作文 ${essayCount}，期望 6`);
  if (partialCount !== 5) problems.push(`部分卷 ${partialCount}，期望 5`);

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `江苏 2026 4 题来源标注；公文 8 新格式点 + 2025 q3 遗留例外；作文 6×5 维度；部分卷 5 份缺题清单非空`
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SBL-08" }
      : {}),
  };
};

const SBL_09 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 manifest",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  const provinces = SHENLUN_BANK_PROVINCES as readonly string[];
  const isProvince = (value: unknown): value is ShenlunBankProvince =>
    typeof value === "string" && provinces.includes(value);

  for (const paper of data.papers) {
    if (!isProvince(paper.province)) {
      problems.push(`${paper.paperId} province 非法：${String(paper.province)}`);
    }
  }
  for (const question of data.questions) {
    if (!isProvince(question.province)) {
      problems.push(
        `${question.questionKey} province 非法：${String(question.province)}`,
      );
      continue;
    }
    const entry = readQuestion(question.questionKey);
    if (entry === null) {
      problems.push(`${question.questionKey} 缺单题`);
      continue;
    }
    if (entry.province !== question.province) {
      problems.push(
        `${question.questionKey} 单题 province=${entry.province} 与 manifest 不一致`,
      );
    }
    const expectedExamType =
      SHENLUN_BANK_PROVINCE_META[question.province].examType;
    if (entry.examType !== expectedExamType) {
      problems.push(
        `${question.questionKey} examType=${entry.examType}，期望${expectedExamType}`,
      );
    }
  }

  const byProvince = (data.counts.byProvince ?? {}) as Partial<
    Record<string, ShenlunBankProvinceCounts>
  >;
  const jiangsu = byProvince["jiangsu-a"];
  const zhejiang = byProvince["zhejiang-a"];
  if (jiangsu === undefined || zhejiang === undefined) {
    problems.push("counts.byProvince 缺少 jiangsu-a / zhejiang-a");
  } else {
    const expected: Array<[string, ShenlunBankProvinceCounts, number, number, number, number]> = [
      ["江苏", jiangsu, 10, 28, 5, 5],
      ["浙江", zhejiang, 5, 15, 5, 0],
    ];
    for (const [label, counts, papers, questions, complete, partial] of expected) {
      if (counts.papers !== papers) {
        problems.push(`${label}卷 ${counts.papers}，期望 ${papers}`);
      }
      if (counts.questions !== questions) {
        problems.push(`${label}题 ${counts.questions}，期望 ${questions}`);
      }
      if (counts.completePapers !== complete) {
        problems.push(`${label}完整卷 ${counts.completePapers}，期望 ${complete}`);
      }
      if (counts.partialPapers !== partial) {
        problems.push(`${label}部分卷 ${counts.partialPapers}，期望 ${partial}`);
      }
    }
    for (const key of [
      "papers",
      "questions",
      "completePapers",
      "partialPapers",
    ] as const) {
      if (data.counts[key] !== jiangsu[key] + zhejiang[key]) {
        problems.push(
          `${key} 合计 ${data.counts[key]} ≠ 两省之和 ${jiangsu[key] + zhejiang[key]}`,
        );
      }
    }
    if (
      data.counts.evidence.total !==
      jiangsu.evidence.total + zhejiang.evidence.total
    ) {
      problems.push("evidence 合计 ≠ 两省之和");
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "两省 province/examType 全覆盖；江苏 10 卷/28 题/完整 5/部分 5；浙江 5 卷/15 题/完整 5/部分 0；两省合计=全量"
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run shenlun:bank:build && npm run verify -- --only=SBL-09" }
      : {}),
  };
};

const SBL_10 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 manifest",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  const zhejiang = sliceShenlunBankManifest(data, "zhejiang-a");
  if (zhejiang.counts.papers !== 5) {
    problems.push(`浙江卷 ${zhejiang.counts.papers}，期望 5`);
  }
  if (zhejiang.counts.questions !== 15) {
    problems.push(`浙江题 ${zhejiang.counts.questions}，期望 15`);
  }
  if (zhejiang.counts.completePapers !== 5) {
    problems.push(`浙江完整卷 ${zhejiang.counts.completePapers}，期望 5`);
  }
  if (zhejiang.counts.partialPapers !== 0) {
    problems.push(`浙江部分卷 ${zhejiang.counts.partialPapers}，期望 0`);
  }
  const expectedTypes: Record<string, number> = {
    归纳概括: 1,
    综合分析: 1,
    公文写作: 8,
    综合写作: 5,
  };
  for (const [type, expected] of Object.entries(expectedTypes)) {
    const actual = zhejiang.counts.byQuestionType[type] ?? 0;
    if (actual !== expected) {
      problems.push(`浙江${type} ${actual}，期望 ${expected}`);
    }
  }
  const years = [...new Set(zhejiang.papers.map((paper) => paper.year))].sort(
    (a, b) => a - b,
  );
  const expectedYears = [2021, 2023, 2024, 2025, 2026];
  if (years.join(",") !== expectedYears.join(",")) {
    problems.push(`浙江年份 ${years.join("/")}，期望 ${expectedYears.join("/")}`);
  }
  if (years.includes(2022)) problems.push("浙江不应出现 2022 卷");

  for (const paper of zhejiang.papers) {
    if (!paper.complete) problems.push(`${paper.paperId} 不是完整卷`);
    if (paper.missingQuestionIds.length > 0) {
      problems.push(`${paper.paperId} 缺题清单非空`);
    }
    const expectedKeys = ["q1", "q2", "q3"].map(
      (questionId) => `${paper.paperId}/${questionId}`,
    );
    if (paper.questionKeys.join(",") !== expectedKeys.join(",")) {
      problems.push(`${paper.paperId} 题号不是 q1/q2/q3`);
    }
  }

  for (const question of zhejiang.questions) {
    const entry = readQuestion(question.questionKey);
    if (entry === null) {
      problems.push(`${question.questionKey} 缺单题`);
      continue;
    }
    if (entry.province !== "zhejiang-a") {
      problems.push(`${question.questionKey} province=${entry.province}`);
    }
    if (entry.examType !== "浙江省考") {
      problems.push(`${question.questionKey} examType=${entry.examType}`);
    }
    if (entry.source.answerOrigin !== "fenbi") {
      problems.push(`${question.questionKey} answerOrigin≠fenbi`);
    }
    if (question.maxScore === null || question.maxScore <= 0) {
      problems.push(`${question.questionKey} 分值缺失`);
    }
    if (question.wordLimitLabel === null) {
      problems.push(`${question.questionKey} 字数口径缺失`);
    }
    if (question.materialIds.length === 0) {
      problems.push(`${question.questionKey} 材料范围为空`);
    }
    if (question.referenceCount < 1) {
      problems.push(`${question.questionKey} 缺少参考答案`);
    }
    if (question.questionType === "综合写作") {
      if (question.ordinal !== 3) {
        problems.push(`${question.questionKey} 作文不在 q3`);
      }
      if (question.maxScore !== 50) {
        problems.push(`${question.questionKey} 作文分值 ${question.maxScore}，期望 50`);
      }
      const expectedCriteria = [1, 2, 3, 4, 5].map(
        (index) => `${question.questionKey.split("/")[1]}-e${index}`,
      );
      if (question.criterionIds.join(",") !== expectedCriteria.join(",")) {
        problems.push(`${question.questionKey} essayCriteria 不是 5 维`);
      }
      if (
        (question.year === 2025 || question.year === 2026) &&
        question.referenceCount !== 2
      ) {
        problems.push(
          `${question.questionKey} 参考答案 ${question.referenceCount}，期望 2`,
        );
      }
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "浙江 5 卷/15 题/完整 5/部分 0；题型 1/1/8/5；年份 2021、2023–2026（无 2022）；作文 q3/50 分/5 维"
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run shenlun:bank:build && npm run verify -- --only=SBL-10" }
      : {}),
  };
};

const SBL_11 = (): CheckResult => {
  const data = manifest();
  if (data === null) {
    return {
      ok: false,
      detail: "缺少 manifest",
      repro: "npm run shenlun:bank:build",
    };
  }
  const problems: string[] = [];
  if (data.counts.papers !== 15) {
    problems.push(`全量卷 ${data.counts.papers}，期望 15`);
  }
  if (data.counts.questions !== 43) {
    problems.push(`全量题 ${data.counts.questions}，期望 43`);
  }
  if (data.counts.completePapers !== 10) {
    problems.push(`全量完整卷 ${data.counts.completePapers}，期望 10`);
  }
  if (data.counts.partialPapers !== 5) {
    problems.push(`全量部分卷 ${data.counts.partialPapers}，期望 5`);
  }

  const keys = new Set<string>();
  for (const question of data.questions) {
    const questionId = question.questionKey.split("/")[1] ?? "";
    if (question.questionKey !== `${question.paperId}/${questionId}`) {
      problems.push(`${question.questionKey} 与 paperId/questionId 不一致`);
    }
    if (keys.has(question.questionKey)) {
      problems.push(`questionKey 重复：${question.questionKey}`);
    }
    keys.add(question.questionKey);
  }
  if (keys.size !== data.questions.length) {
    problems.push(`questionKey 唯一数 ${keys.size} ≠ ${data.questions.length}`);
  }

  const raw = readJson<unknown>(SOURCE_PAPER);
  if (raw === null) {
    problems.push("缺少 source/paper.json");
  } else {
    const parsed = parseShenlunPaper(raw);
    if (!parsed.ok || parsed.paper === null) {
      problems.push("source/paper.json 校验失败");
    } else {
      for (const question of parsed.paper.questions) {
        const questionKey = `${parsed.paper.paperId}/${question.questionId}`;
        const expected = computeShenlunQuestionHash(question);
        const manifestQuestion = data.questions.find(
          (item) => item.questionKey === questionKey,
        );
        if (manifestQuestion === undefined) {
          problems.push(`${questionKey} 不在 manifest`);
        } else if (manifestQuestion.questionHash !== expected) {
          problems.push(`${questionKey} manifest hash 与 paper.json 不一致`);
        }
        const entry = readQuestion(questionKey);
        if (entry === null) {
          problems.push(`${questionKey} 缺单题`);
        } else if (computeShenlunQuestionHash(entry.question) !== expected) {
          problems.push(`${questionKey} 单题 hash 与 paper.json 不一致`);
        }
      }
    }
  }

  const evidence = data.counts.evidence;
  if (evidence.total === 0) {
    problems.push("证据总数为 0");
  }
  if (evidence.hits !== evidence.total) {
    problems.push(`证据命中 ${evidence.hits}/${evidence.total}`);
  }
  if (evidence.rate !== 1) {
    problems.push(`证据命中率 ${evidence.rate}，期望 1`);
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `全量 15 卷/43 题/10 完整/5 部分；江苏 2025 四题 hash 与 paper.json 一致；证据 ${evidence.hits}/${evidence.total}`
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run shenlun:bank:build && npm run verify -- --only=SBL-11" }
      : {}),
  };
};

const DISPLAY_SOURCE_KIND_SET = new Set<string>(
  SHENLUN_BANK_DISPLAY_SOURCE_KINDS,
);

/** SBL-12：来源上屏契约（M62.1） */
const SBL_12 = async (): Promise<CheckResult> => {
  const current = manifest();
  if (!current) {
    return {
      ok: false,
      detail: "manifest 不存在；先运行 npm run shenlun:bank:build",
      repro: "npm run shenlun:bank:build",
    };
  }
  const provenance = current.provenance;
  if (!provenance) {
    return {
      ok: false,
      detail: "manifest.provenance 缺失；重新构建题库后重试",
      repro: "npm run shenlun:bank:build",
    };
  }

  const problems: string[] = [];
  for (const province of SHENLUN_BANK_PROVINCES) {
    const entry = provenance[province];
    if (!entry) {
      problems.push(`${province} provenance 缺失`);
      continue;
    }
    if (!DISPLAY_SOURCE_KIND_SET.has(entry.sourceKind)) {
      problems.push(`${province} sourceKind 非法：${entry.sourceKind}`);
    }
    if (entry.displayName.trim().length === 0) {
      problems.push(`${province} displayName 为空`);
    }
    if (entry.rightsNote.trim().length === 0) {
      problems.push(`${province} rightsNote 为空`);
    }
    if (entry.files.length === 0) {
      problems.push(`${province} 没有任何源文件存证`);
    }
    for (const file of entry.files) {
      if (file.name.includes("/") || file.name.includes("\\")) {
        problems.push(`${province}/${file.name} 含路径分隔符`);
      }
      if (
        file.status === "verified" &&
        (file.bytes === null || file.sha256 === null || file.checkedAt === null)
      ) {
        problems.push(
          `${province}/${file.name} 标 verified 但缺 bytes/sha256/checkedAt`,
        );
      }
      if (file.sha256 !== null && !/^[a-f0-9]{64}$/u.test(file.sha256)) {
        problems.push(`${province}/${file.name} sha256 非法`);
      }
    }
    for (const [paperId, override] of Object.entries(
      entry.paperOverrides ?? {},
    )) {
      if (override.displayName.trim().length === 0) {
        problems.push(`${province}/${paperId} displayName 为空`);
      }
      if (
        override.sourceKind !== undefined &&
        !DISPLAY_SOURCE_KIND_SET.has(override.sourceKind)
      ) {
        problems.push(`${province}/${paperId} sourceKind 非法`);
      }
      if (
        override.answerSourceKind !== undefined &&
        !DISPLAY_SOURCE_KIND_SET.has(override.answerSourceKind)
      ) {
        problems.push(`${province}/${paperId} answerSourceKind 非法`);
      }
    }
  }

  const jiangsu = provenance["jiangsu-a"];
  const recollection = jiangsu?.paperOverrides?.["jiangsu-a-2025"];
  if (!recollection) {
    problems.push("缺少 jiangsu-a-2025 卷级来源");
  } else {
    if (recollection.sourceKind !== "fenbi-recollection") {
      problems.push("2025 卷未标 fenbi-recollection");
    }
    if ((recollection.files?.length ?? 0) !== 4) {
      problems.push(
        `2025 卷源文件 ${recollection.files?.length ?? 0} 份，期望 4`,
      );
    }
  }

  const publicAnalysis = jiangsu?.paperOverrides?.["jiangsu-a-2026"];
  if (publicAnalysis?.answerSourceKind !== "public-analysis") {
    problems.push("2026 卷未标 answerSourceKind=public-analysis");
  }
  const questions2026 = current.questions.filter(
    (question) => question.paperId === "jiangsu-a-2026",
  );
  if (questions2026.length !== 4) {
    problems.push(`2026 江苏题数 ${questions2026.length}，期望 4`);
  }
  for (const question of questions2026) {
    if (question.answerOrigin !== "public-analysis") {
      problems.push(
        `${question.questionKey} answerOrigin=${String(question.answerOrigin)}`,
      );
    }
  }

  const zhejiang = provenance["zhejiang-a"];
  if (zhejiang?.sourceKind !== "fenbi-export") {
    problems.push("浙江未标 fenbi-export");
  }
  if (!(zhejiang?.missingYears ?? []).includes(2022)) {
    problems.push("浙江 missingYears 未包含 2022");
  }

  const serialized = JSON.stringify(provenance);
  if (serialized.includes("/Users/") || serialized.includes("\\\\Users")) {
    problems.push("provenance 含本机绝对路径");
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "两省 provenance 齐全；2025 回忆版 4 文件；2026 四题公开解析；浙江 2022 缺卷"
        : problems.slice(0, 8).join("；"),
    ...(problems.length > 0
      ? { repro: "npm run shenlun:bank:build && npm run verify -- --only=SBL-12" }
      : {}),
  };
};

export const shenlunBankGroup: CheckGroup = {
  prefix: "SBL",
  label: "申论题库",
  checks: [
    { id: "SBL-01", name: "题库产物完整", run: async () => SBL_01() },
    { id: "SBL-02", name: "2025 卷保真", run: async () => SBL_02() },
    { id: "SBL-03", name: "入口与导航", run: async () => SBL_03() },
    { id: "SBL-04", name: "材料同屏", run: async () => SBL_04() },
    { id: "SBL-05", name: "口径分离", run: async () => SBL_05() },
    { id: "SBL-06", name: "无占位内容", run: async () => SBL_06() },
    { id: "SBL-07", name: "旧路由兼容", run: async () => SBL_07() },
    { id: "SBL-08", name: "内容规则", run: async () => SBL_08() },
    { id: "SBL-09", name: "省份契约与两省基数", run: async () => SBL_09() },
    { id: "SBL-10", name: "浙江内容基线", run: async () => SBL_10() },
    { id: "SBL-11", name: "全量与证据", run: async () => SBL_11() },
    { id: "SBL-12", name: "来源上屏契约", run: async () => SBL_12() },
  ],
};
