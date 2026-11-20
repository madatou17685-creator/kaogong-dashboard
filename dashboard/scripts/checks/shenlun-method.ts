/**
 * SBM 组：申论小题方法工作台（M63）
 *
 * 只读：
 *  - content/shenlun/method-models/**（构建产物）
 *  - content/shenlun/bank/**（题库快照）
 *  - packages/tutorial/src/shenlun-method-models/**（作者态）
 *  - apps/web 路由/组件源码
 * 不写文件、不读 localStorage、不发网络。
 *
 * SBM-01 模型产物完整
 * SBM-02 逐模型校验（chunks/quote/point/bucket/shape/anchor）
 * SBM-03 questionHash / rubricVersion 对齐
 * SBM-04 工作台入口与路由
 * SBM-05 无正向分数口径
 * SBM-06 模型无自动判分字段
 * SBM-07 本机备份包含工作台 key
 * SBM-08 双省题型与单版本/格式清单
 * SBM-09 逐点候选与锚点覆盖
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { computeShenlunBankQuestionHash } from "@kg/tutorial/shenlun-bank";
import type { ShenlunBankManifest, ShenlunBankQuestion } from "@kg/tutorial";
import type { ShenlunBankPaper } from "@kg/tutorial/shenlun-bank";
import {
  validateShenlunMethodModel,
  type ShenlunMethodModelArtifact,
  type ShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model";
import { auditShenlunMethodModel } from "@kg/tutorial/shenlun-method-model-audit";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();
const MODEL_DIR = path.join(ROOT, "content", "shenlun", "method-models");
const MODEL_MANIFEST = path.join(MODEL_DIR, "manifest.json");
const BANK_DIR = path.join(ROOT, "content", "shenlun", "bank");
const BANK_MANIFEST = path.join(BANK_DIR, "manifest.json");
const SOURCE_DIR = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-method-models",
);
const ROUTE = path.join(
  ROOT,
  "apps",
  "web",
  "src",
  "app",
  "(dashboard)",
  "shenlun",
  "workbench",
  "[paperId]",
  "[questionId]",
  "page.tsx",
);
const WORKBENCH_DIR = path.join(
  ROOT,
  "apps",
  "web",
  "src",
  "components",
  "shenlun",
  "method-workbench",
);
const COURSE = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-fangfa",
  "course.ts",
);
const BACKUP = path.join(ROOT, "apps", "web", "src", "lib", "shenlun-backup.ts");

interface ModelFile {
  paperId: string;
  questionId: string;
  questionKey: string;
  file: string;
}

function readText(file: string): string | null {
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

function result(ok: boolean, detail: string, repro?: string): CheckResult {
  return { ok, detail, ...(ok ? {} : { repro }) };
}

function listModelFiles(baseDir: string): ModelFile[] {
  if (!existsSync(baseDir)) return [];
  return readdirSync(baseDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      readdirSync(path.join(baseDir, entry.name))
        .filter((name) => name.endsWith(".json"))
        .map((name) => {
          const questionId = name.slice(0, -".json".length);
          return {
            paperId: entry.name,
            questionId,
            questionKey: `${entry.name}/${questionId}`,
            file: path.join(baseDir, entry.name, name),
          };
        }),
    )
    .sort((left, right) => left.questionKey.localeCompare(right.questionKey));
}

function bankQuestionPath(questionKey: string): string {
  const [paperId, questionId] = questionKey.split("/");
  return path.join(BANK_DIR, "questions", paperId ?? "", `${questionId ?? ""}.json`);
}

function bankPaperPath(paperId: string): string {
  return path.join(BANK_DIR, "papers", `${paperId}.json`);
}

function SBM_01(): CheckResult {
  if (!existsSync(MODEL_MANIFEST)) {
    return result(
      false,
      "方法模型 manifest 缺失",
      "npm run shenlun:method:build",
    );
  }
  const manifest = readJson<ShenlunMethodModelManifest>(MODEL_MANIFEST);
  if (!manifest) return result(false, "manifest 无法解析");
  const files = listModelFiles(MODEL_DIR);
  if (files.length === 0) {
    return result(false, "没有模型文件", "npm run shenlun:method:build");
  }
  if (manifest.counts.models !== files.length) {
    return result(
      false,
      `manifest 模型数 ${manifest.counts.models}，文件 ${files.length}`,
      "npm run shenlun:method:build",
    );
  }
  const manifestKeys = new Set(manifest.models.map((entry) => entry.questionKey));
  for (const file of files) {
    if (!manifestKeys.has(file.questionKey)) {
      return result(
        false,
        `manifest 缺少 ${file.questionKey}`,
        "npm run shenlun:method:build",
      );
    }
  }
  return result(
    true,
    `manifest ${files.length} 个模型：${files.map((file) => file.questionKey).join("、")}`,
  );
}

function SBM_02(): CheckResult {
  const files = listModelFiles(MODEL_DIR);
  if (files.length === 0) return result(false, "没有模型文件");
  const problems: string[] = [];
  const summaries: string[] = [];
  for (const file of files) {
    const artifact = readJson<ShenlunMethodModelArtifact>(file.file);
    const bankQuestion = readJson<ShenlunBankQuestion>(
      bankQuestionPath(file.questionKey),
    );
    const bankPaper = readJson<ShenlunBankPaper>(bankPaperPath(file.paperId));
    if (!artifact || !bankQuestion || !bankPaper) {
      problems.push(`${file.questionKey} 模型或题库快照缺失`);
      continue;
    }
    const validation = validateShenlunMethodModel(artifact.model, {
      question: bankQuestion,
      paper: bankPaper,
    });
    if (!validation.ok || !validation.model) {
      problems.push(
        `${file.questionKey}: ${validation.errors.slice(0, 3).join("；")}`,
      );
      continue;
    }
    const model = validation.model;
    const points = bankQuestion.question.rubric.points.length;
    if (model.buckets.length !== points) {
      problems.push(
        `${file.questionKey}: 桶 ${model.buckets.length} ≠ 采分点 ${points}`,
      );
      continue;
    }
    if (model.candidates.length < points) {
      problems.push(
        `${file.questionKey}: 候选 ${model.candidates.length} < 采分点 ${points}`,
      );
      continue;
    }
    summaries.push(
      `${file.questionKey}（候选 ${model.candidates.length} / 桶 ${model.buckets.length} / 锚点 ${model.referenceAnchors.length} / 点 ${points}）`,
    );
  }
  if (problems.length > 0) {
    return result(
      false,
      problems.slice(0, 8).join("；"),
      "npm run shenlun:method:build",
    );
  }
  return result(true, `${files.length} 个模型逐项校验通过：${summaries.join("；")}`);
}

function SBM_03(): CheckResult {
  const files = listModelFiles(MODEL_DIR);
  const bankManifest = readJson<ShenlunBankManifest>(BANK_MANIFEST);
  if (!bankManifest) return result(false, "题库 manifest 缺失");
  const problems: string[] = [];
  let checked = 0;
  for (const file of files) {
    const artifact = readJson<ShenlunMethodModelArtifact>(file.file);
    const bankQuestion = readJson<ShenlunBankQuestion>(
      bankQuestionPath(file.questionKey),
    );
    if (!artifact || !bankQuestion) {
      problems.push(`${file.questionKey} 模型或题目缺失`);
      continue;
    }
    const recomputed = computeShenlunBankQuestionHash(bankQuestion);
    const manifestEntry = bankManifest.questions.find(
      (entry) => entry.questionKey === file.questionKey,
    );
    if (artifact.questionHash !== recomputed) {
      problems.push(`${file.questionKey} 模型 hash ≠ 重算`);
      continue;
    }
    if (manifestEntry?.questionHash !== recomputed) {
      problems.push(`${file.questionKey} 题库 manifest hash ≠ 重算`);
      continue;
    }
    if (artifact.rubricVersion !== bankQuestion.question.rubric.rubricVersion) {
      problems.push(`${file.questionKey} rubricVersion 不一致`);
      continue;
    }
    checked += 1;
  }
  if (problems.length > 0) {
    return result(
      false,
      problems.slice(0, 8).join("；"),
      "npm run shenlun:method:build",
    );
  }
  return result(
    true,
    `${checked}/${files.length} 个模型的 hash 与 rubricVersion 均与题库对齐`,
  );
}

function SBM_04(): CheckResult {
  const route = readText(ROUTE);
  if (!route) return result(false, "工作台路由文件缺失");
  if (!route.includes("getShenlunWorkbenchPageData")) {
    return result(false, "路由没有调用 getShenlunWorkbenchPageData");
  }
  if (!route.includes("<ShenlunWorkbench")) {
    return result(false, "路由没有渲染 ShenlunWorkbench");
  }
  const course = readText(COURSE);
  if (!course) return result(false, "course.ts 缺失");
  const files = listModelFiles(MODEL_DIR);
  const missing = files.filter(
    (file) => !course.includes(`questionKey: "${file.questionKey}"`),
  );
  if (missing.length > 0) {
    return result(
      false,
      `方法页缺少工作台入口：${missing.map((file) => file.questionKey).join("、")}`,
    );
  }
  const entry = readText(
    path.join(
      ROOT,
      "apps",
      "web",
      "src",
      "components",
      "tutorial",
      "shenlun-workbench-entry.tsx",
    ),
  );
  if (!entry || !entry.includes("/shenlun/workbench/")) {
    return result(false, "工作台入口组件缺失或链接不完整");
  }
  if (!course.includes("province:")) {
    return result(false, "course.ts 的工作台入口缺少 province 过滤");
  }
  return result(
    true,
    `路由、入口组件、${files.length} 个 questionKey 入口与 province 过滤齐全`,
  );
}

function SBM_05(): CheckResult {
  if (!existsSync(WORKBENCH_DIR)) {
    return result(false, "method-workbench 组件目录缺失");
  }
  const files = readdirSync(WORKBENCH_DIR)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => path.join(WORKBENCH_DIR, name));
  const forbidden = [
    /预估分/u,
    /预测分/u,
    /掌握度/u,
    /正确率[：:]/u,
    /得分[：:]/u,
    /得分率/u,
  ];
  const hits: string[] = [];
  for (const file of files) {
    const text = readText(file) ?? "";
    for (const pattern of forbidden) {
      if (pattern.test(text)) {
        hits.push(`${path.basename(file)}: ${pattern.source}`);
      }
    }
  }
  if (hits.length > 0) {
    return result(false, `发现正向分数口径：${hits.join("；")}`);
  }
  return result(
    true,
    `${files.length} 个组件无预估分/预测分/掌握度/得分字段；覆盖只按点数`,
  );
}

function collectObjectKeys(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectObjectKeys(item, out);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [key, child] of Object.entries(value)) {
    out.add(key);
    collectObjectKeys(child, out);
  }
}

function SBM_06(): CheckResult {
  const files = listModelFiles(SOURCE_DIR);
  if (files.length === 0) return result(false, "作者态模型缺失");
  const forbidden = ["answer", "answers", "correct", "score"];
  const hits: string[] = [];
  for (const file of files) {
    const source = readJson<unknown>(file.file);
    if (!source) {
      hits.push(`${file.questionKey} 无法解析`);
      continue;
    }
    const keys = new Set<string>();
    collectObjectKeys(source, keys);
    const found = forbidden.filter((key) => keys.has(key));
    if (found.length > 0) {
      hits.push(`${file.questionKey}: ${found.join("、")}`);
    }
  }
  if (hits.length > 0) {
    return result(false, `模型含自动判分字段：${hits.join("；")}`);
  }
  return result(
    true,
    `${files.length} 个作者态模型无 answer/answers/correct/score 字段；role: score 只是审题成分`,
  );
}

function SBM_07(): CheckResult {
  const backup = readText(BACKUP);
  if (!backup) return result(false, "shenlun-backup.ts 缺失");
  if (!backup.includes("kg:shenlun-method-workbench:v1")) {
    return result(false, "备份 key 未包含工作台");
  }
  return result(true, "备份信封包含 kg:shenlun-method-workbench:v1");
}

function SBM_08(): CheckResult {
  const expected = new Map([
    ["jiangsu-a-2023/q2", "综合分析"],
    ["jiangsu-a-2024/q1", "归纳概括"],
    ["jiangsu-a-2024/q2", "综合分析"],
    ["jiangsu-a-2024/q3", "公文写作"],
    ["jiangsu-a-2025/q1", "归纳概括"],
    ["jiangsu-a-2025/q2", "综合分析"],
    ["jiangsu-a-2025/q3", "公文写作"],
    ["jiangsu-a-2026/q1", "归纳概括"],
    ["jiangsu-a-2026/q2", "综合分析"],
    ["jiangsu-a-2026/q3", "公文写作"],
    ["zhejiang-a-2021/q1", "归纳概括"],
    ["zhejiang-a-2021/q2", "综合分析"],
    ["zhejiang-a-2023/q1", "公文写作"],
    ["zhejiang-a-2023/q2", "公文写作"],
    ["zhejiang-a-2024/q1", "公文写作"],
    ["zhejiang-a-2024/q2", "公文写作"],
    ["zhejiang-a-2025/q1", "公文写作"],
    ["zhejiang-a-2025/q2", "公文写作"],
    ["zhejiang-a-2026/q1", "公文写作"],
    ["zhejiang-a-2026/q2", "公文写作"],
  ]);
  const problems: string[] = [];
  const typeCounts = new Map<string, number>();
  for (const [questionKey, questionType] of expected) {
    const artifact = readJson<ShenlunMethodModelArtifact>(
      path.join(MODEL_DIR, `${questionKey}.json`),
    );
    const bankQuestion = readJson<ShenlunBankQuestion>(
      bankQuestionPath(questionKey),
    );
    if (!artifact || !bankQuestion) {
      problems.push(`${questionKey} 模型或题目缺失`);
      continue;
    }
    if (artifact.model.questionType !== questionType) {
      problems.push(
        `${questionKey} 题型 ${artifact.model.questionType} ≠ ${questionType}`,
      );
      continue;
    }
    if (bankQuestion.question.questionType !== questionType) {
      problems.push(`${questionKey} 题库题型不是 ${questionType}`);
      continue;
    }
    typeCounts.set(questionType, (typeCounts.get(questionType) ?? 0) + 1);
    const isOfficialDoc = questionType === "公文写作";
    if (isOfficialDoc) {
      const checklist = artifact.model.checks.formatChecklist ?? [];
      if (checklist.length === 0) {
        problems.push(`${questionKey} 公文模型缺少 formatChecklist`);
      } else if (!checklist.some((item) => item.required)) {
        problems.push(`${questionKey} 公文格式清单没有 required 项`);
      }
    }
    const isSingle = artifact.model.shapes.length === 1 &&
      artifact.model.shapes[0]?.version === "single";
    const hasTwoReferences = bankQuestion.question.references.length >= 2;
    if (hasTwoReferences && isSingle) {
      problems.push(`${questionKey} 有多版答案却声明单版本`);
    }
    if (!hasTwoReferences && !isSingle) {
      problems.push(`${questionKey} 只有一版答案却不是 single 结构`);
    }
  }
  const expectedCounts = new Map([
    ["归纳概括", 4],
    ["综合分析", 5],
    ["公文写作", 11],
  ]);
  for (const [questionType, count] of expectedCounts) {
    if ((typeCounts.get(questionType) ?? 0) !== count) {
      problems.push(
        `${questionType} 模型数 ${typeCounts.get(questionType) ?? 0} ≠ ${count}`,
      );
    }
  }
  if (problems.length > 0) {
    return result(
      false,
      problems.slice(0, 8).join("；"),
      "npm run shenlun:method:build",
    );
  }
  return result(
    true,
    "双省 20 模型题型正确（归纳 4 / 分析 5 / 公文 11）；11 个公文模型有格式清单；单版本/多版本结构与题库答案数一致",
  );
}

function SBM_09(): CheckResult {
  const files = listModelFiles(MODEL_DIR);
  if (files.length === 0) return result(false, "没有模型文件");
  const problems: string[] = [];
  const summaries: string[] = [];
  for (const file of files) {
    const artifact = readJson<ShenlunMethodModelArtifact>(file.file);
    const bankQuestion = readJson<ShenlunBankQuestion>(
      bankQuestionPath(file.questionKey),
    );
    if (!artifact || !bankQuestion) {
      problems.push(`${file.questionKey} 模型或题库快照缺失`);
      continue;
    }
    const audit = auditShenlunMethodModel(artifact.model, bankQuestion);
    const hardIssues = audit.issues.filter(
      (issue) => issue.severity === "hard",
    );
    if (hardIssues.length > 0) {
      problems.push(
        `${file.questionKey}: ${hardIssues
          .slice(0, 3)
          .map((issue) => issue.message)
          .join("；")}`,
      );
      continue;
    }
    summaries.push(
      `${file.questionKey}（点 ${audit.points} / 候选 ${audit.candidates} / 陷阱 ${audit.traps} / 锚点 ${audit.anchors} / soft ${audit.softIssueCount}）`,
    );
  }
  if (problems.length > 0) {
    return result(
      false,
      problems.slice(0, 8).join("；"),
      "npm run shenlun:method:audit -- --strict",
    );
  }
  return result(
    true,
    `${files.length} 个模型逐点覆盖通过：${summaries.join("；")}`,
  );
}

export const shenlunMethodGroup: CheckGroup = {
  prefix: "SBM",
  label: "申论小题方法工作台",
  checks: [
    { id: "SBM-01", name: "模型产物完整", run: async () => SBM_01() },
    { id: "SBM-02", name: "逐模型校验", run: async () => SBM_02() },
    { id: "SBM-03", name: "hash / rubric 对齐", run: async () => SBM_03() },
    { id: "SBM-04", name: "工作台入口与路由", run: async () => SBM_04() },
    { id: "SBM-05", name: "无正向分数口径", run: async () => SBM_05() },
    { id: "SBM-06", name: "模型无自动判分字段", run: async () => SBM_06() },
    { id: "SBM-07", name: "本机备份包含工作台", run: async () => SBM_07() },
    { id: "SBM-08", name: "双省题型与单版本/格式清单", run: async () => SBM_08() },
    { id: "SBM-09", name: "逐点候选与锚点覆盖", run: async () => SBM_09() },
  ],
};
