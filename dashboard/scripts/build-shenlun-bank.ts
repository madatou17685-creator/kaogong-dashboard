#!/usr/bin/env node
/**
 * 申论题库构建器（M22.1）
 *
 * 输入：packages/tutorial/src/shenlun-bank/source/{sources,index,paper}.json
 *       + papers/*.json + questions/*.json
 * 输出：content/shenlun/bank/{manifest.json,papers/*.json,questions/<paperId>/<questionId>.json}
 *
 * 本脚本只做 IO：
 *  - 校验、材料展开、证据命中、manifest 投影全部在 @kg/tutorial 的 shenlun-bank.ts；
 *  - `--dry-run` 打印每题字数/材料数/要点数/证据命中率/questionHash 对照，不写盘；
 *  - `builtAt` 固定为源文件 mtime 最大值，连续跑两次产物字节一致；
 *  - 2025 卷做往返保真断言：questionHash 必须与已解析的 paper.json 逐题相等。
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildShenlunBankManifest,
  buildShenlunBankPaper,
  buildShenlunBankQuestion,
  computeShenlunBankQuestionHash,
  computeShenlunQuestionHash,
  parseShenlunBankPaperSource,
  parseShenlunBankQuestionSource,
  parseShenlunPaper,
  validateShenlunBankEntries,
  SHENLUN_BANK_DISPLAY_SOURCE_KINDS,
  SHENLUN_BANK_PROVINCES,
  type ShenlunBankDisplaySourceKind,
  type ShenlunBankPaper,
  type ShenlunBankPaperProvenance,
  type ShenlunBankPaperSource,
  type ShenlunBankProvince,
  type ShenlunBankProvenance,
  type ShenlunBankProvenanceFile,
  type ShenlunBankQuestion,
  type ShenlunQuestion,
} from "@kg/tutorial";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-bank",
  "source",
);
const OUT_DIR = path.join(ROOT, "content", "shenlun", "bank");
// 2025 保真基线：使用随包入库的 paper.json 副本，避免作者态源文件只存在于 gitignore 的 content/。
const PAPER_JSON = path.join(SRC_DIR, "paper.json");
const FIDELITY_PAPER_ID = "jiangsu-a-2025";

interface Args {
  dryRun: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { dryRun: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run shenlun:bank:build [-- --dry-run]",
          "",
          "输入：packages/tutorial/src/shenlun-bank/source/{sources,index,paper}.json、papers/*.json、questions/*.json",
          "输出：content/shenlun/bank/{manifest.json,papers/**,questions/**}",
          "",
          "  --dry-run  打印每题字数/材料/要点/证据命中率/hash 对照，不写盘",
          "  --help     显示本帮助",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface IndexEntry {
  paperId: string;
  year: number;
  title: string;
  province: ShenlunBankProvince;
  questionIds: string[];
  materialIds: string[];
}

function readIndex(file: string): IndexEntry[] {
  const raw = readJson(file);
  if (!isRecord(raw)) throw new Error("index.json 必须是对象");
  if (raw.schemaVersion !== 1) throw new Error("index.json schemaVersion 必须为 1");
  if (!Array.isArray(raw.papers)) throw new Error("index.json.papers 必须是数组");
  return raw.papers.map((item, index) => {
    if (!isRecord(item)) throw new Error(`index.json.papers[${index}] 必须是对象`);
    const { paperId, year, title, province, questionIds, materialIds } = item;
    if (typeof paperId !== "string" || paperId.length === 0) {
      throw new Error(`index.json.papers[${index}].paperId 非法`);
    }
    if (typeof year !== "number" || !Number.isInteger(year)) {
      throw new Error(`index.json.papers[${index}].year 非法`);
    }
    if (typeof title !== "string" || title.length === 0) {
      throw new Error(`index.json.papers[${index}].title 非法`);
    }
    if (
      typeof province !== "string" ||
      !(SHENLUN_BANK_PROVINCES as readonly string[]).includes(province)
    ) {
      throw new Error(
        `index.json.papers[${index}].province 非法：${String(province)}`,
      );
    }
    if (!Array.isArray(questionIds) || !questionIds.every((v) => typeof v === "string")) {
      throw new Error(`index.json.papers[${index}].questionIds 非法`);
    }
    if (!Array.isArray(materialIds) || !materialIds.every((v) => typeof v === "string")) {
      throw new Error(`index.json.papers[${index}].materialIds 非法`);
    }
    return {
      paperId,
      year,
      title,
      province: province as ShenlunBankProvince,
      questionIds: questionIds as string[],
      materialIds: materialIds as string[],
    };
  });
}

const DISPLAY_SOURCE_KIND_SET = new Set<string>(
  SHENLUN_BANK_DISPLAY_SOURCE_KINDS,
);

function readDisplaySourceKind(
  value: unknown,
  where: string,
): ShenlunBankDisplaySourceKind {
  if (typeof value !== "string" || !DISPLAY_SOURCE_KIND_SET.has(value)) {
    throw new Error(`${where} 非法来源类型：${String(value)}`);
  }
  return value as ShenlunBankDisplaySourceKind;
}

function readProvenanceFile(
  value: unknown,
  where: string,
): ShenlunBankProvenanceFile {
  if (!isRecord(value)) throw new Error(`${where} 必须是对象`);
  if (value.kind !== "docx" && value.kind !== "json" && value.kind !== "pdf") {
    throw new Error(`${where}.kind 非法：${String(value.kind)}`);
  }
  if (typeof value.name !== "string" || value.name.trim().length === 0) {
    throw new Error(`${where}.name 为空`);
  }
  if (
    value.status !== "verified" &&
    value.status !== "missing" &&
    value.status !== "not-hashed"
  ) {
    throw new Error(`${where}.status 非法：${String(value.status)}`);
  }
  const bytes = value.bytes;
  if (
    bytes !== null &&
    (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0)
  ) {
    throw new Error(`${where}.bytes 非法`);
  }
  const sha = value.sha256;
  if (
    sha !== null &&
    (typeof sha !== "string" || !/^[a-f0-9]{64}$/u.test(sha))
  ) {
    throw new Error(`${where}.sha256 必须是 64 位小写 hex 或 null`);
  }
  const checkedAt = value.checkedAt;
  if (checkedAt !== null && typeof checkedAt !== "string") {
    throw new Error(`${where}.checkedAt 必须是字符串或 null`);
  }
  if (value.status === "verified" && (bytes === null || sha === null || checkedAt === null)) {
    throw new Error(`${where} status=verified 必须同时有 bytes / sha256 / checkedAt`);
  }
  return {
    kind: value.kind,
    name: value.name,
    bytes,
    sha256: sha,
    checkedAt,
    status: value.status,
  };
}

function readPaperOverride(
  value: unknown,
  where: string,
): ShenlunBankPaperProvenance {
  if (!isRecord(value)) throw new Error(`${where} 必须是对象`);
  if (typeof value.displayName !== "string" || value.displayName.trim().length === 0) {
    throw new Error(`${where}.displayName 为空`);
  }
  const sourceKind =
    value.sourceKind === undefined
      ? undefined
      : readDisplaySourceKind(value.sourceKind, `${where}.sourceKind`);
  const answerSourceKind =
    value.answerSourceKind === undefined
      ? undefined
      : readDisplaySourceKind(value.answerSourceKind, `${where}.answerSourceKind`);
  const notes =
    value.notes === undefined || value.notes === null
      ? null
      : typeof value.notes === "string"
        ? value.notes
        : (() => {
            throw new Error(`${where}.notes 必须是字符串或 null`);
          })();
  const files =
    value.files === undefined
      ? undefined
      : Array.isArray(value.files)
        ? value.files.map((file, index) =>
            readProvenanceFile(file, `${where}.files[${index}]`),
          )
        : (() => {
            throw new Error(`${where}.files 必须是数组`);
          })();
  return {
    ...(sourceKind ? { sourceKind } : {}),
    ...(answerSourceKind ? { answerSourceKind } : {}),
    displayName: value.displayName,
    notes,
    ...(files ? { files } : {}),
  };
}

function readProvinceProvenance(
  province: ShenlunBankProvince,
  value: unknown,
  where: string,
): ShenlunBankProvenance {
  if (!isRecord(value)) throw new Error(`${where} 必须是对象`);
  if (typeof value.displayName !== "string" || value.displayName.trim().length === 0) {
    throw new Error(`${where}.displayName 为空`);
  }
  if (typeof value.rightsNote !== "string" || value.rightsNote.trim().length === 0) {
    throw new Error(`${where}.rightsNote 为空`);
  }
  if (!Array.isArray(value.missingYears) || value.missingYears.some((year) => typeof year !== "number")) {
    throw new Error(`${where}.missingYears 必须是数字数组`);
  }
  if (!Array.isArray(value.files)) {
    throw new Error(`${where}.files 必须是数组`);
  }
  const files = value.files.map((file, index) =>
    readProvenanceFile(file, `${where}.files[${index}]`),
  );
  const paperOverrides = isRecord(value.paperOverrides)
    ? Object.fromEntries(
        Object.entries(value.paperOverrides).map(([paperId, override]) => [
          paperId,
          readPaperOverride(override, `${where}.paperOverrides.${paperId}`),
        ]),
      )
    : undefined;
  return {
    province,
    sourceKind: readDisplaySourceKind(value.sourceKind, `${where}.sourceKind`),
    displayName: value.displayName,
    rightsNote: value.rightsNote,
    notes:
      value.notes === undefined || value.notes === null
        ? null
        : typeof value.notes === "string"
          ? value.notes
          : (() => {
              throw new Error(`${where}.notes 必须是字符串或 null`);
            })(),
    missingYears: value.missingYears,
    files,
    ...(paperOverrides ? { paperOverrides } : {}),
  };
}

function readSources(file: string): Partial<
  Record<ShenlunBankProvince, ShenlunBankProvenance>
> {
  const raw = readJson(file);
  if (!isRecord(raw)) throw new Error("sources.json 必须是对象");
  if (raw.schemaVersion !== 1 && raw.schemaVersion !== 2) {
    throw new Error("sources.json schemaVersion 必须为 1 或 2");
  }
  if (!Array.isArray(raw.volumes)) throw new Error("sources.json.volumes 必须是数组");
  if (raw.schemaVersion === 1) {
    console.log(`[bank] 来源册 ${raw.volumes.length} 个；sources.json v1 无 provenance`);
    return {};
  }
  if (!isRecord(raw.provenance)) {
    throw new Error("sources.json v2 缺少 provenance");
  }
  const provenance: Partial<Record<ShenlunBankProvince, ShenlunBankProvenance>> = {};
  for (const province of SHENLUN_BANK_PROVINCES) {
    provenance[province] = readProvinceProvenance(
      province,
      raw.provenance[province],
      `sources.json.provenance.${province}`,
    );
  }
  console.log(
    `[bank] 来源册 ${raw.volumes.length} 个；provenance ${Object.keys(provenance).length} 省`,
  );
  return provenance;
}

function diffText(before: string | null, after: string | null): string {
  if (before === after) return "不变";
  if (before === null) return "新增";
  if (after === null) return "删除";
  return "变更";
}

function previousHash(paperId: string, questionId: string): string | null {
  const file = path.join(OUT_DIR, "questions", paperId, `${questionId}.json`);
  if (!existsSync(file)) return null;
  const raw = readJson(file);
  if (!isRecord(raw) || !isRecord(raw.question)) return null;
  try {
    return computeShenlunQuestionHash(raw.question as unknown as ShenlunQuestion);
  } catch {
    return null;
  }
}

/** 2025 基线：paper.json 解析后的 questionId → hash / question */
function readFidelityBaseline(): Map<string, { hash: string; question: ShenlunQuestion }> {
  const map = new Map<string, { hash: string; question: ShenlunQuestion }>();
  if (!existsSync(PAPER_JSON)) return map;
  const parsed = parseShenlunPaper(readJson(PAPER_JSON));
  if (!parsed.ok || parsed.paper === null) {
    throw new Error(`paper.json 解析失败：${parsed.errors.join("；")}`);
  }
  for (const question of parsed.paper.questions) {
    map.set(question.questionId, {
      hash: computeShenlunQuestionHash(question),
      question,
    });
  }
  return map;
}

