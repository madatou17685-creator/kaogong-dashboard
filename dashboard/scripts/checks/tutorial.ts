import { existsSync } from "node:fs";
import path from "node:path";
import katex from "katex";
import {
  DEFAULT_CONTENT_DIR,
  adaptLatexForDark,
  getTutorialDefinition,
  tutorialContentDir,
  verifyTutorial,
} from "@kg/tutorial";
import type { TutorialVerifyResult } from "@kg/tutorial";
import type { CheckGroup, CheckResult } from "./types.ts";

/**
 * TUT 组：教程内容（T9.13）
 *
 * - 复用 packages/tutorial/src/verify.ts 的 17 条检查
 * - 内容未导入时输出 skip，不视为失败
 * - KaTeX 校验器由这里注入（内容包不硬依赖 katex）
 */

const CONTENT_FILES = [
  path.join(DEFAULT_CONTENT_DIR, "outline.json"),
  path.join(DEFAULT_CONTENT_DIR, "manifest.json"),
];

let cached: TutorialVerifyResult | null = null;

function result(): TutorialVerifyResult {
  if (!cached) {
    cached = verifyTutorial({
      checkFormula: (latex) => {
        try {
          katex.renderToString(adaptLatexForDark(latex), {
            throwOnError: true,
            strict: false,
            trust: true,
            displayMode: true,
          });
          return null;
        } catch (error) {
          return error instanceof Error ? error.message : String(error);
        }
      },
    });
  }
  return cached;
}

function hasContent(): boolean {
  return CONTENT_FILES.every((file) => existsSync(file));
}

const DEFINITIONS: Array<{ id: string; name: string }> = [
  { id: "TUT-01", name: "outline.json 存在且可解析" },
  { id: "TUT-02", name: "manifest.json 存在且可解析" },
  { id: "TUT-03", name: "outline 页面可加载" },
  { id: "TUT-04", name: "manifest 计数与复算一致" },
  { id: "TUT-05", name: "manifest.pages 与磁盘/页序一致" },
  { id: "TUT-06", name: "页面 id 与文件名/outline 一致" },
  { id: "TUT-07", name: "块 id 页内唯一" },
  { id: "TUT-08", name: "题目 answer ∈ options[].key" },
  { id: "TUT-09", name: "表格列数/合并单元格一致" },
  { id: "TUT-10", name: "公式 KaTeX 渲染通过" },
  { id: "TUT-11", name: "图片引用均指向 assets 文件" },
  { id: "TUT-12", name: "页面 JSON 无 http 图片地址" },
  { id: "TUT-13", name: "sectionNav.targetBlockId 存在" },
  { id: "TUT-14", name: "cta-panel 目标页存在" },
  { id: "TUT-15", name: "material marker/control 双向匹配" },
  { id: "TUT-16", name: "未知块数量为 0" },
  { id: "TUT-17", name: "manifest.missingAssets 为空" },
];

function runCheck(id: string): CheckResult {
  if (!hasContent()) {
    const skipped = id === "TUT-01" || id === "TUT-02";
    return {
      ok: !skipped,
      skipped,
      detail: "skip: 教程内容未导入（运行 npm run tutorial:import -- --all）",
    };
  }

  const check = result().checks.find((item) => item.id === id);
  if (!check) {
    return {
      ok: false,
      detail: `verify.ts 未返回 ${id}`,
      repro: "npm run tutorial:verify",
    };
  }

  return {
    ok: check.ok,
    detail: check.detail,
    ...(check.ok ? {} : { repro: "npm run tutorial:verify" }),
  };
}

export const tutorialGroup: CheckGroup = {
  prefix: "TUT",
  label: "教程内容",
  checks: DEFINITIONS.map((definition) => ({
    id: definition.id,
    name: definition.name,
    run: async () => runCheck(definition.id),
  })),
};

// ---------------------------------------------------------------------------
// YAN：张弓言语十二箭（T10.1 起）
//
// 先复用同一套 17 条内容检查；内容未构建时全部 skip，不失败。
// 不能与 TUT 共用 cached 单例——两个教程的 manifest 不同。
// ---------------------------------------------------------------------------

const YAN_CONTENT_DIR = (() => {
  const definition = getTutorialDefinition("yanyu");
  return definition ? tutorialContentDir(definition) : path.join(DEFAULT_CONTENT_DIR, "..", "yanyu");
})();

const YAN_CONTENT_FILES = [
  path.join(YAN_CONTENT_DIR, "outline.json"),
  path.join(YAN_CONTENT_DIR, "manifest.json"),
];

let yanCached: TutorialVerifyResult | null = null;

function yanResult(): TutorialVerifyResult {
  if (!yanCached) {
    yanCached = verifyTutorial({
      contentDir: YAN_CONTENT_DIR,
      checkFormula: (latex) => {
        try {
          katex.renderToString(adaptLatexForDark(latex), {
            throwOnError: true,
            strict: false,
            trust: true,
            displayMode: true,
          });
          return null;
        } catch (error) {
          return error instanceof Error ? error.message : String(error);
        }
      },
    });
  }
  return yanCached;
}

function hasYanContent(): boolean {
  return YAN_CONTENT_FILES.every((file) => existsSync(file));
}

function runYanCheck(index: number): CheckResult {
  if (!hasYanContent()) {
    return {
      ok: true,
      skipped: true,
      detail: "skip: 言语内容未构建（运行 npm run tutorial:build -- --tutorial yanyu --all）",
    };
  }

  const check = yanResult().checks[index];
  if (!check) {
    return {
      ok: false,
      detail: `verify.ts 未返回第 ${index + 1} 条检查`,
      repro: "npm run tutorial:verify -- --tutorial yanyu",
    };
  }

  return {
    ok: check.ok,
    detail: check.detail,
    ...(check.ok
      ? {}
      : { repro: "npm run tutorial:verify -- --tutorial yanyu" }),
  };
}

export const yanyuGroup: CheckGroup = {
  prefix: "YAN",
  label: "言语教程（第 1 箭）",
  checks: DEFINITIONS.map((definition, index) => ({
    id: `YAN-${String(index + 1).padStart(2, "0")}`,
    name: definition.name,
    run: async () => runYanCheck(index),
  })),
};
