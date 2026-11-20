#!/usr/bin/env node
/**
 * 申论小题方法模型构建器（M63）
 *
 * 输入：packages/tutorial/src/shenlun-method-models/<paperId>/<questionId>.json
 *       + content/shenlun/bank/questions/<paperId>/<questionId>.json（题库快照）
 * 输出：content/shenlun/method-models/{manifest.json,<paperId>/<questionId>.json}
 *
 * 只做 IO；结构校验、quote/point/reference 命中全部在
 * @kg/tutorial/shenlun-method-model.ts。校验失败直接非零退出，不写半成品。
 */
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
  SHENLUN_METHOD_MODEL_SCHEMA_VERSION,
  validateShenlunMethodModel,
  type ShenlunMethodModelArtifact,
  type ShenlunMethodModelManifest,
  type ShenlunMethodModelManifestEntry,
} from "@kg/tutorial/shenlun-method-model";
import { computeShenlunBankQuestionHash } from "@kg/tutorial/shenlun-bank";
import {
  readShenlunBankPaper,
  readShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank-io";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(
  ROOT,
  "packages",
  "tutorial",
  "src",
  "shenlun-method-models",
);
const OUT_DIR = path.join(ROOT, "content", "shenlun", "method-models");

interface Args {
  dryRun: boolean;
}

interface ModelFile {
  file: string;
  paperId: string;
  questionId: string;
  mtimeMs: number;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { dryRun: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run shenlun:method:build [-- --dry-run]",
          "",
          "输入：packages/tutorial/src/shenlun-method-models/**/*.json",
          "输出：content/shenlun/method-models/{manifest.json,<paperId>/<questionId>.json}",
          "",
          "  --dry-run  只校验并打印统计，不写盘",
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

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function listModelFiles(dir: string): ModelFile[] {
  if (!existsSync(dir)) {
    throw new Error(
      `方法模型源目录不存在：${path.relative(ROOT, dir)}`,
    );
  }
  const files: ModelFile[] = [];
  for (const paperId of readdirSync(dir, { withFileTypes: true })) {
    if (!paperId.isDirectory()) continue;
    const paperDir = path.join(dir, paperId.name);
    for (const entry of readdirSync(paperDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
      const questionId = entry.name.slice(0, -".json".length);
      const file = path.join(paperDir, entry.name);
      files.push({
        file,
        paperId: paperId.name,
        questionId,
        mtimeMs: statSync(file).mtimeMs,
      });
    }
  }
  return files.sort((a, b) =>
    `${a.paperId}/${a.questionId}`.localeCompare(`${b.paperId}/${b.questionId}`),
  );
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const files = listModelFiles(SRC_DIR);
  if (files.length === 0) {
    throw new Error("没有找到任何方法模型 JSON。");
  }

  const builtAt = new Date(
    Math.max(...files.map((entry) => entry.mtimeMs)),
  ).toISOString();
  const artifacts: Array<{
    entry: ModelFile;
    artifact: ShenlunMethodModelArtifact;
    manifestEntry: ShenlunMethodModelManifestEntry;
  }> = [];
  const errors: string[] = [];

  for (const entry of files) {
    const questionResult = readShenlunBankQuestion(
      entry.paperId,
      entry.questionId,
    );
    if (questionResult.data === null) {
      errors.push(
        `${entry.paperId}/${entry.questionId}: ${questionResult.error}`,
      );
      continue;
    }
    const paperResult = readShenlunBankPaper(entry.paperId);
    if (paperResult.data === null) {
      errors.push(`${entry.paperId}/${entry.questionId}: ${paperResult.error}`);
      continue;
    }

    let raw: unknown;
    try {
      raw = readJson(entry.file);
    } catch (error) {
      errors.push(
        `${entry.paperId}/${entry.questionId}: JSON 解析失败（${
          error instanceof Error ? error.message : String(error)
        }）`,
      );
      continue;
    }

    const result = validateShenlunMethodModel(raw, {
      question: questionResult.data,
      paper: paperResult.data,
    });
    if (!result.ok || result.model === null) {
      for (const message of result.errors) {
        errors.push(`${entry.paperId}/${entry.questionId}: ${message}`);
      }
      continue;
    }

    const model = result.model;
    const questionHash = computeShenlunBankQuestionHash(questionResult.data);
    const artifact: ShenlunMethodModelArtifact = {
      schemaVersion: SHENLUN_METHOD_MODEL_SCHEMA_VERSION,
      builtAt,
      questionHash,
      rubricVersion: questionResult.data.question.rubric.rubricVersion,
      model,
    };
    const manifestEntry: ShenlunMethodModelManifestEntry = {
      questionKey: `${entry.paperId}/${entry.questionId}`,
      paperId: entry.paperId,
      questionId: entry.questionId,
      questionType: model.questionType,
      methodVersion: model.methodVersion,
      questionHash: artifact.questionHash,
      rubricVersion: artifact.rubricVersion,
    };
    artifacts.push({ entry, artifact, manifestEntry });

    console.log(
      [
        `✓ ${manifestEntry.questionKey}`,
        `${model.questionType}`,
        `候选 ${model.candidates.length}`,
        `桶 ${model.buckets.length}`,
        `锚点 ${model.referenceAnchors.length}`,
        `hash ${artifact.questionHash.slice(0, 12)}…`,
      ].join(" · "),
    );
  }

  if (errors.length > 0) {
    console.error("\n方法模型校验失败：");
    for (const error of errors) console.error(`  ✗ ${error}`);
    process.exitCode = 1;
    return;
  }

  const byQuestionType: Record<string, number> = {};
  for (const item of artifacts) {
    byQuestionType[item.manifestEntry.questionType] =
      (byQuestionType[item.manifestEntry.questionType] ?? 0) + 1;
  }
  const manifest: ShenlunMethodModelManifest = {
    schemaVersion: SHENLUN_METHOD_MODEL_SCHEMA_VERSION,
    builtAt,
    counts: {
      models: artifacts.length,
      byQuestionType,
    },
    models: artifacts.map((item) => item.manifestEntry),
  };

  if (args.dryRun) {
    console.log(
      `\n[dry-run] ${artifacts.length} 个模型通过校验；未写盘。`,
    );
    return;
  }

  rmSync(OUT_DIR, { recursive: true, force: true });
  for (const item of artifacts) {
    const dir = path.join(OUT_DIR, item.entry.paperId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, `${item.entry.questionId}.json`),
      `${JSON.stringify(item.artifact, null, 2)}\n`,
      "utf8",
    );
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `\n写入 ${path.relative(ROOT, OUT_DIR)}：${artifacts.length} 个模型。`,
  );
}

main();
