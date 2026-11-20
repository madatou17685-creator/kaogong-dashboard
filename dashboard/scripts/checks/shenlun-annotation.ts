/**
 * SLA 组：申论给定资料批注（M28）
 *
 * 只做纯函数 / 源码契约检查：
 *  - 不读 localStorage、不写库、不发网络；
 *  - 批注按 questionKey 隔离，不串题；
 *  - 不把批注写进 SQLite，也不使用 dangerouslySetInnerHTML。
 *
 * SLA-01 数据层：parse / add / update / remove / 重叠切段 / quote 修复
 * SLA-02 本机存储边界：localStorage + 无服务端写入
 * SLA-03 页面接入：作答页 aside/抽屉 + 方法论带做页
 * SLA-04 文档与 E2E 入口
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  addShenlunAnnotation,
  annotationsForQuestion,
  buildShenlunAnnotationParagraphMeta,
  buildShenlunAnnotationSegments,
  emptyShenlunAnnotations,
  parseShenlunAnnotations,
  removeShenlunAnnotation,
  resolveShenlunAnnotationRange,
  SHENLUN_ANNOTATION_KEY,
  trimShenlunSelection,
  updateShenlunAnnotation,
  type ShenlunAnnotation,
} from "../../apps/web/src/lib/shenlun-annotation.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();
const QUESTION_KEY = "jiangsu-a-2026/q1";
const OTHER_QUESTION = "jiangsu-a-2026/q2";

const ANNOTATION_FILES = [
  "apps/web/src/lib/shenlun-annotation.ts",
  "apps/web/src/components/shenlun/use-shenlun-annotations.ts",
  "apps/web/src/components/shenlun/shenlun-annotation-context.tsx",
  "apps/web/src/components/shenlun/shenlun-annotation-surface.tsx",
  "apps/web/src/components/shenlun/shenlun-annotation-popover.tsx",
  "apps/web/src/components/shenlun/shenlun-annotation-header.tsx",
] as const;

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function annotation(
  overrides: Partial<ShenlunAnnotation> = {},
): ShenlunAnnotation {
  return {
    annotationId: "ann-1",
    questionKey: QUESTION_KEY,
    materialId: "m1",
    paragraphId: "m1-p1",
    start: 0,
    end: 2,
    quote: "羽绒",
    color: "accent",
    note: "",
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

const sla01 = (): CheckResult => {
  const problems: string[] = [];
  const text = "D品牌以多元叙事方式讲好品牌故事。";

  if (SHENLUN_ANNOTATION_KEY !== "kg:shenlun-annotation:v1") {
    problems.push(`存储 key 变化：${SHENLUN_ANNOTATION_KEY}`);
  }
  if (parseShenlunAnnotations("{bad").questions && Object.keys(parseShenlunAnnotations("{bad").questions).length > 0) {
    problems.push("坏 JSON 未回退空态");
  }
  if (!parseShenlunAnnotations(JSON.stringify({ schemaVersion: 2 })).questions) {
    problems.push("非 v1 未回退空态");
  }

  const start = text.indexOf("多元叙事");
  const first = annotation({
    annotationId: "ann-1",
    start,
    end: start + 4,
    quote: "多元叙事",
  });
  let store = addShenlunAnnotation(emptyShenlunAnnotations(), first);
  store = addShenlunAnnotation(
    store,
    annotation({
      annotationId: "ann-q2",
      questionKey: OTHER_QUESTION,
      start,
      end: start + 4,
      quote: "多元叙事",
    }),
  );
  if (annotationsForQuestion(store, QUESTION_KEY).length !== 1) {
    problems.push("q1 批注数量不是 1");
  }
  if (annotationsForQuestion(store, OTHER_QUESTION).length !== 1) {
    problems.push("q2 批注数量不是 1");
  }
  if (annotationsForQuestion(store, "jiangsu-a-2025/q1").length !== 0) {
    problems.push("批注串题到其他 questionKey");
  }

  const updated = updateShenlunAnnotation(
    store,
    QUESTION_KEY,
    "ann-1",
    { color: "warning", note: "关键句" },
    2_000,
  );
  const updatedItem = annotationsForQuestion(updated, QUESTION_KEY)[0];
  if (
    updatedItem?.color !== "warning" ||
    updatedItem.note !== "关键句" ||
    updatedItem.createdAt !== 1_000 ||
    updatedItem.updatedAt !== 2_000
  ) {
    problems.push("update 未按预期改颜色/备注或时间戳错误");
  }

  const removed = removeShenlunAnnotation(updated, QUESTION_KEY, "ann-1");
  if (annotationsForQuestion(removed, QUESTION_KEY).length !== 0) {
    problems.push("remove 后仍有批注");
  }
  if (annotationsForQuestion(removed, OTHER_QUESTION).length !== 1) {
    problems.push("remove 误删其他题批注");
  }

  const segments = buildShenlunAnnotationSegments(text, [
    annotation({
      annotationId: "old",
      start: 1,
      end: 5,
      quote: "品牌以多",
      updatedAt: 1_000,
    }),
    annotation({
      annotationId: "new",
      start: 3,
      end: 9,
      quote: "以多元叙事方",
      updatedAt: 2_000,
    }),
  ]);
  if (segments.map((item) => item.text).join("") !== text) {
    problems.push("重叠切段丢字");
  }
  const overlapSegment = segments.find(
    (item) => item.annotationIds.length === 2,
  );
  if (!overlapSegment) {
    problems.push("重叠段未同时保留两条批注 id");
  } else if (overlapSegment.primaryId !== "new") {
    problems.push("重叠段主批注未取 updatedAt 最新");
  }

  const shifted = resolveShenlunAnnotationRange(`前缀。${text}`, {
    start: 0,
    end: 2,
    quote: "多元叙事",
  });
  if (shifted?.repaired !== true || shifted.start !== 7) {
    problems.push("quote 位移修复失败");
  }
  if (
    resolveShenlunAnnotationRange(text, {
      start: 0,
      end: 2,
      quote: "不存在",
    }) !== null
  ) {
    problems.push("找不到 quote 时未判失效");
  }
  if (trimShenlunSelection(" ab ", 0, 4)?.start !== 1) {
    problems.push("选区 trim 失败");
  }

  const meta = buildShenlunAnnotationParagraphMeta([
    {
      materialId: "m1",
      ordinal: 1,
      label: "给定资料 1",
      paragraphs: [{ paragraphId: "m1-p1", text }],
    },
  ]);
  if (meta.get("m1-p1")?.paragraphIndex !== 1) {
    problems.push("段落索引构建失败");
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "parse / add / update / remove / 题间隔离 / 重叠切段 / quote 修复 / trim / 段落索引 全部符合"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "node --test apps/web/src/lib/shenlun-annotation.test.ts" }
      : {}),
  };
};

const sla02 = (): CheckResult => {
  const problems: string[] = [];
  const hook = readText(
    "apps/web/src/components/shenlun/use-shenlun-annotations.ts",
  );
  if (hook === null) {
    problems.push("批注 hook 不可读");
  } else {
    if (!hook.includes("localStorage")) problems.push("hook 未使用 localStorage");
    if (!hook.includes("SHENLUN_ANNOTATION_KEY")) {
      problems.push("hook 未使用统一存储 key");
    }
    if (!hook.includes("parseShenlunAnnotations")) {
      problems.push("hook 未走容错 parser");
    }
  }

  const lib = readText("apps/web/src/lib/shenlun-annotation.ts");
  if (lib === null) {
    problems.push("批注纯函数层不可读");
  } else {
    if (/\bwindow\.|\bdocument\./u.test(lib)) {
      problems.push("纯函数层引用了 window/document");
    }
    if (!lib.includes("questions: Record<string, ShenlunAnnotation[]>")) {
      problems.push("schema 未按 questionKey 分组");
    }
    if (!lib.includes("annotationsForQuestion")) {
      problems.push("缺少按题读取函数");
    }
  }

  for (const relative of ANNOTATION_FILES) {
    const source = readText(relative);
    if (source === null) {
      problems.push(`缺少 ${relative}`);
      continue;
    }
    if (/\bfetch\s*\(/u.test(source)) problems.push(`${relative} 出现 fetch(`);
    if (source.includes('"server-only"')) {
      problems.push(`${relative} 引入 server-only`);
    }
    if (source.includes("node:sqlite")) {
      problems.push(`${relative} 引入 node:sqlite`);
    }
    if (source.includes("dangerouslySetInnerHTML")) {
      problems.push(`${relative} 使用 dangerouslySetInnerHTML`);
    }
    if (source.includes("/api/")) {
      problems.push(`${relative} 引用 /api/`);
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "localStorage + 容错 parser；无 fetch / server-only / node:sqlite / dangerouslySetInnerHTML / /api/；纯函数层无 DOM"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SLA-02" }
      : {}),
  };
};

const sla03 = (): CheckResult => {
  const problems: string[] = [];
  const panel = readText(
    "apps/web/src/components/shenlun/hub-material-panel.tsx",
  );
  if (panel === null) {
    problems.push("hub-material-panel 不可读");
  } else if (!panel.includes("ShenlunMaterialReader")) {
    problems.push("材料栏未接共享阅读器");
  }

  // M63 起批注层与段落标记收进共享阅读器；检查落点随之移动，不降低口径。
  const reader = readText(
    "apps/web/src/components/shenlun/shenlun-material-reader.tsx",
  );
  if (reader === null) {
    problems.push("shenlun-material-reader 不可读");
  } else {
    if (!reader.includes("ShenlunAnnotationSurface")) {
      problems.push("材料栏未接批注层");
    }
    if (!reader.includes("ShenlunAnnotationHeader")) {
      problems.push("材料栏未接批注计数/列表");
    }
    if (!reader.includes("ShenlunAnnotatedText")) {
      problems.push("材料段未接批注渲染");
    }
    if (!reader.includes("data-shenlun-annotation-paragraph")) {
      problems.push("材料段缺少批注选区标记");
    }
    if (!reader.includes("data-shenlun-annotation-material")) {
      problems.push("材料段缺少 materialId 标记");
    }
  }

  const workspace = readText(
    "apps/web/src/components/shenlun/hub-answer-workspace.tsx",
  );
  if (workspace === null) {
    problems.push("hub-answer-workspace 不可读");
  } else {
    if (!workspace.includes("useShenlunAnnotations")) {
      problems.push("作答页未创建批注 controller");
    }
    if (!workspace.includes("block.paperId") || !workspace.includes("block.questionId")) {
      problems.push("作答页批注未按 paperId/questionId 生成 key");
    }
    if (!workspace.includes('annotationPresentation="anchored"')) {
      problems.push("桌面 aside 未使用锚定批注浮层");
    }
    if (!workspace.includes('annotationPresentation="bottom"')) {
      problems.push("抽屉未使用底部批注条");
    }
  }

  const guided = readText(
    "apps/web/src/components/tutorial/shenlun-guided-practice.tsx",
  );
  if (guided === null) {
    problems.push("shenlun-guided-practice 不可读");
  } else {
    if (!guided.includes("useShenlunAnnotations(projection.questionKey)")) {
      problems.push("方法论带做页未按 questionKey 接入批注");
    }
    if (!guided.includes("ShenlunMaterialReader")) {
      problems.push("方法论带做页材料未接共享阅读器");
    }
    if (!guided.includes('annotationPresentation="auto"')) {
      problems.push("方法论带做页未按视口选择浮层形态");
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "作答页 aside/抽屉 + 方法论带做页均接入；段落带 annotation-material/paragraph 标记；批注按 questionKey 隔离"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SLA-03" }
      : {}),
  };
};

const sla04 = (): CheckResult => {
  const problems: string[] = [];
  const docs = path.join(ROOT, "..", "docs", "shenlun-annotations.md");
  if (!existsSync(docs)) problems.push("缺少 docs/shenlun-annotations.md");
  if (!existsSync(path.join(ROOT, "scripts", "e2e-shenlun-annotation.ts"))) {
    problems.push("缺少 E2E 脚本");
  }
  const pkg = readText("package.json");
  if (pkg === null) {
    problems.push("package.json 不可读");
  } else if (!pkg.includes('"e2e:shenlun-annotation"')) {
    problems.push("package.json 未注册 e2e:shenlun-annotation");
  }
  if (!existsSync(path.join(ROOT, "apps/web/src/lib/shenlun-annotation.test.ts"))) {
    problems.push("缺少批注纯函数单测");
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "文档、E2E 脚本、npm script、纯函数单测均存在"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "npm run verify -- --only=SLA-04" }
      : {}),
  };
};

export const shenlunAnnotationGroup: CheckGroup = {
  prefix: "SLA",
  label: "申论给定资料批注",
  checks: [
    {
      id: "SLA-01",
      name: "批注数据层与重叠切段",
      run: async () => sla01(),
    },
    {
      id: "SLA-02",
      name: "本机存储边界",
      run: async () => sla02(),
    },
    {
      id: "SLA-03",
      name: "作答页与方法论带做页接入",
      run: async () => sla03(),
    },
    {
      id: "SLA-04",
      name: "文档与 E2E 入口",
      run: async () => sla04(),
    },
  ],
};
