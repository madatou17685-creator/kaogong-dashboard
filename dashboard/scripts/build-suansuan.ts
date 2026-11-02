#!/usr/bin/env node
/**
 * 速算题库构建 IO 壳（M20 SS1）
 *
 * 职责：复制源文件 + 计算 SHA-256 → 调 Python 提取 → 读 raw → 纯函数构建 →
 *       原子写 bank.json / manifest.json / review.md。
 *
 * 用法：
 *   npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"
 *   npm run suansuan:build -- --no-extract
 *   npm run suansuan:build -- --dry-run
 *   npm run suansuan:build -- --source "…" --refresh-source
 *   npm run suansuan:build -- --help
 *
 * 退出码：0 成功；1 校验/答案对照失败；2 源目录或 Python/PyMuPDF 缺失。
 */
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  BUILD_COMMAND,
  buildBank,
  hasBuildErrors,
  validateRaw,
  type BuildIssue,
  type RawBank,
} from "./lib/suansuan-build.ts";
import type {
  SuansuanManifestSourceFile,
  SuansuanSourceRole,
} from "../packages/suansuan/src/types.ts";

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, "content", "suansuan");
const LOCAL_SOURCE = path.join(CONTENT, "source");
const RAW_DIR = path.join(CONTENT, "raw");
const RAW_PATH = path.join(RAW_DIR, "raw.json");
const ISSUES_PATH = path.join(RAW_DIR, "issues.json");
const BANK_PATH = path.join(CONTENT, "bank.json");
const MANIFEST_PATH = path.join(CONTENT, "manifest.json");
const REVIEW_PATH = path.join(CONTENT, "review.md");
const DEFAULT_SOURCE =
  "/Users/faust/Downloads/考公资料/速算练习";

interface Args {
  source: string | null;
  refreshSource: boolean;
  noExtract: boolean;
  dryRun: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    source: null,
    refreshSource: false,
    noExtract: false,
    dryRun: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--source") {
      const next = argv[index + 1];
      if (next === undefined) throw new Error("--source 需要一个目录");
      args.source = next;
      index += 1;
    } else if (value?.startsWith("--source=")) {
      args.source = value.slice("--source=".length);
    } else if (value === "--refresh-source") {
      args.refreshSource = true;
    } else if (value === "--no-extract") {
      args.noExtract = true;
    } else if (value === "--dry-run") {
      args.dryRun = true;
    } else if (value === "--help" || value === "-h") {
      args.help = true;
    } else {
      throw new Error(`未知参数：${value}`);
    }
  }
  return args;
}

function printHelp(): void {
  console.log(
    [
      "用法：npm run suansuan:build -- [选项]",
      "",
      "  --source <目录>      源目录（首次构建必需；含 61期/、62期/）",
      "  --refresh-source     强制重新复制源文件到 content/suansuan/source",
      "  --no-extract         复用已有 content/suansuan/raw/raw.json",
      "  --dry-run            只打印报告，不写 bank/manifest/review",
      "  --help               显示帮助",
      "",
      `默认源目录：${DEFAULT_SOURCE}`,
      `构建命令：${BUILD_COMMAND}`,
      "",
      "退出码：0 成功；1 校验/答案对照失败；2 源目录或 Python/PyMuPDF 缺失。",
    ].join("\n"),
  );
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listFiles(root: string): string[] {
  const result: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === ".DS_Store" || entry.name.startsWith("._")) continue;
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) result.push(full);
    }
  };
  walk(root);
  return result.sort();
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

function roleOf(relativePath: string): SuansuanSourceRole {
  const name = path.basename(relativePath);
  const parts = relativePath.split("/");
  if (name.toLowerCase().endsWith(".html")) return "html";
  if (parts.includes("答案")) return "answer";
  if (name.includes("作业")) return "workbook";
  return "handout";
}

interface SourceSnapshot {
  root: string;
  files: SuansuanManifestSourceFile[];
  copied: boolean;
}

function snapshotLocalSource(): SourceSnapshot {
  if (!existsSync(LOCAL_SOURCE)) {
    throw new Error(`本地源目录不存在：${LOCAL_SOURCE}`);
  }
  const files: SuansuanManifestSourceFile[] = [];
  for (const file of listFiles(LOCAL_SOURCE)) {
    const relative = toPosix(path.relative(LOCAL_SOURCE, file));
    const buffer = readFileSync(file);
    files.push({
      path: relative,
      sha256: createHash("sha256").update(buffer).digest("hex"),
      bytes: buffer.byteLength,
      role: roleOf(relative),
    });
  }
  return { root: LOCAL_SOURCE, files, copied: false };
}

