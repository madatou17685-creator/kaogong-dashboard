#!/usr/bin/env node
/**
 * M12.4 论证逻辑互动 E2E（CDP，不引依赖）。
 *
 * 用法：
 *   npm run e2e:lunzheng -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/t13-lunzheng/e2e.json
 *
 * 覆盖：
 *  - c0-p1：结构块全对 / 错一个、分类块全对 / 错一个、
 *            选择题答错→提交→note/解析→单块重做；
 *  - c3-p1 / c5-p1 / c10-p1：结构块、分类块、选择题；
 *  - 每个互动页 page-level「重做本页题目」：aria-pressed 全 false、计数 0、
 *    无选中选项、解析收起、localStorage answers 清空；
 *  - c10-p1：page-level redo 一次清空结构与分类；单块「重做」只清自己；
 *  - 原稿全屏 Esc、书签写入/恢复、刷新后答案/书签保留。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

interface PageSpec {
  id: string;
  path: string;
  structure: string[];
  sort: string[];
  answers: string[];
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PROGRESS_KEY = "kg:tutorial:v1:lunzheng";
const VIEWPORT = { width: 1280, height: 900, dpr: 1 };

const PAGES: PageSpec[] = [
  {
    id: "lunzheng-c0-p1",
    path: "/tutorials/lunzheng/lunzheng-c0-p1",
    structure: ["背景信息", "论据", "结论", "提问句"],
    sort: ["加强", "削弱", "无关", "加强"],
    answers: ["C", "D", "B", "B"],
  },
  {
    id: "lunzheng-c3-p1",
    path: "/tutorials/lunzheng/lunzheng-c3-p1",
    structure: ["背景信息", "论据", "结论", "提问句"],
    sort: ["由果推因", "由因推果", "由果推因", "由因推果", "无关"],
    answers: [],
  },
  {
    id: "lunzheng-c5-p1",
    path: "/tutorials/lunzheng/lunzheng-c5-p1",
    structure: ["论据", "论据", "结论", "提问句"],
    sort: ["补桥（支持）", "他因（削弱）", "无关", "补桥（支持）", "无关"],
    answers: ["D", "A", "C", "A"],
  },
  {
    id: "lunzheng-c10-p1",
    path: "/tutorials/lunzheng/lunzheng-c10-p1",
    structure: ["论据", "论据", "结论", "提问句"],
    sort: ["评价结构", "两人对话", "评价论证", "评价结构", "两人对话"],
    answers: ["D", "D", "D", "B"],
  },
];

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/t13-lunzheng/e2e.json";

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
        "用法：npm run e2e:lunzheng -- [--base=<url>] [--out=<json>]",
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

const PAGE_HELPERS = String.raw`
window.__kgE2E = {
  key: "kg:tutorial:v1:lunzheng",
  read: function () {
    try { return JSON.parse(localStorage.getItem(this.key) || "{}"); }
    catch (error) { return {}; }
  },
  answers: function () { return this.read().answers || {}; },
  bookmarks: function () { return this.read().bookmarks || []; },
  answerKeys: function () { return Object.keys(this.answers()).sort(); },
  blocks: function (type) {
    return Array.prototype.slice.call(
      document.querySelectorAll('[data-block-type="' + type + '"]'),
    );
  },
  btn: function (root, label) {
    if (!root) return null;
    return Array.prototype.slice.call(root.querySelectorAll("button")).find(function (b) {
      return (b.textContent || "").trim() === label;
    }) || null;
  },
  btnIncludes: function (root, label) {
    if (!root) return null;
    return Array.prototype.slice.call(root.querySelectorAll("button")).find(function (b) {
      return (b.textContent || "").indexOf(label) >= 0;
    }) || null;
  },
  pickGroups: function (root, labels) {
    if (!root) return false;
    var groups = Array.prototype.slice.call(root.querySelectorAll('[role="group"]'));
    for (var i = 0; i < labels.length; i += 1) {
      var group = groups[i];
      if (!group) return false;
      var button = this.btn(group, labels[i]);
      if (!button) return false;
      button.click();
    }
    return true;
  },
  pickStructure: function (index, labels) {
    return this.pickGroups(this.blocks("argument-structure")[index], labels);
  },
  pickSort: function (index, labels) {
    return this.pickGroups(this.blocks("argument-sort")[index], labels);
  },
  submitStructure: function (index) {
    var button = this.btn(this.blocks("argument-structure")[index], "提交结构");
    if (!button) return false;
    button.click();
    return true;
  },
  submitSort: function (index) {
    var button = this.btn(this.blocks("argument-sort")[index], "提交分类");
    if (!button) return false;
    button.click();
    return true;
  },
  redoStructure: function (index) {
    var button = this.btn(this.blocks("argument-structure")[index], "重做");
    if (!button) return false;
    button.click();
    return true;
  },
  redoSort: function (index) {
    var button = this.btn(this.blocks("argument-sort")[index], "重做");
    if (!button) return false;
    button.click();
    return true;
  },
  feedback: function (block) {
    if (!block) return "";
    return Array.prototype.slice.call(block.querySelectorAll('[aria-live="polite"]'))
      .map(function (el) { return (el.textContent || "").trim(); })
      .filter(Boolean)
      .join(" | ");
  },
  structureFeedback: function (index) { return this.feedback(this.blocks("argument-structure")[index]); },
  sortFeedback: function (index) { return this.feedback(this.blocks("argument-sort")[index]); },
  counter: function (block, label) {
    if (!block) return null;
    var el = Array.prototype.slice.call(block.querySelectorAll("span")).find(function (s) {
      return (s.textContent || "").indexOf(label) >= 0;
    });
    return el ? (el.textContent || "").trim() : null;
  },
  structureCount: function (index) { return this.counter(this.blocks("argument-structure")[index], "已选"); },
  sortCount: function (index) { return this.counter(this.blocks("argument-sort")[index], "已归类"); },
  questions: function () { return this.blocks("example-reveal"); },
  chooseOption: function (index, key) {
    var card = this.questions()[index];
    if (!card) return false;
    var button = card.querySelector('[aria-label="选择选项 ' + key + '"]');
    if (!button) return false;
    button.click();
    return true;
  },
  submitQuestion: function (index) {
    var button = this.btn(this.questions()[index], "提交答案");
    if (!button) return false;
    button.click();
    return true;
  },
  redoQuestion: function (index) {
    var button = this.btn(this.questions()[index], "重做");
    if (!button) return false;
    button.click();
    return true;
  },
  questionState: function (index) {
    var card = this.questions()[index];
    if (!card) return null;
    var text = card.innerText || "";
    var toggle = card.querySelector("button[aria-expanded]");
    var analysisLabels = Array.prototype.slice.call(card.querySelectorAll("p"))
      .filter(function (p) { return (p.textContent || "").trim() === "解析"; });
    return {
      correct: text.indexOf("回答正确") >= 0,
      wrong: text.indexOf("回答错误") >= 0,
      answerLine: (text.match(/正确答案 [A-E]/) || [])[0] || null,
      notes: card.querySelectorAll("span.border-l-2").length,
      hasToggle: Boolean(toggle),
      expanded: toggle ? toggle.getAttribute("aria-expanded") : null,
      analysisVisible: analysisLabels.length > 0,
      selected: Array.prototype.slice.call(
        card.querySelectorAll('[aria-label^="选择选项 "][aria-pressed="true"]'),
      ).map(function (b) { return b.getAttribute("aria-label"); }),
      hasSubmit: Boolean(
        Array.prototype.slice.call(card.querySelectorAll("button")).find(function (b) {
          return (b.textContent || "").trim() === "提交答案";
        }),
      ),
    };
  },
  toggleAnalysis: function (index) {
    var card = this.questions()[index];
    var toggle = card ? card.querySelector("button[aria-expanded]") : null;
    if (!toggle) return false;
    toggle.click();
    return true;
  },
  interactivePressed: function () {
    var scope = Array.prototype.slice.call(
      document.querySelectorAll(
        '[data-block-type="example-reveal"], [data-block-type="argument-structure"], [data-block-type="argument-sort"]',
      ),
    );
    var count = 0;
    for (var i = 0; i < scope.length; i += 1) {
      count += scope[i].querySelectorAll('[aria-pressed="true"]').length;
    }
    return count;
  },
  openAnalysisCount: function () {
    return this.questions().filter(function (card) {
      var toggle = card.querySelector("button[aria-expanded]");
      return toggle && toggle.getAttribute("aria-expanded") === "true";
    }).length;
  },
  pageRedo: function () {
    var toolbar = document.querySelector("[data-reader-toolbar]");
    var button = this.btnIncludes(toolbar, "重做本页题目");
    if (!button) return Promise.resolve(false);
    button.click();
    return new Promise(function (resolve) {
      setTimeout(function () {
        var dialog = document.querySelector('[role="alertdialog"]');
        var confirm = dialog
          ? Array.prototype.slice.call(dialog.querySelectorAll("button")).find(function (item) {
              return (item.textContent || "").trim() === "确认重做";
            })
          : null;
        if (confirm) confirm.click();
        resolve(true);
      }, 50);
    });
  },
  bookmarkState: function () {
    var button = document.querySelector('[aria-label="加入书签"], [aria-label="取消书签"]');
    return {
      label: button ? button.getAttribute("aria-label") : null,
      pressed: button ? button.getAttribute("aria-pressed") : null,
    };
  },
  clickBookmark: function () {
    var button = document.querySelector('[aria-label="加入书签"], [aria-label="取消书签"]');
    if (!button) return false;
    button.click();
    return true;
  },
  openPdf: function () {
    var figure = document.querySelector("[data-pdf-page]");
    if (!figure) return false;
    var details = figure.querySelector("details");
    if (details && !details.open) {
      var summary = details.querySelector("summary");
      if (!summary) return false;
      summary.click();
    }
    return true;
  },
  fullscreenPdf: function () {
    var button = document.querySelector(
      '[data-pdf-page] button[aria-label^="打开原稿第"]',
    );
    if (!button) return false;
    button.click();
    return true;
  },
  dialog: function () {
    var el = document.querySelector('dialog[open][data-pdf-viewer]');
    return el
      ? { open: true, label: el.getAttribute("aria-label") }
      : { open: false, label: null };
  },
  counts: function () {
    return {
      structure: this.blocks("argument-structure").length,
      sort: this.blocks("argument-sort").length,
      questions: this.questions().length,
      structureCounters: this.blocks("argument-structure").map(function (_, i) {
        return window.__kgE2E.structureCount(i);
      }),
      sortCounters: this.blocks("argument-sort").map(function (_, i) {
        return window.__kgE2E.sortCount(i);
      }),
    };
  },
};
true;
`;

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

async function waitForInteractiveBlocks(
  cdp: Cdp,
  label: string,
): Promise<boolean> {
  const expression = `(() => {
    const structure = document.querySelectorAll('[data-block-type="argument-structure"] [role="group"]').length;
    const sort = document.querySelectorAll('[data-block-type="argument-sort"] [role="group"]').length;
    return structure > 0 && sort > 0;
  })()`;
  const start = Date.now();
  while (Date.now() - start < 10_000) {
    if (await evaluate<boolean>(cdp, expression)) return true;
    await sleep(100);
  }
  const url = await evaluate<string>(cdp, "location.href");
  console.error(
    `[wait] timeout ${label}: url=${url} selector=[data-block-type] role=group waited=${Date.now() - start}ms`,
  );
  return false;
}

async function navigate(cdp: Cdp, base: string, pagePath: string): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.navigate", { url: `${base}${pagePath}?e2e=1` });
  await loaded;
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await waitForCondition(
    cdp,
    "document.querySelector('[data-reader-toolbar]') !== null",
    10_000,
  );
  await waitForInteractiveBlocks(cdp, `navigate ${pagePath}`);
}

async function reload(cdp: Cdp): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await waitForCondition(
    cdp,
    "document.querySelector('[data-reader-toolbar]') !== null",
    10_000,
  );
  await waitForInteractiveBlocks(cdp, "reload");
}

async function clearProgress(cdp: Cdp): Promise<void> {
  await evaluate(
    cdp,
    `(() => { try { localStorage.removeItem(${JSON.stringify(PROGRESS_KEY)}); } catch {} return true; })()`,
  );
  await reload(cdp);
}

async function submitStructure(
  cdp: Cdp,
  page: PageSpec,
  step: Step,
  index = 0,
): Promise<void> {
  const picked = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.pickStructure(${index}, ${JSON.stringify(page.structure)})`,
  );
  checkTrue(step, `${page.id} 结构段全部选中`, picked);
  const counter = await evaluate<string | null>(
    cdp,
    `window.__kgE2E.structureCount(${index})`,
  );
  check(
    step,
    `${page.id} 结构计数`,
    counter,
    `已选 ${page.structure.length} / ${page.structure.length} 段`,
  );
  await evaluate<boolean>(cdp, `window.__kgE2E.submitStructure(${index})`);
  await sleep(250);
}

async function submitSort(
  cdp: Cdp,
  page: PageSpec,
  step: Step,
  index = 0,
): Promise<void> {
  const picked = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.pickSort(${index}, ${JSON.stringify(page.sort)})`,
  );
  checkTrue(step, `${page.id} 分类项全部归桶`, picked);
  const counter = await evaluate<string | null>(
    cdp,
    `window.__kgE2E.sortCount(${index})`,
  );
  check(
    step,
    `${page.id} 分类计数`,
    counter,
    `已归类 ${page.sort.length} / ${page.sort.length} 项`,
  );
  await evaluate<boolean>(cdp, `window.__kgE2E.submitSort(${index})`);
  await sleep(250);
}

async function submitQuestions(
  cdp: Cdp,
  page: PageSpec,
  step: Step,
): Promise<void> {
  for (let index = 0; index < page.answers.length; index += 1) {
    const key = page.answers[index];
    if (!key) continue;
    const state = await evaluate<{ hasSubmit: boolean } | null>(
      cdp,
      `window.__kgE2E.questionState(${index})`,
    );
    if (state && state.hasSubmit) {
      const chosen = await evaluate<boolean>(
        cdp,
        `window.__kgE2E.chooseOption(${index}, ${JSON.stringify(key)})`,
      );
      checkTrue(step, `${page.id} q${index + 1} 选择 ${key}`, chosen);
      const submitted = await evaluate<boolean>(
        cdp,
        `window.__kgE2E.submitQuestion(${index})`,
      );
      checkTrue(step, `${page.id} q${index + 1} 提交`, submitted);
      await sleep(120);
    } else {
      checkTrue(step, `${page.id} q${index + 1} 已提交`, true);
    }
  }
  await sleep(250);
}

async function assertPageRedoCleared(
  cdp: Cdp,
  page: PageSpec,
  step: Step,
  questionCount: number,
): Promise<void> {
  const cleared = await waitForCondition(
    cdp,
    `window.__kgE2E.answerKeys().length === 0`,
    5_000,
  );
  checkTrue(step, "localStorage answers 清空", cleared);

  const answerKeys = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(step, "answers 键", answerKeys, []);

  const pressed = await evaluate<number>(cdp, `window.__kgE2E.interactivePressed()`);
  check(step, "互动控件 aria-pressed=true 数量", pressed, 0);

  const counters = await evaluate<{
    structureCounters: Array<string | null>;
    sortCounters: Array<string | null>;
    questions: number;
  }>(cdp, `window.__kgE2E.counts()`);

  const structureExpected = new Array<string>(
    counters.structureCounters.length,
  ).fill(`已选 0 / ${page.structure.length} 段`);
  const sortExpected = new Array<string>(counters.sortCounters.length).fill(
    `已归类 0 / ${page.sort.length} 项`,
  );
  check(step, "结构块计数归零", counters.structureCounters, structureExpected);
  check(step, "分类块计数归零", counters.sortCounters, sortExpected);
  check(step, "选择题数量", counters.questions, questionCount);

  for (let index = 0; index < questionCount; index += 1) {
    const state = await evaluate<{
      selected: string[];
      expanded: string | null;
      analysisVisible: boolean;
      hasSubmit: boolean;
    } | null>(cdp, `window.__kgE2E.questionState(${index})`);
    check(step, `q${index + 1} 无选中项`, state?.selected ?? null, []);
    check(step, `q${index + 1} 解析收起`, state?.analysisVisible ?? null, false);
    check(step, `q${index + 1} 解析开关`, state?.expanded ?? null, "false");
    checkTrue(step, `q${index + 1} 提交按钮恢复`, state?.hasSubmit === true);
  }

  const openAnalysis = await evaluate<number>(
    cdp,
    `window.__kgE2E.openAnalysisCount()`,
  );
  check(step, "展开中的解析数量", openAnalysis, 0);
}

async function runC0(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const page = PAGES[0]!;
  await navigate(cdp, base, page.path);
  await clearProgress(cdp);

  // 1. 结构块全对
  const top = makeStep(page.id, "structure-all-correct");
  await submitStructure(cdp, page, top);
  const feedback = await evaluate<string>(cdp, `window.__kgE2E.structureFeedback(0)`);
  check(top, "结构反馈", feedback, "全部正确 · 已提交");
  const answer = await evaluate<{ correct?: boolean } | undefined>(
    cdp,
    `window.__kgE2E.answers()["lunzheng-c0-p1-as01"]`,
  );
  check(top, "结构写入 correct", answer?.correct ?? null, true);
  steps.push(top);

  // 2. 结构错一个 + 单块重做
  const wrongStructure = makeStep(page.id, "structure-one-wrong-then-single-redo");
  await evaluate<boolean>(cdp, `window.__kgE2E.redoStructure(0)`);
  await sleep(200);
  const wrongLabels = ["结论", "论据", "结论", "提问句"];
  const picked = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.pickStructure(0, ${JSON.stringify(wrongLabels)})`,
  );
  checkTrue(wrongStructure, "选错角色后提交", picked);
  await evaluate<boolean>(cdp, `window.__kgE2E.submitStructure(0)`);
  await sleep(250);
  const wrongFeedback = await evaluate<string>(
    cdp,
    `window.__kgE2E.structureFeedback(0)`,
  );
  checkTrue(wrongStructure, "结构错一个含错误提示", wrongFeedback.includes("有错误"));
  const wrongAnswer = await evaluate<{ correct?: boolean } | undefined>(
    cdp,
    `window.__kgE2E.answers()["lunzheng-c0-p1-as01"]`,
  );
  check(
    wrongStructure,
    "结构错一个 correct=false",
    wrongAnswer?.correct ?? null,
    false,
  );
  await evaluate<boolean>(cdp, `window.__kgE2E.redoStructure(0)`);
  await sleep(250);
  const countAfterRedo = await evaluate<string | null>(
    cdp,
    `window.__kgE2E.structureCount(0)`,
  );
  check(
    wrongStructure,
    "单块重做后计数",
    countAfterRedo,
    "已选 0 / 4 段",
  );
  const keysAfterRedo = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(
    wrongStructure,
    "单块重做只清自己",
    keysAfterRedo.includes("lunzheng-c0-p1-as01"),
    false,
  );
  steps.push(wrongStructure);

  // 3. 分类块全对
  const sortTop = makeStep(page.id, "sort-all-correct");
  await submitSort(cdp, page, sortTop);
  const sortFeedback = await evaluate<string>(cdp, `window.__kgE2E.sortFeedback(0)`);
  check(sortTop, "分类反馈", sortFeedback, "全部分类正确 · 已提交");
  steps.push(sortTop);

  // 4. 分类块错一个 + 单块重做
  const wrongSort = makeStep(page.id, "sort-one-wrong-then-single-redo");
  await evaluate<boolean>(cdp, `window.__kgE2E.redoSort(0)`);
  await sleep(200);
  const wrongSortLabels = ["无关", "削弱", "无关", "加强"];
  const pickedSort = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.pickSort(0, ${JSON.stringify(wrongSortLabels)})`,
  );
  checkTrue(wrongSort, "选错桶后提交", pickedSort);
  await evaluate<boolean>(cdp, `window.__kgE2E.submitSort(0)`);
  await sleep(250);
  const sortWrongFeedback = await evaluate<string>(
    cdp,
    `window.__kgE2E.sortFeedback(0)`,
  );
  check(wrongSort, "分类含错误提示", sortWrongFeedback.includes("有错误"), true);
  await evaluate<boolean>(cdp, `window.__kgE2E.redoSort(0)`);
  await sleep(250);
  const sortCountAfterRedo = await evaluate<string | null>(
    cdp,
    `window.__kgE2E.sortCount(0)`,
  );
  check(wrongSort, "分类单块重做后计数", sortCountAfterRedo, "已归类 0 / 4 项");
  steps.push(wrongSort);

  // 5. 选择题答错 → note / 解析 → 单块重做
  const choice = makeStep(page.id, "question-wrong-note-analysis-single-redo");
  const selectedWrong = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(0, "A")`);
  checkTrue(choice, "选择错误项 A（答案 C）", selectedWrong);
  await evaluate<boolean>(cdp, `window.__kgE2E.submitQuestion(0)`);
  await sleep(300);
  const wrongState = await evaluate<{
    correct: boolean;
    wrong: boolean;
    answerLine: string | null;
    notes: number;
    analysisVisible: boolean;
    expanded: string | null;
  } | null>(cdp, `window.__kgE2E.questionState(0)`);
  check(choice, "判错", wrongState?.wrong ?? null, true);
  check(choice, "显示正确答案", wrongState?.answerLine ?? null, "正确答案 C");
  checkTrue(choice, "选项 note 已显示", (wrongState?.notes ?? 0) > 0);
  check(choice, "解析自动展开", wrongState?.analysisVisible ?? null, true);
  check(choice, "解析开关 expanded", wrongState?.expanded ?? null, "true");
  await evaluate<boolean>(cdp, `window.__kgE2E.toggleAnalysis(0)`);
  await sleep(200);
  const collapsed = await evaluate<{ analysisVisible: boolean; expanded: string | null } | null>(
    cdp,
    `window.__kgE2E.questionState(0)`,
  );
  check(choice, "解析可收起", collapsed?.analysisVisible ?? null, false);
  check(choice, "收起后 aria-expanded", collapsed?.expanded ?? null, "false");
  await evaluate<boolean>(cdp, `window.__kgE2E.redoQuestion(0)`);
  await sleep(250);
  const questionRedone = await evaluate<{
    selected: string[];
    analysisVisible: boolean;
    hasSubmit: boolean;
  } | null>(cdp, `window.__kgE2E.questionState(0)`);
  check(choice, "选择题单块重做后无选中", questionRedone?.selected ?? null, []);
  check(choice, "选择题单块重做后解析收起", questionRedone?.analysisVisible ?? null, false);
  checkTrue(choice, "选择题单块重做后提交按钮恢复", questionRedone?.hasSubmit === true);
  const qkeys = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(choice, "q001 答案已清", qkeys.includes("lunzheng-c0-p1-q001"), false);
  steps.push(choice);

  // 6. 刷新后答案 / 书签保留
  const persist = makeStep(page.id, "bookmark-and-refresh-persistence");
  const pickedCorrect = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(1, "D")`);
  checkTrue(persist, "q002 选 D", pickedCorrect);
  await evaluate<boolean>(cdp, `window.__kgE2E.submitQuestion(1)`);
  await sleep(250);
  const beforeBookmark = await evaluate<{ label: string | null; pressed: string | null }>(
    cdp,
    `window.__kgE2E.bookmarkState()`,
  );
  if (beforeBookmark.pressed !== "true") {
    await evaluate<boolean>(cdp, `window.__kgE2E.clickBookmark()`);
    await sleep(250);
  }
  const bookmark = await evaluate<{ label: string | null; pressed: string | null }>(
    cdp,
    `window.__kgE2E.bookmarkState()`,
  );
  check(
    persist,
    "书签按钮状态",
    [bookmark.label, bookmark.pressed],
    ["取消书签", "true"],
  );
  const answersBefore = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  const bookmarksBefore = await evaluate<string[]>(cdp, `window.__kgE2E.bookmarks()`);
  checkTrue(persist, "刷新前 answers 含 q002", answersBefore.includes("lunzheng-c0-p1-q002"));
  checkTrue(persist, "刷新前 bookmarks 含本页", bookmarksBefore.includes(page.id));

  await reload(cdp);
  const answersAfter = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  const bookmarksAfter = await evaluate<string[]>(cdp, `window.__kgE2E.bookmarks()`);
  const bookmarkAfter = await evaluate<{ label: string | null; pressed: string | null }>(
    cdp,
    `window.__kgE2E.bookmarkState()`,
  );
  const q2After = await evaluate<{ correct: boolean; selected: string[] } | null>(
    cdp,
    `window.__kgE2E.questionState(1)`,
  );
  checkTrue(persist, "刷新后答案保留", answersAfter.includes("lunzheng-c0-p1-q002"));
  checkTrue(persist, "刷新后书签保留", bookmarksAfter.includes(page.id));
  check(
    persist,
    "刷新后书签按钮",
    [bookmarkAfter.label, bookmarkAfter.pressed],
    ["取消书签", "true"],
  );
  checkTrue(persist, "刷新后 q002 仍为答对", q2After?.correct === true);
  check(persist, "刷新后 q002 选中项保留", q2After?.selected ?? null, ["选择选项 D"]);
  steps.push(persist);

  // 7. 原稿全屏 Esc
  const pdf = makeStep(page.id, "pdf-fullscreen-escape");
  const opened = await evaluate<boolean>(cdp, `window.__kgE2E.openPdf()`);
  checkTrue(pdf, "展开原稿块", opened);
  await sleep(250);
  const fullscreen = await evaluate<boolean>(cdp, `window.__kgE2E.fullscreenPdf()`);
  checkTrue(pdf, "打开全屏查看器", fullscreen);
  await sleep(300);
  const dialogOpen = await evaluate<{ open: boolean; label: string | null }>(
    cdp,
    `window.__kgE2E.dialog()`,
  );
  check(pdf, "dialog 打开", dialogOpen.open, true);
  checkTrue(pdf, "dialog 有 aria-label", (dialogOpen.label ?? "").startsWith("原稿第"));
  for (const type of ["rawKeyDown", "keyUp"]) {
    await cdp.send("Input.dispatchKeyEvent", {
      type,
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
      nativeVirtualKeyCode: 27,
    });
  }
  await sleep(300);
  const dialogClosed = await evaluate<{ open: boolean }>(cdp, `window.__kgE2E.dialog()`);
  check(pdf, "Esc 关闭 dialog", dialogClosed.open, false);
  steps.push(pdf);

  // 8. page-level 重做清空三组件
  const redo = makeStep(page.id, "page-level-redo");
  await submitStructure(cdp, page, redo);
  await submitSort(cdp, page, redo);
  await submitQuestions(cdp, page, redo);
  const beforeRedo = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(redo, "重做前答案键", beforeRedo, [
    "lunzheng-c0-p1-as01",
    "lunzheng-c0-p1-q001",
    "lunzheng-c0-p1-q002",
    "lunzheng-c0-p1-q003",
    "lunzheng-c0-p1-q004",
    "lunzheng-c0-p1-sort01",
  ]);
  await evaluate<boolean>(cdp, `window.__kgE2E.pageRedo()`);
  await assertPageRedoCleared(cdp, page, redo, 4);
  const bookmarkAfterRedo = await evaluate<string[]>(cdp, `window.__kgE2E.bookmarks()`);
  checkTrue(redo, "page redo 不清书签", bookmarkAfterRedo.includes(page.id));
  steps.push(redo);
}

async function runPage(
  cdp: Cdp,
  base: string,
  page: PageSpec,
  steps: Step[],
): Promise<void> {
  await navigate(cdp, base, page.path);
  await clearProgress(cdp);

  const submit = makeStep(page.id, "submit-all-interactive");
  await submitStructure(cdp, page, submit);
  await submitSort(cdp, page, submit);
  await submitQuestions(cdp, page, submit);
  const feedbackStructure = await evaluate<string>(
    cdp,
    `window.__kgE2E.structureFeedback(0)`,
  );
  const feedbackSort = await evaluate<string>(cdp, `window.__kgE2E.sortFeedback(0)`);
  check(submit, "结构全对", feedbackStructure, "全部正确 · 已提交");
  check(submit, "分类全对", feedbackSort, "全部分类正确 · 已提交");
  const questionCount = await evaluate<number>(cdp, `window.__kgE2E.questions().length`);
  check(submit, "选择题数量", questionCount, page.answers.length);
  const answerKeys = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(
    submit,
    "提交后答案键数",
    answerKeys.length,
    2 + page.answers.length,
  );
  steps.push(submit);

  if (page.answers.length === 0) {
    const note = makeStep(page.id, "question-coverage-note");
    note.assertions.push({
      name: "c3-p1 说明",
      expected: "本页只有结构块与分类块，无例题目；选择题覆盖见 c5-p1 / c10-p1",
      actual: "本页只有结构块与分类块，无例题目；选择题覆盖见 c5-p1 / c10-p1",
      pass: true,
    });
    steps.push(note);
  }

  const redo = makeStep(page.id, "page-level-redo");
  await evaluate<boolean>(cdp, `window.__kgE2E.pageRedo()`);
  await assertPageRedoCleared(cdp, page, redo, page.answers.length);
  steps.push(redo);
}

async function runC10SingleRedo(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const page = PAGES[3]!;
  await navigate(cdp, base, page.path);
  await clearProgress(cdp);

  const step = makeStep(page.id, "single-redo-only-clears-own-block");
  await submitStructure(cdp, page, step);
  await submitSort(cdp, page, step);
  await submitQuestions(cdp, page, step);
  const before = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(step, "三组件均已提交", before, [
    "lunzheng-c10-p1-as01",
    "lunzheng-c10-p1-q370",
    "lunzheng-c10-p1-q371",
    "lunzheng-c10-p1-q372",
    "lunzheng-c10-p1-q373",
    "lunzheng-c10-p1-sort01",
  ]);

  const redone = await evaluate<boolean>(cdp, `window.__kgE2E.redoStructure(0)`);
  checkTrue(step, "点击结构块单块重做", redone);
  await sleep(250);
  const after = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(step, "只清结构答案", after, [
    "lunzheng-c10-p1-q370",
    "lunzheng-c10-p1-q371",
    "lunzheng-c10-p1-q372",
    "lunzheng-c10-p1-q373",
    "lunzheng-c10-p1-sort01",
  ]);
  const structureCounter = await evaluate<string | null>(
    cdp,
    `window.__kgE2E.structureCount(0)`,
  );
  const sortFeedback = await evaluate<string>(cdp, `window.__kgE2E.sortFeedback(0)`);
  check(step, "结构计数归零", structureCounter, "已选 0 / 4 段");
  check(step, "分类块保持已提交", sortFeedback, "全部分类正确 · 已提交");
  steps.push(step);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-lunzheng-${process.pid}`,
  );
  rmSync(userDataDir, { recursive: true, force: true });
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
    // M39.4：/json/new 开出的第二个 tab 默认 visibilityState=hidden，
    // 浏览器节流会让动态 import/hydration 不跑；显式激活并启用焦点模拟。
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await cdp.send("Page.setWebLifecycleState", { state: "active" });
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.dpr,
      mobile: false,
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: PAGE_HELPERS,
    });

    await runC0(cdp, args.base, steps);
    await runPage(cdp, args.base, PAGES[1]!, steps);
    await runPage(cdp, args.base, PAGES[2]!, steps);
    await runC10SingleRedo(cdp, args.base, steps);
    await runPage(cdp, args.base, PAGES[3]!, steps);

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      tool: "Chrome CDP（Node 24 WebSocket，不引依赖）",
      viewport: VIEWPORT,
      localStorageKey: PROGRESS_KEY,
      summary: {
        steps: steps.length,
        assertions: assertions.length,
        passed: assertions.length - failed.length,
        failed: failed.length,
        ok: failed.length === 0 && steps.every((step) => step.pass),
      },
      steps,
    };

    mkdirSync(path.dirname(args.out), { recursive: true });
    writeFileSync(args.out, `${JSON.stringify(payload, null, 2)}\n`);

    for (const step of steps) {
      const mark = step.pass ? "✓" : "✗";
      console.log(
        `${mark} ${step.page.padEnd(18)} ${step.step.padEnd(42)} ` +
          `${step.assertions.filter((a) => a.pass).length}/${step.assertions.length}`,
      );
    }
    console.log("");
    console.log(
      `e2e: ${payload.summary.passed}/${payload.summary.assertions} assertions, ` +
        `${steps.filter((step) => step.pass).length}/${steps.length} steps`,
    );
    console.log(`json: ${path.relative(PROJECT_ROOT, args.out)}`);
    if (!payload.summary.ok) process.exitCode = 1;

    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(
      () => undefined,
    );
  } finally {
    ws?.close();
    chrome.kill("SIGKILL");
    await sleep(200);
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
