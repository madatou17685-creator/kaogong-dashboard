#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildKetuiTutorial } from "@kg/tutorial/ketui";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");

const summary = buildKetuiTutorial({
  contentDir: path.join(ROOT, "content", "ketui"),
  dryRun,
});

console.log(
  `[ketui] ${dryRun ? "(dry-run) " : ""}写入 ${summary.pagesWritten} 页 · ${summary.questionCount} 题 · ${summary.optionNoteCount} 条选项诊断 · ${summary.assetCount} 张 SVG -> ${summary.contentDir}`,
);
