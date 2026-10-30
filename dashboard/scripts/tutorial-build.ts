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
};

function main(): void {
  const args = process.argv.slice(2);
  const index = args.findIndex((arg) => arg === "--tutorial");
  const key = index >= 0 ? args[index + 1] : null;

  if (!key) {
    console.error(
      "用法：npm run tutorial:build -- --tutorial <yanyu|xingshi|lunzheng|tuxing|shuliang> --all [--dry-run]",
    );
    process.exitCode = 1;
    return;
  }
  if (key === "--help" || key === "-h") {
    console.log(
      [
        "用法：npm run tutorial:build -- --tutorial <yanyu|xingshi|lunzheng|tuxing> [--all | --page <id>] [--dry-run]",
        "",
        "  yanyu     张弓言语十二箭（29 页）",
        "  xingshi   形式逻辑（薛睿）（34 页计划，按章导入）",
        "  lunzheng  论证逻辑（薛睿）（78 页计划，按批导入）",
        "  tuxing    图形推理（刘义恒）（36 页计划，按批导入）",
        "  shuliang  数量关系（小P）（48 页计划，按讲导入）",
      ].join("\n"),
    );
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
