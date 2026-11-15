#!/usr/bin/env node
/**
 * M17.5b 数量关系 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shuliang -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m17-full/e2e.json
 *
 * 覆盖：
 *  - c1-p1：答错 → 解析 → 单题重做 → 答对；
 *  - c2-p3：14 题长页、顶部分组 tip、新补录题 q05（甲乙两车）答对；
 *  - c4-p4：原稿 PDF 全屏查看器打开/关闭；
 *  - c13-p4：最后一页 CTA 回到 c1-p0；
 *  - c1-p2 / c2-p3 / c13-p4 在 390/768/1440 无横向溢出；
 *  - localStorage `kg:tutorial:v1:shuliang` 写回。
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
import { TUTORIAL_PROGRESS_SCHEMA_VERSION } from "../apps/web/src/lib/tutorial-learning.ts";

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

interface ProgressShape {
  schemaVersion?: number;
  lastPageId?: string | null;
  answers?: Record<string, { choice: string; correct: boolean; at: number }>;
  attempts?: Record<string, unknown[]>;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const KEY = "kg:tutorial:v1:shuliang";
const C1P1 = "/tutorials/shuliang/shuliang-c1-p1";
const C2P3 = "/tutorials/shuliang/shuliang-c2-p3";
const C4P4 = "/tutorials/shuliang/shuliang-c4-p4";
const C13P4 = "/tutorials/shuliang/shuliang-c13-p4";

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m17-full/e2e.json";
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
      console.log("用法：npm run e2e:shuliang -- [--base=<url>] [--out=<json>]");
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

async function navigate(cdp: Cdp, base: string, pagePath: string): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.navigate", { url: `${base}${pagePath}?e2e=1` });
  await loaded;
  await waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(pagePath)} && document.readyState === "complete"`,
    10_000,
  );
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
  await sleep(250);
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

async function readProgress(cdp: Cdp): Promise<ProgressShape | null> {
  return evaluate<ProgressShape | null>(
    cdp,
    `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null"); } catch { return null; } })()`,
  );
}

const Q = String.raw`
window.__kgq = {
  cards: function () { return document.querySelectorAll('[data-block-type="example-reveal"]'); },
  card: function (index) { return this.cards()[index] || null; },
  button: function (root, label) {
    if (!root) return null;
    return Array.prototype.slice.call(root.querySelectorAll("button")).find(function (b) {
      return (b.textContent || "").trim() === label;
    }) || null;
  },
  scroll: function (index) {
    var card = this.card(index);
    if (!card) return false;
    card.scrollIntoView({ block: "center" });
    return true;
  },
  choose: function (index, key) {
    var card = this.card(index);
    if (!card) return false;
    card.scrollIntoView({ block: "center" });
    var button = card.querySelector('[aria-label="选择选项 ' + key + '"]');
    if (!button) return false;
    button.click();
    return true;
  },
  submit: function (index) {
    var card = this.card(index);
    var button = this.button(card, "提交答案");
    if (!button) return false;
    button.click();
    return true;
  },
  redo: async function (index) {
    var card = this.card(index);
    if (!card) return false;
    var button = this.button(card, "重做");
    if (!button) {
      // M39.4：M35.3 起重做收进 question-actions-menu，先开菜单再点。
      var trigger = card.querySelector("[data-question-menu-trigger]");
      if (!trigger) return false;
      trigger.click();
      await new Promise(function (resolve) { setTimeout(resolve, 120); });
      button = this.button(card, "重做");
    }
    if (!button) return false;
    button.click();
    return true;
  },
  text: function (index) {
    var card = this.card(index);
    return card ? card.innerText : "";
  },
  saved: function (index) {
    var card = this.card(index);
    if (!card) return null;
    return card.getAttribute("data-answer") || (card.innerText.indexOf("回答正确") >= 0 ? "correct" : card.innerText.indexOf("回答错误") >= 0 ? "wrong" : null);
  }
};
`;

async function injectHelpers(cdp: Cdp): Promise<void> {
  await evaluate(cdp, Q);
}

async function runBaselineAndNewQuestion(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  // c1-p1：答错 → 解析 → 重做 → 答对
  await navigate(cdp, base, C1P1);
  await evaluate(cdp, `localStorage.removeItem(${JSON.stringify(KEY)}); true`);
  await navigate(cdp, base, C1P1);
  await injectHelpers(cdp);
  let step = makeStep(C1P1, "答错→解析→重做→答对");
  steps.push(step);
  check(step, "c1-p1 题数", await evaluate<number>(cdp, "window.__kgq.cards().length"), 4);
  checkTrue(step, "选择 A", await evaluate<boolean>(cdp, "window.__kgq.choose(0,'A')"));
  checkTrue(step, "提交", await evaluate<boolean>(cdp, "window.__kgq.submit(0)"));
  await waitForCondition(cdp, "window.__kgq.text(0).includes('破题点')", 5_000);
  checkTrue(step, "答错后显示解析", await evaluate<boolean>(cdp, "window.__kgq.text(0).includes('破题点')"));
  checkTrue(step, "重做", await evaluate<boolean>(cdp, "window.__kgq.redo(0)"));
  await sleep(200);
  checkTrue(step, "选择 B", await evaluate<boolean>(cdp, "window.__kgq.choose(0,'B')"));
  checkTrue(step, "再次提交", await evaluate<boolean>(cdp, "window.__kgq.submit(0)"));
  await waitForCondition(cdp, "window.__kgq.text(0).includes('回答正确')", 5_000);
  const p1 = await readProgress(cdp);
  check(step, "c1-p1-q01 已答对", p1?.answers?.["shuliang-c1-p1-q01"]?.correct, true);
  checkTrue(step, "attempts 至少 2 条", (p1?.attempts?.["shuliang-c1-p1-q01"]?.length ?? 0) >= 2);

  // c2-p3：14 题长页 + 新补录 q05 答对
  await navigate(cdp, base, C2P3);
  await injectHelpers(cdp);
  step = makeStep(C2P3, "14 题长页与新补录 q05");
  steps.push(step);
  check(step, "c2-p3 题数", await evaluate<number>(cdp, "window.__kgq.cards().length"), 14);
  checkTrue(
    step,
    "顶部 14 题提示",
    await evaluate<boolean>(
      cdp,
      "document.body.innerText.includes('本页 14 题：按 4 组做')",
    ),
  );
  checkTrue(
    step,
    "sectionNav 例 5–11 锚点",
    await evaluate<boolean>(cdp, "document.body.innerText.includes('例 5–11')"),
  );
  checkTrue(step, "滚动到 q05", await evaluate<boolean>(cdp, "window.__kgq.scroll(4)"));
  checkTrue(step, "q05 选择 C", await evaluate<boolean>(cdp, "window.__kgq.choose(4,'C')"));
  checkTrue(step, "q05 提交", await evaluate<boolean>(cdp, "window.__kgq.submit(4)"));
  await waitForCondition(cdp, "window.__kgq.text(4).includes('回答正确')", 5_000);
  const p2 = await readProgress(cdp);
  check(step, "c2-p3-q05 已答对", p2?.answers?.["shuliang-c2-p3-q05"]?.correct, true);
  check(step, "c2-p3-q05 选择 C", p2?.answers?.["shuliang-c2-p3-q05"]?.choice, "C");
}

async function runPdfAndCta(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  // c4-p4：原稿 PDF 全屏查看器
  await navigate(cdp, base, C4P4);
  await injectHelpers(cdp);
  const step = makeStep(C4P4, "原稿 PDF 灯箱打开/关闭");
  steps.push(step);
  checkTrue(
    step,
    "存在原稿块",
    await evaluate<boolean>(cdp, "document.querySelector('[data-pdf-page]') !== null"),
  );
  checkTrue(
    step,
    "展开并打开原稿",
    await evaluate<boolean>(
      cdp,
      `(() => {
        var fig = document.querySelector('[data-pdf-page]');
        if (!fig) return false;
        var s = fig.querySelector('summary'); if (s) s.click();
        var b = fig.querySelector('button[aria-label^="打开原稿第"]');
        if (!b) return false;
        b.scrollIntoView({ block: 'center' });
        b.click();
        return true;
      })()`,
    ),
  );
  await waitForCondition(
    cdp,
    "document.querySelector('dialog[open][data-pdf-viewer]') !== null",
    5_000,
  );
  checkTrue(
    step,
    "灯箱已打开",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('dialog[open][data-pdf-viewer]') !== null",
    ),
  );
  checkTrue(
    step,
    "灯箱标题含原稿",
    await evaluate<boolean>(
      cdp,
      "(() => { var d=document.querySelector('dialog[open][data-pdf-viewer]'); return Boolean(d && (d.getAttribute('aria-label')||'').includes('原稿')); })()",
    ),
  );
  checkTrue(
    step,
    "关闭灯箱",
    await evaluate<boolean>(
      cdp,
      `(() => {
        var b = document.querySelector('button[aria-label="关闭原稿查看器"]');
        if (!b) return false;
        b.click(); return true;
      })()`,
    ),
  );
  await waitForCondition(
    cdp,
    "document.querySelector('dialog[open][data-pdf-viewer]') === null",
    5_000,
  );
  checkTrue(
    step,
    "灯箱已关闭",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('dialog[open][data-pdf-viewer]') === null",
    ),
  );

  // c13-p4：最后一页 CTA
  await navigate(cdp, base, C13P4);
  const ctaStep = makeStep(C13P4, "最后一页 CTA");
  steps.push(ctaStep);
  const cta = await evaluate<{ text: string; href: string } | null>(
    cdp,
    `(() => {
      var a = Array.prototype.slice.call(document.querySelectorAll('a')).find(function (item) {
        return (item.textContent || '').includes('回到导学');
      });
      return a ? { text: (a.textContent || '').trim(), href: a.getAttribute('href') || '' } : null;
    })()`,
  );
  checkTrue(ctaStep, "存在回到导学 CTA", cta !== null);
  check(ctaStep, "CTA 文案", cta?.text, "回到导学：复习 13 讲");
  check(ctaStep, "CTA 目标", cta?.href, "/tutorials/shuliang/shuliang-c1-p0");
}

async function runResponsive(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const pages = [C1P1, C2P3, C13P4];
  for (const pagePath of pages) {
    for (const width of [390, 768, 1440]) {
      await setViewport(cdp, width, 900, 1);
      await navigate(cdp, base, pagePath);
      const step = makeStep(pagePath, `${width}px 无横向溢出`);
      steps.push(step);
      const result = await evaluate<{
        innerWidth: number;
        scrollWidth: number;
        bodyScrollWidth: number;
        offenders: string[];
      }>(
        cdp,
        `(() => {
          var vw = window.innerWidth;
          var offenders = [];
          Array.prototype.slice.call(document.querySelectorAll('body *')).forEach(function (el) {
            var style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            if (el.closest('[aria-hidden="true"]') !== null) return;
            var r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return;
            if (r.right <= vw + 1 && r.left >= -1) return;
            var container = el.closest('.overflow-x-auto, [data-scroll-container]');
            if (container !== null && container !== el) return;
            offenders.push(el.tagName + '.' + (typeof el.className === 'string' ? el.className.slice(0, 120) : ''));
          });
          return {
            innerWidth: vw,
            scrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            offenders: offenders.slice(0, 5)
          };
        })()`,
      );
      check(step, "innerWidth", result.innerWidth, width);
      check(step, "scrollWidth===innerWidth", result.scrollWidth, result.innerWidth);
      checkTrue(step, "body 不横向溢出", result.bodyScrollWidth <= result.innerWidth);
      check(step, "越界元素", result.offenders, []);
    }
  }
}

async function runStorage(cdp: Cdp, steps: Step[]): Promise<void> {
  const step = makeStep(C2P3, "localStorage 写回");
  steps.push(step);
  const progress = await readProgress(cdp);
  checkTrue(step, "存在 shuliang 进度", progress !== null);
  check(step, "schemaVersion", progress?.schemaVersion, TUTORIAL_PROGRESS_SCHEMA_VERSION);
  check(step, "lastPageId", progress?.lastPageId, "shuliang-c13-p4");
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-m175-${process.pid}`,
  );
  rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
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

    await runBaselineAndNewQuestion(cdp, args.base, steps);
    await runPdfAndCta(cdp, args.base, steps);
    await runResponsive(cdp, args.base, steps);
    await runStorage(cdp, steps);

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      profile: "temporary",
      tutorial: "shuliang",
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
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
