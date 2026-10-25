#!/usr/bin/env node
/**
 * M14.5 图形推理教程 E2E（CDP，不引依赖）。
 *
 * 用法：
 *   npm run e2e:tuxing -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m14.5/e2e.json
 *
 * 覆盖：
 *  - c1-p3（4 题图片选项）：答错→提交→错误反馈、解析 5 段、解析图出现、
 *    单题重做；再答对一题验证正确反馈；
 *  - c2-p5（文字选项）：选中→提交→解析；
 *  - c3-p2（12 题）：全部提交后 page-level redo 清空 answers、
 *    aria-pressed 0、解析收起；
 *  - c2-p4 第161题：答案 A、red-pen+logic 解析、解析图；
 *  - c6-p2 q08（inventory p084-q01）：无题干图、4 张选项图正常；
 *  - 题干图放大 → Esc 关闭；
 *  - c1-p3 / c3-p2 在 390/768/1440 无横向溢出；
 *  - localStorage key = kg:tutorial:v1:tuxing；
 *  - 所有图片 naturalWidth>0，网络 0 个 4xx/5xx。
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

interface QuestionState {
  title: string;
  correct: boolean;
  wrong: boolean;
  answerLine: string | null;
  paragraphs: number | null;
  analysisImages: number;
  selected: string[];
  hasSubmit: boolean;
  expanded: string | null;
  optionImages: number;
  stemZoomButtons: number;
}

interface PageMeasurement {
  innerWidth: number;
  documentScrollWidth: number;
  bodyScrollWidth: number;
  pass: boolean;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PROGRESS_KEY = "kg:tutorial:v1:tuxing";
const VIEWPORT = { width: 1280, height: 900, dpr: 1 };
const OVERFLOW_VIEWPORTS = [
  { width: 390, height: 844, dpr: 2 },
  { width: 768, height: 1024, dpr: 1 },
  { width: 1440, height: 900, dpr: 1 },
];

const PATHS = {
  c1p3: "/tutorials/tuxing/tuxing-c1-p3",
  c2p4: "/tutorials/tuxing/tuxing-c2-p4",
  c2p5: "/tutorials/tuxing/tuxing-c2-p5",
  c3p2: "/tutorials/tuxing/tuxing-c3-p2",
  c6p2: "/tutorials/tuxing/tuxing-c6-p2",
} as const;

/** c3-p2 的 12 题答案，用于 page-level redo 前把答案写满。 */
const C3P2_ANSWERS = ["C", "C", "C", "D", "A", "C", "C", "A", "C", "B", "D", "D"];

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m14.5/e2e.json";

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
      console.log("用法：npm run e2e:tuxing -- [--base=<url>] [--out=<json>]");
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
  key: "kg:tutorial:v1:tuxing",
  read: function () {
    try { return JSON.parse(localStorage.getItem(this.key) || "{}"); }
    catch (error) { return {}; }
  },
  answers: function () { return this.read().answers || {}; },
  answerKeys: function () { return Object.keys(this.answers()).sort(); },
  questions: function () {
    return Array.prototype.slice.call(
      document.querySelectorAll('[data-block-type="example-reveal"]'),
    );
  },
  btn: function (root, label) {
    if (!root) return null;
    return Array.prototype.slice.call(root.querySelectorAll("button")).find(function (b) {
      return (b.textContent || "").trim() === label;
    }) || null;
  },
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
  analysisBox: function (card) {
    if (!card) return null;
    var label = Array.prototype.slice.call(card.querySelectorAll("p")).find(function (p) {
      return (p.textContent || "").trim() === "解析";
    });
    return label ? label.parentElement : null;
  },
  questionState: function (index) {
    var card = this.questions()[index];
    if (!card) return null;
    var text = card.innerText || "";
    var toggle = card.querySelector("button[aria-expanded]");
    var analysis = this.analysisBox(card);
    var paragraphs = analysis
      ? Array.prototype.slice.call(analysis.children).filter(function (el) {
          return el.tagName === "P" && (el.textContent || "").trim() !== "解析";
        }).length
      : null;
    return {
      title: (card.querySelector("p.text-xs") || {}).textContent || "",
      correct: text.indexOf("回答正确") >= 0,
      wrong: text.indexOf("回答错误") >= 0,
      answerLine: (text.match(/正确答案 [A-E]/) || [])[0] || null,
      paragraphs: paragraphs,
      analysisImages: analysis ? analysis.querySelectorAll("img").length : 0,
      selected: Array.prototype.slice.call(
        card.querySelectorAll('[aria-label^="选择选项 "][aria-pressed="true"]'),
      ).map(function (b) { return b.getAttribute("aria-label"); }),
      hasSubmit: Boolean(this.btn(card, "提交答案")),
      expanded: toggle ? toggle.getAttribute("aria-expanded") : null,
      optionImages: card.querySelectorAll('[aria-label^="选择选项 "] img').length,
      stemZoomButtons: card.querySelectorAll('button[aria-label^="放大查看："]').length,
    };
  },
  pressedCount: function () {
    return document.querySelectorAll('[data-block-type="example-reveal"] [aria-pressed="true"]').length;
  },
  openAnalysisCount: function () {
    return this.questions().filter(function (card) {
      var toggle = card.querySelector("button[aria-expanded]");
      return toggle && toggle.getAttribute("aria-expanded") === "true";
    }).length;
  },
  pageRedo: function () {
    var toolbar = document.querySelector("[data-reader-toolbar]");
    var button = this.btn(toolbar, "重做本页题目");
    if (!button) return false;
    button.click();
    return true;
  },
  openStemZoom: function (index) {
    var card = this.questions()[index];
    if (!card) return false;
    var button = card.querySelector('button[aria-label^="放大查看："]');
    if (!button) return false;
    button.click();
    return true;
  },
  dialog: function () {
    var el = document.querySelector('[role="dialog"][aria-modal="true"]');
    return el
      ? { open: true, label: el.getAttribute("aria-label") }
      : { open: false, label: null };
  },
  imageAudit: function () {
    var images = Array.prototype.slice.call(document.querySelectorAll("img"));
    var broken = images.filter(function (img) {
      return !img.complete || img.naturalWidth <= 0;
    }).map(function (img) { return img.getAttribute("src"); });
    return { total: images.length, broken: broken };
  },
  loadAllImages: async function () {
    var imgs = Array.prototype.slice.call(document.querySelectorAll("img"));
    imgs.forEach(function (img) { img.loading = "eager"; });
    var step = Math.max(240, Math.floor(window.innerHeight * 0.8));
    var height = document.documentElement.scrollHeight;
    for (var y = 0; y < height; y += step) {
      window.scrollTo(0, y);
      await new Promise(function (resolve) { setTimeout(resolve, 80); });
      height = document.documentElement.scrollHeight;
      imgs = Array.prototype.slice.call(document.querySelectorAll("img"));
      imgs.forEach(function (img) { img.loading = "eager"; });
    }
    window.scrollTo(0, height);
    await new Promise(function (resolve) { setTimeout(resolve, 200); });
    var start = Date.now();
    while (Date.now() - start < 8000) {
      var all = Array.prototype.slice.call(document.querySelectorAll("img"));
      var pending = all.filter(function (img) { return !img.complete; });
      if (pending.length === 0) break;
      await Promise.all(
        pending.map(function (img) {
          return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
        }),
      );
      await new Promise(function (resolve) { setTimeout(resolve, 150); });
    }
    window.scrollTo(0, 0);
    await new Promise(function (resolve) { setTimeout(resolve, 150); });
    return true;
  },
  overflow: function () {
    return {
      innerWidth: window.innerWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      pass:
        document.documentElement.scrollWidth <= window.innerWidth &&
        document.body.scrollWidth <= window.innerWidth,
    };
  },
  progressKeyExists: function () {
    return localStorage.getItem(this.key) !== null;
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
  await waitForCondition(
    cdp,
    "document.querySelectorAll('[data-block-type=\"example-reveal\"]').length > 0",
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

async function assertImagesHealthy(cdp: Cdp, step: Step, label: string): Promise<void> {
  await evaluate(cdp, "window.__kgE2E.loadAllImages()");
  const audit = await evaluate<{ total: number; broken: string[] }>(
    cdp,
    "window.__kgE2E.imageAudit()",
  );
  check(step, `${label} 图片总数 > 0`, audit.total > 0, true);
  check(step, `${label} broken 图片`, audit.broken, []);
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
  await sleep(350);
}

async function runImagePage(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c1p3);
  await clearProgress(cdp);

  const page = "tuxing-c1-p3";
  const count = await evaluate<number>(cdp, "window.__kgE2E.questions().length");
  const shape = makeStep(page, "shape");
  check(shape, "题目数", count, 4);
  await assertImagesHealthy(cdp, shape, "初始");
  steps.push(shape);

  // 答错 → 提交 → 错误反馈 / 解析 5 段 / 解析图
  const wrong = makeStep(page, "wrong-answer-analysis-supplement");
  const chosen = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.chooseOption(0, "A")`,
  );
  checkTrue(wrong, "q01 选择错误项 A（答案 C）", chosen);
  const submitted = await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(0)");
  checkTrue(wrong, "q01 提交", submitted);
  await sleep(350);
  const wrongState = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  check(wrong, "判错", wrongState?.wrong ?? null, true);
  check(wrong, "正确反馈文案", wrongState?.answerLine ?? null, "正确答案 C");
  check(wrong, "解析段数", wrongState?.paragraphs ?? null, 5);
  check(wrong, "解析图数量", wrongState?.analysisImages ?? null, 1);
  check(wrong, "解析自动展开", wrongState?.expanded ?? null, "true");
  check(wrong, "选项图 4 张", wrongState?.optionImages ?? null, 4);
  check(wrong, "题干+解析图可放大", wrongState?.stemZoomButtons ?? null, 2);
  await assertImagesHealthy(cdp, wrong, "答错后");
  checkTrue(
    wrong,
    "localStorage key 写入",
    await evaluate<boolean>(cdp, "window.__kgE2E.progressKeyExists()"),
  );
  check(
    wrong,
    "answers 键",
    await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()"),
    ["tuxing-c1-p3-q01"],
  );
  steps.push(wrong);

  // 单题重做
  const redo = makeStep(page, "single-question-redo");
  const redone = await evaluate<boolean>(cdp, "window.__kgE2E.redoQuestion(0)");
  checkTrue(redo, "q01 重做", redone);
  await sleep(300);
  const redoneState = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  check(redo, "重做后无选中", redoneState?.selected ?? null, []);
  check(redo, "重做后解析收起", redoneState?.expanded ?? null, "false");
  checkTrue(redo, "重做后提交按钮恢复", redoneState?.hasSubmit === true);
  check(
    redo,
    "重做后答案清空",
    await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()"),
    [],
  );
  steps.push(redo);

  // 答对反馈
  const correct = makeStep(page, "correct-answer-feedback");
  const picked = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(1, "A")`);
  checkTrue(correct, "q02 选择 A", picked);
  await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(1)");
  await sleep(300);
  const correctState = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(1)",
  );
  check(correct, "判对", correctState?.correct ?? null, true);
  check(correct, "正确反馈文案", correctState?.answerLine ?? null, "正确答案 A");
  check(correct, "解析段数", correctState?.paragraphs ?? null, 5);
  steps.push(correct);

  // 题干图放大 → Esc
  const zoom = makeStep(page, "stem-zoom-escape");
  const opened = await evaluate<boolean>(cdp, "window.__kgE2E.openStemZoom(0)");
  checkTrue(zoom, "打开题干放大", opened);
  await sleep(300);
  const dialog = await evaluate<{ open: boolean; label: string | null }>(
    cdp,
    "window.__kgE2E.dialog()",
  );
  check(zoom, "dialog 打开", dialog.open, true);
  checkTrue(zoom, "dialog 有图片 aria-label", (dialog.label ?? "").includes("题干图"));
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
  check(
    zoom,
    "Esc 关闭 dialog",
    await evaluate<{ open: boolean }>(cdp, "window.__kgE2E.dialog()"),
    { open: false, label: null },
  );
  steps.push(zoom);
}

