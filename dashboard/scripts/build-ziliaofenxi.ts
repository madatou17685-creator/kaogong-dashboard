#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildZiliaofenxiTutorial } from "@kg/tutorial/ziliaofenxi";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");

const summary = buildZiliaofenxiTutorial({
  contentDir: path.join(ROOT, "content", "ziliaofenxi"),
  dryRun,
});

console.log(
  `[ziliaofenxi] ${dryRun ? "(dry-run) " : ""}写入 ${summary.pagesWritten} 页 · ${summary.questionCount} 题 · ${summary.optionNoteCount} 条选项诊断 · ${summary.calcInputCount} 个速算微练 · ${summary.assetCount} 张图资产 -> ${summary.contentDir}`,
);
