/**
 * SLT 组：申论模板工坊（M27）
 *
 * 只读：
 *  - packages/tutorial/src/shenlun-templates.ts
 *  - packages/tutorial/src/shenlun-sentences.ts
 *  - apps/web 路由/组件/存储纯函数
 * 不写文件、不读 localStorage、不发网络。
 *
 * SLT-01 4 个模板覆盖 4 种主题类型
 * SLT-02 槽位与分论点句式完整，句库引用合法
 * SLT-03 存储坏数据回退 / 保存 / 使用次数
 * SLT-04 规则检查：缺失 / 关键词 / 重复 / 包装 / 材料依据
 * SLT-05 路由与入口文件齐全
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  SHENLUN_TEMPLATES,
  SHENLUN_TEMPLATE_FIELD_IDS,
  SHENLUN_TEMPLATE_GENRES,
  SHENLUN_TEMPLATE_THEME_TYPES,
  getShenlunTemplate,
} from "@kg/tutorial/shenlun-templates";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_CATEGORIES,
} from "@kg/tutorial/shenlun-sentences";
import {
  analyzeShenlunTemplateDraft,
  createEmptyShenlunTemplateStore,
  createShenlunTemplateDraft,
  incrementShenlunTemplateUsage,
  parseShenlunTemplateStore,
  saveShenlunTemplate,
  serializeShenlunTemplateStore,
  shenlunTemplateDraftKey,
  shenlunTemplateDraftToOutline,
  upsertShenlunTemplateDraft,
} from "../../apps/web/src/lib/shenlun-template.ts";
import { buildProvinceHref } from "../../apps/web/src/lib/shenlun-province.ts";
import { findShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

export const shenlunTemplateGroup: CheckGroup = {
  prefix: "SLT",
  label: "申论模板工坊",
  checks: [
    {
      id: "SLT-01",
      name: "4 个模板覆盖单 / AB / ABC / 多主题",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        if (SHENLUN_TEMPLATES.length !== 4) {
          problems.push(`模板 ${SHENLUN_TEMPLATES.length} 个，期望 4`);
        }
        if (
          new Set(SHENLUN_TEMPLATES.map((template) => template.templateId))
            .size !== 4
        ) {
          problems.push("模板 id 重复");
        }
        for (const themeType of SHENLUN_TEMPLATE_THEME_TYPES) {
          if (
            !SHENLUN_TEMPLATES.some(
              (template) => template.themeType === themeType,
            )
          ) {
            problems.push(`缺少主题类型 ${themeType}`);
          }
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLT-01" }
          : {
              ok: true,
              detail: `${SHENLUN_TEMPLATES.length} 个模板 / ${SHENLUN_TEMPLATE_THEME_TYPES.length} 种主题类型`,
            };
      },
    },
    {
      id: "SLT-02",
      name: "槽位、三套分论点句式与句库引用完整",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        for (const template of SHENLUN_TEMPLATES) {
          if (
            JSON.stringify(template.fields.map((field) => field.id)) !==
            JSON.stringify(SHENLUN_TEMPLATE_FIELD_IDS)
          ) {
            problems.push(`${template.templateId} 槽位不完整`);
          }
          if (template.fields.filter((field) => field.required).length !== 5) {
            problems.push(`${template.templateId} 必填槽位不是 5 个`);
          }
          for (const genre of SHENLUN_TEMPLATE_GENRES) {
            if (template.pointPatterns[genre].length !== 3) {
              problems.push(`${template.templateId}/${genre} 不是 3 条`);
            }
          }
          for (const field of template.fields) {
            for (const category of field.sentenceCategories) {
              if (
                !(SHENLUN_SENTENCE_CATEGORIES as readonly string[]).includes(
                  category,
                )
              ) {
                problems.push(
                  `${template.templateId}/${field.id} 句库类别非法：${category}`,
                );
              }
            }
          }
          if (template.checks.length !== 3) {
            problems.push(`${template.templateId} 检查项不是 3 条`);
          }
        }
        if (SHENLUN_SENTENCES.length < 50) {
          problems.push("句库不足 50 条");
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLT-02" }
          : {
              ok: true,
              detail: `4 模板 × 7 槽位 × 3 文体；句库 ${SHENLUN_SENTENCES.length} 条`,
            };
      },
    },
    {
      id: "SLT-03",
      name: "模板存储：坏数据回退 / 保存 / 使用次数",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        for (const raw of [null, "", "not json", "[]", '{"schemaVersion":2}']) {
          const parsed = parseShenlunTemplateStore(raw);
          if (
            JSON.stringify(parsed) !==
            JSON.stringify(createEmptyShenlunTemplateStore())
          ) {
            problems.push(`坏数据未回退：${String(raw)}`);
          }
        }
        const template = getShenlunTemplate("single-argument");
        if (!template) {
          problems.push("缺少单主题模板");
        } else {
          const draft = createShenlunTemplateDraft(template, "jiangsu-a-2025/q4", 1);
          const saved = saveShenlunTemplate(
            createEmptyShenlunTemplateStore(),
            draft,
            "测试模板",
            { id: "test-template", now: 2 },
          );
          if (saved.store.saved.length !== 1) problems.push("保存后模板数不是 1");
          const used = incrementShenlunTemplateUsage(saved.store, "test-template");
          if (used.saved[0]?.useCount !== 1) problems.push("使用次数未 +1");
          const roundtrip = parseShenlunTemplateStore(
            serializeShenlunTemplateStore(used),
          );
          if (JSON.stringify(roundtrip) !== JSON.stringify(used)) {
            problems.push("序列化往返不一致");
          }
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLT-03" }
          : { ok: true, detail: "坏数据回退 + 保存 + 使用次数 + 往返通过" };
      },
    },
    {
      id: "SLT-04",
      name: "规则检查：缺失 / 关键词 / 重复 / 包装 / 材料依据",
      run: async (): Promise<CheckResult> => {
        const template = getShenlunTemplate("single-argument");
        if (!template) return { ok: false, detail: "缺少单主题模板" };
        const problems: string[] = [];

        const empty = analyzeShenlunTemplateDraft({
          template,
          draft: createShenlunTemplateDraft(template, null),
        });
        if (empty.missingLabels.length !== 5) problems.push("空模板缺失项不是 5");
        if (empty.complete) problems.push("空模板被判 complete");

        const draft = createShenlunTemplateDraft(template, "jiangsu-a-2025/q4", 1);
        draft.values = {
          title: "以文化创新为笔，绘就新篇",
          thesis: "唯有激发文化创新创造活力，方能推动高质量发展。",
          "point-1": "以资源活化固本，需在资源上下功夫。",
          "point-2": "以资源活化固本，需在资源上下功夫。",
          "point-3": "以机制创新聚力，需在机制上谋突破。",
        };
        draft.bases = ["", "", ""];
        const analysis = analyzeShenlunTemplateDraft({
          template,
          draft,
          keywords: ["新质生产力"],
        });
        if (!analysis.keywordMissing.includes("新质生产力")) {
          problems.push("关键词缺失未报");
        }
        if (analysis.duplicatePointPairs.length === 0) {
          problems.push("重复分论点未报");
        }
        if (!analysis.mixedPackaging) problems.push("包装混用未报");
        if (analysis.basisMissing.length !== 3) {
          problems.push("材料依据缺失未报");
        }
        if (analysis.warnings.length < 4) {
          problems.push(`警告数 ${analysis.warnings.length}，期望 ≥4`);
        }

        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLT-04" }
          : { ok: true, detail: "缺失 / 关键词 / 重复 / 包装 / 材料依据 5 类提示全部命中" };
      },
    },
    {
      id: "SLT-05",
      name: "模板工坊路由与 4 个入口文件齐全",
      run: async (): Promise<CheckResult> => {
        const files = [
          "apps/web/src/app/(dashboard)/shenlun/template/page.tsx",
          "apps/web/src/components/shenlun/template-workspace.tsx",
          "apps/web/src/components/shenlun/use-shenlun-template.ts",
          "apps/web/src/lib/shenlun-template.ts",
        ];
        const problems = files
          .filter((file) => readText(file) === null)
          .map((file) => `缺文件 ${file}`);
        const essayCard = readText(
          "apps/web/src/components/shenlun/essay-drill-card.tsx",
        );
        if (
          !essayCard?.includes('buildProvinceHref("/shenlun/template", drill.province') ||
          !essayCard?.includes("question: question.questionKey")
        ) {
          problems.push("大作文专项卡未接按省带题号的「用模板」入口");
        }
        const hub = readText("apps/web/src/components/shenlun/hub-page.tsx");
        if (!hub?.includes('buildProvinceHref("/shenlun/template", province)')) {
          problems.push("Hub 未接按省模板工坊入口");
        }
        const method = readText(
          "apps/web/src/components/shenlun/method-catalog.tsx",
        );
        if (!method?.includes('href="/shenlun/template"')) {
          problems.push("方法论目录未接模板工坊入口");
        }
        const panel = readText(
          "apps/web/src/components/shenlun/essay-outline-panel.tsx",
        );
        if (!panel?.includes("useShenlunTemplateStore")) {
          problems.push("作答提纲面板未接套模板");
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLT-05" }
          : { ok: true, detail: "1 路由 + 3 组件 + 4 个入口全部接入" };
      },
    },
    {
      id: "SLT-06",
      name: "浙江 Q3 模板深链、省份过滤与存储隔离",
      run: async (): Promise<CheckResult> => {
        const problems: string[] = [];
        const zhejiangKey = "zhejiang-a-2026/q3";
        const jiangsuKey = "jiangsu-a-2025/q4";
        const zhejiangDrill = findShenlunEssayDrill(zhejiangKey);
        if (!zhejiangDrill) {
          problems.push("缺少浙江 2026 Q3 drill");
        }
        if (
          buildProvinceHref("/shenlun/template", "zhejiang-a", {
            question: zhejiangKey,
          }) !==
          "/shenlun/template?province=zhejiang-a&question=zhejiang-a-2026%2Fq3"
        ) {
          problems.push("浙江模板深链未同时保留 province 与 question");
        }
        if (
          buildProvinceHref("/shenlun/template", "jiangsu-a", {
            question: jiangsuKey,
          }) !== "/shenlun/template?question=jiangsu-a-2025%2Fq4"
        ) {
          problems.push("江苏模板深链被改写");
        }
        const route = readText(
          "apps/web/src/app/(dashboard)/shenlun/template/page.tsx",
        );
        if (
          !route?.includes("readShenlunProvince") ||
          !route?.includes("shenlunEssayDrillsByProvince") ||
          !route?.includes("loadShenlunEssayQuestionViews(province)") ||
          !route?.includes("drillKeys.has")
        ) {
          problems.push("模板路由未按省过滤或未校验 question");
        }
        const workspace = readText(
          "apps/web/src/components/shenlun/template-workspace.tsx",
        );
        if (
          !workspace?.includes("buildProvinceHref") ||
          !workspace?.includes("question: questionKey || null")
        ) {
          problems.push("模板工坊链接未保留 province + question");
        }

        const template = SHENLUN_TEMPLATES[0];
        if (!template) {
          problems.push("缺少内置模板");
        } else {
          let store = createEmptyShenlunTemplateStore();
          const zhejiangDraft = {
            ...createShenlunTemplateDraft(template, zhejiangKey, 1),
            values: { title: "浙江电力自由标题" },
          };
          store = upsertShenlunTemplateDraft(store, zhejiangDraft, 2);
          const zjDraftKey = shenlunTemplateDraftKey(
            template.templateId,
            zhejiangKey,
          );
          const jsDraftKey = shenlunTemplateDraftKey(
            template.templateId,
            jiangsuKey,
          );
          if (!store.drafts[zjDraftKey] || store.drafts[jsDraftKey]) {
            problems.push("浙江模板 draft 串到江苏同年题");
          }
          const jiangsuDraft = {
            ...createShenlunTemplateDraft(template, jiangsuKey, 3),
            values: { title: "江苏书香标题" },
          };
          store = upsertShenlunTemplateDraft(store, jiangsuDraft, 4);
          if (
            store.drafts[zjDraftKey]?.values.title !== "浙江电力自由标题" ||
            store.drafts[jsDraftKey]?.values.title !== "江苏书香标题"
          ) {
            problems.push("两省模板 draft 互相覆盖");
          }
          const outline = shenlunTemplateDraftToOutline(
            template,
            store.drafts[zjDraftKey]!,
          );
          if (outline.title.trim().length === 0) {
            problems.push("浙江模板无法套到提纲");
          }
        }
        return problems.length > 0
          ? { ok: false, detail: problems.join("；"), repro: "npm run verify -- --only=SLT-06" }
          : {
              ok: true,
              detail:
                "浙江 Q3 深链保留 province/question；路由按省过滤；模板 draft 按 questionKey 隔离且可套提纲",
            };
      },
    },
  ],
};
