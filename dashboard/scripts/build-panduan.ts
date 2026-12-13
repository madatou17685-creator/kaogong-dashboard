import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPanduanContent } from "../packages/tutorial/src/panduan/build.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = path.resolve(__dirname, "..");

const dryRun = process.argv.includes("--dry-run");
const contentDir = path.join(DASHBOARD_ROOT, "content", "panduan");

const summary = buildPanduanContent({ contentDir, dryRun });
console.log(
  `[build-panduan] ${dryRun ? "dry-run " : ""}OK: ${summary.pagesWritten} 讲 / ${summary.questionCount} 题（识题 ${summary.recognitionTaggedCount} · 年份 ${summary.examYearCount} · 广东 ${summary.guangdongExamCount}）/ ${summary.optionNoteCount} 条逐项诊断 / ${summary.stepDrillCount} 个分步微练 / ${summary.argBlockCount} 个论证互动 / ${summary.assetCount} 张 SVG 资产 → ${summary.contentDir}`,
);
