#!/usr/bin/env node
/**
 * M15 教程学习体验 E2E（CDP，不引依赖，隔离临时 profile）
 *
 * 用法：
 *   npm run e2e:tutorial-learning -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m15/e2e.json
 *
 * 当前覆盖 M15.1 + M15.2 + M34.1 + M34.2：
 *  - v1/v2 → v3 迁移、刷新不重复补 attempts；首答 attempt 1 保留；
 *  - 首页真实续学、失效 page 回退默认页、阅读/练习双进度与首答/最近答对；
 *  - 文字选项多项排除、draft 刷新恢复；
 *  - 图片选项排除、独立放大/Esc/焦点恢复；
 *  - 答错 → 重做 → 答对，attempts 保留；
 *  - 整页重做只清当前 answers/drafts，不动 attempts/notes/favorites/annotations；
 *  - 答错记错因 → 待复习到期 → 答对 → 已排期 +3 天；
 *  - 首页 390/1440 无横向溢出。
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";

interface Args {
  base: string;
  out: string;
}

interface Assertion {
  name: string;
  expected: unknown;
  actual: unknown;
  pass: boolean;
}

interface Step {
  page: string;
  step: string;
  assertions: Assertion[];
  pass: boolean;
}

interface Rect {
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface ProgressShape {
  schemaVersion?: number;
  lastPageId?: string | null;
  lastVisitedAt?: number | null;
  pages?: Record<string, { readAt: number; percent: number }>;
  answers?: Record<string, { choice: string; correct: boolean; at: number }>;
  attempts?: Record<
    string,
    Array<{ choice: string; correct: boolean; at: number; attempt: number }>
  >;
  drafts?: Record<string, { choice: string | null; excludedKeys: string[] }>;
  bookmarks?: string[];
  favorites?: string[];
  notes?: Record<string, { text: string; updatedAt: number }>;
  annotations?: Record<string, unknown>;
  errorTags?: Record<string, { tags: string[]; updatedAt: number }>;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const YANYU_KEY = "kg:tutorial:v1:yanyu";
const TUXING_KEY = "kg:tutorial:v1:tuxing";
const ALL_TUTORIAL_KEYS = [
  "kg:tutorial:v1:ziliaofenxi",
  "kg:tutorial:v1:yanyu",
  "kg:tutorial:v1:xingshi",
  "kg:tutorial:v1:lunzheng",
  "kg:tutorial:v1:tuxing",
  "kg:tutorial:v1:shuliang",
  "kg:tutorial:v1:shenlun",
  "kg:tutorial:v1:shenlun-fangfa",
];
const TEXT_PAGE = "/tutorials/tuxing/tuxing-c2-p5";
const IMAGE_PAGE = "/tutorials/tuxing/tuxing-c1-p3";
const MIGRATION_PAGE = "/tutorials/yanyu/yanyu-c3-p1";

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m15/e2e.json";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg.startsWith("--base=")) {
      base = arg.slice("--base=".length).replace(/\/+$/, "");
    } else if (arg === "--base") {
      const value = argv[i + 1];
      if (!value) throw new Error("--base 需要一个 URL");
      base = value.replace(/\/+$/, "");
      i += 1;
    } else if (arg.startsWith("--out=")) {
      out = arg.slice("--out=".length);
    } else if (arg === "--out") {
      const value = argv[i + 1];
      if (!value) throw new Error("--out 需要一个文件");
      out = value;
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run e2e:tutorial-learning -- [--base=<url>] [--out=<json>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!base.startsWith("http://") && !base.startsWith("https://")) {
    throw new Error(`--base 不是合法 URL：${base}`);
  }
  return { base, out: path.isAbsolute(out) ? out : path.join(PROJECT_ROOT, out) };
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

class Cdp {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private listeners = new Map<string, Set<(params: unknown) => void>>();

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data) as {
        id?: number;
        method?: string;
        params?: unknown;
        result?: unknown;
        error?: unknown;
      };
      if (typeof message.id === "number") {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
        else pending.resolve(message.result);
        return;
      }
      if (message.method) {
        const handlers = this.listeners.get(message.method);
        if (handlers) for (const handler of handlers) handler(message.params);
      }
    });
  }

  send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: (value) => resolve(value as T), reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method: string, handler: (params: unknown) => void): () => void {
    const handlers = this.listeners.get(method) ?? new Set();
    handlers.add(handler);
    this.listeners.set(method, handlers);
    return () => handlers.delete(handler);
  }
}

async function evaluate<T>(cdp: Cdp, expression: string): Promise<T> {
  const result = await cdp.send<{
    result?: { value?: T };
    exceptionDetails?: unknown;
  }>("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result?.value as T;
}

async function waitForEvent(cdp: Cdp, method: string, timeoutMs: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(new Error(`等待 ${method} 超时（${timeoutMs}ms）`));
    }, timeoutMs);
    const off = cdp.on(method, () => {
      clearTimeout(timer);
      off();
      resolve();
    });
  });
}

async function waitForCondition(
  cdp: Cdp,
  expression: string,
  timeoutMs: number,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evaluate<boolean>(cdp, expression)) return true;
    await sleep(100);
  }
  return false;
}

async function waitForChrome(userDataDir: string): Promise<number> {
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  for (let i = 0; i < 150; i += 1) {
    if (existsSync(portFile)) {
      const text = readFileSync(portFile, "utf8").trim().split("\n");
      const port = Number(text[0]);
      if (Number.isInteger(port) && port > 0) return port;
    }
    await sleep(100);
  }
  throw new Error("Chrome 没有写出 DevToolsActivePort");
}

function makeStep(page: string, step: string): Step {
  return { page, step, assertions: [], pass: true };
}

function check(step: Step, name: string, actual: unknown, expected: unknown): void {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  step.assertions.push({ name, expected, actual, pass });
  if (!pass) step.pass = false;
}

function checkTrue(step: Step, name: string, actual: boolean): void {
  step.assertions.push({ name, expected: true, actual, pass: actual === true });
  if (actual !== true) step.pass = false;
}

async function navigate(
  cdp: Cdp,
  base: string,
  pagePath: string,
  options: {
    reader?: boolean;
    review?: boolean;
    detail?: boolean;
    notFound?: boolean;
  } = {},
): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  const suffix = pagePath.includes("#") ? "" : "?e2e=1";
  await cdp.send("Page.navigate", { url: `${base}${pagePath}${suffix}` });
  await loaded;
  const expectedPath = pagePath.split("#")[0] ?? pagePath;
  await waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(expectedPath)} && document.readyState === "complete"`,
    10_000,
  );
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  if (options.review === true) {
    await waitForCondition(
      cdp,
      "document.body.innerText.includes('复习中心') && document.querySelectorAll('.animate-pulse').length === 0",
      10_000,
    );
  } else if (options.detail === true) {
    await waitForCondition(
      cdp,
      "document.querySelector('[data-tutorial-course-detail]') !== null && document.querySelectorAll('.animate-pulse').length === 0",
      10_000,
    );
  } else if (options.notFound === true) {
    await waitForCondition(
      cdp,
      "document.body.innerText.includes('页面不存在')",
      10_000,
    );
  } else if (options.reader !== false) {
    await waitForCondition(
      cdp,
      "document.querySelector('[data-reader-toolbar]') !== null",
      10_000,
    );
    await waitForCondition(
      cdp,
      "document.querySelectorAll('[data-block-type=\"example-reveal\"]').length > 0",
      10_000,
    );
  } else {
    await waitForCondition(
      cdp,
      "document.body.innerText.includes('学习中心') && document.querySelectorAll('.animate-pulse').length === 0",
      10_000,
    );
  }
  await sleep(250);
}

async function reload(cdp: Cdp, options: { reader?: boolean; review?: boolean } = {}): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  if (options.review === true) {
    await waitForCondition(
      cdp,
      "document.body.innerText.includes('复习中心') && document.querySelectorAll('.animate-pulse').length === 0",
      10_000,
    );
  } else if (options.reader !== false) {
    await waitForCondition(
      cdp,
      "document.querySelector('[data-reader-toolbar]') !== null",
      10_000,
    );
  } else {
    await waitForCondition(
      cdp,
      "document.body.innerText.includes('学习中心') && document.querySelectorAll('.animate-pulse').length === 0",
      10_000,
    );
  }
  await sleep(250);
}

async function readProgress(cdp: Cdp, key: string): Promise<ProgressShape | null> {
  return evaluate<ProgressShape | null>(
    cdp,
    `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(key)}) || "null"); } catch { return null; } })()`,
  );
}

async function setProgress(cdp: Cdp, key: string, value: unknown): Promise<void> {
  await evaluate(
    cdp,
    `(() => { localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))}); return true; })()`,
  );
}

async function clearProgress(cdp: Cdp, key: string): Promise<void> {
  await evaluate(
    cdp,
    `(() => { localStorage.removeItem(${JSON.stringify(key)}); return true; })()`,
  );
}

async function setViewport(
  cdp: Cdp,
  width: number,
  height: number,
  dpr: number,
): Promise<void> {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: false,
  });
  await sleep(250);
}

const QUESTION_HELPER = String.raw`
window.__kgM15 = {
  card: function (index) {
    return document.querySelectorAll('[data-block-type="example-reveal"]')[index] || null;
  },
  button: function (root, label) {
    if (!root) return null;
    return Array.prototype.slice.call(root.querySelectorAll("button")).find(function (button) {
      return (button.textContent || "").trim() === label;
    }) || null;
  },
  choose: function (index, key) {
    var card = this.card(index);
    if (!card) return false;
    var button = card.querySelector('[aria-label="选择选项 ' + key + '"]');
    if (!button) return false;
    button.click();
    return true;
  },
  submit: function (index) {
    var button = this.button(this.card(index), "提交答案");
    if (!button) return false;
    button.click();
    return true;
  },
  redo: async function (index) {
    var card = this.card(index);
    var button = this.button(card, "重做");
    if (!button) {
      var menu = card ? card.querySelector('[data-question-menu-trigger]') : null;
      if (!menu) return false;
      menu.click();
      await new Promise(function (resolve) { setTimeout(resolve, 120); });
      button = this.button(card, "重做");
    }
    if (!button) return false;
    button.click();
    return true;
  },
  exclude: function (index, key) {
    var card = this.card(index);
    var button = card ? card.querySelector('[aria-label="排除选项 ' + key + '"]') : null;
    if (!button) {
      button = card ? card.querySelector('[aria-label="取消排除选项 ' + key + '"]') : null;
    }
    if (!button) return false;
    button.click();
    return true;
  },
  excludePressed: function (index, key) {
    var card = this.card(index);
    var button = card ? card.querySelector('[aria-label="取消排除选项 ' + key + '"]') : null;
    return button !== null;
  },
  zoom: function (index, key) {
    var card = this.card(index);
    var button = card ? card.querySelector('[aria-label="放大查看选项 ' + key + '"]') : null;
    if (!button) return false;
    button.focus();
    button.click();
    return true;
  },
  dialogOpen: function () {
    return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
  },
  pageRedo: async function () {
    var find = function () {
      return Array.prototype.slice.call(document.querySelectorAll("button")).find(function (item) {
        return (item.textContent || "").trim() === "重做本页题目";
      }) || null;
    };
    var button = find();
    if (!button) {
      // M35.2 起重做收进「更多」面板；先打开面板再点。
      var more = document.querySelector('[data-more-trigger]');
      if (!more) return false;
      more.click();
      await new Promise(function (resolve) { setTimeout(resolve, 180); });
      button = find();
    }
    if (!button) return false;
    button.click();
    return true;
  },
  confirmRedo: function () {
    var dialog = document.querySelector('[role="alertdialog"]');
    var button = dialog
      ? Array.prototype.slice.call(dialog.querySelectorAll("button")).find(function (item) {
          return (item.textContent || "").trim() === "确认重做";
        })
      : null;
    if (!button) return false;
    button.click();
    return true;
  },
  bodyText: function () { return document.body.innerText; },
  reviewTab: function (label) {
    var button = Array.prototype.slice.call(document.querySelectorAll('[data-review-tab]')).find(function (item) {
      return (item.textContent || "").trim().indexOf(label) === 0;
    });
    if (!button) return false;
    button.click();
    return true;
  },
  reviewTabCount: function (label) {
    var button = Array.prototype.slice.call(document.querySelectorAll('[data-review-tab]')).find(function (item) {
      return (item.textContent || "").trim().indexOf(label) === 0;
    });
    if (!button) return null;
    var match = (button.textContent || "").match(/(\d+)\s*$/);
    return match ? Number(match[1]) : null;
  },
  reviewLink: function (hrefPart) {
    var link = Array.prototype.slice.call(document.querySelectorAll('a')).find(function (item) {
      return (item.getAttribute("href") || "").indexOf(hrefPart) >= 0;
    });
    return link ? link.getAttribute("href") : null;
  },
  clickReviewLink: function (hrefPart) {
    var link = Array.prototype.slice.call(document.querySelectorAll('a')).find(function (item) {
      return (item.getAttribute("href") || "").indexOf(hrefPart) >= 0;
    });
    if (!link) return false;
    link.click();
    return true;
  },
  clickLabel: function (label) {
    var button = document.querySelector('[aria-label="' + label + '"]');
    if (!button) return false;
    button.focus();
    button.click();
    return true;
  },
  visibleSize: function (selector) {
    var element = document.querySelector(selector);
    if (!element) return null;
    var rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      display: getComputedStyle(element).display,
    };
  },
  dialogLabel: function () {
    var dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    return dialog ? dialog.getAttribute("aria-label") : null;
  },
  activeInside: function (selector) {
    var active = document.activeElement;
    return Boolean(active && active.closest(selector));
  },
  activeLabel: function () {
    var active = document.activeElement;
    return active ? active.getAttribute("aria-label") : null;
  },
  pressKey: function (key) {
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: key,
        bubbles: true,
        cancelable: true,
      }),
    );
    return true;
  },
  clickText: function (text) {
    var button = Array.prototype.slice.call(document.querySelectorAll("button")).find(function (item) {
      return (item.textContent || "").trim() === text;
    });
    if (!button) return false;
    button.focus();
    button.click();
    return true;
  },
};
true;
`;

async function injectHelpers(cdp: Cdp): Promise<void> {
  await evaluate(cdp, QUESTION_HELPER);
}

async function runMigrationAndHome(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const page = "M15.1";
  const step = makeStep(page, "migration-home-continue-fallback");
  await navigate(cdp, base, MIGRATION_PAGE);
  await setProgress(cdp, YANYU_KEY, {
    lastPageId: "yanyu-c3-p1",
    pages: { "yanyu-c1-p1": { readAt: 1_700_000_000_000, percent: 100 } },
    answers: {
      "yanyu-c1-p1-q01": {
        choice: "A",
        correct: false,
        at: 1_700_000_000_000,
      },
    },
    bookmarks: ["yanyu-c1-p1"],
    favorites: ["yanyu-c1-p1-q01"],
    notes: {
      "yanyu-c1-p1-q01": { text: "E2E 迁移笔记", updatedAt: 1_700_000_000_000 },
    },
    annotations: {
      "yanyu-c1-p1-q01": {
        strokes: [
          {
            points: [
              [0.1, 0.1],
              [0.2, 0.2],
            ],
            color: "#2DD4BF",
            width: 0.004,
          },
        ],
        updatedAt: 1_700_000_000_000,
      },
    },
  });
  await reload(cdp);
  const migrated = await readProgress(cdp, YANYU_KEY);
  check(step, "迁移后 schemaVersion", migrated?.schemaVersion, 3);
  check(step, "迁移后 errorTags", migrated?.errorTags, {});
  check(step, "迁移后 attempts 条数", migrated?.attempts?.["yanyu-c1-p1-q01"]?.length, 1);
  check(step, "迁移后 attempt 序号", migrated?.attempts?.["yanyu-c1-p1-q01"]?.[0]?.attempt, 1);
  check(step, "pages 保留", migrated?.pages?.["yanyu-c1-p1"]?.percent, 100);
  check(step, "bookmarks 保留", migrated?.bookmarks?.[0], "yanyu-c1-p1");
  check(step, "favorites 保留", migrated?.favorites?.[0], "yanyu-c1-p1-q01");
  check(step, "notes 保留", migrated?.notes?.["yanyu-c1-p1-q01"]?.text, "E2E 迁移笔记");
  checkTrue(
    step,
    "annotations 保留",
    Boolean(migrated?.annotations?.["yanyu-c1-p1-q01"]),
  );

  await reload(cdp);
  const again = await readProgress(cdp, YANYU_KEY);
  check(step, "二次刷新 attempts 不重复", again?.attempts?.["yanyu-c1-p1-q01"]?.length, 1);

  await navigate(cdp, base, "/tutorials", { reader: false });
  const home = await evaluate<{ hrefs: string[]; text: string }>(
    cdp,
    `(() => ({
      hrefs: Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href') || ''),
      text: document.body.innerText,
    }))()`,
  );
  checkTrue(step, "首页续学使用 lastPageId", home.hrefs.includes("/tutorials/yanyu/yanyu-c3-p1"));
  checkTrue(step, "首页显示第 7 页", home.text.includes("第 7 页"));
  checkTrue(step, "首页阅读/练习双进度", home.text.includes("已读 1/29 页") && home.text.includes("已答 1/141 题"));
  checkTrue(step, "首页首答/最近答对都有 n", home.text.includes("首答正确率") && home.text.includes("最近答对率"));

  await setProgress(cdp, YANYU_KEY, {
    ...(again ?? {}),
    lastPageId: "deleted-page",
  });
  await navigate(cdp, base, "/tutorials", { reader: false });
  const fallback = await evaluate<{ hrefs: string[]; text: string }>(
    cdp,
    `(() => ({
      hrefs: Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href') || ''),
      text: document.body.innerText,
    }))()`,
  );
  checkTrue(step, "失效 page 回退默认页", fallback.hrefs.includes("/tutorials/yanyu/yanyu-c1-p1"));
  checkTrue(step, "失效 page 有提示", fallback.text.includes("上次页面已不在目录"));
  steps.push(step);

  const attemptsStep = makeStep("M34.1 迁移", "v2-attempts-first-preserved");
  const baseTime = Date.now() - 10_000;
  const manyAttempts = Array.from({ length: 25 }, (_, index) => ({
    choice: "A",
    correct: index !== 0,
    at: baseTime + index,
    attempt: index + 1,
  }));
  // q02 模拟旧 v2 已被截断：attempt 从 7 开始，首答不可追溯；最近一次答错。
  const truncatedAttempts = [
    { choice: "B", correct: false, at: baseTime + 100, attempt: 7 },
  ];
  await setProgress(cdp, YANYU_KEY, {
    schemaVersion: 2,
    lastPageId: "yanyu-c1-p1",
    lastVisitedAt: baseTime,
    pages: { "yanyu-c1-p1": { readAt: baseTime, percent: 100 } },
    answers: {
      "yanyu-c1-p1-q01": { choice: "A", correct: true, at: baseTime + 24 },
      "yanyu-c1-p1-q02": { choice: "B", correct: false, at: baseTime + 100 },
    },
    attempts: {
      "yanyu-c1-p1-q01": manyAttempts,
      "yanyu-c1-p1-q02": truncatedAttempts,
    },
    drafts: {},
    bookmarks: [],
    favorites: [],
    notes: {},
    annotations: {},
  });
  // /tutorials 只读 localStorage，不会回写迁移结果；先进 yanyu 阅读器让 Provider 写回 v3。
  await navigate(cdp, base, "/tutorials/yanyu/yanyu-c1-p1");
  await sleep(500);
  const trimmed = await readProgress(cdp, YANYU_KEY);
  check(attemptsStep, "v2→v3 schemaVersion", trimmed?.schemaVersion, 3);
  check(attemptsStep, "v2→v3 errorTags", trimmed?.errorTags, {});
  check(attemptsStep, "attempts 条数 20", trimmed?.attempts?.["yanyu-c1-p1-q01"]?.length, 20);
  check(
    attemptsStep,
    "保留真正首答 attempt=1",
    trimmed?.attempts?.["yanyu-c1-p1-q01"]?.[0]?.attempt,
    1,
  );
  check(
    attemptsStep,
    "第 2 条从 attempt=7 开始",
    trimmed?.attempts?.["yanyu-c1-p1-q01"]?.[1]?.attempt,
    7,
  );
  await navigate(cdp, base, "/tutorials", { reader: false });
  const trimmedHome = (
    await evaluate<string>(cdp, "document.body.innerText")
  ).replace(/\s+/g, " ");
  checkTrue(
    attemptsStep,
    "首答正确率取真正首答（0%）",
    trimmedHome.includes("首答正确率 0.0%"),
  );
  checkTrue(
    attemptsStep,
    "最近答对率 = 1/2（50%）",
    trimmedHome.includes("最近答对率 50.0%"),
  );
  checkTrue(
    attemptsStep,
    "首答 n=firstAttemptSamples(1)",
    /首答正确率 0\.0%\s*n=1/.test(trimmedHome),
  );
  checkTrue(
    attemptsStep,
    "最近答对 n=answeredExamples(2)",
    /最近答对率 50\.0%\s*n=2/.test(trimmedHome),
  );
  steps.push(attemptsStep);
}

async function runTextExclude(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M15.2 文字选项", "multi-exclude-draft-refresh");
  await navigate(cdp, base, TEXT_PAGE);
  await clearProgress(cdp, TUXING_KEY);
  await reload(cdp);
  await injectHelpers(cdp);
  check(
    step,
    "题干/选项无默认高亮底色",
    await evaluate<number>(
      cdp,
      `document.querySelectorAll('[data-tutorial-question] span[class*="bg-accent/10"]').length`,
    ),
    0,
  );
  await evaluate(cdp, "window.__kgM15.exclude(0, 'A')");
  await evaluate(cdp, "window.__kgM15.exclude(0, 'C')");
  let progress = await readProgress(cdp, TUXING_KEY);
  check(
    step,
    "draft excludedKeys",
    progress?.drafts?.["tuxing-c2-p5-q01"]?.excludedKeys,
    ["A", "C"],
  );
  await reload(cdp);
  await injectHelpers(cdp);
  checkTrue(step, "刷新后 A 仍排除", await evaluate(cdp, "window.__kgM15.excludePressed(0, 'A')"));
  checkTrue(step, "刷新后 C 仍排除", await evaluate(cdp, "window.__kgM15.excludePressed(0, 'C')"));
  await evaluate(cdp, "window.__kgM15.exclude(0, 'C')");
  await evaluate(cdp, "window.__kgM15.choose(0, 'C')");
  progress = await readProgress(cdp, TUXING_KEY);
  check(step, "取消 C 后可选择 C", progress?.drafts?.["tuxing-c2-p5-q01"]?.choice, "C");
  await evaluate(cdp, "window.__kgM15.exclude(0, 'D')");
  await evaluate(cdp, "window.__kgM15.exclude(0, 'B')");
  await evaluate(cdp, "window.__kgM15.exclude(0, 'C')");
  const blocked = await evaluate<{ text: string; state: ProgressShape | null }>(
    cdp,
    `(() => ({ text: window.__kgM15.bodyText(), state: null }))()`,
  );
  checkTrue(step, "不能排除最后候选", blocked.text.includes("至少保留一个可选项"));
  steps.push(step);
}

async function runImageExcludeZoom(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M15.2 图片选项", "image-exclude-zoom");
  const assertZoomSizing = async (viewportWidth: number): Promise<void> => {
    await evaluate(
      cdp,
      `document.querySelector('[data-block-type="example-reveal"]')?.scrollIntoView({ block: "start" }); true`,
    );
    await waitForCondition(
      cdp,
      `(() => {
        const img = document.querySelector('[aria-label="放大查看选项 C"] img');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      })()`,
      5_000,
    );
    const thumbnail = await evaluate<Rect | null>(
      cdp,
      `(() => {
        const img = document.querySelector('[aria-label="放大查看选项 C"] img');
        if (!img) return null;
        const r = img.getBoundingClientRect();
        return { width: r.width, height: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      })()`,
    );
    if (!thumbnail) {
      checkTrue(step, `${viewportWidth} 选项缩略图存在`, false);
      return;
    }

    const before = await readProgress(cdp, TUXING_KEY);
    checkTrue(step, `${viewportWidth} 打开放大`, await evaluate(cdp, `window.__kgM15.zoom(0, "C")`));
    await waitForCondition(
      cdp,
      `(() => {
        const img = document.querySelector('[role="dialog"][aria-modal="true"] img');
        return Boolean(img && img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().width > 0);
      })()`,
      5_000,
    );
    const lightbox = await evaluate<Rect | null>(
      cdp,
      `(() => {
        const img = document.querySelector('[role="dialog"][aria-modal="true"] img');
        if (!img) return null;
        const r = img.getBoundingClientRect();
        return { width: r.width, height: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      })()`,
    );
    const during = await readProgress(cdp, TUXING_KEY);
    const viewport = await evaluate<{ width: number; height: number }>(
      cdp,
      `({ width: window.innerWidth, height: window.innerHeight })`,
    );
    if (!lightbox) {
      checkTrue(step, `${viewportWidth} 灯箱图存在`, false);
      return;
    }

    const sizeRatio = Math.max(
      lightbox.width / thumbnail.width,
      lightbox.height / thumbnail.height,
    );
    const thumbnailRatio = thumbnail.width / thumbnail.height;
    const lightboxRatio = lightbox.width / lightbox.height;
    const aspectOk = Math.abs(thumbnailRatio - lightboxRatio) <= 0.02;
    const lightboxInside =
      lightbox.left >= 0 &&
      lightbox.top >= 0 &&
      lightbox.right <= viewport.width + 0.5 &&
      lightbox.bottom <= viewport.height + 0.5;
    step.assertions.push({
      name: `${viewportWidth} 尺寸/宽高比/视口记录`,
      expected: { minScale: 1.5, aspectTolerance: 0.02 },
      actual: {
        thumbnail,
        lightbox,
        sizeRatio,
        thumbnailRatio,
        lightboxRatio,
        viewport,
        lightboxInside,
      },
      pass: sizeRatio >= 1.5 && aspectOk && lightboxInside,
    });
    checkTrue(step, `${viewportWidth} 灯箱至少 1.5×`, sizeRatio >= 1.5);
    checkTrue(step, `${viewportWidth} 宽高比一致`, aspectOk);
    checkTrue(step, `${viewportWidth} 灯箱不超出视口`, lightboxInside);
    const openOverflow = await evaluate<{ scroll: number; inner: number }>(
      cdp,
      `({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth })`,
    );
    check(
      step,
      `${viewportWidth} 灯箱打开时无横向溢出`,
      openOverflow.scroll,
      openOverflow.inner,
    );
    check(
      step,
      `${viewportWidth} 放大不改变 choice`,
      during?.drafts?.["tuxing-c1-p3-q01"]?.choice ?? null,
      before?.drafts?.["tuxing-c1-p3-q01"]?.choice ?? null,
    );
    check(
      step,
      `${viewportWidth} 放大不改变 excludedKeys`,
      during?.drafts?.["tuxing-c1-p3-q01"]?.excludedKeys ?? [],
      before?.drafts?.["tuxing-c1-p3-q01"]?.excludedKeys ?? [],
    );

    await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
    await waitForCondition(cdp, `!window.__kgM15.dialogOpen()`, 5_000);
    const after = await readProgress(cdp, TUXING_KEY);
    check(
      step,
      `${viewportWidth} 关闭后 choice 不变`,
      after?.drafts?.["tuxing-c1-p3-q01"]?.choice ?? null,
      before?.drafts?.["tuxing-c1-p3-q01"]?.choice ?? null,
    );
    check(
      step,
      `${viewportWidth} 关闭后 excludedKeys 不变`,
      after?.drafts?.["tuxing-c1-p3-q01"]?.excludedKeys ?? [],
      before?.drafts?.["tuxing-c1-p3-q01"]?.excludedKeys ?? [],
    );
    check(
      step,
      `${viewportWidth} 关闭后焦点恢复`,
      await evaluate(cdp, `window.__kgM15.activeLabel()`),
      "放大查看选项 C",
    );

    const stemOpened = await evaluate<boolean>(
      cdp,
      `(() => {
        const button = document.querySelector('[aria-label^="放大查看："]');
        if (!button) return false;
        button.focus();
        button.click();
        return true;
      })()`,
    );
    checkTrue(step, `${viewportWidth} 题干大图可打开`, stemOpened);
    if (stemOpened) {
      await waitForCondition(
        cdp,
        `(() => {
          const img = document.querySelector('[role="dialog"][aria-modal="true"] img');
          return Boolean(img && img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().width > 0);
        })()`,
        5_000,
      );
      const large = await evaluate<Rect | null>(
        cdp,
        `(() => {
          const img = document.querySelector('[role="dialog"][aria-modal="true"] img');
          if (!img) return null;
          const r = img.getBoundingClientRect();
          return { width: r.width, height: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        })()`,
      );
      const currentViewport = await evaluate<{ width: number; height: number }>(
        cdp,
        `({ width: window.innerWidth, height: window.innerHeight })`,
      );
      checkTrue(
        step,
        `${viewportWidth} 大图不超出视口`,
        Boolean(
          large &&
            large.left >= 0 &&
            large.top >= 0 &&
            large.right <= currentViewport.width + 0.5 &&
            large.bottom <= currentViewport.height + 0.5,
        ),
      );
      await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
      await waitForCondition(cdp, `!window.__kgM15.dialogOpen()`, 5_000);
    }
  };

  await setViewport(cdp, 1280, 900, 1);
  await navigate(cdp, base, IMAGE_PAGE);
  await clearProgress(cdp, TUXING_KEY);
  await reload(cdp);
  await injectHelpers(cdp);
  await evaluate(cdp, "window.__kgM15.exclude(0, 'A')");
  await evaluate(cdp, "window.__kgM15.exclude(0, 'B')");
  const before = await readProgress(cdp, TUXING_KEY);
  check(
    step,
    "图片选项排除 A+B",
    before?.drafts?.["tuxing-c1-p3-q01"]?.excludedKeys,
    ["A", "B"],
  );
  checkTrue(step, "打开选项 C 放大", await evaluate(cdp, "window.__kgM15.zoom(0, 'C')"));
  await waitForCondition(cdp, "window.__kgM15.dialogOpen()", 5_000);
  checkTrue(step, "放大弹窗打开", await evaluate(cdp, "window.__kgM15.dialogOpen()"));
  const during = await readProgress(cdp, TUXING_KEY);
  check(
    step,
    "放大不改变排除状态",
    during?.drafts?.["tuxing-c1-p3-q01"]?.excludedKeys,
    ["A", "B"],
  );
  check(step, "放大不改变 choice", during?.drafts?.["tuxing-c1-p3-q01"]?.choice ?? null, null);
  await evaluate(
    cdp,
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true",
  );
  await waitForCondition(cdp, "!window.__kgM15.dialogOpen()", 5_000);
  checkTrue(step, "Esc 关闭放大", !(await evaluate(cdp, "window.__kgM15.dialogOpen()")));
  check(
    step,
    "Esc 后焦点回放大按钮",
    await evaluate(cdp, "window.__kgM15.activeLabel()"),
    "放大查看选项 C",
  );
  await reload(cdp);
  await injectHelpers(cdp);
  checkTrue(step, "刷新后 A 仍排除", await evaluate(cdp, "window.__kgM15.excludePressed(0, 'A')"));
  checkTrue(step, "刷新后 B 仍排除", await evaluate(cdp, "window.__kgM15.excludePressed(0, 'B')"));

  await assertZoomSizing(1280);
  await setViewport(cdp, 390, 844, 2);
  await reload(cdp);
  await injectHelpers(cdp);
  await assertZoomSizing(390);
  await setViewport(cdp, 1280, 900, 1);
  steps.push(step);
}

async function runAttemptsAndPageRedo(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M15.2 作答历史", "attempts-redo-page-redo");
  await navigate(cdp, base, TEXT_PAGE);
  await setProgress(cdp, TUXING_KEY, {
    lastPageId: "tuxing-c2-p5",
    pages: { "tuxing-c2-p5": { readAt: 1_700_000_000_000, percent: 100 } },
    answers: {},
    bookmarks: [],
    favorites: ["tuxing-c2-p5-q01"],
    notes: {
      "tuxing-c2-p5-q01": { text: "E2E 保留笔记", updatedAt: 1_700_000_000_000 },
    },
    annotations: {
      "tuxing-c2-p5-q01": {
        strokes: [
          {
            points: [
              [0.1, 0.1],
              [0.2, 0.2],
            ],
            color: "#2DD4BF",
            width: 0.004,
          },
        ],
        updatedAt: 1_700_000_000_000,
      },
    },
  });
  await reload(cdp);
  await injectHelpers(cdp);

  await evaluate(cdp, "window.__kgM15.choose(0, 'B')");
  await evaluate(cdp, "window.__kgM15.submit(0)");
  let progress = await readProgress(cdp, TUXING_KEY);
  check(step, "第一次答错 attempt 1", progress?.attempts?.["tuxing-c2-p5-q01"]?.[0]?.correct, false);

  await evaluate(cdp, "window.__kgM15.redo(0)");
  progress = await readProgress(cdp, TUXING_KEY);
  check(step, "单题重做后当前 answer 清空", progress?.answers?.["tuxing-c2-p5-q01"] ?? null, null);
  check(step, "单题重做保留 attempt 1", progress?.attempts?.["tuxing-c2-p5-q01"]?.length, 1);

  await evaluate(cdp, "window.__kgM15.choose(0, 'A')");
  await evaluate(cdp, "window.__kgM15.submit(0)");
  progress = await readProgress(cdp, TUXING_KEY);
  check(step, "第二次答对 attempts 2", progress?.attempts?.["tuxing-c2-p5-q01"]?.length, 2);
  check(step, "最近 attempt 为正确", progress?.attempts?.["tuxing-c2-p5-q01"]?.[1]?.correct, true);

  await evaluate(cdp, "window.__kgM15.choose(1, 'B')");
  await evaluate(cdp, "window.__kgM15.submit(1)");
  await evaluate(cdp, "window.__kgM15.choose(2, 'A')");
  await evaluate(cdp, "window.__kgM15.submit(2)");
  checkTrue(step, "打开整页重做确认", await evaluate(cdp, "window.__kgM15.pageRedo()"));
  await waitForCondition(cdp, "document.querySelector('[role=\"alertdialog\"]') !== null", 5_000);
  checkTrue(step, "确认面板出现", await evaluate(cdp, "document.querySelector('[role=\"alertdialog\"]') !== null"));
  await evaluate(cdp, "window.__kgM15.confirmRedo()");
  await waitForCondition(
    cdp,
    "Object.keys(JSON.parse(localStorage.getItem('kg:tutorial:v1:tuxing') || '{}').answers || {}).length === 0",
    5_000,
  );
  progress = await readProgress(cdp, TUXING_KEY);
  check(step, "整页重做清空当前 answers", Object.keys(progress?.answers ?? {}).length, 0);
  check(step, "整页重做保留 q1 attempts", progress?.attempts?.["tuxing-c2-p5-q01"]?.length, 2);
  check(step, "整页重做保留 notes", progress?.notes?.["tuxing-c2-p5-q01"]?.text, "E2E 保留笔记");
  check(step, "整页重做保留 favorites", progress?.favorites?.[0], "tuxing-c2-p5-q01");
  checkTrue(
    step,
    "整页重做保留 annotations",
    Boolean(progress?.annotations?.["tuxing-c2-p5-q01"]),
  );
  steps.push(step);
}

async function runReviewCenter(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M15.3 复习中心", "pending-favorites-notes-bookmarks-orphan");
  await navigate(cdp, base, "/tutorials/review", { review: true });
  await clearProgress(cdp, YANYU_KEY);
  await setProgress(cdp, TUXING_KEY, {
    schemaVersion: 2,
    lastPageId: "tuxing-c2-p5",
    lastVisitedAt: 1_700_000_000_000,
    pages: { "tuxing-c2-p5": { readAt: 1_700_000_000_000, percent: 100 } },
    answers: {},
    attempts: {
      "tuxing-c2-p5-q01": [
        { choice: "B", correct: false, at: 1_700_000_000_000, attempt: 1 },
      ],
    },
    drafts: {},
    bookmarks: ["tuxing-c2-p5"],
    favorites: ["tuxing-c2-p5-q02"],
    notes: {
      "tuxing-c2-p5-q01": {
        text: "复习中心 E2E 笔记",
        updatedAt: 1_700_000_000_000,
      },
    },
    annotations: {},
  });
  await reload(cdp, { review: true });
  await injectHelpers(cdp);

  const pendingHref = await evaluate<string | null>(
    cdp,
    `window.__kgM15.reviewLink("tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q01")`,
  );
  check(
    step,
    "待复习深链",
    pendingHref,
    "/tutorials/tuxing/tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q01",
  );
  check(
    step,
    "待复习计数 1",
    await evaluate<number | null>(cdp, `window.__kgM15.reviewTabCount("待复习")`),
    1,
  );

  await evaluate(cdp, `window.__kgM15.clickReviewLink("tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q01")`);
  await waitForCondition(
    cdp,
    "location.pathname.endsWith('/tutorials/tuxing/tuxing-c2-p5') && location.hash === '#tutorial-block-tuxing-c2-p5-q01'",
    10_000,
  );
  checkTrue(
    step,
    "待复习可回到 block 锚点",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('#tutorial-block-tuxing-c2-p5-q01') !== null",
    ),
  );

  await navigate(cdp, base, "/tutorials/review", { review: true });
  await injectHelpers(cdp);
  await evaluate(cdp, `window.__kgM15.reviewTab("收藏题目")`);
  await waitForCondition(
    cdp,
    `window.__kgM15.reviewLink("tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q02") !== null`,
    5_000,
  );
  check(
    step,
    "收藏深链",
    await evaluate<string | null>(
      cdp,
      `window.__kgM15.reviewLink("tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q02")`,
    ),
    "/tutorials/tuxing/tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q02",
  );

  await evaluate(cdp, `window.__kgM15.reviewTab("我的笔记")`);
  await waitForCondition(
    cdp,
    `window.__kgM15.bodyText().includes("复习中心 E2E 笔记")`,
    5_000,
  );
  check(
    step,
    "笔记深链",
    await evaluate<string | null>(
      cdp,
      `window.__kgM15.reviewLink("tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q01")`,
    ),
    "/tutorials/tuxing/tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q01",
  );

  await evaluate(cdp, `window.__kgM15.reviewTab("页面书签")`);
  await waitForCondition(
    cdp,
    `window.__kgM15.reviewLink("/tutorials/tuxing/tuxing-c2-p5") !== null`,
    5_000,
  );
  check(
    step,
    "书签页链接",
    await evaluate<string | null>(
      cdp,
      `window.__kgM15.reviewLink("/tutorials/tuxing/tuxing-c2-p5")`,
    ),
    "/tutorials/tuxing/tuxing-c2-p5",
  );

  await navigate(cdp, base, "/tutorials", { reader: false });
  const homeText = (
    await evaluate<string>(cdp, "document.body.innerText")
  ).replace(/\s+/g, " ");
  checkTrue(step, "首页待复习数=1", homeText.includes("待复习 1 道"));

  await navigate(cdp, base, TEXT_PAGE);
  await injectHelpers(cdp);
  await evaluate(cdp, "window.__kgM15.choose(0, 'A')");
  await evaluate(cdp, "window.__kgM15.submit(0)");
  await navigate(cdp, base, "/tutorials/review", { review: true });
  await injectHelpers(cdp);
  check(
    step,
    "答对后待复习深链消失",
    await evaluate<string | null>(
      cdp,
      `window.__kgM15.reviewLink("tuxing-c2-p5#tutorial-block-tuxing-c2-p5-q01")`,
    ),
    null,
  );
  const reviewText = (
    await evaluate<string>(cdp, "window.__kgM15.bodyText()")
  ).replace(/\s+/g, " ");
  checkTrue(
    step,
    "答对后待复习空态",
    reviewText.includes("今天没有到期复习"),
  );

  const current = await readProgress(cdp, TUXING_KEY);
  await setProgress(cdp, TUXING_KEY, {
    ...(current ?? {}),
    attempts: {
      ...(current?.attempts ?? {}),
      "deleted-block": [
        { choice: "A", correct: false, at: 1_700_000_000_100, attempt: 1 },
      ],
    },
    bookmarks: [...(current?.bookmarks ?? []), "deleted-page"],
  });
  await reload(cdp, { review: true });
  await injectHelpers(cdp);
  const orphanText = await evaluate<string>(cdp, "window.__kgM15.bodyText()");
  checkTrue(step, "orphan 单独显示", orphanText.includes("无法定位（保留本地记录）"));
  checkTrue(step, "orphan 保留原始 block id", orphanText.includes("deleted-block"));
  check(
    step,
    "orphan 不生成 block 死链",
    await evaluate<string | null>(cdp, `window.__kgM15.reviewLink("deleted-block")`),
    null,
  );
  check(
    step,
    "orphan 不生成 page 死链",
    await evaluate<string | null>(cdp, `window.__kgM15.reviewLink("deleted-page")`),
    null,
  );
  steps.push(step);
}

async function runScheduleAndErrorTags(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M34.2 复习调度与错因", "wrong-tags-due-correct-scheduled");
  await navigate(cdp, base, TEXT_PAGE);
  await clearProgress(cdp, TUXING_KEY);
  await clearProgress(cdp, YANYU_KEY);
  await reload(cdp);
  await injectHelpers(cdp);

  await evaluate(cdp, "window.__kgM15.choose(0, 'B')");
  await evaluate(cdp, "window.__kgM15.submit(0)");
  await waitForCondition(
    cdp,
    `window.__kgM15.bodyText().includes("这道题错在哪")`,
    5_000,
  );
  checkTrue(
    step,
    "答错后显示错因面板",
    await evaluate<boolean>(
      cdp,
      `window.__kgM15.bodyText().includes("这道题错在哪")`,
    ),
  );
  check(
    step,
    "5 个错因 chips",
    await evaluate<number>(
      cdp,
      `Array.from(document.querySelectorAll('button')).filter(function (button) {
        return ["不会", "方法不熟", "审题", "计算", "粗心"].indexOf((button.textContent || "").trim()) >= 0;
      }).length`,
    ),
    5,
  );
  await evaluate(cdp, `window.__kgM15.clickText("不会")`);
  await evaluate(cdp, `window.__kgM15.clickText("计算")`);
  await evaluate(cdp, `window.__kgM15.clickText("保存错因")`);

  let progress = await readProgress(cdp, TUXING_KEY);
  check(step, "保存后 schemaVersion", progress?.schemaVersion, 3);
  check(
    step,
    "errorTags 写入",
    progress?.errorTags?.["tuxing-c2-p5-q01"]?.tags,
    ["不会", "计算"],
  );
  checkTrue(
    step,
    "errorTags.updatedAt 有效",
    (progress?.errorTags?.["tuxing-c2-p5-q01"]?.updatedAt ?? 0) > 0,
  );
  check(
    step,
    "错因不改 answers.correct",
    progress?.answers?.["tuxing-c2-p5-q01"]?.correct,
    false,
  );
  check(
    step,
    "错因不改 attempts 条数",
    progress?.attempts?.["tuxing-c2-p5-q01"]?.length,
    1,
  );

  await navigate(cdp, base, "/tutorials/review", { review: true });
  await injectHelpers(cdp);
  check(
    step,
    "待复习计数 1",
    await evaluate<number | null>(cdp, `window.__kgM15.reviewTabCount("待复习")`),
    1,
  );
  const dueText = (
    await evaluate<string>(cdp, "window.__kgM15.bodyText()")
  ).replace(/\s+/g, " ");
  checkTrue(step, "到期文案=今天", dueText.includes("到期：今天"));
  checkTrue(
    step,
    "错因标签在复习中心可见",
    dueText.includes("不会") && dueText.includes("计算"),
  );

  await evaluate(cdp, `window.__kgM15.reviewTab("已排期")`);
  await waitForCondition(
    cdp,
    `window.__kgM15.bodyText().includes("没有已排期的题")`,
    5_000,
  );
  checkTrue(
    step,
    "已排期空态",
    await evaluate<boolean>(
      cdp,
      `window.__kgM15.bodyText().includes("没有已排期的题")`,
    ),
  );

  await navigate(cdp, base, TEXT_PAGE);
  await injectHelpers(cdp);
  await evaluate(cdp, "window.__kgM15.redo(0)");
  await evaluate(cdp, "window.__kgM15.choose(0, 'A')");
  await evaluate(cdp, "window.__kgM15.submit(0)");
  progress = await readProgress(cdp, TUXING_KEY);
  check(
    step,
    "答对后 errorTags 不自动清除",
    progress?.errorTags?.["tuxing-c2-p5-q01"]?.tags,
    ["不会", "计算"],
  );
  check(
    step,
    "答对后 attempts=2",
    progress?.attempts?.["tuxing-c2-p5-q01"]?.length,
    2,
  );
  check(
    step,
    "最新一次答对",
    progress?.attempts?.["tuxing-c2-p5-q01"]?.[1]?.correct,
    true,
  );

  await navigate(cdp, base, "/tutorials/review", { review: true });
  await injectHelpers(cdp);
  check(
    step,
    "待复习清空",
    await evaluate<number | null>(cdp, `window.__kgM15.reviewTabCount("待复习")`),
    0,
  );
  await evaluate(cdp, `window.__kgM15.reviewTab("已排期")`);
  await waitForCondition(
    cdp,
    `window.__kgM15.bodyText().includes("下次：3 天后")`,
    5_000,
  );
  check(
    step,
    "已排期计数 1",
    await evaluate<number | null>(cdp, `window.__kgM15.reviewTabCount("已排期")`),
    1,
  );
  const scheduledText = (
    await evaluate<string>(cdp, "window.__kgM15.bodyText()")
  ).replace(/\s+/g, " ");
  checkTrue(step, "已排期文案 +3 天", scheduledText.includes("下次：3 天后"));
  checkTrue(
    step,
    "已排期仍显示错因",
    !scheduledText.includes("未记错因") && scheduledText.includes("不会"),
  );

  await navigate(cdp, base, "/tutorials", { reader: false });
  const homeText = (
    await evaluate<string>(cdp, "document.body.innerText")
  ).replace(/\s+/g, " ");
  checkTrue(step, "首页今天没有到期复习", homeText.includes("今天没有到期复习"));
  checkTrue(step, "首页已排期 1 道", homeText.includes("已排期 1 道"));
  checkTrue(step, "首页行内待复习 0 题", homeText.includes("今天待复习 0 题"));
  checkTrue(
    step,
    "首页首答 0% / 最近 100%",
    homeText.includes("首答正确率 0.0%") &&
      homeText.includes("最近答对率 100.0%"),
  );
  steps.push(step);
}

async function measureOverflow(cdp: Cdp): Promise<{
  inner: number;
  scroll: number;
  offenders: number;
}> {
  return evaluate(
    cdp,
    `(() => {
      const inner = window.innerWidth;
      const scroll = document.documentElement.scrollWidth;
      const inScrollContainer = (el) => {
        const container = el.closest('.overflow-x-auto, [data-scroll-container]');
        return container !== null && container !== el;
      };
      let offenders = 0;
      for (const el of document.querySelectorAll('body *')) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        if (inScrollContainer(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && (rect.right > inner + 1 || rect.left < -1)) offenders += 1;
      }
      return { inner, scroll, offenders };
    })()`,
  );
}

async function runLongPageRail(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M15.4 长页", "section-rail-scrollspy-next-unanswered");
  await setViewport(cdp, 1536, 900, 1);
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c9");
  await injectHelpers(cdp);

  const rail = await evaluate<{
    width: number;
    height: number;
    hasHelper?: boolean;
    href?: string;
  } | null>(
    cdp,
    `(() => {
      if (!window.__kgM15) return { width: 0, height: 0, hasHelper: false, href: location.href };
      return window.__kgM15.visibleSize("[data-section-rail]");
    })()`,
  );
  checkTrue(step, "1536 右栏可见", (rail?.width ?? 0) > 0);
  const navCount = await evaluate<number>(
    cdp,
    `document.querySelectorAll("[data-section-rail] nav a").length`,
  );
  checkTrue(step, "小节导航非空", navCount > 0);
  const initialCurrent = await evaluate<number>(
    cdp,
    `document.querySelectorAll('[data-section-rail] a[aria-current="location"]').length`,
  );
  checkTrue(step, "初始当前小节高亮", initialCurrent > 0);

  const targetHref = await evaluate<string>(
    cdp,
    `document.querySelectorAll("[data-section-rail] nav a")[1]?.getAttribute("href") ?? ""`,
  );
  checkTrue(step, "目标小节有锚点", targetHref.startsWith("#tutorial-block-"));
  await evaluate(
    cdp,
    `document.querySelectorAll("[data-section-rail] nav a")[1]?.click(); true`,
  );
  await waitForCondition(cdp, `location.hash === ${JSON.stringify(targetHref)}`, 5_000);
  await sleep(300);
  const activeHref = await evaluate<string>(
    cdp,
    `document.querySelector('[data-section-rail] a[aria-current="location"]')?.getAttribute("href") ?? ""`,
  );
  check(step, "点击后当前小节高亮", activeHref, targetHref);
  checkTrue(
    step,
    "右栏显示本页学习状态",
    (await evaluate<string>(cdp, "window.__kgM15.bodyText()")).includes(
      "本页当前已答",
    ),
  );

  checkTrue(step, "点击下一未答", await evaluate(cdp, `window.__kgM15.clickText("下一未答")`));
  await sleep(450);
  checkTrue(
    step,
    "下一未答聚焦到 block",
    await evaluate<boolean>(
      cdp,
      `document.activeElement?.closest('[id^="tutorial-block-"]') !== null`,
    ),
  );

  await setViewport(cdp, 1440, 900, 1);
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c9");
  await injectHelpers(cdp);
  const rail1440 = await evaluate<{ width: number } | null>(
    cdp,
    `window.__kgM15.visibleSize("[data-section-rail]")`,
  );
  check(step, "1440 不出第三栏", rail1440?.width ?? 0, 0);
  const articleWidth = await evaluate<number>(
    cdp,
    `Math.round(document.querySelector(".tutorial-reader")?.getBoundingClientRect().width ?? 0)`,
  );
  checkTrue(step, "1440 正文未因三栏压缩", articleWidth >= 800);
  steps.push(step);
}

async function runMobileChrome(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M15.4 移动端", "toolbar-more-dialog-focus");
  await setViewport(cdp, 390, 844, 2);
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c9");
  await injectHelpers(cdp);

  const overflow = await measureOverflow(cdp);
  check(step, "390 scrollWidth === innerWidth", overflow.scroll, overflow.inner);
  check(step, "390 超宽 offender", overflow.offenders, 0);
  const toolbar = await evaluate<{ width: number; height: number } | null>(
    cdp,
    `window.__kgM15.visibleSize("[data-reader-toolbar]")`,
  );
  checkTrue(step, "390 工具条未多行堆满", (toolbar?.height ?? 999) < 140);

  for (const selector of [
    '[aria-label="打开教程目录"]',
    '[aria-label="搜索教程"]',
    '[aria-label="加入书签"], [aria-label="取消书签"]',
    '[aria-label="更多阅读设置"]',
  ]) {
    const size = await evaluate<{ width: number; height: number } | null>(
      cdp,
      `window.__kgM15.visibleSize(${JSON.stringify(selector)})`,
    );
    checkTrue(
      step,
      `主操作 ${selector} ≥44px`,
      (size?.width ?? 0) >= 44 && (size?.height ?? 0) >= 44,
    );
  }
  const hiddenFont = await evaluate<{ width: number } | null>(
    cdp,
    `window.__kgM15.visibleSize('[aria-label="缩小字号"]')`,
  );
  check(step, "字号控件默认收进更多面板", hiddenFont?.width ?? 0, 0);

  checkTrue(step, "打开更多面板", await evaluate(cdp, `window.__kgM15.clickLabel("更多阅读设置")`));
  await waitForCondition(
    cdp,
    `window.__kgM15.dialogLabel() === "更多阅读设置"`,
    5_000,
  );
  check(step, "更多面板打开", await evaluate(cdp, `window.__kgM15.dialogLabel()`), "更多阅读设置");
  checkTrue(
    step,
    "更多面板焦点进入",
    await evaluate<boolean>(cdp, `window.__kgM15.activeInside("#tutorial-more-panel")`),
  );

  const moreLayer = await evaluate<{
    topOwner: string;
    bottomOwner: string;
    panelOwner: string;
  }>(
    cdp,
    `(() => {
      const panel = document.getElementById("tutorial-more-panel");
      const owner = (x, y) => {
        const el = document.elementFromPoint(x, y);
        if (!el) return "none";
        if (panel && panel.contains(el)) return "panel";
        if (el.closest("[data-more-overlay]")) return "overlay";
        if (el.closest("[data-reader-mobile-bar]")) return "bottom-bar";
        if (el.closest("[data-shell-chrome]")) return "shell-chrome";
        if (el.closest("[data-question-actions]")) return "question-actions";
        return "content";
      };
      const rect = panel ? panel.getBoundingClientRect() : null;
      return {
        topOwner: owner(window.innerWidth - 10, 10),
        bottomOwner: owner(window.innerWidth - 10, window.innerHeight - 10),
        panelOwner: rect
          ? owner(Math.round(window.innerWidth / 2), Math.round(rect.top + 60))
          : "no-panel",
      };
    })()`,
  );
  check(step, "更多遮罩盖住顶栏", moreLayer.topOwner, "overlay");
  check(step, "更多遮罩盖住底栏", moreLayer.bottomOwner, "overlay");
  check(step, "更多面板位于遮罩之上", moreLayer.panelOwner, "panel");

  const tabbed = await evaluate<string | null>(
    cdp,
    `(() => {
      const panel = document.getElementById("tutorial-more-panel");
      const items = panel ? Array.from(panel.querySelectorAll('button:not([disabled]), a[href]')) : [];
      if (items.length === 0) return null;
      items[items.length - 1].focus();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
      return document.activeElement ? document.activeElement.getAttribute("aria-label") : null;
    })()`,
  );
  check(step, "Tab 焦点锁回面板首个控件", tabbed, "关闭更多设置");
  await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === null`, 5_000);
  check(step, "Esc 关闭更多面板", await evaluate(cdp, `window.__kgM15.dialogLabel()`), null);
  check(step, "更多面板关闭后焦点恢复", await evaluate(cdp, `window.__kgM15.activeLabel()`), "更多阅读设置");

  checkTrue(step, "打开搜索", await evaluate(cdp, `window.__kgM15.clickLabel("搜索教程")`));
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === "搜索教程"`, 5_000);
  check(
    step,
    "搜索打开聚焦输入框",
    await evaluate<string | null>(cdp, `document.activeElement?.getAttribute("aria-label") ?? null`),
    "搜索关键词",
  );

  const searchLayer = await evaluate<{
    topOwner: string;
    bottomOwner: string;
    panelOwner: string;
  }>(
    cdp,
    `(() => {
      const panel = document.querySelector('[role="dialog"][aria-label="搜索教程"]');
      const owner = (x, y) => {
        const el = document.elementFromPoint(x, y);
        if (!el) return "none";
        if (panel && panel.contains(el)) return "panel";
        if (el.closest("[data-search-overlay]")) return "overlay";
        if (el.closest("[data-reader-mobile-bar]")) return "bottom-bar";
        if (el.closest("[data-shell-chrome]")) return "shell-chrome";
        if (el.closest("[data-question-actions]")) return "question-actions";
        return "content";
      };
      const rect = panel ? panel.getBoundingClientRect() : null;
      return {
        topOwner: owner(window.innerWidth - 10, 10),
        bottomOwner: owner(window.innerWidth - 10, window.innerHeight - 10),
        panelOwner: rect
          ? owner(Math.round(window.innerWidth / 2), Math.round(rect.top + 60))
          : "no-panel",
      };
    })()`,
  );
  check(step, "搜索遮罩盖住顶栏", searchLayer.topOwner, "overlay");
  check(step, "搜索遮罩盖住底栏", searchLayer.bottomOwner, "overlay");
  check(step, "搜索面板位于遮罩之上", searchLayer.panelOwner, "panel");

  await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === null`, 5_000);
  check(step, "搜索关闭后焦点恢复", await evaluate(cdp, `window.__kgM15.activeLabel()`), "搜索教程");

  checkTrue(step, "打开移动目录", await evaluate(cdp, `window.__kgM15.clickLabel("打开教程目录")`));
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === "教程目录"`, 5_000);
  checkTrue(
    step,
    "目录打开焦点进入",
    await evaluate<boolean>(cdp, `window.__kgM15.activeInside("#tutorial-outline-drawer")`),
  );

  const drawerLayer = await evaluate<{
    topOwner: string;
    bottomOwner: string;
    middleOwner: string;
    height: number;
    top: number;
    viewport: number;
  }>(
    cdp,
    `(() => {
      const owner = (x, y) => {
        const el = document.elementFromPoint(x, y);
        if (!el) return "none";
        if (el.closest("#tutorial-outline-drawer")) return "drawer";
        if (el.closest("[data-outline-overlay]")) return "overlay";
        if (el.closest("[data-reader-mobile-bar]")) return "bottom-bar";
        if (el.closest("[data-shell-chrome]")) return "shell-chrome";
        if (el.closest("[data-question-actions]")) return "question-actions";
        return "content";
      };
      const aside = document.getElementById("tutorial-outline-drawer");
      const rect = aside ? aside.getBoundingClientRect() : null;
      return {
        topOwner: owner(window.innerWidth - 10, 10),
        bottomOwner: owner(window.innerWidth - 10, window.innerHeight - 10),
        middleOwner: owner(160, Math.round(window.innerHeight / 2)),
        height: rect ? Math.round(rect.height) : 0,
        top: rect ? Math.round(rect.top) : -1,
        viewport: window.innerHeight,
      };
    })()`,
  );
  check(step, "目录遮罩盖住顶栏", drawerLayer.topOwner, "overlay");
  check(step, "目录遮罩盖住底栏", drawerLayer.bottomOwner, "overlay");
  check(step, "目录面板位于遮罩之上", drawerLayer.middleOwner, "drawer");
  check(step, "目录全屏高度", drawerLayer.height, drawerLayer.viewport);
  check(step, "目录贴顶", drawerLayer.top, 0);

  await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === null`, 5_000);
  check(step, "目录关闭后焦点恢复", await evaluate(cdp, `window.__kgM15.activeLabel()`), "打开教程目录");

  checkTrue(
    step,
    "底栏目录可打开",
    await evaluate<boolean>(
      cdp,
      `(() => {
        const trigger = document.querySelector('[data-reader-mobile-bar] [aria-label="打开教程目录"]');
        if (!(trigger instanceof HTMLElement)) return false;
        trigger.focus();
        trigger.click();
        return true;
      })()`,
    ),
  );
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === "教程目录"`, 5_000);
  const bottomDrawer = await evaluate<{ height: number; top: number; viewport: number }>(
    cdp,
    `(() => {
      const aside = document.getElementById("tutorial-outline-drawer");
      const rect = aside ? aside.getBoundingClientRect() : null;
      return {
        height: rect ? Math.round(rect.height) : 0,
        top: rect ? Math.round(rect.top) : -1,
        viewport: window.innerHeight,
      };
    })()`,
  );
  check(step, "底栏目录全屏高度", bottomDrawer.height, bottomDrawer.viewport);
  check(step, "底栏目录贴顶", bottomDrawer.top, 0);
  await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
  await waitForCondition(cdp, `window.__kgM15.dialogLabel() === null`, 5_000);
  check(
    step,
    "底栏目录关闭后焦点恢复",
    await evaluate(cdp, `window.__kgM15.activeLabel()`),
    "打开教程目录",
  );

  await setViewport(cdp, 768, 1024, 1);
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c9");
  const overflow768 = await measureOverflow(cdp);
  check(step, "768 scrollWidth === innerWidth", overflow768.scroll, overflow768.inner);
  check(step, "768 超宽 offender", overflow768.offenders, 0);
  steps.push(step);
}

async function runReviewResponsive(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  for (const viewport of [
    { width: 390, height: 844, dpr: 2 },
    { width: 1440, height: 900, dpr: 1 },
  ]) {
    const step = makeStep("M15.3 复习中心响应式", `review-overflow-${viewport.width}`);
    await setViewport(cdp, viewport.width, viewport.height, viewport.dpr);
    await navigate(cdp, base, "/tutorials/review", { review: true });
    const overflow = await measureOverflow(cdp);
    check(step, "scrollWidth === innerWidth", overflow.scroll, overflow.inner);
    check(step, "超宽 offender", overflow.offenders, 0);
    steps.push(step);
  }
}

async function runHomeResponsive(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  for (const viewport of [
    { width: 390, height: 844, dpr: 2 },
    { width: 1440, height: 900, dpr: 1 },
  ]) {
    const step = makeStep("M15.1 响应式", `home-overflow-${viewport.width}`);
    await setViewport(cdp, viewport.width, viewport.height, viewport.dpr);
    await navigate(cdp, base, "/tutorials", { reader: false });
    const measured = await evaluate<{ inner: number; scroll: number; offenders: number }>(
      cdp,
      `(() => {
        const inner = window.innerWidth;
        const scroll = document.documentElement.scrollWidth;
        let offenders = 0;
        for (const el of document.querySelectorAll('body *')) {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && (rect.right > inner + 1 || rect.left < -1)) offenders += 1;
        }
        return { inner, scroll, offenders };
      })()`,
    );
    check(step, "scrollWidth === innerWidth", measured.scroll, measured.inner);
    check(step, "超宽 offender", measured.offenders, 0);
    steps.push(step);
  }
}

async function runM35InformationArchitecture(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep(
    "M35.1–M35.2 信息架构与阅读器",
    "course-detail-toolbar-block-note",
  );
  await setViewport(cdp, 1440, 900, 1);
  for (const key of ALL_TUTORIAL_KEYS) await clearProgress(cdp, key);

  await navigate(cdp, base, "/tutorials", { reader: false });
  await injectHelpers(cdp);
  const groupTitles = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-course-group]')).map((el) => el.getAttribute('data-course-group'))`,
  );
  check(step, "首页按 moduleName 分 4 组", groupTitles, [
    "资料分析",
    "言语理解与表达",
    "判断推理",
    "数量关系",
  ]);
  const cardKeys = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-course-card]')).map((el) => el.getAttribute('data-course-card'))`,
  );
  check(step, "首页 6 张课程卡", cardKeys.length, 6);
  const statuses = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-course-card] [data-course-status]')).map((el) => (el.textContent || '').trim())`,
  );
  check(step, "清空后 6 张卡均为未开始", statuses, [
    "未开始",
    "未开始",
    "未开始",
    "未开始",
    "未开始",
    "未开始",
  ]);
  const cardText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-course-card]')?.innerText ?? ''`,
  );
  checkTrue(
    step,
    "未开始卡不显示四个 0",
    !cardText.includes("已读 0/0") && !cardText.includes("已答 0/0"),
  );
  checkTrue(step, "卡片主体无构建命令", !cardText.includes("npm run tutorial"));
  checkTrue(
    step,
    "卡片保留课程结构",
    cardText.includes("42 页") && cardText.includes("297 例题"),
  );
  checkTrue(
    step,
    "首页有搜索入口",
    await evaluate<boolean>(
      cdp,
      `document.querySelector('[aria-label="搜索教程"]') !== null`,
    ),
  );
  await evaluate(cdp, `window.__kgM15.clickLabel("搜索教程")`);
  await waitForCondition(
    cdp,
    `document.querySelector('[role="dialog"][aria-label="搜索教程"]') !== null`,
    5_000,
  );
  const scopes = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-search-scope]')).map((el) => el.getAttribute('data-search-scope'))`,
  );
  check(step, "首页搜索默认只有全部教程", scopes, ["all"]);
  await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
  await waitForCondition(
    cdp,
    `document.querySelector('[role="dialog"][aria-label="搜索教程"]') === null`,
    5_000,
  );

  const now = Date.now();
  await setProgress(cdp, YANYU_KEY, {
    schemaVersion: 3,
    lastPageId: "yanyu-c1-p1",
    lastVisitedAt: now,
    pages: { "yanyu-c1-p1": { readAt: now, percent: 100 } },
    answers: { "yanyu-c1-p1-q01": { choice: "A", correct: false, at: now } },
    attempts: {
      "yanyu-c1-p1-q01": [
        { attempt: 1, choice: "A", correct: false, at: now },
      ],
    },
    bookmarks: ["yanyu-c1-p1"],
    favorites: [],
    notes: {},
    annotations: {},
    errorTags: {},
  });
  // 申论方法论的到期错题不能进首页 footer（fullReview 读全量，footer 只算 6 门行测）。
  await setProgress(cdp, "kg:tutorial:v1:shenlun-fangfa", {
    schemaVersion: 3,
    attempts: {
      "slm-02-q1": [{ attempt: 1, choice: "A", correct: false, at: now }],
    },
  });
  await reload(cdp, { reader: false });
  const yanyuStatus = await evaluate<string | null>(
    cdp,
    `(() => {
      const card = document.querySelector('[data-course-card="yanyu"]');
      return card
        ? (card.querySelector('[data-course-status]')?.textContent || '').trim()
        : null;
    })()`,
  );
  check(step, "到期复习 → 待复习 Badge", yanyuStatus, "待复习");
  const footerText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-tutorial-review-footer]')?.innerText ?? ''`,
  );
  checkTrue(step, "footer 待复习只统计行测", footerText.includes("待复习 1 道"));
  checkTrue(step, "footer 不含申论数字", !footerText.includes("申论"));

  await navigate(cdp, base, "/tutorials/yanyu", { detail: true });
  await waitForCondition(
    cdp,
    `document.querySelector('[data-course-page-row]') !== null`,
    5_000,
  );
  check(
    step,
    "言语入口是详情页",
    await evaluate<string>(cdp, "location.pathname"),
    "/tutorials/yanyu",
  );
  const yanyuChapters = await evaluate<number>(
    cdp,
    `document.querySelectorAll('[data-course-chapter]').length`,
  );
  check(step, "言语详情 12 组", yanyuChapters, 12);
  const yanyuPageHref = await evaluate<string | null>(
    cdp,
    `document.querySelector('[data-course-page-row]')?.getAttribute('href') ?? null`,
  );
  checkTrue(
    step,
    "页行指向阅读路由",
    (yanyuPageHref ?? "").startsWith("/tutorials/yanyu/"),
  );
  checkTrue(
    step,
    "详情显示双进度",
    await evaluate<boolean>(
      cdp,
      `(() => {
        const el = document.querySelector('[data-course-progress]');
        return Boolean(
          el && el.innerText.includes('阅读进度') && el.innerText.includes('练习进度'),
        );
      })()`,
    ),
  );
  checkTrue(
    step,
    "详情显示来源折叠",
    await evaluate<boolean>(
      cdp,
      `document.body.innerText.includes('内容信息与来源')`,
    ),
  );
  checkTrue(
    step,
    "无时长数据时不显示约 N 分钟",
    await evaluate<boolean>(
      cdp,
      `!document.querySelector('[data-tutorial-course-detail]')?.innerText.includes('约 ')`,
    ),
  );

  await navigate(cdp, base, "/tutorials/ziliaofenxi", { detail: true });
  check(
    step,
    "资料分析旧入口是详情页",
    await evaluate<string>(cdp, "location.pathname"),
    "/tutorials/ziliaofenxi",
  );
  checkTrue(
    step,
    "资料分析详情有章节",
    await evaluate<boolean>(
      cdp,
      `document.querySelectorAll('[data-course-chapter]').length > 0`,
    ),
  );
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c7-p3");
  check(
    step,
    "资料分析阅读页仍可用",
    await evaluate<string>(cdp, "location.pathname"),
    "/tutorials/ziliaofenxi/ziliaofenxi-c7-p3",
  );
  checkTrue(
    step,
    "资料分析阅读页有工具条",
    await evaluate<boolean>(
      cdp,
      `document.querySelector('[data-reader-toolbar]') !== null`,
    ),
  );

  await navigate(cdp, base, "/tutorials/unknown-key", { notFound: true });
  checkTrue(
    step,
    "未知 key 显示 404 UI",
    await evaluate<boolean>(
      cdp,
      `document.body.innerText.includes('页面不存在')`,
    ),
  );

  await navigate(cdp, base, "/tutorials/yanyu/yanyu-c1-p1");
  await injectHelpers(cdp);
  const actionCount = await evaluate<number>(
    cdp,
    `Array.from(document.querySelectorAll('[data-toolbar-actions] button')).filter((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== 'none' &&
        style.visibility !== 'hidden'
      );
    }).length`,
  );
  check(step, "1440 工具条主动作 4 个", actionCount, 4);
  const toolbarText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-reader-toolbar]')?.innerText ?? ''`,
  );
  checkTrue(
    step,
    "工具条不再显示已浏览/本页 %",
    !toolbarText.includes("已浏览") && !toolbarText.includes("本页 "),
  );
  await evaluate(cdp, `window.__kgM15.clickLabel("更多阅读设置")`);
  await waitForCondition(
    cdp,
    `document.getElementById('tutorial-more-panel') !== null`,
    5_000,
  );
  const moreText = await evaluate<string>(
    cdp,
    `document.getElementById('tutorial-more-panel')?.innerText ?? ''`,
  );
  checkTrue(
    step,
    "更多面板含字号/禅/隐藏提示/重做/快捷键",
    ["正文字号", "禅模式", "隐藏题目提示", "重做本页题目", "键盘快捷键"].every(
      (text) => moreText.includes(text),
    ),
  );
  await evaluate(cdp, `window.__kgM15.pressKey("Escape")`);
  await waitForCondition(
    cdp,
    `document.getElementById('tutorial-more-panel') === null`,
    5_000,
  );
  const navCountExpression = `Array.from(document.querySelectorAll('[aria-label="上一页与下一页"]')).filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }).length`;
  check(
    step,
    "1440 只有一份上下页导航",
    await evaluate<number>(cdp, navCountExpression),
    1,
  );

  await setViewport(cdp, 1536, 900, 1);
  await navigate(cdp, base, "/tutorials/yanyu/yanyu-c1-p1");
  await injectHelpers(cdp);
  check(
    step,
    "1536 只有一份上下页导航",
    await evaluate<number>(cdp, navCountExpression),
    1,
  );
  const rail = await evaluate<{ width: number } | null>(
    cdp,
    `window.__kgM15.visibleSize('[data-section-rail]')`,
  );
  checkTrue(step, "1536 右栏可见", (rail?.width ?? 0) > 0);

  await setViewport(cdp, 1440, 900, 1);
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c9");
  const defaultOpacity = await evaluate<string>(
    cdp,
    `getComputedStyle(document.querySelector('[data-block-note-trigger]')).opacity`,
  );
  check(step, "块笔记默认透明", defaultOpacity, "0");
  const focusOpacity = await evaluate<string>(
    cdp,
    `(() => {
      const button = document.querySelector('[data-block-note-trigger]');
      if (!button) return Promise.resolve('missing');
      button.focus();
      return new Promise((resolve) =>
        setTimeout(() => resolve(getComputedStyle(button).opacity), 250),
      );
    })()`,
  );
  check(step, "块笔记 focus-within 后显示", focusOpacity, "1");

  const noteNow = Date.now();
  await setProgress(cdp, "kg:tutorial:v1:ziliaofenxi", {
    schemaVersion: 3,
    notes: {
      "ziliaofenxi-c9-focus": { text: "E2E 块笔记", updatedAt: noteNow },
    },
  });
  await reload(cdp);
  const savedOpacity = await evaluate<string>(
    cdp,
    `(() => {
      const el = document.querySelector('[data-block-note-trigger][data-saved="true"]');
      return el ? getComputedStyle(el).opacity : 'missing';
    })()`,
  );
  check(step, "已保存块笔记常显", savedOpacity, "1");

  await setViewport(cdp, 390, 844, 2);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  await navigate(cdp, base, "/tutorials/ziliaofenxi/ziliaofenxi-c9");
  await injectHelpers(cdp);
  const pointerCoarse = await evaluate<boolean>(
    cdp,
    `matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches`,
  );
  checkTrue(step, "390 触控模拟生效", pointerCoarse);
  const noteSize = await evaluate<{ width: number; height: number } | null>(
    cdp,
    `window.__kgM15.visibleSize('[data-block-note-trigger]')`,
  );
  checkTrue(
    step,
    "390 块笔记触控 ≥44px",
    (noteSize?.width ?? 0) >= 44 && (noteSize?.height ?? 0) >= 44,
  );
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });

  steps.push(step);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-m15-${process.pid}`,
  );
  rmSync(userDataDir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 100,
  });
  mkdirSync(userDataDir, { recursive: true });

  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  const steps: Step[] = [];
  let ws: WebSocket | null = null;
  try {
    const port = await waitForChrome(userDataDir);
    const target = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then(
      (response) =>
        response.json() as Promise<{ webSocketDebuggerUrl: string; id: string }>,
    );
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws?.addEventListener("open", () => resolve(), { once: true });
      ws?.addEventListener("error", () => reject(new Error("CDP WebSocket 失败")), {
        once: true,
      });
    });
    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.setDownloadBehavior", { behavior: "deny" }).catch(() => undefined);

    await runMigrationAndHome(cdp, args.base, steps);
    await runTextExclude(cdp, args.base, steps);
    await runImageExcludeZoom(cdp, args.base, steps);
    await runAttemptsAndPageRedo(cdp, args.base, steps);
    await runReviewCenter(cdp, args.base, steps);
    await runScheduleAndErrorTags(cdp, args.base, steps);
    await runLongPageRail(cdp, args.base, steps);
    await runMobileChrome(cdp, args.base, steps);
    await runReviewResponsive(cdp, args.base, steps);
    await runHomeResponsive(cdp, args.base, steps);
    await runM35InformationArchitecture(cdp, args.base, steps);

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      profile: "temporary",
      summary: {
        steps: steps.length,
        passedSteps: steps.filter((step) => step.pass).length,
        assertions: assertions.length,
        passed: assertions.length - failed.length,
        failed: failed.length,
      },
      steps,
    };
    mkdirSync(path.dirname(args.out), { recursive: true });
    writeFileSync(args.out, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

    for (const step of steps) {
      console.log(
        `${step.pass ? "✓" : "✗"} ${step.page} / ${step.step}  ` +
          `${step.assertions.filter((item) => item.pass).length}/${step.assertions.length}`,
      );
      for (const assertion of step.assertions.filter((item) => !item.pass)) {
        console.log(
          `  ✗ ${assertion.name}  expected=${JSON.stringify(assertion.expected)} actual=${JSON.stringify(assertion.actual)}`,
        );
      }
    }
    console.log(
      `\ne2e: ${payload.summary.passed}/${payload.summary.assertions} assertions, ` +
        `${payload.summary.passedSteps}/${payload.summary.steps} steps`,
    );
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    try {
      ws?.close();
    } catch {
      // ignore
    }
    chrome.kill("SIGTERM");
    await sleep(150);
    rmSync(userDataDir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