function copySource(sourceRoot: string, refresh: boolean): SourceSnapshot {
  if (!existsSync(sourceRoot) || !statSync(sourceRoot).isDirectory()) {
    throw new Error(`源目录不存在：${sourceRoot}`);
  }
  if (path.resolve(sourceRoot) === path.resolve(LOCAL_SOURCE)) {
    throw new Error("--source 不能指向本地副本 content/suansuan/source");
  }
  const localExists =
    existsSync(LOCAL_SOURCE) && listFiles(LOCAL_SOURCE).length > 0;
  if (localExists && !refresh) {
    return { ...snapshotLocalSource(), copied: false };
  }
  if (refresh && existsSync(LOCAL_SOURCE)) {
    rmSync(LOCAL_SOURCE, { recursive: true, force: true });
  }
  const sourceFiles = listFiles(sourceRoot);
  if (sourceFiles.length === 0) {
    throw new Error(`源目录为空：${sourceRoot}`);
  }
  for (const file of sourceFiles) {
    const relative = path.relative(sourceRoot, file);
    const target = path.join(LOCAL_SOURCE, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(file, target);
  }
  return { ...snapshotLocalSource(), copied: true };
}

function validateSource(files: readonly SuansuanManifestSourceFile[]): string[] {
  const problems: string[] = [];
  const pdfs = files.filter((file) => file.path.toLowerCase().endsWith(".pdf"));
  const htmls = files.filter((file) => file.role === "html");
  const answers = files.filter((file) => file.role === "answer");
  const workbooks = files.filter((file) => file.role === "workbook");
  const handouts = files.filter((file) => file.role === "handout");
  if (files.length !== 32) problems.push(`源文件 ${files.length} 份，期望 32 份`);
  if (pdfs.length !== 31) problems.push(`PDF ${pdfs.length} 份，期望 31 份`);
  if (htmls.length !== 1) problems.push(`HTML ${htmls.length} 份，期望 1 份`);
  if (answers.length !== 27) problems.push(`答案 PDF ${answers.length} 份，期望 27 份`);
  if (workbooks.length !== 2) problems.push(`作业 PDF ${workbooks.length} 份，期望 2 份`);
  if (handouts.length !== 2) problems.push(`讲义 PDF ${handouts.length} 份，期望 2 份`);
  return problems;
}

function runExtractor(sourceRoot: string): void {
  mkdirSync(RAW_DIR, { recursive: true });
  const script = path.join(ROOT, "scripts", "lib", "suansuan", "extract.py");
  const result = spawnSync(
    "python3",
    ["-I", script, "--source", sourceRoot, "--out", RAW_DIR],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (result.error) {
    throw Object.assign(
      new Error(
        `无法启动 python3：${result.error.message}。请确认已安装 Python 3 + PyMuPDF，见 scripts/lib/suansuan/README.md`,
      ),
      { exitCode: 2 },
    );
  }
  if (result.stdout.trim().length > 0) console.log(result.stdout.trim());
  if (result.status === 2) {
    if (result.stderr.trim().length > 0) console.error(result.stderr.trim());
    process.exitCode = 2;
    throw Object.assign(new Error("Python/PyMuPDF 缺失"), { exitCode: 2 });
  }
  if (result.status !== 0) {
    if (result.stderr.trim().length > 0) console.error(result.stderr.trim());
    throw Object.assign(new Error(`Python 提取失败（exit ${result.status}）`), {
      exitCode: 1,
    });
  }
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

function readIssues(): { errors: number; warnings: number } {
  if (!existsSync(ISSUES_PATH)) return { errors: 0, warnings: 0 };
  const value = readJson(ISSUES_PATH);
  if (!isRecord(value)) return { errors: 0, warnings: 0 };
  const errors = Array.isArray(value["errors"]) ? value["errors"].length : 0;
  const warnings = Array.isArray(value["warnings"]) ? value["warnings"].length : 0;
  return { errors, warnings };
}

function writeAtomic(file: string, content: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, file);
}

function printIssues(issues: readonly BuildIssue[]): void {
  for (const issue of issues) {
    const prefix = issue.level === "error" ? "✗" : "○";
    const scope = issue.setId ? ` ${issue.setId}` : "";
    console.log(`${prefix} ${issue.code}${scope}：${issue.message}`);
  }
}

function printReport(
  snapshot: SourceSnapshot,
  raw: RawBank,
  result: ReturnType<typeof buildBank>,
  issueCounts: { errors: number; warnings: number },
): void {
  const { manifest, bank } = result;
  console.log("");
  console.log("─".repeat(72));
  console.log("速算题库构建报告");
  console.log(
    `源文件：${snapshot.files.length} 份（handout ${snapshot.files.filter((f) => f.role === "handout").length} / workbook ${snapshot.files.filter((f) => f.role === "workbook").length} / answer ${snapshot.files.filter((f) => f.role === "answer").length} / html ${snapshot.files.filter((f) => f.role === "html").length}）${snapshot.copied ? "（本次复制）" : "（复用本地副本）"}`,
  );
  console.log(
    `套：${raw.sets.length}；题：${formatCount(manifest.counts.questions)}；作答：${formatCount(manifest.counts.responses)}`,
  );
  console.log(
    `按期：61 ${manifest.counts.byCohort["61"].questions}/${manifest.counts.byCohort["61"].responses}；62 ${manifest.counts.byCohort["62"].questions}/${manifest.counts.byCohort["62"].responses}`,
  );
  console.log(
    `答案对照：matched ${manifest.keyParity.matched} + excluded ${manifest.keyParity.excluded.length} = ${manifest.keyParity.matched + manifest.keyParity.excluded.length}（期望 1,269）；missing ${manifest.keyParity.missing}；unexplained ${manifest.keyParity.unexplained}`,
  );
  for (const entry of manifest.keyParity.excluded) {
    console.log(`  - ${entry.id}：${entry.reason}`);
  }
  console.log(
    `issues：${issueCounts.errors} error / ${issueCounts.warnings} warning`,
  );
  console.log(`bankHash：${manifest.bankHash}`);
  console.log(`题目首尾：${bank.questions[0]?.id ?? "—"} … ${bank.questions.at(-1)?.id ?? "—"}`);
  console.log("─".repeat(72));
  console.log("");
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  let snapshot: SourceSnapshot;
  if (args.noExtract) {
    if (!existsSync(RAW_PATH)) {
      throw Object.assign(
        new Error(`raw.json 不存在：${RAW_PATH}（先跑 ${BUILD_COMMAND}）`),
        { exitCode: 1 },
      );
    }
    if (!existsSync(LOCAL_SOURCE)) {
      throw Object.assign(
        new Error(
          `本地源目录不存在：${LOCAL_SOURCE}（先跑 ${BUILD_COMMAND}）`,
        ),
        { exitCode: 1 },
      );
    }
    snapshot = snapshotLocalSource();
  } else {
    const sourceRoot = path.resolve(args.source ?? DEFAULT_SOURCE);
    snapshot = copySource(sourceRoot, args.refreshSource);
    const problems = validateSource(snapshot.files);
    if (problems.length > 0) {
      throw Object.assign(new Error(problems.join("；")), { exitCode: 1 });
    }
    runExtractor(snapshot.root);
  }

  const problems = validateSource(snapshot.files);
  if (problems.length > 0) {
    throw Object.assign(new Error(problems.join("；")), { exitCode: 1 });
  }

  const parsed = readJson(RAW_PATH);
  const validated = validateRaw(parsed);
  if (validated.raw === null) {
    printIssues(validated.issues);
    throw Object.assign(new Error("raw.json 校验失败"), { exitCode: 1 });
  }
  if (validated.issues.length > 0) printIssues(validated.issues);

  const result = buildBank({
    raw: validated.raw,
    sourceRoot: snapshot.root,
    sourceFiles: snapshot.files,
    generatedAt: new Date().toISOString(),
  });
  printIssues(result.issues);
  const issueCounts = readIssues();
  printReport(snapshot, validated.raw, result, issueCounts);
  if (issueCounts.errors > 0) {
    throw Object.assign(
      new Error(`issues.json 含 ${issueCounts.errors} 条 error，先修提取器`),
      { exitCode: 1 },
    );
  }
  if (hasBuildErrors(result.issues)) {
    throw Object.assign(new Error("构建校验失败"), { exitCode: 1 });
  }

  if (args.dryRun) {
    console.log("dry-run：未写 bank.json / manifest.json / review.md");
    return;
  }

  writeAtomic(BANK_PATH, `${JSON.stringify(result.bank, null, 2)}\n`);
  writeAtomic(MANIFEST_PATH, `${JSON.stringify(result.manifest, null, 2)}\n`);
  writeAtomic(REVIEW_PATH, result.review);
  console.log(`已写：${BANK_PATH}`);
  console.log(`已写：${MANIFEST_PATH}`);
  console.log(`已写：${REVIEW_PATH}`);
}

try {
  await main();
} catch (cause) {
  const message = cause instanceof Error ? cause.message : String(cause);
  console.error(`✗ ${message}`);
  const exitCode =
    typeof cause === "object" &&
    cause !== null &&
    "exitCode" in cause &&
    (cause as { exitCode?: unknown }).exitCode === 2
      ? 2
      : 1;
  process.exitCode = exitCode;
}
