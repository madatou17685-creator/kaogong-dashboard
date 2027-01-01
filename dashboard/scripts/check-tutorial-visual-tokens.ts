#!/usr/bin/env node
/**
 * M35.3 教程视觉 token 门禁（独立脚本，不进入 verify 计数）。
 *
 * 用法：
 *   node --experimental-strip-types scripts/check-tutorial-visual-tokens.ts
 *   node --experimental-strip-types scripts/check-tutorial-visual-tokens.ts --json
 *
 * 规则：
 * - 教程/题库组件里禁止 bg-[#...]、text-[#...]、border-[#...]、裸 bg-white、shadow-lg、任意 shadow-[...]、backdrop-blur-*、rounded-xl、rounded-[8px]；
 * - 语义浮层与媒体融底类（shadow-overlay / overlay-scrim / media-bitmap-blend）合规放行；
 * - 遮罩/白字（bg-white/xx、text-white、border-white/xx）不在规则内；
 * - 行尾 `token-allow:` 注释可逐行豁免（当前应为 0 条）；
 * - latex-theme 的映射值必须是 var(--formula-*) 或 var(--ink)，且不得残留 HSL 提亮。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FORMULA_COLOR_VARS,
  applyFormulaColorVars,
} from "../packages/tutorial/src/latex-theme.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ROOTS = [
  "apps/web/src/components/tutorial",
  "apps/web/src/app/(dashboard)/tutorials",
  "apps/web/src/components/qbank",
  "apps/web/src/app/(dashboard)/qbank",
];

const EXTRA_FILES = [
  "apps/web/src/components/shenlun/workspace/material-annotator.tsx",
];

const RULES: Array<{ id: string; label: string; pattern: RegExp }> = [
  { id: "bg-hex", label: "bg-[#hex]", pattern: /\bbg-\[#[0-9a-fA-F]{3,8}\]/g },
  { id: "text-hex", label: "text-[#hex]", pattern: /\btext-\[#[0-9a-fA-F]{3,8}\]/g },
  { id: "border-hex", label: "border-[#hex]", pattern: /\bborder-\[#[0-9a-fA-F]{3,8}\]/g },
  { id: "bg-white", label: "bg-white", pattern: /\bbg-white\b(?!\/)/g },
  { id: "shadow-lg", label: "shadow-lg", pattern: /\bshadow-lg\b/g },
  { id: "shadow-arbitrary", label: "shadow-[...]", pattern: /\bshadow-\[[^\]]+\]/g },
  { id: "backdrop-blur", label: "backdrop-blur-*", pattern: /\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/g },
  { id: "rounded-xl", label: "rounded-xl", pattern: /\brounded-xl\b/g },
  {
    id: "rounded-8",
    label: "rounded-[8px]",
    pattern: /rounded-\[8px\]/g,
  },
];

interface Hit {
  file: string;
  line: number;
  rule: string;
  text: string;
}

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (/\.(tsx|ts|css)$/u.test(entry)) out.push(full);
  }
}

function main(): void {
  const files: string[] = [];
  for (const relative of ROOTS) {
    const dir = path.join(ROOT, relative);
    walk(dir, files);
  }
  for (const relative of EXTRA_FILES) files.push(path.join(ROOT, relative));

  const hits: Hit[] = [];
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (line.includes("token-allow:")) return;
      for (const rule of RULES) {
        rule.pattern.lastIndex = 0;
        if (rule.pattern.test(line)) {
          hits.push({
            file: path.relative(ROOT, file),
            line: index + 1,
            rule: rule.label,
            text: line.trim().slice(0, 160),
          });
        }
      }
    });
  }

  const formulaProblems: string[] = [];
  for (const [hex, value] of Object.entries(FORMULA_COLOR_VARS)) {
    if (!/^var\(--formula-[a-z]+\)$/u.test(value)) {
      formulaProblems.push(`${hex} → ${value}`);
    }
  }
  if (applyFormulaColorVars("color:#123456") !== "color:var(--ink)") {
    formulaProblems.push("未知颜色未回退 var(--ink)");
  }
  const themeSource = readFileSync(
    path.join(ROOT, "packages/tutorial/src/latex-theme.ts"),
    "utf8",
  );
  if (/liftForDark|hslToRgb|rgbToHsl/u.test(themeSource)) {
    formulaProblems.push("latex-theme 仍残留 HSL 提亮代码");
  }

  const json = process.argv.includes("--json");
  if (json) {
    console.log(
      JSON.stringify(
        {
          files: files.length,
          hits,
          formulaProblems,
          pass: hits.length === 0 && formulaProblems.length === 0,
        },
        null,
        2,
      ),
    );
  } else if (hits.length === 0 && formulaProblems.length === 0) {
    console.log(
      `✓ token gate 0 命中（扫描 ${files.length} 个文件；formula 映射 ${Object.keys(FORMULA_COLOR_VARS).length} 条）`,
    );
  } else {
    for (const hit of hits) {
      console.log(`✗ ${hit.file}:${hit.line} [${hit.rule}] ${hit.text}`);
    }
    for (const problem of formulaProblems) {
      console.log(`✗ latex-theme: ${problem}`);
    }
    console.log(
      `\n${hits.length} token 命中 / ${formulaProblems.length} formula 问题`,
    );
  }

  if (hits.length > 0 || formulaProblems.length > 0) process.exitCode = 1;
}

main();
