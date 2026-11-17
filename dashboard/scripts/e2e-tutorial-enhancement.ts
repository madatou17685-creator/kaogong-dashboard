#!/usr/bin/env node
/**
 * M41 教程精读样章 E2E（CDP，不引依赖）。
 *
 * 用法：
 *   npm run e2e:tutorial-enhancement -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m41-tutorial-enhancement/e2e.json
 *
 * 覆盖：
 *  - xingshi-c2-p1：原稿侧栏、知识速查开/关、题卡回源跳转；
 *  - xingshi-c2-p3：分步推演选 A → 确认 → 下一步 → 刷新后草稿恢复；
 *  - lunzheng-c2-p1：分步推演选 A → 确认 → 下一步 → 刷新后草稿恢复。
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

interface DrillSpec {
  key: string;
  path: string;
  progressKey: string;
  firstAnswer: string;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const VIEWPORT = { width: 1280, height: 900, dpr: 1 };

const DRILL_PAGES: DrillSpec[] = [
  {
    key: "xingshi-c2-p3",
    path: "/tutorials/xingshi/xingshi-c2-p3",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "A",
  },
  {
    key: "lunzheng-c2-p1",
    path: "/tutorials/lunzheng/lunzheng-c2-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "A",
  },
  {
    key: "xingshi-c3-p2",
    path: "/tutorials/xingshi/xingshi-c3-p2",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "D",
  },
  {
    key: "xingshi-c3-p4",
    path: "/tutorials/xingshi/xingshi-c3-p4",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c3-p5",
    path: "/tutorials/lunzheng/lunzheng-c3-p5",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c3-p8",
    path: "/tutorials/lunzheng/lunzheng-c3-p8",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c3-p9",
    path: "/tutorials/lunzheng/lunzheng-c3-p9",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c3-p12",
    path: "/tutorials/lunzheng/lunzheng-c3-p12",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "A",
  },
  {
    key: "lunzheng-c3-p19",
    path: "/tutorials/lunzheng/lunzheng-c3-p19",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "E",
  },
  {
    key: "lunzheng-c3-p22",
    path: "/tutorials/lunzheng/lunzheng-c3-p22",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c3-p25",
    path: "/tutorials/lunzheng/lunzheng-c3-p25",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "lunzheng-c3-p29",
    path: "/tutorials/lunzheng/lunzheng-c3-p29",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "xingshi-c4-p1",
    path: "/tutorials/xingshi/xingshi-c4-p1",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c3-p31",
    path: "/tutorials/lunzheng/lunzheng-c3-p31",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c3-p34",
    path: "/tutorials/lunzheng/lunzheng-c3-p34",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "A",
  },
  {
    key: "lunzheng-c4-p1",
    path: "/tutorials/lunzheng/lunzheng-c4-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c4-p5",
    path: "/tutorials/lunzheng/lunzheng-c4-p5",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c5-p1",
    path: "/tutorials/lunzheng/lunzheng-c5-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c5-p4",
    path: "/tutorials/lunzheng/lunzheng-c5-p4",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c5-p7",
    path: "/tutorials/lunzheng/lunzheng-c5-p7",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c5-p10",
    path: "/tutorials/lunzheng/lunzheng-c5-p10",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c0-p1",
    path: "/tutorials/lunzheng/lunzheng-c0-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "lunzheng-c1-p2",
    path: "/tutorials/lunzheng/lunzheng-c1-p2",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c6-p1",
    path: "/tutorials/lunzheng/lunzheng-c6-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c6-p3",
    path: "/tutorials/lunzheng/lunzheng-c6-p3",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "A",
  },
  {
    key: "lunzheng-c7-p1",
    path: "/tutorials/lunzheng/lunzheng-c7-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "lunzheng-c7-p5",
    path: "/tutorials/lunzheng/lunzheng-c7-p5",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c8-p1",
    path: "/tutorials/lunzheng/lunzheng-c8-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "lunzheng-c8-p3",
    path: "/tutorials/lunzheng/lunzheng-c8-p3",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "B",
  },
  {
    key: "lunzheng-c9-p1",
    path: "/tutorials/lunzheng/lunzheng-c9-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "lunzheng-c9-p3",
    path: "/tutorials/lunzheng/lunzheng-c9-p3",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "lunzheng-c10-p1",
    path: "/tutorials/lunzheng/lunzheng-c10-p1",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "D",
  },
  {
    key: "lunzheng-c10-p4",
    path: "/tutorials/lunzheng/lunzheng-c10-p4",
    progressKey: "kg:tutorial:v1:lunzheng",
    firstAnswer: "C",
  },
  {
    key: "xingshi-c5-p2",
    path: "/tutorials/xingshi/xingshi-c5-p2",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "A",
  },
  {
    key: "xingshi-c5-p3",
    path: "/tutorials/xingshi/xingshi-c5-p3",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "D",
  },
  {
    key: "xingshi-c6-p2",
    path: "/tutorials/xingshi/xingshi-c6-p2",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "C",
  },
  {
    key: "xingshi-c6-p8",
    path: "/tutorials/xingshi/xingshi-c6-p8",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "D",
  },
  {
    key: "xingshi-c7-p2",
    path: "/tutorials/xingshi/xingshi-c7-p2",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "A",
  },
  {
    key: "xingshi-c8-p3",
    path: "/tutorials/xingshi/xingshi-c8-p3",
    progressKey: "kg:tutorial:v1:xingshi",
    firstAnswer: "C",
  },
  {
    key: "yanyu-c1-p1",
    path: "/tutorials/yanyu/yanyu-c1-p1",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "C",
  },
  {
    key: "yanyu-c1-p3",
    path: "/tutorials/yanyu/yanyu-c1-p3",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
  {
    key: "yanyu-c3-p2",
    path: "/tutorials/yanyu/yanyu-c3-p2",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "A",
  },
  {
    key: "yanyu-c4-p1",
    path: "/tutorials/yanyu/yanyu-c4-p1",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "A",
  },
  {
    key: "yanyu-c5-p2",
    path: "/tutorials/yanyu/yanyu-c5-p2",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
  {
    key: "yanyu-c6-p1",
    path: "/tutorials/yanyu/yanyu-c6-p1",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
  {
    key: "yanyu-c7-p3",
    path: "/tutorials/yanyu/yanyu-c7-p3",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "D",
  },
  {
    key: "yanyu-c8-p1",
    path: "/tutorials/yanyu/yanyu-c8-p1",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
  {
    key: "yanyu-c8-p2",
    path: "/tutorials/yanyu/yanyu-c8-p2",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
  {
    key: "yanyu-c10-p2",
    path: "/tutorials/yanyu/yanyu-c10-p2",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
  {
    key: "yanyu-c12-p2",
    path: "/tutorials/yanyu/yanyu-c12-p2",
    progressKey: "kg:tutorial:v1:yanyu",
    firstAnswer: "B",
  },
];

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m41-tutorial-enhancement/e2e.json";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg.startsWith("--base=")) base = arg.slice("--base=".length);
    else if (arg === "--base") {
      const value = argv[i + 1];
      if (!value) throw new Error("--base 需要 URL");
      base = value;
      i += 1;
    } else if (arg.startsWith("--out=")) out = arg.slice("--out=".length);
    else if (arg === "--out") {
      const value = argv[i + 1];
      if (!value) throw new Error("--out 需要文件");
      out = value;
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run e2e:tutorial-enhancement -- [--base=<url>] [--out=<json>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  base = base.replace(/\/+$/u, "");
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

async function waitForEvent(
  cdp: Cdp,
  method: string,
  timeoutMs: number,
): Promise<void> {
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
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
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
  drill: function () {
    return document.querySelector('[data-block-type="step-drill"]');
  },
  drillText: function () {
    var block = this.drill();
    return block ? (block.innerText || "") : "";
  },
  pick: function (key) {
    var block = this.drill();
    var button = block
      ? block.querySelector('[data-step-option="' + key + '"]')
      : null;
    if (!button) return false;
    button.click();
    return true;
  },
  confirmEnabled: function () {
    var block = this.drill();
    var button = block ? block.querySelector("[data-step-confirm]") : null;
    return Boolean(button && !button.disabled);
  },
  confirm: function () {
    var block = this.drill();
    var button = block ? block.querySelector("[data-step-confirm]") : null;
    if (!button) return false;
    button.click();
    return true;
  },
  nextVisible: function () {
    var block = this.drill();
    return Boolean(block && block.querySelector("[data-step-next]"));
  },
  next: function () {
    var block = this.drill();
    var button = block ? block.querySelector("[data-step-next]") : null;
    if (!button) return false;
    button.click();
    return true;
  },
  answersCount: function () {
    return String(Object.keys(this.read().answers || {}).length);
  },
  sourceRail: function () {
    return document.querySelector("[data-source-rail]") !== null;
  },
  hasText: function (text) {
    return (document.body.innerText || "").indexOf(text) >= 0;
  },
  cheatsheetOpen: function () {
    var button = document.querySelector("[data-cheatsheet-trigger]");
    if (!button) return false;
    button.click();
    return true;
  },
  cheatsheetExists: function () {
    return document.querySelector("[data-cheatsheet]") !== null;
  },
  cheatsheetClose: function () {
    var button = document.querySelector(
      '[data-cheatsheet] button[aria-label="关闭速查"]',
    );
    if (!button) return false;
    button.click();
    return true;
  },
  sourceJump: function () {
    var button = document.querySelector("[data-source-jump]");
    if (!button) return false;
    button.click();
    return true;
  },
  scrollY: function () {
    return String(Math.round(window.scrollY || 0));
  },
  pdfTarget: function (page) {
    return document.querySelector('[data-pdf-page-number="' + page + '"]') !== null;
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

async function navigate(
  cdp: Cdp,
  base: string,
  pagePath: string,
): Promise<void> {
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

async function runReaderFeatures(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  await navigate(cdp, base, "/tutorials/xingshi/xingshi-c2-p1");
  const setup = makeStep("xingshi-c2-p1", "阅读功能入口");
  checkTrue(
    setup,
    "原稿侧栏存在",
    await evaluate<boolean>(cdp, "window.__kgE2E.sourceRail()"),
  );
  checkTrue(
    setup,
    "来源对照正文存在",
    await evaluate<boolean>(cdp, 'window.__kgE2E.hasText("本站怎么讲")'),
  );
  checkTrue(
    setup,
    "知识速查触发按钮存在",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-cheatsheet-trigger]') !== null",
    ),
  );
  steps.push(setup);

  const cheatsheet = makeStep("xingshi-c2-p1", "知识速查开/关");
  checkTrue(
    cheatsheet,
    "打开速查",
    await evaluate<boolean>(cdp, "window.__kgE2E.cheatsheetOpen()"),
  );
  const opened = await waitForCondition(
    cdp,
    "window.__kgE2E.cheatsheetExists()",
    5_000,
  );
  checkTrue(cheatsheet, "速查抽屉出现", opened);
  checkTrue(
    cheatsheet,
    "速查标题正确",
    await evaluate<boolean>(cdp, 'window.__kgE2E.hasText("翻译规则")'),
  );
  checkTrue(
    cheatsheet,
    "关闭速查",
    await evaluate<boolean>(cdp, "window.__kgE2E.cheatsheetClose()"),
  );
  const closed = await waitForCondition(
    cdp,
    "!window.__kgE2E.cheatsheetExists()",
    5_000,
  );
  checkTrue(cheatsheet, "速查抽屉关闭", closed);
  steps.push(cheatsheet);

  const source = makeStep("xingshi-c2-p1", "题卡回源");
  checkTrue(
    source,
    "存在回源按钮",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-source-jump]') !== null",
    ),
  );
  await evaluate<boolean>(cdp, "window.__kgE2E.sourceJump()");
  await sleep(800);
  const scrolled = Number(await evaluate<string>(cdp, "window.__kgE2E.scrollY()"));
  checkTrue(source, "点击后发生滚动", scrolled > 0);
  checkTrue(
    source,
    "本页存在对应原稿块",
    await evaluate<boolean>(cdp, "window.__kgE2E.pdfTarget(1)"),
  );
  steps.push(source);
}

async function runYanyuReaderFeatures(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  await navigate(cdp, base, "/tutorials/yanyu/yanyu-c1-p1");
  const setup = makeStep("yanyu-c1-p1", "言语阅读功能入口");
  checkTrue(
    setup,
    "原稿侧栏存在",
    await evaluate<boolean>(cdp, "window.__kgE2E.sourceRail()"),
  );
  checkTrue(
    setup,
    "来源对照正文存在",
    await evaluate<boolean>(cdp, 'window.__kgE2E.hasText("本站怎么讲")'),
  );
  checkTrue(
    setup,
    "知识速查触发按钮存在",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-cheatsheet-trigger]') !== null",
    ),
  );
  steps.push(setup);

  const cheatsheet = makeStep("yanyu-c1-p1", "言语速查开/关");
  checkTrue(
    cheatsheet,
    "打开速查",
    await evaluate<boolean>(cdp, "window.__kgE2E.cheatsheetOpen()"),
  );
  const opened = await waitForCondition(
    cdp,
    "window.__kgE2E.cheatsheetExists()",
    5_000,
  );
  checkTrue(cheatsheet, "速查抽屉出现", opened);
  checkTrue(
    cheatsheet,
    "言语速查标题正确",
    await evaluate<boolean>(cdp, 'window.__kgE2E.hasText("中心理解 3 步走")'),
  );
  checkTrue(
    cheatsheet,
    "言语速查含选项排除",
    await evaluate<boolean>(cdp, 'window.__kgE2E.hasText("一定不能选")'),
  );
  checkTrue(
    cheatsheet,
    "关闭速查",
    await evaluate<boolean>(cdp, "window.__kgE2E.cheatsheetClose()"),
  );
  const closed = await waitForCondition(
    cdp,
    "!window.__kgE2E.cheatsheetExists()",
    5_000,
  );
  checkTrue(cheatsheet, "速查抽屉关闭", closed);
  steps.push(cheatsheet);

  const source = makeStep("yanyu-c1-p1", "言语题卡回源");
  checkTrue(
    source,
    "存在回源按钮",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-source-jump]') !== null",
    ),
  );
  await evaluate<boolean>(cdp, "window.__kgE2E.sourceJump()");
  await sleep(800);
  const scrolled = Number(await evaluate<string>(cdp, "window.__kgE2E.scrollY()"));
  checkTrue(source, "点击后发生滚动", scrolled > 0);
  checkTrue(
    source,
    "本页存在对应原稿块",
    await evaluate<boolean>(cdp, "window.__kgE2E.pdfTarget(1)"),
  );
  steps.push(source);
}

async function runDrillPage(
  cdp: Cdp,
  base: string,
  spec: DrillSpec,
  steps: Step[],
): Promise<void> {
  await navigate(cdp, base, spec.path);
  await evaluate(cdp, `window.__kgE2E.key = ${JSON.stringify(spec.progressKey)}; true`);

  const setup = makeStep(spec.key, "分步推演加载");
  const ready = await waitForCondition(
    cdp,
    'window.__kgE2E.drillText().indexOf("第 1/") >= 0',
    10_000,
  );
  checkTrue(setup, "分步推演已渲染", ready);
  checkTrue(
    setup,
    "原稿侧栏存在",
    await evaluate<boolean>(cdp, "window.__kgE2E.sourceRail()"),
  );
  checkTrue(
    setup,
    "来源对照正文存在",
    await evaluate<boolean>(cdp, 'window.__kgE2E.hasText("本站怎么讲")'),
  );
  steps.push(setup);

  const answer = makeStep(spec.key, "选择 / 确认 / 反馈");
  checkTrue(
    answer,
    "选中第一个正确选项",
    await evaluate<boolean>(cdp, `window.__kgE2E.pick(${JSON.stringify(spec.firstAnswer)})`),
  );
  checkTrue(
    answer,
    "确认按钮可用",
    await evaluate<boolean>(cdp, "window.__kgE2E.confirmEnabled()"),
  );
  checkTrue(
    answer,
    "点击确认",
    await evaluate<boolean>(cdp, "window.__kgE2E.confirm()"),
  );
  const feedbackReady = await waitForCondition(
    cdp,
    'window.__kgE2E.drillText().indexOf("回答正确") >= 0 || window.__kgE2E.drillText().indexOf("回答错误") >= 0',
    5_000,
  );
  checkTrue(answer, "出现对错反馈", feedbackReady);
  const feedback = await evaluate<string>(cdp, "window.__kgE2E.drillText()");
  checkTrue(answer, "反馈含答案解析", feedback.includes("解析") || feedback.includes("回答正确"));
  checkTrue(
    answer,
    "下一步按钮出现",
    await evaluate<boolean>(cdp, "window.__kgE2E.nextVisible()"),
  );
  steps.push(answer);

  const resume = makeStep(spec.key, "下一步 / 刷新恢复");
  checkTrue(
    resume,
    "点击下一步",
    await evaluate<boolean>(cdp, "window.__kgE2E.next()"),
  );
  const advanced = await waitForCondition(
    cdp,
    'window.__kgE2E.drillText().indexOf("第 2/") >= 0',
    5_000,
  );
  checkTrue(resume, "进入第 2 步", advanced);
  await reload(cdp);
  await evaluate(cdp, `window.__kgE2E.key = ${JSON.stringify(spec.progressKey)}; true`);
  const resumed = await waitForCondition(
    cdp,
    'window.__kgE2E.drillText().indexOf("第 2/") >= 0',
    10_000,
  );
  checkTrue(resume, "刷新后恢复第 2 步", resumed);
  check(
    resume,
    "尚未提交整组答案",
    await evaluate<string>(cdp, "window.__kgE2E.answersCount()"),
    "0",
  );
  steps.push(resume);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-m41-${process.pid}`,
  );
  try {
    rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // 上一轮 Chrome 可能还在收尾；新建目录会失败时由 mkdir 报错，不吞掉
  }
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
        response.json() as Promise<{ webSocketDebuggerUrl: string }>,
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

    await runReaderFeatures(cdp, args.base, steps);
    await runYanyuReaderFeatures(cdp, args.base, steps);
    for (const spec of DRILL_PAGES) {
      await runDrillPage(cdp, args.base, spec, steps);
    }

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      tool: "Chrome CDP（Node 24 WebSocket，不引依赖）",
      viewport: VIEWPORT,
      pages: [
        "xingshi-c2-p1",
        "xingshi-c2-p3",
        "lunzheng-c2-p1",
        "yanyu-c1-p1",
        "yanyu-c1-p3",
        "yanyu-c3-p2",
        "yanyu-c4-p1",
        "yanyu-c5-p2",
        "yanyu-c6-p1",
        "yanyu-c7-p3",
        "yanyu-c8-p1",
        "yanyu-c8-p2",
        "yanyu-c10-p2",
        "yanyu-c12-p2",
      ],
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
        `${mark} ${step.page.padEnd(18)} ${step.step.padEnd(28)} ` +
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
  } finally {
    ws?.close();
    chrome.kill("SIGTERM");
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Chrome 可能仍在写 profile；临时目录交给系统清理，不影响断言结果
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