function collectSourceFiles(): string[] {
  const files: string[] = [];
  const add = (file: string): void => {
    if (existsSync(file)) files.push(file);
  };
  add(path.join(SRC_DIR, "sources.json"));
  add(path.join(SRC_DIR, "index.json"));
  const papersDir = path.join(SRC_DIR, "papers");
  if (existsSync(papersDir)) {
    for (const name of readdirSync(papersDir).sort()) {
      if (name.endsWith(".json")) add(path.join(papersDir, name));
    }
  }
  const questionsDir = path.join(SRC_DIR, "questions");
  if (existsSync(questionsDir)) {
    for (const name of readdirSync(questionsDir).sort()) {
      if (name.endsWith(".json")) add(path.join(questionsDir, name));
    }
  }
  return files;
}

function listJsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (!existsSync(path.join(SRC_DIR, "index.json"))) {
    console.error(`缺少 ${path.relative(ROOT, path.join(SRC_DIR, "index.json"))}。`);
    console.error("本命令只从真实题库源生成产物，不会创建示例题或 mock 内容。");
    process.exitCode = 1;
    return;
  }

  const provenance = readSources(path.join(SRC_DIR, "sources.json"));
  const index = readIndex(path.join(SRC_DIR, "index.json"));

  const errors: string[] = [];
  const papers: ShenlunBankPaperSource[] = [];
  const entries: ShenlunBankQuestion[] = [];
  const evidenceByQuestion = new Map<string, { total: number; hits: number }>();
  const expectedQuestionFiles = new Set<string>();

  for (const item of index) {
    const paperFile = path.join(SRC_DIR, "papers", `${item.paperId}.json`);
    if (!existsSync(paperFile)) {
      errors.push(`缺少卷文件：${path.relative(ROOT, paperFile)}`);
      continue;
    }
    const parsedPaper = parseShenlunBankPaperSource(readJson(paperFile));
    if (!parsedPaper.ok || parsedPaper.paper === null) {
      errors.push(...parsedPaper.errors.map((error) => `${item.paperId}: ${error}`));
      continue;
    }
    const paper = parsedPaper.paper;
    if (paper.year !== item.year) {
      errors.push(`${item.paperId}: index.year=${item.year} 与卷 year=${paper.year} 不一致`);
    }
    if (paper.title !== item.title) {
      errors.push(`${item.paperId}: index.title 与卷 title 不一致`);
    }
    if (paper.province !== item.province) {
      errors.push(
        `${item.paperId}: index.province=${item.province} 与卷 province=${paper.province} 不一致`,
      );
    }
    if (paper.materials.map((m) => m.materialId).join(",") !== item.materialIds.join(",")) {
      errors.push(`${item.paperId}: index.materialIds 与卷材料池不一致`);
    }
    if (paper.questionIds.join(",") !== item.questionIds.join(",")) {
      errors.push(`${item.paperId}: index.questionIds 与卷 questionIds 不一致`);
    }
    papers.push(paper);

    for (const questionId of paper.questionIds) {
      const questionFile = path.join(
        SRC_DIR,
        "questions",
        `${paper.paperId}-${questionId}.json`,
      );
      expectedQuestionFiles.add(path.basename(questionFile));
      if (!existsSync(questionFile)) {
        errors.push(`缺少单题文件：${path.relative(ROOT, questionFile)}`);
        continue;
      }
      const parsedQuestion = parseShenlunBankQuestionSource(readJson(questionFile));
      if (!parsedQuestion.ok || parsedQuestion.source === null) {
        errors.push(
          ...parsedQuestion.errors.map(
            (error) => `${paper.paperId}/${questionId}: ${error}`,
          ),
        );
        continue;
      }
      const built = buildShenlunBankQuestion(parsedQuestion.source, paper);
      evidenceByQuestion.set(`${paper.paperId}/${questionId}`, {
        total: built.evidenceTotal,
        hits: built.evidenceHits,
      });
      if (!built.ok || built.entry === null) {
        errors.push(...built.errors);
        continue;
      }
      entries.push(built.entry);
    }
  }

  // 源目录里不应有未声明的单题文件
  for (const name of listJsonFiles(path.join(SRC_DIR, "questions"))) {
    if (!expectedQuestionFiles.has(name)) {
      errors.push(`未声明的单题文件：questions/${name}`);
    }
  }

  errors.push(...validateShenlunBankEntries(entries));

  // 2025 往返保真
  const baseline = readFidelityBaseline();
  if (baseline.size > 0) {
    const fidelityEntries = entries.filter((entry) => entry.paperId === FIDELITY_PAPER_ID);
    for (const entry of fidelityEntries) {
      const base = baseline.get(entry.question.questionId);
      if (!base) {
        errors.push(
          `${entry.questionKey}: paper.json 没有对应题，无法做保真断言`,
        );
        continue;
      }
      const hash = computeShenlunBankQuestionHash(entry);
      if (hash !== base.hash) {
        errors.push(
          `${entry.questionKey}: questionHash ${hash.slice(0, 12)} ≠ paper.json 基线 ${base.hash.slice(0, 12)}`,
        );
      }
      if (JSON.stringify(entry.question) !== JSON.stringify(base.question)) {
        errors.push(`${entry.questionKey}: question 深度不等于 paper.json`);
      }
    }
    if (fidelityEntries.length !== baseline.size) {
      errors.push(
        `2025 卷收录 ${fidelityEntries.length} 题，paper.json 有 ${baseline.size} 题`,
      );
    }
  }

  if (errors.length > 0) {
    console.error(`题库校验失败（${errors.length} 项）：`);
    for (const error of errors) console.error(`  ✗ ${error}`);
    process.exitCode = 1;
    return;
  }

  const paperOutputs: ShenlunBankPaper[] = papers.map((paper) => {
    const paperEntries = entries.filter((entry) => entry.paperId === paper.paperId);
    return buildShenlunBankPaper(paper, paperEntries);
  });

  const sourceFiles = collectSourceFiles();
  const builtAtMs = sourceFiles.reduce(
    (max, file) => Math.max(max, statSync(file).mtimeMs),
    0,
  );
  const builtAt = new Date(builtAtMs).toISOString();
  const sourceHash = sha256(
    sourceFiles
      .map((file) => `${path.relative(SRC_DIR, file)}\u0000${readFileSync(file, "utf8")}`)
      .join("\u0000"),
  );

  const manifest = buildShenlunBankManifest(entries, paperOutputs, {
    builtAt,
    sourceHash,
    provenance,
  });

  console.log(
    `[bank] 省份：${SHENLUN_BANK_PROVINCES.map((province) => {
      const counts = manifest.counts.byProvince[province];
      return `${province} ${counts.papers} 卷 / ${counts.questions} 题 / 完整 ${counts.completePapers}`;
    }).join("；")}`,
  );
  console.log(
    `[bank] 卷 ${manifest.counts.papers}（完整 ${manifest.counts.completePapers} / 部分 ${manifest.counts.partialPapers}）；题 ${manifest.counts.questions}`,
  );
  console.log(
    `[bank] 题型分布：${Object.entries(manifest.counts.byQuestionType)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => `${type} ${count}`)
      .join(" / ")}`,
  );
  console.log(
    `[bank] 年份分布：${Object.entries(manifest.counts.byYear)
      .map(([year, count]) => `${year} ${count}`)
      .join(" / ")}`,
  );
  console.log(`[bank] builtAt ${builtAt}`);
  console.log(`[bank] sourceHash ${sourceHash.slice(0, 16)}`);

  console.log("");
  console.log("题号 | 题型 | 字数 | 材料 | 要点 | 证据 | hash | 对照");
  for (const item of manifest.questions) {
    const questionId = item.questionKey.split("/")[1] ?? "";
    const stats = evidenceByQuestion.get(item.questionKey);
    const hash = item.questionHash;
    const previous = previousHash(item.paperId, questionId);
    const base = baseline.get(questionId);
    const parts: string[] = [];
    if (base && item.paperId === FIDELITY_PAPER_ID) {
      parts.push(base.hash === hash ? "基线=相同" : "基线=不同");
      parts.push(base.question.questionId === questionId ? "深度=相同" : "深度=不同");
    }
    parts.push(
      previous === null
        ? "产物=新增"
        : previous === hash
          ? "产物=不变"
          : "产物=变更",
    );
    const evidence = stats ? `${stats.hits}/${stats.total}` : "—";
    console.log(
      `${item.questionKey} | ${item.questionType} | ${item.wordLimitLabel ?? "—"} | ${item.materialIds.length} | ${item.pointIds.length + item.criterionIds.length} | ${evidence} | ${hash.slice(0, 12)} | ${parts.join(" ")}`,
    );
  }
  console.log("");

  if (args.dryRun) {
    console.log("[bank] --dry-run：未写盘");
    return;
  }

  const outQuestionsDir = path.join(OUT_DIR, "questions");
  const outPapersDir = path.join(OUT_DIR, "papers");
  mkdirSync(outQuestionsDir, { recursive: true });
  mkdirSync(outPapersDir, { recursive: true });

  let removed = 0;
  const expectedPapers = new Set(paperOutputs.map((paper) => `${paper.paperId}.json`));
  for (const name of listJsonFiles(outPapersDir)) {
    if (!expectedPapers.has(name)) {
      rmSync(path.join(outPapersDir, name));
      removed += 1;
    }
  }
  const expectedQuestionDirs = new Set(paperOutputs.map((paper) => paper.paperId));
  for (const name of readdirSync(outQuestionsDir)) {
    if (!expectedQuestionDirs.has(name)) {
      rmSync(path.join(outQuestionsDir, name), { recursive: true, force: true });
      removed += 1;
    }
  }

  for (const paper of paperOutputs) {
    const paperDir = path.join(outQuestionsDir, paper.paperId);
    mkdirSync(paperDir, { recursive: true });
    const expected = new Set(
      paper.questionKeys.map((key) => `${key.split("/")[1] ?? ""}.json`),
    );
    for (const name of listJsonFiles(paperDir)) {
      if (!expected.has(name)) {
        rmSync(path.join(paperDir, name));
        removed += 1;
      }
    }
  }

  writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  for (const paper of paperOutputs) {
    writeFileSync(
      path.join(outPapersDir, `${paper.paperId}.json`),
      `${JSON.stringify(paper, null, 2)}\n`,
    );
  }
  for (const entry of entries) {
    writeFileSync(
      path.join(
        outQuestionsDir,
        entry.paperId,
        `${entry.question.questionId}.json`,
      ),
      `${JSON.stringify(entry, null, 2)}\n`,
    );
  }

  console.log(
    `[bank] 写入 manifest.json / papers ${paperOutputs.length} / questions ${entries.length}${removed > 0 ? `；清理旧产物 ${removed}` : ""}`,
  );
}

try {
  main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
