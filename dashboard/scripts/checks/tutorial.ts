import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import katex from "katex";
import {
  DEFAULT_CONTENT_DIR,
  adaptLatexForDark,
  getTutorialDefinition,
  loadTutorialIndex,
  loadTutorialPage,
  tutorialContentDir,
  verifyTutorial,
} from "@kg/tutorial";
import {
  validateArgumentSortBlock,
  validateArgumentStructureBlock,
} from "@kg/tutorial/argument-blocks";
import type { CheckGroup, CheckResult } from "./types.ts";
import type { TutorialVerifyResult } from "@kg/tutorial";
import { openReadOnlyDb } from "./types.ts";

/**
 * TUT / YAN / XSL 组：教程内容（T9.13 / T10.1 / M11.1）
 *
 * - 复用 packages/tutorial/src/verify.ts 的 17 条内容检查
 * - 内容未导入时输出 skip，不视为失败
 * - KaTeX 校验器由这里注入（内容包不硬依赖 katex）
 * - XSL 多一条「考点路径都在 keypoint_catalog」的结构断言（XSL-18）
 */

const DEFINITIONS: Array<{ id: string; name: string }> = [
  { id: "01", name: "outline.json 存在且可解析" },
  { id: "02", name: "manifest.json 存在且可解析" },
  { id: "03", name: "outline 页面可加载" },
  { id: "04", name: "manifest 计数与复算一致" },
  { id: "05", name: "manifest.pages 与磁盘/页序一致" },
  { id: "06", name: "页面 id 与文件名/outline 一致" },
  { id: "07", name: "块 id 页内唯一" },
  { id: "08", name: "题目 answer ∈ options[].key" },
  { id: "09", name: "表格列数/合并单元格一致" },
  { id: "10", name: "公式 KaTeX 渲染通过" },
  { id: "11", name: "图片引用均指向 assets 文件" },
  { id: "12", name: "页面 JSON 无 http 图片地址" },
  { id: "13", name: "sectionNav.targetBlockId 存在" },
  { id: "14", name: "cta-panel 目标页存在" },
  { id: "15", name: "material marker/control 双向匹配" },
  { id: "16", name: "未知块数量为 0" },
  { id: "17", name: "manifest.missingAssets 为空" },
];

function checkFormula(latex: string): string | null {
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
}

interface TutorialGroupOptions {
  /** registry key */
  key: string;
  /** verify 组前缀，如 TUT / YAN / XSL */
  prefix: string;
  label: string;
  /** 内容缺失时提示的命令（不含 `npm run`） */
  hint: string;
  /**
   * 旧 TUT 语义：内容缺失时 TUT-01/02 记为 skipped，其余 15 条记 passed。
   * YAN/XSL 统一 17 条全部 skipped（不计 passed）。
   */
  primarySkips?: boolean;
  /** 额外断言（如 XSL-18 的考点路径校验） */
  extraChecks?: Array<{
    id: string;
    name: string;
    run: () => Promise<CheckResult>;
  }>;
}

function createTutorialGroup(options: TutorialGroupOptions): CheckGroup {
  const definition = getTutorialDefinition(options.key);
  const contentDir = definition
    ? tutorialContentDir(definition)
    : path.join(DEFAULT_CONTENT_DIR, "..", options.key);
  const contentFiles = [
    path.join(contentDir, "outline.json"),
    path.join(contentDir, "manifest.json"),
  ];

  let cached: TutorialVerifyResult | null = null;
  const result = (): TutorialVerifyResult => {
    if (!cached) {
      cached = verifyTutorial({ contentDir, checkFormula });
    }
    return cached;
  };
  const hasContent = (): boolean =>
    contentFiles.every((file) => existsSync(file));

  const runCheck = (index: number): CheckResult => {
    if (!hasContent()) {
      if (options.primarySkips === true) {
        const primarySkip = index < 2;
        return {
          ok: !primarySkip,
          skipped: true,
          detail: `skip: ${options.label}内容未导入（运行 ${options.hint}）`,
        };
      }
      return {
        ok: true,
        skipped: true,
        detail: `skip: ${options.label}内容未导入（运行 ${options.hint}）`,
      };
    }
    const check = result().checks[index];
    if (!check) {
      return {
        ok: false,
        detail: `verify 未返回第 ${index + 1} 条检查`,
        repro: `npm run tutorial:verify -- --tutorial ${options.key}`,
      };
    }
    return {
      ok: check.ok,
      detail: check.detail,
      ...(check.ok
        ? {}
        : { repro: `npm run tutorial:verify -- --tutorial ${options.key}` }),
    };
  };

  const checks = DEFINITIONS.map((entry, index) => ({
    id: `${options.prefix}-${entry.id}`,
    name: entry.name,
    run: async (): Promise<CheckResult> => runCheck(index),
  }));

  if (options.extraChecks) checks.push(...options.extraChecks);

  return {
    prefix: options.prefix,
    label: options.label,
    checks,
  };
}

