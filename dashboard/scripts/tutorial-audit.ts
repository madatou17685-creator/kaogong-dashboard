#!/usr/bin/env node
/**
 * 教程源审计分发器（M11.1）
 *
 *   npm run tutorial:audit -- --tutorial yanyu
 *   npm run tutorial:audit -- --tutorial tuxing [--check]
 *   npm run tutorial:audit -- --tutorial shuliang [--check]
 *
 * yanyu：Swift + Vision OCR（scripts/audit-yanyu.ts）
 * tuxing：PyMuPDF 审计/渲染图形推理原稿（scripts/audit-tuxing.ts）
 * shuliang：数量关系 PDF 原稿与 OCR 审计（scripts/audit-shuliang.ts）
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const AUDITORS: Record<string, string> = {
  yanyu: "audit-yanyu.ts",
  tuxing: "audit-tuxing.ts",
  shuliang: "audit-shuliang.ts",
  panduan: "audit-panduan.ts",
  ziliaofenxi: "audit-ziliaofenxi.ts",
};

function printUsage(): void {
  console.log(
    [
      "用法：npm run tutorial:audit -- --tutorial <key> [--check]",
      "",
      "  yanyu        复制/审计 14 个笔记 PDF，渲染试点页 + Vision OCR",
      "  tuxing       审计/渲染图形推理 PDF 原稿",
      "  shuliang     复制/审计数量关系 17 份 PDF + 250dpi 原稿与 OCR",
      "  panduan      审计判断推理原稿与题库覆盖",
      "  ziliaofenxi  审计资料分析原稿与题库覆盖",
    ].join("\n"),
  );
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    return;
  }
  const index = args.findIndex((arg) => arg === "--tutorial");
  const key = index >= 0 ? args[index + 1] : null;

  if (!key) {
    console.error(
      `用法：npm run tutorial:audit -- --tutorial <${Object.keys(AUDITORS).join("|")}> [--check]`,
    );
    process.exitCode = 1;
    return;
  }

  const script = AUDITORS[key];
  if (!script) {
    console.error(`未知教程：${key}（可选 ${Object.keys(AUDITORS).join(" | ")}）`);
    process.exitCode = 1;
    return;
  }

  const result = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      path.join(ROOT, "scripts", script),
      ...args,
    ],
    { cwd: ROOT, stdio: "inherit" },
  );
  if (result.error) {
    console.error(`无法执行 ${script}：${result.error.message}`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = result.status ?? 1;
}

main();