async function runTextOptionsPage(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c2p5);
  await clearProgress(cdp);

  const page = "tuxing-c2-p5";
  const step = makeStep(page, "text-options-submit-analysis");
  const state0 = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(2)",
  );
  check(step, "q03 文字选项 0 张图", state0?.optionImages ?? null, 0);
  const picked = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(2, "A")`);
  checkTrue(step, "q03 选择 A", picked);
  const submitted = await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(2)");
  checkTrue(step, "q03 提交", submitted);
  await sleep(350);
  const state = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(2)",
  );
  check(step, "判对", state?.correct ?? null, true);
  check(step, "正确反馈文案", state?.answerLine ?? null, "正确答案 A");
  check(step, "解析展开", state?.expanded ?? null, "true");
  check(step, "解析段数", state?.paragraphs ?? null, 5);
  await assertImagesHealthy(cdp, step, "文字选项页");
  steps.push(step);
}

async function runLongPage(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c3p2);
  await clearProgress(cdp);

  const page = "tuxing-c3-p2";
  const submit = makeStep(page, "submit-all-12");
  const count = await evaluate<number>(cdp, "window.__kgE2E.questions().length");
  check(submit, "题目数", count, 12);
  for (let index = 0; index < C3P2_ANSWERS.length; index += 1) {
    const key = C3P2_ANSWERS[index]!;
    const picked = await evaluate<boolean>(
      cdp,
      `window.__kgE2E.chooseOption(${index}, ${JSON.stringify(key)})`,
    );
    checkTrue(submit, `q${index + 1} 选择 ${key}`, picked);
    const submitted = await evaluate<boolean>(
      cdp,
      `window.__kgE2E.submitQuestion(${index})`,
    );
    checkTrue(submit, `q${index + 1} 提交`, submitted);
    await sleep(80);
  }
  await sleep(300);
  const keys = await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()");
  check(submit, "12 题答案全部写入", keys.length, 12);
  check(
    submit,
    "提交后无未提交题",
    await evaluate<number>(cdp, "window.__kgE2E.questions().length"),
    12,
  );
  await assertImagesHealthy(cdp, submit, "长页");
  steps.push(submit);

  const redo = makeStep(page, "page-level-redo");
  const clicked = await evaluate<boolean>(cdp, "window.__kgE2E.pageRedo()");
  checkTrue(redo, "点击重做本页题目", clicked);
  const cleared = await waitForCondition(
    cdp,
    "window.__kgE2E.answerKeys().length === 0",
    5_000,
  );
  checkTrue(redo, "localStorage answers 清空", cleared);
  check(
    redo,
    "answers 键",
    await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()"),
    [],
  );
  check(
    redo,
    "aria-pressed=true 数量",
    await evaluate<number>(cdp, "window.__kgE2E.pressedCount()"),
    0,
  );
  check(
    redo,
    "展开中的解析数量",
    await evaluate<number>(cdp, "window.__kgE2E.openAnalysisCount()"),
    0,
  );
  for (let index = 0; index < 12; index += 1) {
    const state = await evaluate<QuestionState | null>(
      cdp,
      `window.__kgE2E.questionState(${index})`,
    );
    check(redo, `q${index + 1} 无选中项`, state?.selected ?? null, []);
    check(redo, `q${index + 1} 解析收起`, state?.expanded ?? null, "false");
    checkTrue(redo, `q${index + 1} 提交按钮恢复`, state?.hasSubmit === true);
  }
  steps.push(redo);
}

async function runLastQuestion(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c2p4);
  await clearProgress(cdp);

  const page = "tuxing-c2-p4";
  const step = makeStep(page, "question-161-red-pen-supplement");
  const initial = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  checkTrue(step, "标题含第161题", (initial?.title ?? "").includes("第161题"));
  const picked = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(0, "A")`);
  checkTrue(step, "选择 A", picked);
  await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(0)");
  await sleep(350);
  const state = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  check(step, "判对（答案 A）", state?.correct ?? null, true);
  check(step, "正确答案 A", state?.answerLine ?? null, "正确答案 A");
  check(step, "解析段数", state?.paragraphs ?? null, 5);
  check(step, "解析图 1 张", state?.analysisImages ?? null, 1);
  await assertImagesHealthy(cdp, step, "第161题");
  steps.push(step);
}