/** 资料分析（旧路由 / 旧 key 不变） */
export const tutorialGroup = createTutorialGroup({
  key: "ziliaofenxi",
  prefix: "TUT",
  label: "资料分析",
  hint: "npm run tutorial:import -- --all",
  primarySkips: true,
});

/** 张弓言语十二箭（T10.1 起） */
export const yanyuGroup = createTutorialGroup({
  key: "yanyu",
  prefix: "YAN",
  label: "言语",
  hint: "npm run tutorial:build -- --tutorial yanyu --all",
});

/**
 * 形式逻辑（薛睿）：17 条内容检查 + 1 条考点路径结构断言。
 *
 * XSL-18 防的是「keypoints.ts 里路径打错 → badge 静默消失」：
 * 每个映射路径必须能在 keypoint_catalog 里查到；库不可用时 skip。
 */
export const xingshiGroup = createTutorialGroup({
  key: "xingshi",
  prefix: "XSL",
  label: "形式逻辑",
  hint: "npm run tutorial:build -- --tutorial xingshi --all",
  extraChecks: [
    {
      id: "XSL-18",
      name: "考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("xingshi");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 xingshi" };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        if (paths.length === 0) {
          return { ok: false, detail: "xingshi-keypoints.ts 没有任何映射" };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }
          return {
            ok: true,
            detail: `${paths.length} 条路径全部存在（${paths
              .map((item) => item.split(" > ").at(-1))
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "XSL-19",
      name: "答案来源口径与 logic-only 白名单",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("xingshi");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 xingshi" };
        }
        const srcDir = path.join(tutorialContentDir(definition), "src");
        const files = readdirSync(srcDir).filter((name) =>
          name.endsWith(".json"),
        );
        const allowed = new Set(["highlight+logic", "logic-only"]);
        const expectedLogicOnly = new Set([
          "xingshi-c3-p2-q07",
          "xingshi-c5-p3-q02",
          "xingshi-c7-p3-q05",
          "xingshi-c8-p3-q01",
        ]);
        const logicOnly: string[] = [];
        const problems: string[] = [];
        let total = 0;

        for (const file of files) {
          const page = JSON.parse(
            readFileSync(path.join(srcDir, file), "utf8"),
          ) as {
            blocks?: Array<{
              id?: unknown;
              type?: unknown;
              answerSource?: unknown;
              answerNote?: unknown;
            }>;
          };
          for (const block of page.blocks ?? []) {
            if (block.type !== "example-reveal") continue;
            total += 1;
            const id =
              typeof block.id === "string" ? block.id : `${file}#(无 id)`;
            const source =
              typeof block.answerSource === "string" ? block.answerSource : "";
            if (!allowed.has(source)) {
              problems.push(`${id} answerSource=${source || "(缺失)"}`);
              continue;
            }
            if (source !== "logic-only") continue;
            logicOnly.push(id);
            if (
              typeof block.answerNote !== "string" ||
              block.answerNote.trim().length === 0
            ) {
              problems.push(`${id} logic-only 缺 answerNote`);
            }
          }
        }

        const unexpected = logicOnly.filter(
          (id) => !expectedLogicOnly.has(id),
        );
        const missing = [...expectedLogicOnly].filter(
          (id) => !logicOnly.includes(id),
        );
        if (unexpected.length > 0) {
          problems.push(`多出的 logic-only：${unexpected.join("、")}`);
        }
        if (missing.length > 0) {
          problems.push(`缺少的 logic-only：${missing.join("、")}`);
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.join("；"),
            repro: "npm run verify -- --only=XSL-19",
          };
        }
        return {
          ok: true,
          detail: `${total} 题：${total - logicOnly.length} highlight+logic / ${logicOnly.length} logic-only（白名单 4 条一致，answerNote 均非空）`,
        };
      },
    },
    {
      id: "XSL-20",
      name: "逐题 source 带原稿页码",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("xingshi");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 xingshi" };
        }
        const srcDir = path.join(tutorialContentDir(definition), "src");
        const files = readdirSync(srcDir).filter((name) =>
          name.endsWith(".json"),
        );
        const bad: string[] = [];
        let total = 0;

        for (const file of files) {
          const page = JSON.parse(
            readFileSync(path.join(srcDir, file), "utf8"),
          ) as {
            blocks?: Array<{
              id?: unknown;
              type?: unknown;
              source?: unknown;
            }>;
          };
          for (const block of page.blocks ?? []) {
            if (block.type !== "example-reveal") continue;
            total += 1;
            if (!/原稿\s*p{1,2}\.?\d/u.test(String(block.source ?? ""))) {
              bad.push(
                typeof block.id === "string" ? block.id : `${file}#(无 id)`,
              );
            }
          }
        }

        if (total === 0) {
          return { ok: false, detail: "没有 example-reveal 块" };
        }
        if (bad.length > 0) {
          return {
            ok: false,
            detail: `${bad.length}/${total} 条缺原稿页码：${bad.join("、")}`,
            repro: "node content/xingshi/.tmp/patch-sources.mjs",
          };
        }
        return {
          ok: true,
          detail: `${total}/${total} 条 example-reveal.source 均带原稿页码`,
        };
      },
    },
  ],
});

