#!/usr/bin/env node
/**
 * 教程内容校验入口（T9.2 / T10.2）
 *
 *   npm run tutorial:verify                          # 资料分析（旧行为，17 条）
 *   npm run tutorial:verify -- --tutorial yanyu      # 言语
 *   npm run tutorial:verify -- --tutorial xingshi    # 形式逻辑
 *   npm run tutorial:verify -- --tutorial all        # 全部注册教程
 *   npm run tutorial:verify -- --json
 *   npm run tutorial:verify -- --content-dir /path/to/content
 *
 * 以 manifest 为准，不写死 42：部分导入时校验磁盘上真实的页数。
 */
import katex from "katex";
import {
  DEFAULT_CONTENT_DIR,
  adaptLatexForDark,
  formatTutorialVerify,
  getTutorialDefinition,
  listTutorialDefinitions,
  tutorialContentDir,
  verifyTutorial,
} from "@kg/tutorial";
import type { TutorialVerifyResult } from "@kg/tutorial";

interface Args {
  json: boolean;
  contentDir?: string;
  tutorial?: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") {
      args.json = true;
    } else if (arg === "--content-dir") {
      const value = argv[i + 1];
      if (!value) throw new Error("--content-dir 需要一个路径");
      args.contentDir = value;
      i += 1;
    } else if (arg === "--tutorial") {
      const value = argv[i + 1];
      if (!value) throw new Error("--tutorial 需要 ziliaofenxi | yanyu | xingshi | all");
      args.tutorial = value;
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run tutorial:verify [-- --tutorial ziliaofenxi|yanyu|xingshi|all] [--json] [--content-dir <path>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

function checkFormula(latex: string): string | null {
  try {
    katex.renderToString(adaptLatexForDark(latex), {
      throwOnError: true,
      strict: false,
      trust: true,
      displayMode: true,
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const args = parseArgs(process.argv.slice(2));

const targets: Array<{ key: string; contentDir: string }> = [];
if (args.contentDir) {
  targets.push({ key: args.tutorial ?? "custom", contentDir: args.contentDir });
} else {
  const requested = args.tutorial ?? "ziliaofenxi";
  const registered = listTutorialDefinitions().map((definition) => definition.key);
  const keys =
    requested === "all"
      ? registered
      : registered.includes(requested)
        ? [requested]
        : null;
  if (!keys) {
    throw new Error(
      `未知教程：${requested}（可选 ${registered.join(" | ")} | all）`,
    );
  }
  for (const key of keys) {
    const definition = getTutorialDefinition(key);
    targets.push({
      key,
      contentDir: definition ? tutorialContentDir(definition) : DEFAULT_CONTENT_DIR,
    });
  }
}

const results: Array<{ key: string; result: TutorialVerifyResult }> = targets.map(
  (target) => ({
    key: target.key,
    result: verifyTutorial({
      contentDir: target.contentDir,
      checkFormula,
    }),
  }),
);

if (args.json) {
  if (results.length === 1) {
    console.log(JSON.stringify(results[0]?.result ?? null, null, 2));
  } else {
    console.log(
      JSON.stringify(
        Object.fromEntries(results.map((item) => [item.key, item.result])),
        null,
        2,
      ),
    );
  }
} else {
  for (const item of results) {
    if (results.length > 1) {
      console.log(`\n===== ${item.key} =====`);
    }
    console.log(formatTutorialVerify(item.result));
  }
}

process.exit(results.every((item) => item.result.ok) ? 0 : 1);
