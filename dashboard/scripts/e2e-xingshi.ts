#!/usr/bin/env node
/**
 * M13.4 形式逻辑分类互动 E2E（CDP，不引依赖）。
 *
 * 用法：
 *   npm run e2e:xingshi -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/t12-xingshi/e2e.json
 *
 * 覆盖：
 *  - 5 个互动页（c2-p2 / c3-p3 / c6-p3 / c7-p1 / c8-p1）：
 *    页头「1 互动」、分类块全对、错一个后单块重做；
 *  - 选择题答错 → 正确答案 / note / 解析 → 单块重做；
 *  - page-level「重做本页题目」：localStorage answers 清空、
 *    aria-pressed 归零、分类计数归零、选择题解析收起、提交按钮恢复。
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
  sort: string[];
  wrongSort: string[];
  answer: string;
  wrongAnswer: string;
  questions: number;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PROGRESS_KEY = "kg:tutorial:v1:xingshi";
const VIEWPORT = { width: 1280, height: 900, dpr: 1 };

const PAGES: PageSpec[] = [
  {
    id: "xingshi-c2-p2",
    path: "/tutorials/xingshi/xingshi-c2-p2",
    sort: ["顺推", "逆否", "推不出", "推不出", "逆否"],
    wrongSort: ["推不出", "逆否", "推不出", "推不出", "逆否"],
    answer: "B",
    wrongAnswer: "A",
    questions: 6,
  },
  {
    id: "xingshi-c3-p3",
    path: "/tutorials/xingshi/xingshi-c3-p3",
    sort: ["肯前", "否后", "推不出", "推不出", "推不出"],
    wrongSort: ["推不出", "否后", "推不出", "推不出", "推不出"],
    answer: "D",
    wrongAnswer: "A",
    questions: 7,
  },
  {
    id: "xingshi-c6-p3",
    path: "/tutorials/xingshi/xingshi-c6-p3",
    sort: ["矛盾", "同真", "不能同假", "同真", "矛盾"],
    wrongSort: ["同真", "同真", "不能同假", "同真", "矛盾"],
    answer: "A",
    wrongAnswer: "B",
    questions: 4,
  },
  {
    id: "xingshi-c7-p1",
    path: "/tutorials/xingshi/xingshi-c7-p1",
    sort: ["确定", "确定", "不确定", "不确定", "无关"],
    wrongSort: ["无关", "确定", "不确定", "不确定", "无关"],
    answer: "C",
    wrongAnswer: "A",
    questions: 1,
  },
  {
    id: "xingshi-c8-p1",
    path: "/tutorials/xingshi/xingshi-c8-p1",
    sort: ["必然", "必然", "可能", "可能", "不可能"],
    wrongSort: ["可能", "必然", "可能", "可能", "不可能"],
    answer: "B",
    wrongAnswer: "A",
    questions: 4,
  },
];

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/t12-xingshi/e2e.json";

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
        "用法：npm run e2e:xingshi -- [--base=<url>] [--out=<json>]",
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
  key: "kg:tutorial:v1:xingshi",
  read: function () {
    try { return JSON.parse(localStorage.getItem(this.key) || "{}"); }
    catch (error) { return {}; }
  },
  answers: function () { return this.read().answers || {}; },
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
  pickSort: function (index, labels) {
    return this.pickGroups(this.blocks("argument-sort")[index], labels);
  },
  submitSort: function (index) {
    var button = this.btn(this.blocks("argument-sort")[index], "提交分类");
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
  sortFeedback: function (index) { return this.feedback(this.blocks("argument-sort")[index]); },
  counter: function (block, label) {
    if (!block) return null;
    var el = Array.prototype.slice.call(block.querySelectorAll("span")).find(function (s) {
      return (s.textContent || "").indexOf(label) >= 0;
    });
    return el ? (el.textContent || "").trim() : null;
  },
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
        '[data-block-type="example-reveal"], [data-block-type="argument-sort"]',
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
  headerText: function () {
    var header = document.querySelector("[data-reader-scale] header");
    return header ? (header.innerText || "") : "";
  },
  counts: function () {
    return {
      sort: this.blocks("argument-sort").length,
      questions: this.questions().length,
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
  await sleep(600);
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
  await sleep(700);
}

async function clearProgress(cdp: Cdp): Promise<void> {
  await evaluate(
    cdp,
    `(() => { try { localStorage.removeItem(${JSON.stringify(PROGRESS_KEY)}); } catch {} return true; })()`,
  );
  await reload(cdp);
}

async function submitSort(
  cdp: Cdp,
  page: PageSpec,
  step: Step,
  labels: string[],
): Promise<void> {
  const picked = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.pickSort(0, ${JSON.stringify(labels)})`,
  );
  checkTrue(step, `${page.id} 分类项全部归桶`, picked);
  const counter = await evaluate<string | null>(cdp, `window.__kgE2E.sortCount(0)`);
  check(step, `${page.id} 分类计数`, counter, `已归类 5 / 5 项`);
  await evaluate<boolean>(cdp, `window.__kgE2E.submitSort(0)`);
  await sleep(250);
}

async function assertPageRedoCleared(
  cdp: Cdp,
  page: PageSpec,
  step: Step,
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

  const counts = await evaluate<{
    sortCounters: Array<string | null>;
    questions: number;
  }>(cdp, `window.__kgE2E.counts()`);
  check(
    step,
    "分类块计数归零",
    counts.sortCounters,
    new Array<string>(counts.sortCounters.length).fill("已归类 0 / 5 项"),
  );
  check(step, "选择题数量", counts.questions, page.questions);

  for (let index = 0; index < page.questions; index += 1) {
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

async function runPage(cdp: Cdp, base: string, page: PageSpec, steps: Step[]): Promise<void> {
  await navigate(cdp, base, page.path);
  await clearProgress(cdp);

  // 1. 页头 + 块计数
  const header = makeStep(page.id, "header-and-counts");
  const headerText = await evaluate<string>(cdp, `window.__kgE2E.headerText()`);
  checkTrue(header, "页头出现 1 互动", headerText.includes("1 互动"));
  const counts = await evaluate<{ sort: number; questions: number }>(
    cdp,
    `window.__kgE2E.counts()`,
  );
  check(header, "分类块数量", counts.sort, 1);
  check(header, "选择题数量", counts.questions, page.questions);
  steps.push(header);

  // 2. 分类块全对
  const sortTop = makeStep(page.id, "sort-all-correct");
  await submitSort(cdp, page, sortTop, page.sort);
  const sortFeedback = await evaluate<string>(cdp, `window.__kgE2E.sortFeedback(0)`);
  check(sortTop, "分类反馈", sortFeedback, "全部分类正确 · 已提交");
  const sortAnswer = await evaluate<{ correct?: boolean } | undefined>(
    cdp,
    `window.__kgE2E.answers()[${JSON.stringify(`${page.id}-sort01`)}]`,
  );
  check(sortTop, "分类写入 correct", sortAnswer?.correct ?? null, true);
  steps.push(sortTop);

  // 3. 分类错一个 + 单块重做
  const sortWrong = makeStep(page.id, "sort-one-wrong-then-single-redo");
  const redone = await evaluate<boolean>(cdp, `window.__kgE2E.redoSort(0)`);
  checkTrue(sortWrong, "点击分类块单块重做", redone);
  await sleep(200);
  await submitSort(cdp, page, sortWrong, page.wrongSort);
  const wrongFeedback = await evaluate<string>(cdp, `window.__kgE2E.sortFeedback(0)`);
  checkTrue(sortWrong, "分类含错误提示", wrongFeedback.includes("有错误"));
  const wrongAnswer = await evaluate<{ correct?: boolean } | undefined>(
    cdp,
    `window.__kgE2E.answers()[${JSON.stringify(`${page.id}-sort01`)}]`,
  );
  check(sortWrong, "分类错一个 correct=false", wrongAnswer?.correct ?? null, false);
  await evaluate<boolean>(cdp, `window.__kgE2E.redoSort(0)`);
  await sleep(250);
  const countAfterRedo = await evaluate<string | null>(
    cdp,
    `window.__kgE2E.sortCount(0)`,
  );
  check(sortWrong, "分类单块重做后计数", countAfterRedo, "已归类 0 / 5 项");
  const keysAfterRedo = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(
    sortWrong,
    "分类单块重做只清自己",
    keysAfterRedo.includes(`${page.id}-sort01`),
    false,
  );
  steps.push(sortWrong);

  // 4. 选择题答错 → note / 解析 → 单块重做
  const choice = makeStep(page.id, "question-wrong-note-analysis-single-redo");
  const selectedWrong = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.chooseOption(0, ${JSON.stringify(page.wrongAnswer)})`,
  );
  checkTrue(choice, `选择错误项 ${page.wrongAnswer}（答案 ${page.answer}）`, selectedWrong);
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
  check(choice, "显示正确答案", wrongState?.answerLine ?? null, `正确答案 ${page.answer}`);
  checkTrue(choice, "选项 note 已显示", (wrongState?.notes ?? 0) > 0);
  check(choice, "解析自动展开", wrongState?.analysisVisible ?? null, true);
  check(choice, "解析开关 expanded", wrongState?.expanded ?? null, "true");
  await evaluate<boolean>(cdp, `window.__kgE2E.toggleAnalysis(0)`);
  await sleep(200);
  const collapsed = await evaluate<{
    analysisVisible: boolean;
    expanded: string | null;
  } | null>(cdp, `window.__kgE2E.questionState(0)`);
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
  check(choice, "q001 答案已清", qkeys.includes(`${page.id}-q01`), false);
  steps.push(choice);

  // 5. page-level 重做清空分类 + 选择题
  const redo = makeStep(page.id, "page-level-redo");
  await submitSort(cdp, page, redo, page.sort);
  const pickedCorrect = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.chooseOption(0, ${JSON.stringify(page.answer)})`,
  );
  checkTrue(redo, `q001 选 ${page.answer}`, pickedCorrect);
  await evaluate<boolean>(cdp, `window.__kgE2E.submitQuestion(0)`);
  await sleep(250);
  const beforeRedo = await evaluate<string[]>(cdp, `window.__kgE2E.answerKeys()`);
  check(redo, "重做前答案键", beforeRedo, [
    `${page.id}-q01`,
    `${page.id}-sort01`,
  ]);
  const clicked = await evaluate<boolean>(cdp, `window.__kgE2E.pageRedo()`);
  checkTrue(redo, "点击重做本页题目", clicked);
  await assertPageRedoCleared(cdp, page, redo);
  steps.push(redo);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-xingshi-${process.pid}`,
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

    for (const page of PAGES) {
      await runPage(cdp, args.base, page, steps);
    }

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
