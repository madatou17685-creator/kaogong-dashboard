#!/usr/bin/env node
/**
 * 教程源审计分发器（M11.1）
 *
 *   npm run tutorial:audit -- --tutorial yanyu
 *   npm run tutorial:audit -- --tutorial xingshi [--check]
 *   npm run tutorial:audit -- --tutorial lunzheng [--check]
 *
 * yanyu：Swift + Vision OCR（scripts/audit-yanyu.ts）
 * xingshi：PyMuPDF 提取矢量荧光笔 + 渲染原稿（scripts/audit-xingshi.ts）
 * lunzheng：PyMuPDF 提取论证逻辑 p1–200 + 红色笔迹（scripts/audit-lunzheng.ts）
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const AUDITORS: Record<string, string> = {
  yanyu: "audit-yanyu.ts",
  xingshi: "audit-xingshi.ts",
  lunzheng: "audit-lunzheng.ts",
  tuxing: "audit-tuxing.ts",
};

function main(): void {
  const args = process.argv.slice(2);
  const index = args.findIndex((arg) => arg === "--tutorial");
  const key = index >= 0 ? args[index + 1] : null;

  if (!key) {
    console.error(
      "用法：npm run tutorial:audit -- --tutorial <yanyu|xingshi|lunzheng> [--check]",
    );
    process.exitCode = 1;
    return;
  }
  if (key === "--help" || key === "-h") {
    console.log(
      [
        "用法：npm run tutorial:audit -- --tutorial <yanyu|xingshi|lunzheng>",
        "",
        "  yanyu     复制/审计 14 个笔记 PDF，渲染试点页 + Vision OCR",
        "  xingshi   提取形式逻辑 PDF（印刷层/手写层/荧光笔）+ 250dpi 原稿",
        "  lunzheng  提取论证逻辑 p1–200（题面/红色笔迹）+ 250dpi 原稿",
      ].join("\n"),
    );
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
