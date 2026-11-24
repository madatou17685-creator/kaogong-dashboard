/**
 * 一拖五（薛睿）· 内容产物生成脚本
 *
 * 用法：npm run tutorial:build:yituowu
 * 输出：content/yituowu/{outline.json,manifest.json,pages/*.json}
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildYituowuTutorial } from "../packages/tutorial/src/yituowu/build.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "content", "yituowu");

const result = buildYituowuTutorial(OUT_DIR);
console.log(
  `[yituowu] built ${result.pageCount} pages, ${result.questionCount} questions, ${result.tableCount} tables (${result.stemTableCount} stemTables) -> ${result.outDir}`,
);
