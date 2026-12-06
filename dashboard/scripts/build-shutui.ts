#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildShutuiTutorial } from "@kg/tutorial/shutui";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");

const summary = buildShutuiTutorial({
  contentDir: path.join(ROOT, "content", "shutui"),
  dryRun,
});

console.log(
  `[shutui] ${dryRun ? "(dry-run) " : ""}写入 ${summary.pagesWritten} 页 · ${summary.questionCount} 题 · ${summary.optionNoteCount} 条选项诊断 · ${summary.assetCount} 张 SVG -> ${summary.contentDir}`,
);
