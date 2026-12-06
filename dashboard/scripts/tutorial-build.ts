#!/usr/bin/env node
/**
 * 教程构建分发器（M11.1）
 *
 *   npm run tutorial:build -- --tutorial yanyu --all
 *   npm run tutorial:build -- --tutorial xingshi --all
 *   npm run tutorial:build -- --tutorial lunzheng --all
 *
 * 各教程的页面计划与元信息在 scripts/build-{key}.ts；
 * 质量门禁共用 scripts/lib/tutorial-build.ts。
 * 参数原样透传，未知教程直接失败并列出可选值。
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const BUILDERS: Record<string, string> = {
  yanyu: "build-yanyu.ts",
  xingshi: "build-xingshi.ts",
  lunzheng: "build-lunzheng.ts",
  tuxing: "build-tuxing.ts",
  shuliang: "build-shuliang.ts",
  dingyi: "build-dingyi.ts",
  yituowu: "build-yituowu.ts",
  leibi: "build-leibi.ts",
  ketui: "build-ketui.ts",
  shutui: "build-shutui.ts",
  shenlun: "build-shenlun.ts",
  "shenlun-fangfa": "build-shenlun-fangfa.ts",
};

function printUsage(): void {
  console.log(
    [
      "用法：npm run tutorial:build -- --tutorial <key> [--all | --page <id>] [--dry-run]",
      "",
      "  yanyu           张弓言语十二箭（29 页）",
      "  xingshi         形式逻辑（薛睿）（34 页）",
      "  lunzheng        论证逻辑（薛睿）（78 页）",
      "  tuxing          图形推理（刘义恒）（36 页）",
      "  shuliang        数量关系（小P）（75 页）",
      "  dingyi          定义判断（刘义恒）",
      "  yituowu         一拖五分析推理（刘义恒）",
      "  leibi           类比推理（超格＋聂佳）",
      "  ketui           科学推理 · 广东省考突破（14 讲）",
      "  shutui          数字推理 · 广东省考突破（14 讲）",
      "  shenlun         申论示范卷阅读页（兼容投影）",
      "  shenlun-fangfa  申论方法论教程",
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
      `用法：npm run tutorial:build -- --tutorial <${Object.keys(BUILDERS).join("|")}> --all [--dry-run]`,
    );
    process.exitCode = 1;
    return;
  }

  const script = BUILDERS[key];
  if (!script) {
    console.error(
      `未知教程：${key}（可选 ${Object.keys(BUILDERS).join(" | ")}）`,
    );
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
