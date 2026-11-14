/**
 * SLH 组：申论学习中心（M19.7）
 *
 * 只做纯函数 / 文件 / 源码契约检查：
 *  - 不读写真实 localStorage，不写库，不发网络；
 *  - 内容未构建时也始终运行（存储与推荐逻辑不依赖 content/）。
 *
 * SLH-01 hub 路由不是第 9 个教程
 * SLH-02 首页两张申论卡合并，其余 6 卡不动
 * SLH-03 错题存储 schema / record / update / confirm / H2 拒绝 / 坏数据回退
 * SLH-04 计划存储 schema / 勾选取消 / 坏数据回退
 * SLH-05 下一步动作各分支与首页/hub 同源
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  TUTORIAL_REGISTRY,
  getTutorialDefinition,
} from "@kg/tutorial";
import {
  SHENLUN_ERROR_CAUSES,
  emptyShenlunProgress,
  type ShenlunAttempt,
  type ShenlunPaperMeta,
  type ShenlunProgressV1,
} from "../../apps/web/src/lib/shenlun-learning.ts";
import {
  emptyShenlunHubErrors,
  emptyShenlunHubPlan,
  countShenlunHubPlanCompleted,
  confirmShenlunHubErrorRecurrence,
  getShenlunHubErrorSeverity,
  parseShenlunHubErrors,
  parseShenlunHubPlan,
  recordShenlunHubError,
  removeShenlunHubError,
  setShenlunHubPlanItem,
  updateShenlunHubErrorMetadata,
  upsertShenlunHubError,
} from "../../apps/web/src/lib/shenlun-hub-storage.ts";
import {
  buildShenlunHubNextAction,
  buildShenlunHubSummary,
  type ShenlunHubMethodProgress,
  type ShenlunHubNextActionKind,
} from "../../apps/web/src/lib/shenlun-hub-next-action.ts";
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
} from "../../apps/web/src/lib/tutorial-learning.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  if (!existsSync(file)) return null;
  return readFileSync(file, "utf8");
}

const HUB_ROUTE = "apps/web/src/app/(dashboard)/tutorials/shenlun-hub/page.tsx";
const HOME_COMPONENT = "apps/web/src/components/tutorial/tutorial-home.tsx";
const HUB_CARD = "apps/web/src/components/shenlun-hub/hub-card.tsx";
const HUB_PAGE = "apps/web/src/components/shenlun-hub/hub-page.tsx";

const slh01 = (): CheckResult => {
  const problems: string[] = [];
  if (!existsSync(path.join(ROOT, HUB_ROUTE))) {
    problems.push(`缺少路由文件 ${HUB_ROUTE}`);
  }
  if (getTutorialDefinition("shenlun-hub") !== null) {
    problems.push("shenlun-hub 被注册进 TUTORIAL_REGISTRY");
  }
  if (TUTORIAL_REGISTRY.some((definition) => definition.key === "shenlun-hub")) {
    problems.push("TUTORIAL_REGISTRY 出现 shenlun-hub");
  }
  const source = readText(HUB_ROUTE);
  if (source === null) {
    problems.push("hub 路由文件不可读");
  } else if (!source.includes("buildTutorialLearningCatalog")) {
    problems.push("hub 路由未复用 buildTutorialLearningCatalog");
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `hub 路由存在；registry ${TUTORIAL_REGISTRY.length} 个教程，无 shenlun-hub`
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "ls apps/web/src/app/(dashboard)/tutorials/shenlun-hub/page.tsx" }
      : {}),
  };
};

const slh02 = (): CheckResult => {
  const problems: string[] = [];
  if (TUTORIAL_REGISTRY.length !== 8) {
    problems.push(`registry ${TUTORIAL_REGISTRY.length} 个教程，期望 8`);
  }
  const nonShenlun = TUTORIAL_REGISTRY.filter(
    (definition) =>
      definition.key !== "shenlun" && definition.key !== "shenlun-fangfa",
  );
  if (nonShenlun.length !== 6) {
    problems.push(`非申论教程 ${nonShenlun.length} 个，期望 6`);
  }
  const home = readText(HOME_COMPONENT);
  if (home === null) {
    problems.push(`${HOME_COMPONENT} 不可读`);
  } else {
    if (home.includes("ShenlunHubCard")) {
      problems.push("首页仍引用 ShenlunHubCard");
    }
    if (home.includes("mergeShenlun")) {
      problems.push("首页仍保留 mergeShenlun 分支");
    }
    if (!home.includes('tutorial.tutorialKey !== "shenlun"')) {
      problems.push("首页未过滤 shenlun 卡");
    }
    if (!home.includes('tutorial.tutorialKey !== "shenlun-fangfa"')) {
      problems.push("首页未过滤 shenlun-fangfa 卡");
    }
    if (!home.includes("visibleTutorials.map")) {
      problems.push("首页未渲染 6 张行测卡");
    }
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "registry 8 教程；首页已移除申论合并卡，只渲染 6 张行测卡"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "grep -n 'mergeShenlun\\|ShenlunHubCard' apps/web/src/components/tutorial/tutorial-home.tsx" }
      : {}),
  };
};

const slh03 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (condition: boolean, message: string): void => {
    if (!condition) problems.push(message);
  };

  const key = "jiangsu-a-2025/q1/A1";
  const valid = JSON.stringify({
    schemaVersion: 1,
    entries: {
      [key]: {
        errorCode: "A1",
        cause: "material-reading",
        note: "漏了数据汇聚共享",
        occurrences: 2,
        firstAt: 10,
        lastAt: 20,
      },
      "jiangsu-a-2025/q1/H2": {
        errorCode: "H2",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 10,
        lastAt: 10,
      },
      "jiangsu-a-2025/q1/B1": {
        errorCode: "B1",
        cause: null,
        note: "",
        occurrences: 0,
        firstAt: 10,
        lastAt: 10,
      },
      "bad-key": {
        errorCode: "A1",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 10,
        lastAt: 10,
      },
    },
  });
  const parsed = parseShenlunHubErrors(valid);
  expect(Object.keys(parsed.entries).length === 1, "坏条目未被过滤");
  expect(parsed.entries[key]?.occurrences === 2, "有效记录未保留");
  expect(("jiangsu-a-2025/q1/H2" in parsed.entries) === false, "H2 未被拒绝");
  expect(
    Object.keys(parseShenlunHubErrors("not-json").entries).length === 0,
    "坏 JSON 未回退",
  );
  expect(
    Object.keys(parseShenlunHubErrors('{"schemaVersion":2,"entries":{}}').entries)
      .length === 0,
    "坏 schema 未回退",
  );

  let store = emptyShenlunHubErrors();
  store = recordShenlunHubError(store, key, {
    errorCode: "A1",
    cause: "material-reading",
    note: "first",
  }, 100);
  expect(store.entries[key]?.occurrences === 1, "首次记录应为 1");
  expect(store.entries[key]?.firstAt === 100, "firstAt 应为 100");

  store = recordShenlunHubError(store, key, { errorCode: "A1", note: "changed" }, 200);
  expect(store.entries[key]?.occurrences === 1, "改备注不应累加");
  expect(store.entries[key]?.lastAt === 100, "改备注不应改 lastAt");
  expect(store.entries[key]?.note === "changed", "备注未更新");

  const beforeMetadata = store;
  store = updateShenlunHubErrorMetadata(store, key, {
    cause: "method",
  });
  expect(store.entries[key]?.cause === "method", "归因未更新");
  expect(store.entries[key]?.occurrences === 1, "改归因不应累加");
  expect(
    updateShenlunHubErrorMetadata(store, "missing/key/A1", { note: "x" }) === store,
    "缺记录 update 应为 no-op",
  );
  expect(
    updateShenlunHubErrorMetadata(store, key, { cause: "method" }) === store,
    "无变化 update 应返回原对象",
  );
  expect(beforeMetadata.entries[key]?.cause === "material-reading", "update 修改了输入");

  store = confirmShenlunHubErrorRecurrence(store, key, 300);
  expect(store.entries[key]?.occurrences === 2, "confirm 应 +1");
  expect(store.entries[key]?.lastAt === 300, "confirm 应更新 lastAt");
  expect(getShenlunHubErrorSeverity(1) === "initial", "1 次应为初现");
  expect(getShenlunHubErrorSeverity(2) === "recurring", "2 次应为复发");
  expect(getShenlunHubErrorSeverity(3) === "stubborn", "3 次应为顽固");

  const h2Store = recordShenlunHubError(emptyShenlunHubErrors(), key, {
    errorCode: "H2",
  }, 400);
  expect(Object.keys(h2Store.entries).length === 0, "record 未拒绝 H2");
  const upsertH2 = upsertShenlunHubError(emptyShenlunHubErrors(), key, {
    errorCode: "H2",
  }, 400);
  expect(Object.keys(upsertH2.entries).length === 0, "upsert 未拒绝 H2");

  const removed = removeShenlunHubError(store, key);
  expect(removed.entries[key] === undefined, "remove 未删除目标键");
  expect(store.entries[key] !== undefined, "remove 修改了输入");
  expect(
    (SHENLUN_ERROR_CAUSES as readonly string[]).includes("material-reading"),
    "归因枚举缺少 material-reading",
  );

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "errors v1 解析 / record / update / confirm / remove / H2 拒绝 / 坏数据回退 全部符合"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "node --test apps/web/src/lib/shenlun-hub-storage.test.ts" }
      : {}),
  };
};

const slh04 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (condition: boolean, message: string): void => {
    if (!condition) problems.push(message);
  };

  const parsed = parseShenlunHubPlan(
    JSON.stringify({
      schemaVersion: 1,
      completed: {
        "w1/slm-02": { completedAt: 10 },
        "w5/slm-03": { completedAt: 11 },
        "w2/": { completedAt: 12 },
        "w3/slm-04": {},
      },
    }),
  );
  expect(Object.keys(parsed.completed).length === 1, "坏计划条目未过滤");
  expect(parsed.completed["w1/slm-02"]?.completedAt === 10, "有效计划条目丢失");
  expect(
    Object.keys(parseShenlunHubPlan("{").completed).length === 0,
    "坏 JSON 未回退",
  );
  expect(
    Object.keys(parseShenlunHubPlan('{"schemaVersion":2,"completed":{}}').completed)
      .length === 0,
    "坏 schema 未回退",
  );

  let plan = emptyShenlunHubPlan();
  plan = setShenlunHubPlanItem(plan, 1, "slm-02", true, 100);
  expect(plan.completed["w1/slm-02"]?.completedAt === 100, "勾选未写入");
  expect(countShenlunHubPlanCompleted(plan) === 1, "总完成数应为 1");
  expect(countShenlunHubPlanCompleted(plan, 1) === 1, "第 1 周完成数应为 1");
  expect(countShenlunHubPlanCompleted(plan, 2) === 0, "第 2 周完成数应为 0");

  plan = setShenlunHubPlanItem(plan, 1, "slm-02", false, 200);
  expect(plan.completed["w1/slm-02"] === undefined, "取消勾选未删除");
  expect(countShenlunHubPlanCompleted(plan) === 0, "取消后总数应为 0");

  const beforeInvalid = plan;
  expect(
    setShenlunHubPlanItem(plan, 5, "slm-02", true, 300) === plan,
    "非法周次 5 应 no-op",
  );
  expect(
    setShenlunHubPlanItem(plan, 1, "   ", true, 300) === plan,
    "空 itemId 应 no-op",
  );
  expect(beforeInvalid === plan, "非法操作修改了输入");

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "plan v1 解析 / 勾选 / 取消 / 按周计数 / 非法周次与空 itemId 回退 全部符合"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "node --test apps/web/src/lib/shenlun-hub-storage.test.ts" }
      : {}),
  };
};

function methodProgress(
  overrides: Partial<ShenlunHubMethodProgress> = {},
): ShenlunHubMethodProgress {
  return {
    available: true,
    basePath: "/tutorials/shenlun-fangfa",
    totalPages: 17,
    readPages: 17,
    defaultPageId: "slm-01",
    lastPageId: "slm-17",
    lastPageTitle: "结尾、范文拆解与进阶档",
    lastPageNumber: 17,
    ...overrides,
  };
}

function methodStats(
  overrides: Partial<TutorialLearningStats> = {},
): TutorialLearningStats {
  return {
    readPages: 17,
    orphanReadPages: 0,
    answeredExamples: 0,
    firstAttemptCorrectExamples: 0,
    firstAttemptSamples: 0,
    latestCorrectExamples: 0,
    firstAttemptAccuracy: null,
    recentAccuracy: null,
    accuracy: null,
    reviewCount: 0,
    scheduledReviewCount: 0,
    latestWrongCount: 0,
    lastPageId: "slm-17",
    lastPageTitle: "结尾、范文拆解与进阶档",
    lastPageNumber: 17,
    lastVisitedAt: 100,
    lastPageFallback: false,
    hasActivity: true,
    hasPageActivity: true,
    ...overrides,
  };
}

function tutorial(
  overrides: Partial<TutorialLearningTutorial> = {},
): TutorialLearningTutorial {
  return {
    tutorialKey: "shenlun",
    title: "申论 · 2025 江苏 A 卷",
    subtitle: null,
    basePath: "/tutorials/shenlun",
    defaultPageId: "c0-p0",
    totalPages: 21,
    importedPages: 21,
    exampleCount: 0,
    pdfPageCount: 0,
    fetchedAt: null,
    buildCommand: "npm run tutorial:build:shenlun",
    available: true,
    pages: [],
    shenlunCounts: {
      paperId: "jiangsu-a-2025",
      materialCount: 7,
      questionCount: 4,
      referenceCount: 11,
      referenceGroupCount: 1,
      rubricPointCount: 18,
      referenceGroups: ["fenbi"],
      questions: [
        {
          questionId: "q1",
          ordinal: 1,
          questionHash: "hash-1",
          rubricVersion: "rubric-1",
          pointIds: ["p1", "p2"],
          criterionIds: [],
          referenceCount: 3,
        },
      ],
    },
    ...overrides,
  };
}

const PAPER_META: ShenlunPaperMeta = {
  paperId: "jiangsu-a-2025",
  questions: [
    {
      questionId: "q1",
      questionHash: "hash-1",
      rubricVersion: "rubric-1",
      pointIds: ["p1", "p2"],
      criterionIds: [],
      referenceCount: 3,
    },
  ],
  referenceGroups: ["fenbi"],
};

function attempt(
  overrides: Partial<ShenlunAttempt> = {},
): ShenlunAttempt {
  return {
    attemptId: "a1",
    questionKey: "jiangsu-a-2025/q1",
    questionHash: "hash-1",
    rubricVersion: "rubric-1",
    answerText: "answer",
    logicalCharacterCount: 6,
    usedCellCount: 8,
    startedAt: 1,
    submittedAt: 2,
    durationSeconds: 1,
    reviews: {},
    reviewCompletedAt: null,
    ...overrides,
  };
}

function progressWith(
  attemptValue: ShenlunAttempt | null,
  draft = false,
): ShenlunProgressV1 {
  const progress = emptyShenlunProgress();
  if (attemptValue) progress.attempts["jiangsu-a-2025/q1"] = [attemptValue];
  if (draft) {
    progress.drafts["jiangsu-a-2025/q1"] = {
      text: "draft",
      updatedAt: 1,
      startedAt: 1,
    };
  }
  return progress;
}

const slh05 = (): CheckResult => {
  const problems: string[] = [];
  const expectKind = (
    label: string,
    progress: ShenlunProgressV1,
    method: ShenlunHubMethodProgress,
    expected: ShenlunHubNextActionKind,
  ): void => {
    const summary = buildShenlunHubSummary({
      shenlunTutorial: tutorial(),
      methodTutorial: tutorial({
        tutorialKey: "shenlun-fangfa",
        title: "申论方法论",
        basePath: "/tutorials/shenlun-fangfa",
        defaultPageId: "slm-01",
        totalPages: 17,
        importedPages: 17,
        shenlunCounts: undefined,
      }),
      methodTutorialStats: methodStats({
        readPages: method.readPages,
        lastPageId: method.lastPageId,
        lastPageNumber: method.lastPageNumber,
      }),
      shenlunProgress: progress,
    });
    if (summary.nextAction.kind !== expected) {
      problems.push(`${label}: ${summary.nextAction.kind}，期望 ${expected}`);
    }
    const direct = buildShenlunHubNextAction({
      method,
      shenlun: {
        available: true,
        basePath: "/tutorials/shenlun",
        stats: summary.shenlunStats,
        questionOrdinals: { q1: 1 },
      },
    });
    if (JSON.stringify(summary.nextAction) !== JSON.stringify(direct)) {
      problems.push(`${label}: summary 与直接调用不一致`);
    }
  };

  expectKind(
    "method-start",
    emptyShenlunProgress(),
    methodProgress({ readPages: 0, lastPageId: null, lastPageNumber: null }),
    "method-start",
  );
  expectKind(
    "method-continue",
    emptyShenlunProgress(),
    methodProgress({ readPages: 2, lastPageId: "slm-02", lastPageNumber: 2 }),
    "method-continue",
  );
  expectKind("shenlun-start", emptyShenlunProgress(), methodProgress(), "shenlun-start");
  expectKind(
    "shenlun-review",
    progressWith(attempt()),
    methodProgress(),
    "shenlun-review",
  );
  expectKind(
    "shenlun-revise",
    progressWith(
      attempt({
        reviews: {
          p1: { status: "partial", cause: null, note: "", updatedAt: 3 },
          p2: { status: "covered", cause: null, note: "", updatedAt: 3 },
        },
      }),
    ),
    methodProgress(),
    "shenlun-revise",
  );
  expectKind(
    "shenlun-draft",
    progressWith(null, true),
    methodProgress(),
    "shenlun-draft",
  );
  expectKind(
    "shenlun-rework",
    progressWith(attempt({ questionHash: "old-hash" })),
    methodProgress(),
    "shenlun-rework",
  );
  expectKind(
    "shenlun-retest",
    progressWith(
      attempt({
        reviews: {
          p1: { status: "covered", cause: null, note: "", updatedAt: 3 },
          p2: { status: "covered", cause: null, note: "", updatedAt: 3 },
        },
      }),
    ),
    methodProgress(),
    "shenlun-retest",
  );

  const methodOnly = buildShenlunHubSummary({
    shenlunTutorial: null,
    methodTutorial: tutorial({
      tutorialKey: "shenlun-fangfa",
      title: "申论方法论",
      basePath: "/tutorials/shenlun-fangfa",
      defaultPageId: "slm-01",
      totalPages: 17,
      importedPages: 17,
      shenlunCounts: undefined,
    }),
    methodTutorialStats: methodStats(),
    shenlunProgress: emptyShenlunProgress(),
  });
  if (methodOnly.nextAction.kind !== "empty") {
    problems.push(`method-only 空态: ${methodOnly.nextAction.kind}`);
  }

  const hubCard = readText(HUB_CARD);
  const hubPage = readText(HUB_PAGE);
  const bankHub = readText("apps/web/src/components/shenlun/hub-page.tsx");
  for (const [label, source] of [
    ["hub-card", hubCard],
    ["hub-page", hubPage],
  ] as const) {
    if (source === null || !source.includes("buildShenlunHubSummary")) {
      problems.push(`${label} 未调用 buildShenlunHubSummary`);
    }
    if (source !== null && source.includes("pickShenlunNextAction")) {
      problems.push(`${label} 绕过 summary 直接调用 pickShenlunNextAction`);
    }
  }
  if (bankHub === null) {
    problems.push("apps/web/src/components/shenlun/hub-page.tsx 不可读");
  } else {
    const hasStats = bankHub.includes("buildShenlunBankStats");
    const hasNext = bankHub.includes("buildShenlunBankNextAction");
    const sharesStats =
      /buildShenlunBankNextAction\(\s*\{[^}]*\bstats\b[^}]*\}\s*\)/s.test(
        bankHub,
      );
    if (!hasStats || !hasNext || !sharesStats) {
      problems.push("新 hub 的 KPI 与下一步动作未共用同一份 stats");
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "method-start / method-continue / shenlun-start / shenlun-review / shenlun-revise / shenlun-draft / shenlun-rework / shenlun-retest / empty 分支正确；legacy hub summary 与直接调用一致；新 /shenlun hub 的 KPI 与下一步动作共用同一份 stats"
        : problems.join("；"),
    ...(problems.length > 0
      ? { repro: "node --test apps/web/src/lib/shenlun-hub-next-action.test.ts" }
      : {}),
  };
};

export const shenlunHubGroup: CheckGroup = {
  prefix: "SLH",
  label: "申论学习中心",
  checks: [
    { id: "SLH-01", name: "hub 路由存在且不是第 9 个教程", run: async () => slh01() },
    { id: "SLH-02", name: "首页合并申论两卡，其余 6 卡不动", run: async () => slh02() },
    { id: "SLH-03", name: "错题存储 schema / H2 拒绝 / 坏数据回退", run: async () => slh03() },
    { id: "SLH-04", name: "计划存储 schema / 勾选取消 / 坏数据回退", run: async () => slh04() },
    { id: "SLH-05", name: "下一步动作各分支与首页一致性", run: async () => slh05() },
  ],
};