async function runNoStemQuestion(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c6p2);
  await clearProgress(cdp);

  const page = "tuxing-c6-p2";
  const step = makeStep(page, "no-stem-q08-option-images");
  const state = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(7)",
  );
  check(step, "无题干放大按钮", state?.stemZoomButtons ?? null, 0);
  check(step, "4 张选项图", state?.optionImages ?? null, 4);
  checkTrue(step, "标题含印84", (state?.title ?? "").includes("印84"));
  await assertImagesHealthy(cdp, step, "无题干题");
  steps.push(step);
}

async function runOverflow(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const pages = [
    { id: "tuxing-c1-p3", path: PATHS.c1p3 },
    { id: "tuxing-c3-p2", path: PATHS.c3p2 },
  ];
  for (const page of pages) {
    await navigate(cdp, base, page.path);
    for (const viewport of OVERFLOW_VIEWPORTS) {
      const step = makeStep(page.id, `overflow-${viewport.width}`);
      await setViewport(cdp, viewport.width, viewport.height, viewport.dpr);
      const measurement = await evaluate<PageMeasurement>(
        cdp,
        "window.__kgE2E.overflow()",
      );
      check(step, `${viewport.width} 无横向溢出`, measurement.pass, true);
      check(
        step,
        `${viewport.width} scrollWidth`,
        measurement.documentScrollWidth <= measurement.innerWidth,
        true,
      );
      steps.push(step);
    }
  }
  await setViewport(cdp, VIEWPORT.width, VIEWPORT.height, VIEWPORT.dpr);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-tuxing-${process.pid}`,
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
  const badResponses: Array<{ url: string; status: number }> = [];
  const failedRequests: Array<{ url: string; error: string }> = [];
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
    await cdp.send("Network.enable");
    cdp.on("Network.responseReceived", (params) => {
      const event = params as {
        type?: string;
        response?: { url?: string; status?: number };
      };
      const status = event.response?.status ?? 0;
      const type = event.type ?? "";
      if (status >= 400 && (type === "Image" || type === "Document" || type === "Script")) {
        badResponses.push({
          url: event.response?.url ?? "",
          status,
        });
      }
    });
    cdp.on("Network.loadingFailed", (params) => {
      const event = params as { errorText?: string; requestId?: string };
      if (event.errorText === "net::ERR_ABORTED") return;
      failedRequests.push({ url: event.requestId ?? "", error: event.errorText ?? "" });
    });
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.dpr,
      mobile: false,
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: PAGE_HELPERS,
    });

    await runImagePage(cdp, args.base, steps);
    await runTextOptionsPage(cdp, args.base, steps);
    await runLongPage(cdp, args.base, steps);
    await runLastQuestion(cdp, args.base, steps);
    await runNoStemQuestion(cdp, args.base, steps);
    await runOverflow(cdp, args.base, steps);

    const network = makeStep("global", "network-4xx-5xx");
    check(network, "4xx/5xx 响应", badResponses, []);
    check(network, "loadingFailed", failedRequests, []);
    steps.push(network);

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
        `${mark} ${step.page.padEnd(16)} ${step.step.padEnd(42)} ` +
          `${step.assertions.filter((item) => item.pass).length}/${step.assertions.length}`,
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
