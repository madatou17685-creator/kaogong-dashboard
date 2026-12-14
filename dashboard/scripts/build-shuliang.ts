#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildShuliangTutorial } from "@kg/tutorial/shuliang";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dryRun = process.argv.includes("--dry-run");
const contentDir = path.join(ROOT, "content", "shuliang");

const summary = buildShuliangTutorial({ contentDir, dryRun });
console.log(
  `[build-shuliang] ${dryRun ? "(dry-run) " : ""}写入 ${summary.pagesWritten} 讲 · ${summary.questionCount} 题（识题 ${summary.recognitionTaggedCount} · 年份 ${summary.examYearCount} · 广东 ${summary.guangdongExamCount}）· ${summary.optionNoteCount} 条逐项诊断 · ${summary.stepDrillCount} 个分步微练 · ${summary.visualLabCount} 个交互教具 · ${summary.mindMapCount} 张导图 · ${summary.assetCount} 张 SVG -> ${summary.contentDir}`,
);