/**
 * 论证逻辑（薛睿）：17 条内容检查 + LUN-18 考点路径 + LUN-19 互动块结构。
 *
 * 内容未导入时 17 条基础检查全部 skip；LUN-18 仍校验 keypoints.ts 的路径；
 * LUN-19 读取已导入页，逐块校验 argument-structure / argument-sort。
 */
export const lunzhengGroup = createTutorialGroup({
  key: "lunzheng",
  prefix: "LUN",
  label: "论证逻辑",
  hint: "npm run tutorial:build -- --tutorial lunzheng --all",
  extraChecks: [
    {
      id: "LUN-18",
      name: "考点路径都在 keypoint_catalog",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("lunzheng");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 lunzheng" };
        }
        const paths = [...new Set(Object.values(definition.keypoints).flat())];
        if (paths.length === 0) {
          return { ok: false, detail: "lunzheng-keypoints.ts 没有任何映射" };
        }
        const opened = await openReadOnlyDb();
        if (!opened.db) {
          return {
            ok: true,
            skipped: true,
            detail: `skip: 只读库不可用（${opened.error ?? "unknown"}）`,
          };
        }
        try {
          const placeholders = paths.map(() => "?").join(", ");
          const rows = opened.db
            .prepare(
              `SELECT path FROM keypoint_catalog WHERE path IN (${placeholders})`,
            )
            .all(...paths) as unknown as Array<{ path: string }>;
          const known = new Set(rows.map((row) => row.path));
          const missing = paths.filter((item) => !known.has(item));
          if (missing.length > 0) {
            return {
              ok: false,
              detail: `keypoint_catalog 缺少：${missing.join("；")}`,
              repro: `sqlite3 data/fenbi.db "SELECT path FROM keypoint_catalog WHERE path IN ('${missing.join("','")}')"`,
            };
          }
          return {
            ok: true,
            detail: `${paths.length} 条路径全部存在（${paths
              .map((item) => item.split(" > ").at(-1))
              .join("、")}）`,
          };
        } finally {
          opened.db.close();
        }
      },
    },
    {
      id: "LUN-19",
      name: "互动块结构合法",
      run: async (): Promise<CheckResult> => {
        const definition = getTutorialDefinition("lunzheng");
        if (!definition) {
          return { ok: false, detail: "registry 里没有 lunzheng" };
        }
        const contentDir = tutorialContentDir(definition);
        const index = loadTutorialIndex(contentDir);
        if (!index) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 论证逻辑内容未导入",
          };
        }

        const problems: string[] = [];
        let structures = 0;
        let sorts = 0;
        for (const pageInfo of index.pages) {
          const page = loadTutorialPage(pageInfo.id, contentDir);
          if (!page) continue;
          for (const block of page.blocks) {
            if (block.type === "argument-structure") {
              structures += 1;
              problems.push(
                ...validateArgumentStructureBlock(block).map(
                  (problem) => `${page.id}#${block.id} ${problem}`,
                ),
              );
            } else if (block.type === "argument-sort") {
              sorts += 1;
              problems.push(
                ...validateArgumentSortBlock(block).map(
                  (problem) => `${page.id}#${block.id} ${problem}`,
                ),
              );
            }
          }
        }

        if (structures + sorts === 0) {
          return {
            ok: true,
            skipped: true,
            detail: "skip: 已导入页还没有 argument-structure / argument-sort",
          };
        }
        if (problems.length > 0) {
          return {
            ok: false,
            detail: problems.slice(0, 8).join("；"),
            repro: "npm run tutorial:verify -- --tutorial lunzheng",
          };
        }
        return {
          ok: true,
          detail: `${structures} 组结构拆解 + ${sorts} 组分类互动，结构合法`,
        };
      },
    },
  ],
});

