#!/usr/bin/env node
/**
 * 教程内容校验入口（T9.2）
 *
 *   npm run tutorial:verify
 *   npm run tutorial:verify -- --json
 *   npm run tutorial:verify -- --content-dir /path/to/ziliaofenxi
 *
 * 以 manifest 为准，不写死 42：部分导入时校验磁盘上真实的页数。
 * 全量导入后（T9.1 --all）同一命令会校验 42 页。
 */
import katex from "katex";
import {
  adaptLatexForDark,
  formatTutorialVerify,
  verifyTutorial,
} from "@kg/tutorial";

interface Args {
  json: boolean;
  contentDir?: string;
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
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run tutorial:verify [-- --json] [--content-dir <path>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const result = verifyTutorial({
  contentDir: args.contentDir,
  checkFormula: (latex) => {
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
  },
});

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(formatTutorialVerify(result));
}

process.exit(result.ok ? 0 : 1);
