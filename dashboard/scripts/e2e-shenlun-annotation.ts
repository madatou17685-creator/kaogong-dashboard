#!/usr/bin/env node
/**
 * M28 申论给定资料批注 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-annotation -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m28/e2e.json
 *
 * 覆盖：
 *  1. 1440 aside：选中 → 高亮 → 刷新恢复 → 备注显式保存 → 删除
 *  2. 仅本题可见：Q1 批注在 Q2 不显示；回 Q1 仍可见
 *  3. 800 抽屉：底部批注条在视口内，不遮挡/不溢出
 *  4. 390 移动：底部条宽度、位置与横向溢出
 *  5. 方法论带做页与作答页同 questionKey 双向同步
 *  6. 重叠批注不丢字；失效批注列表标「原文已更新」
 *  7. localStorage 写入失败：内存态可读、警告可见、刷新后不保留
 *  8. 0 console error / 0 4xx-5xx / 0 非 GET / 0 外部请求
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

interface AnnotationRecord {
  annotationId: string;
  questionKey: string;
  materialId: string;
  paragraphId: string;
  start: number;
  end: number;
  quote: string;
  color: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

interface AnnotationStore {
  schemaVersion: number;
  questions: Record<string, AnnotationRecord[]>;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ANNOTATION_KEY = "kg:shenlun-annotation:v1";
const Q1_2026 = "/shenlun/q/jiangsu-a-2026/q1";
const Q2_2026 = "/shenlun/q/jiangsu-a-2026/q2";
const Q1_2025 = "/shenlun/q/jiangsu-a-2025/q1";
const METHOD_Q1 = "/shenlun/method/slm-06";

function parseArgs(argv: readonly string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m28/e2e.json";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg.startsWith("--base=")) base = arg.slice("--base=".length);
    else if (arg === "--base") {
      base = argv[i + 1] ?? base;
      i += 1;
    } else if (arg.startsWith("--out=")) out = arg.slice("--out=".length);
    else if (arg === "--out") {
      out = argv[i + 1] ?? out;
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run e2e:shenlun-annotation -- [--base=<url>] [--out=<json>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  base = base.replace(/\/+$/u, "");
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
): Promise<boolean> {
  const [pathname = pagePath, search = ""] = pagePath.split("?");
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 25_000);
  await cdp.send("Page.navigate", { url: `${base}${pagePath}` });
  await loaded;
  return waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(pathname)}${
      search.length > 0
        ? ` && location.search === ${JSON.stringify(`?${search}`)}`
        : ""
    } && document.readyState === "complete"`,
    15_000,
  );
}

async function reload(cdp: Cdp): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 25_000);
  await cdp.send("Page.reload", { ignoreCache: true });
  await loaded;
  await sleep(300);
}

async function setViewport(
  cdp: Cdp,
  width: number,
  height: number,
  dpr = 1,
): Promise<void> {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: width < 600,
  });
  await sleep(200);
}

async function clickSelector(cdp: Cdp, selector: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!(el instanceof HTMLElement)) return false;
      el.focus();
      el.click();
      return true;
    })()`,
  );
}

async function ensureMaterials(cdp: Cdp, width: number): Promise<boolean> {
  if (width >= 1280) {
    return waitForCondition(
      cdp,
      `document.querySelector('aside[aria-label="给定资料"] [data-shenlun-annotation-header]') !== null`,
      10_000,
    );
  }
  const clicked = await clickSelector(cdp, "[data-shenlun-material-trigger]");
  if (!clicked) return false;
  return waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-material-dialog] [data-shenlun-annotation-header]') !== null`,
    10_000,
  );
}

async function selectQuote(
  cdp: Cdp,
  paragraphSelector: string,
  quote: string,
): Promise<{ ok: boolean; reason?: string; start?: number; end?: number }> {
  return evaluate(
    cdp,
    `(() => {
      const p = document.querySelector(${JSON.stringify(paragraphSelector)});
      if (!(p instanceof HTMLElement)) return { ok: false, reason: "paragraph" };
      const text = p.textContent ?? "";
      const quote = ${JSON.stringify(quote)};
      const start = text.indexOf(quote);
      if (start < 0) return { ok: false, reason: "quote" };
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      let offset = 0;
      let startNode = null;
      let endNode = null;
      let startOffset = 0;
      let endOffset = 0;
      while (node) {
        const length = node.textContent?.length ?? 0;
        if (!startNode && start >= offset && start <= offset + length) {
          startNode = node;
          startOffset = start - offset;
        }
        if (!endNode && start + quote.length >= offset && start + quote.length <= offset + length) {
          endNode = node;
          endOffset = start + quote.length - offset;
        }
        offset += length;
        node = walker.nextNode();
      }
      if (!startNode || !endNode) return { ok: false, reason: "mapping" };
      const range = document.createRange();
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset);
      const selection = window.getSelection();
      if (!selection) return { ok: false, reason: "selection" };
      selection.removeAllRanges();
      selection.addRange(range);
      p.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
        }),
      );
      return { ok: true, start, end: start + quote.length };
    })()`,
  );
}

async function waitForCreatePopover(cdp: Cdp): Promise<boolean> {
  return waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-annotation-popover="create"]') !== null`,
    5_000,
  );
}

async function waitForMark(cdp: Cdp, quote: string): Promise<boolean> {
  return waitForCondition(
    cdp,
    `[...document.querySelectorAll('[data-shenlun-annotation]')].some(
      (el) => el.textContent === ${JSON.stringify(quote)},
    )`,
    5_000,
  );
}

async function clickMark(cdp: Cdp, quote: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const mark = [...document.querySelectorAll('[data-shenlun-annotation]')].find(
        (el) => el.textContent === ${JSON.stringify(quote)},
      );
      if (!(mark instanceof HTMLElement)) return false;
      mark.click();
      return true;
    })()`,
  );
}

async function waitForStorageError(cdp: Cdp): Promise<boolean> {
  return waitForCondition(
    cdp,
    `document.querySelector("[data-shenlun-annotation-storage-error]") !== null`,
    5_000,
  );
}

async function waitForEditor(cdp: Cdp): Promise<boolean> {
  return waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-annotation-popover="edit"]') !== null &&
     document.querySelector('[data-shenlun-annotation-note-input]') !== null`,
    5_000,
  );
}

async function setNote(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector('[data-shenlun-annotation-note-input]');
      if (!(el instanceof HTMLTextAreaElement)) return false;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set;
      if (!setter) return false;
      setter.call(el, ${JSON.stringify(text)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`,
  );
}

async function readStore(cdp: Cdp): Promise<AnnotationStore | null> {
  return evaluate<AnnotationStore | null>(
    cdp,
    `(() => {
      const raw = localStorage.getItem(${JSON.stringify(ANNOTATION_KEY)});
      if (!raw) return null;
      try { return JSON.parse(raw); } catch { return null; }
    })()`,
  );
}

async function clearAnnotations(cdp: Cdp): Promise<void> {
  await evaluate<boolean>(
    cdp,
    `(() => { localStorage.removeItem(${JSON.stringify(ANNOTATION_KEY)}); return true; })()`,
  );
}

function questionAnnotations(
  store: AnnotationStore | null,
  questionKey: string,
): AnnotationRecord[] {
  return store?.questions?.[questionKey] ?? [];
}

function popoverRect(cdp: Cdp) {
  return evaluate<{
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
    viewportWidth: number;
    viewportHeight: number;
  } | null>(
    cdp,
    `(() => {
      const el = document.querySelector('[data-shenlun-annotation-popover="create"]');
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return {
        top: Math.round(rect.top),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    })()`,
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-annotation-${process.pid}`,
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

  const consoleErrors: string[] = [];
  const exceptions: string[] = [];
  const externalRequests: string[] = [];
  const nonGetRequests: string[] = [];
  const httpErrors: string[] = [];
  const steps: Step[] = [];
  const metrics: Record<string, number | string> = {};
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
      ws?.addEventListener("error", () => reject(new Error("CDP WebSocket 连接失败")), {
        once: true,
      });
    });
    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    cdp.on("Network.requestWillBeSent", (params) => {
      const entry = params as {
        request?: { url?: string; method?: string };
      };
      const url = entry.request?.url ?? "";
      const method = entry.request?.method ?? "GET";
      if (url.startsWith("data:") || url.startsWith("blob:")) return;
      if (!url.startsWith(args.base)) {
        externalRequests.push(url);
        return;
      }
      if (method !== "GET") nonGetRequests.push(`${method} ${url}`);
    });
    cdp.on("Network.responseReceived", (params) => {
      const entry = params as {
        response?: { url?: string; status?: number };
      };
      const url = entry.response?.url ?? "";
      const status = entry.response?.status ?? 0;
      if (url.startsWith(args.base) && status >= 400) {
        httpErrors.push(`${status} ${url}`);
      }
    });
    cdp.on("Runtime.consoleAPICalled", (params) => {
      const entry = params as { type?: string; args?: Array<{ value?: unknown }> };
      if (entry.type !== "error") return;
      consoleErrors.push(
        (entry.args ?? [])
          .map((item) => String(item.value ?? ""))
          .join(" ")
          .slice(0, 300),
      );
    });
    cdp.on("Runtime.exceptionThrown", (params) => {
      const entry = params as {
        exceptionDetails?: { text?: string; exception?: { description?: string } };
      };
      exceptions.push(
        entry.exceptionDetails?.exception?.description ??
          entry.exceptionDetails?.text ??
          "unknown exception",
      );
    });

    // 1. 1440 aside：创建 → 刷新 → 备注 → 删除
    {
      const step = makeStep(Q1_2026, "1440 aside 创建/持久化/备注/删除");
      steps.push(step);
      const quote = "以多元叙事方式讲好品牌故事";
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 Q1", await navigate(cdp, args.base, Q1_2026));
      await clearAnnotations(cdp);
      await reload(cdp);
      checkTrue(step, "材料侧栏就绪", await ensureMaterials(cdp, 1440));
      const beforeText = await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-annotation-paragraph="m1-p1"]')?.textContent ?? ""`,
      );
      const selected = await selectQuote(
        cdp,
        '[data-shenlun-annotation-paragraph="m1-p1"]',
        quote,
      );
      checkTrue(step, "选中原文", selected.ok);
      checkTrue(step, "出现创建浮层", await waitForCreatePopover(cdp));
      const rect = await popoverRect(cdp);
      checkTrue(
        step,
        "浮层在视口内",
        rect !== null &&
          rect.top >= 0 &&
          rect.left >= 0 &&
          rect.right <= rect.viewportWidth &&
          rect.bottom <= rect.viewportHeight,
      );
      checkTrue(
        step,
        "点青绿高亮",
        await clickSelector(cdp, '[data-shenlun-annotation-color="accent"]'),
      );
      checkTrue(step, "高亮出现", await waitForMark(cdp, quote));
      check(
        step,
        "原文长度不变",
        await evaluate<number>(
          cdp,
          `document.querySelector('[data-shenlun-annotation-paragraph="m1-p1"]')?.textContent?.length ?? 0`,
        ),
        beforeText.length,
      );
      const store = await readStore(cdp);
      const annotations = questionAnnotations(store, "jiangsu-a-2026/q1");
      check(step, "本机批注条数", annotations.length, 1);
      check(step, "questionKey", annotations[0]?.questionKey, "jiangsu-a-2026/q1");
      check(step, "quote", annotations[0]?.quote, quote);
      check(step, "颜色", annotations[0]?.color, "accent");
      check(step, "备注为空", annotations[0]?.note, "");

      await reload(cdp);
      checkTrue(step, "刷新后材料侧栏就绪", await ensureMaterials(cdp, 1440));
      checkTrue(step, "刷新后高亮仍在", await waitForMark(cdp, quote));
      checkTrue(step, "点高亮打开编辑", await clickMark(cdp, quote));
      checkTrue(step, "编辑卡出现", await waitForEditor(cdp));
      const note = "可提炼为「文化叙事」做法";
      checkTrue(step, "写入备注", await setNote(cdp, note));
      checkTrue(
        step,
        "显式保存",
        await clickSelector(cdp, "[data-shenlun-annotation-save]"),
      );
      checkTrue(
        step,
        "编辑卡关闭",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-annotation-popover="edit"]') === null`,
          5_000,
        ),
      );
      const saved = await readStore(cdp);
      check(
        step,
        "备注已落盘",
        questionAnnotations(saved, "jiangsu-a-2026/q1")[0]?.note,
        note,
      );
      checkTrue(
        step,
        "高亮带备注圆点",
        await evaluate<boolean>(
          cdp,
          `[...document.querySelectorAll('[data-shenlun-annotation]')].some(
            (el) => el.textContent === ${JSON.stringify(quote)} &&
              el.getAttribute("data-shenlun-annotation-note") === "true",
          )`,
        ),
      );

      checkTrue(step, "再点高亮", await clickMark(cdp, quote));
      checkTrue(step, "编辑卡再次出现", await waitForEditor(cdp));
      checkTrue(
        step,
        "点删除",
        await clickSelector(cdp, "[data-shenlun-annotation-delete]"),
      );
      checkTrue(
        step,
        "二次确认出现",
        await waitForCondition(
          cdp,
          `document.querySelector("[data-shenlun-annotation-delete-confirm]") !== null`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "确认删除",
        await clickSelector(cdp, "[data-shenlun-annotation-delete-confirm]"),
      );
      checkTrue(
        step,
        "编辑卡关闭",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-annotation-popover="edit"]') === null`,
          5_000,
        ),
      );
      const deleted = await readStore(cdp);
      check(step, "删除后本机无批注", questionAnnotations(deleted, "jiangsu-a-2026/q1").length, 0);
    }

    // 2. 仅本题可见
    {
      const step = makeStep(Q1_2026, "批注仅本题可见");
      steps.push(step);
      const quote = "成功打响国际知名度";
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 Q1", await navigate(cdp, args.base, Q1_2026));
      checkTrue(step, "材料侧栏就绪", await ensureMaterials(cdp, 1440));
      checkTrue(
        step,
        "选中原文",
        (
          await selectQuote(
            cdp,
            '[data-shenlun-annotation-paragraph="m1-p1"]',
            quote,
          )
        ).ok,
      );
      checkTrue(step, "出现创建浮层", await waitForCreatePopover(cdp));
      checkTrue(
        step,
        "点黄色高亮",
        await clickSelector(cdp, '[data-shenlun-annotation-color="warning"]'),
      );
      checkTrue(step, "Q1 高亮出现", await waitForMark(cdp, quote));
      check(
        step,
        "Q1 批注数",
        questionAnnotations(await readStore(cdp), "jiangsu-a-2026/q1").length,
        1,
      );

      checkTrue(step, "切到 Q2", await navigate(cdp, args.base, Q2_2026));
      checkTrue(step, "Q2 材料侧栏就绪", await ensureMaterials(cdp, 1440));
      check(
        step,
        "Q2 不显示 Q1 批注",
        await evaluate<number>(
          cdp,
          `[...document.querySelectorAll('[data-shenlun-annotation]')].filter(
            (el) => el.textContent === ${JSON.stringify(quote)},
          ).length`,
        ),
        0,
      );
      check(
        step,
        "Q2 无批注计数",
        await evaluate<boolean>(
          cdp,
          `document.querySelector("[data-shenlun-annotation-count]") === null`,
        ),
        true,
      );

      checkTrue(step, "回到 Q1", await navigate(cdp, args.base, Q1_2026));
      checkTrue(step, "Q1 材料侧栏就绪", await ensureMaterials(cdp, 1440));
      checkTrue(step, "Q1 批注回显", await waitForMark(cdp, quote));
    }

    // 3. 800 抽屉底部条
    {
      const step = makeStep(Q1_2026, "800 抽屉底部批注条");
      steps.push(step);
      const quote = "品牌自主研发的羽绒服产品";
      await setViewport(cdp, 800, 658, 1);
      checkTrue(step, "打开 Q1", await navigate(cdp, args.base, Q1_2026));
      checkTrue(step, "材料抽屉就绪", await ensureMaterials(cdp, 800));
      checkTrue(
        step,
        "选中原文",
        (
          await selectQuote(
            cdp,
            '[data-shenlun-annotation-paragraph="m1-p1"]',
            quote,
          )
        ).ok,
      );
      checkTrue(step, "出现底部浮层", await waitForCreatePopover(cdp));
      const rect = await popoverRect(cdp);
      checkTrue(
        step,
        "底部条在视口内",
        rect !== null &&
          rect.left >= 0 &&
          rect.right <= rect.viewportWidth &&
          rect.bottom <= rect.viewportHeight &&
          rect.bottom >= rect.viewportHeight - 20,
      );
      checkTrue(
        step,
        "底部条宽度 ≤520",
        rect !== null && rect.width <= 520,
      );
      checkTrue(
        step,
        "点红色高亮",
        await clickSelector(cdp, '[data-shenlun-annotation-color="negative"]'),
      );
      checkTrue(step, "抽屉内高亮出现", await waitForMark(cdp, quote));
      check(
        step,
        "红色落盘",
        questionAnnotations(await readStore(cdp), "jiangsu-a-2026/q1").at(-1)
          ?.color,
        "negative",
      );
      metrics.drawerPopoverWidth800 = rect?.width ?? 0;
    }

    // 4. 390 移动
    {
      const step = makeStep(Q1_2026, "390 移动底部条");
      steps.push(step);
      const quote = "多次伴随中国登山队登顶珠穆朗玛峰";
      await setViewport(cdp, 390, 844, 2);
      checkTrue(step, "打开 Q1", await navigate(cdp, args.base, Q1_2026));
      checkTrue(step, "材料抽屉就绪", await ensureMaterials(cdp, 390));
      checkTrue(
        step,
        "选中原文",
        (
          await selectQuote(
            cdp,
            '[data-shenlun-annotation-paragraph="m1-p1"]',
            quote,
          )
        ).ok,
      );
      checkTrue(step, "出现底部浮层", await waitForCreatePopover(cdp));
      const rect = await popoverRect(cdp);
      checkTrue(
        step,
        "390 底部条贴边",
        rect !== null &&
          rect.left === 8 &&
          rect.right === 382 &&
          rect.bottom <= rect.viewportHeight,
      );
      check(
        step,
        "390 无横向溢出",
        await evaluate<number>(cdp, "document.documentElement.scrollWidth"),
        await evaluate<number>(cdp, "window.innerWidth"),
      );
      checkTrue(
        step,
        "关闭浮层",
        await clickSelector(cdp, "[data-shenlun-annotation-close]"),
      );
      metrics.mobilePopoverWidth390 = rect?.width ?? 0;
    }

    // 5. 方法论带做页同步
    {
      const step = makeStep(METHOD_Q1, "方法论带做页双向同步");
      steps.push(step);
      const quote = "文学巨匠曹雪芹";
      const methodQuote = "全场域行进式近景沉浸体验项目";
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 2025 Q1", await navigate(cdp, args.base, Q1_2025));
      checkTrue(step, "材料侧栏就绪", await ensureMaterials(cdp, 1440));
      checkTrue(
        step,
        "作答页选中原文",
        (
          await selectQuote(
            cdp,
            '[data-shenlun-annotation-paragraph="m1-p1"]',
            quote,
          )
        ).ok,
      );
      checkTrue(step, "出现创建浮层", await waitForCreatePopover(cdp));
      checkTrue(
        step,
        "作答页点青绿",
        await clickSelector(cdp, '[data-shenlun-annotation-color="accent"]'),
      );
      checkTrue(step, "作答页高亮出现", await waitForMark(cdp, quote));

      checkTrue(step, "打开方法页 slm-06", await navigate(cdp, args.base, METHOD_Q1));
      checkTrue(
        step,
        "带做块出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-guided]") !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "方法页出现作答页批注",
        await waitForCondition(
          cdp,
          `[...document.querySelectorAll('[data-shenlun-annotation]')].some(
            (el) => el.textContent === ${JSON.stringify(quote)},
          )`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "方法页批注计数",
        await evaluate<boolean>(
          cdp,
          `(document.querySelector("[data-shenlun-annotation-count]")?.textContent ?? "").includes("1")`,
        ),
      );

      await evaluate<boolean>(
        cdp,
        `(() => {
          const p = document.querySelector('[data-guided-paragraph="m1-p4"]');
          p?.scrollIntoView({ block: "center" });
          return p !== null;
        })()`,
      );
      await sleep(300);
      checkTrue(
        step,
        "方法页选中原文",
        (
          await selectQuote(
            cdp,
            '[data-guided-paragraph="m1-p4"]',
            methodQuote,
          )
        ).ok,
      );
      checkTrue(step, "方法页出现浮层", await waitForCreatePopover(cdp));
      checkTrue(
        step,
        "方法页点红色",
        await clickSelector(cdp, '[data-shenlun-annotation-color="negative"]'),
      );
      checkTrue(step, "方法页高亮出现", await waitForMark(cdp, methodQuote));

      checkTrue(step, "回到 2025 Q1", await navigate(cdp, args.base, Q1_2025));
      checkTrue(step, "材料侧栏就绪", await ensureMaterials(cdp, 1440));
      checkTrue(step, "作答页出现方法页批注", await waitForMark(cdp, methodQuote));
    }

    // 6. 重叠 / 失效
    {
      const step = makeStep(Q1_2025, "重叠批注不丢字 + 失效列表");
      steps.push(step);
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 2025 Q1", await navigate(cdp, args.base, Q1_2025));
      checkTrue(step, "材料侧栏就绪", await ensureMaterials(cdp, 1440));
      const beforeText = await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-annotation-paragraph="m1-p1"]')?.textContent ?? ""`,
      );
      const seeded = await evaluate<boolean>(
        cdp,
        `(() => {
          const key = ${JSON.stringify(ANNOTATION_KEY)};
          const raw = localStorage.getItem(key);
          if (!raw) return false;
          const store = JSON.parse(raw);
          const keyQ = "jiangsu-a-2025/q1";
          const list = store.questions[keyQ];
          if (!Array.isArray(list)) return false;
          const p = document.querySelector('[data-shenlun-annotation-paragraph="m1-p1"]');
          if (!p) return false;
          const text = p.textContent ?? "";
          const quote = "曹雪芹用一部怀金悼玉";
          const start = text.indexOf(quote);
          if (start < 0) return false;
          const now = Date.now();
          list.push({
            annotationId: "ann-overlap-e2e",
            questionKey: keyQ,
            materialId: "m1",
            paragraphId: "m1-p1",
            start,
            end: start + quote.length,
            quote,
            color: "warning",
            note: "重叠测试",
            createdAt: now,
            updatedAt: now
          });
          const staleQuote = "不存在的句子";
          list.push({
            annotationId: "ann-stale-e2e",
            questionKey: keyQ,
            materialId: "m1",
            paragraphId: "m1-p1",
            start: 0,
            end: staleQuote.length,
            quote: staleQuote,
            color: "negative",
            note: "失效测试",
            createdAt: now + 1,
            updatedAt: now + 1
          });
          localStorage.setItem(key, JSON.stringify(store));
          return true;
        })()`,
      );
      checkTrue(step, "写入重叠/失效 fixture", seeded);
      await reload(cdp);
      checkTrue(step, "刷新后材料侧栏就绪", await ensureMaterials(cdp, 1440));
      check(
        step,
        "重叠后原文长度不变",
        await evaluate<number>(
          cdp,
          `document.querySelector('[data-shenlun-annotation-paragraph="m1-p1"]')?.textContent?.length ?? 0`,
        ),
        beforeText.length,
      );
      checkTrue(
        step,
        "重叠段保留两条 id",
        await evaluate<boolean>(
          cdp,
          `[...document.querySelectorAll('[data-shenlun-annotation]')].some(
            (el) => (el.getAttribute("data-shenlun-annotation-ids") ?? "").split(",").length === 2,
          )`,
        ),
      );
      checkTrue(
        step,
        "打开批注列表",
        await clickSelector(cdp, "[data-shenlun-annotation-count]"),
      );
      checkTrue(
        step,
        "失效项标原文已更新",
        await waitForCondition(
          cdp,
          `[...document.querySelectorAll("[data-shenlun-annotation-item]")].some(
            (el) => (el.textContent ?? "").includes("原文已更新"),
          )`,
          5_000,
        ),
      );
    }

    // 7. localStorage 写入失败：不阻塞阅读，刷新后不保留内存态
    {
      const step = makeStep(Q1_2026, "localStorage 写入失败不阻塞");
      steps.push(step);
      const quote = "品牌自主研发的羽绒服产品";
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 Q1", await navigate(cdp, args.base, Q1_2026));
      await clearAnnotations(cdp);
      await reload(cdp);
      checkTrue(step, "材料侧栏就绪", await ensureMaterials(cdp, 1440));
      checkTrue(
        step,
        "选中原文",
        (
          await selectQuote(
            cdp,
            '[data-shenlun-annotation-paragraph="m1-p1"]',
            quote,
          )
        ).ok,
      );
      checkTrue(step, "出现创建浮层", await waitForCreatePopover(cdp));
      checkTrue(
        step,
        "注入 setItem 失败",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const original = Storage.prototype.setItem;
            window.__kgE2eOriginalSetItem = original;
            Storage.prototype.setItem = function () {
              throw new DOMException("Quota exceeded", "QuotaExceededError");
            };
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "点青绿高亮",
        await clickSelector(cdp, '[data-shenlun-annotation-color="accent"]'),
      );
      checkTrue(step, "内存态高亮出现", await waitForMark(cdp, quote));
      checkTrue(step, "材料栏显示写失败警告", await waitForStorageError(cdp));
      check(
        step,
        "内存态仍计数",
        await evaluate<boolean>(
          cdp,
          `(document.querySelector("[data-shenlun-annotation-count]")?.textContent ?? "").includes("1")`,
        ),
        true,
      );
      checkTrue(
        step,
        "恢复 setItem",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const original = window.__kgE2eOriginalSetItem;
            if (typeof original === "function") Storage.prototype.setItem = original;
            return typeof original === "function";
          })()`,
        ),
      );
      check(
        step,
        "失败后未落盘",
        await evaluate<string | null>(
          cdp,
          `localStorage.getItem(${JSON.stringify(ANNOTATION_KEY)})`,
        ),
        null,
      );
      await reload(cdp);
      checkTrue(step, "刷新后材料侧栏就绪", await ensureMaterials(cdp, 1440));
      check(
        step,
        "刷新后内存态不保留",
        await evaluate<number>(
          cdp,
          `[...document.querySelectorAll("[data-shenlun-annotation]")].filter(
            (el) => el.textContent === ${JSON.stringify(quote)},
          ).length`,
        ),
        0,
      );
    }

    // 8. 运行时边界
    {
      const step = makeStep("global", "运行时边界");
      steps.push(step);
      check(step, "外部请求", externalRequests, []);
      check(step, "非 GET 请求", nonGetRequests, []);
      check(step, "4xx/5xx", httpErrors, []);
      check(step, "页面异常", exceptions, []);
      check(step, "console error", consoleErrors, []);
    }

    const pass = steps.every((step) => step.pass);
    const summary = {
      base: args.base,
      ranAt: new Date().toISOString(),
      pass,
      steps,
      metrics,
      externalRequests,
      nonGetRequests,
      httpErrors,
      consoleErrors,
      exceptions,
    };
    mkdirSync(path.dirname(args.out), { recursive: true });
    writeFileSync(args.out, `${JSON.stringify(summary, null, 2)}\n`);

    console.log("");
    for (const step of steps) {
      console.log(`${step.pass ? "✓" : "✗"} ${step.page} · ${step.step}`);
      for (const assertion of step.assertions) {
        if (!assertion.pass) {
          console.log(
            `    ✗ ${assertion.name} 期望 ${JSON.stringify(assertion.expected)} 实际 ${JSON.stringify(assertion.actual)}`,
          );
        }
      }
    }
    const total = steps.reduce((sum, step) => sum + step.assertions.length, 0);
    const passed = steps.reduce(
      (sum, step) => sum + step.assertions.filter((item) => item.pass).length,
      0,
    );
    console.log("");
    console.log(`${passed}/${total} 断言 · ${steps.length} 步`);
    console.log(`证据：${path.relative(PROJECT_ROOT, args.out)}`);
    if (!pass) process.exitCode = 1;
  } finally {
    ws?.close();
    chrome.kill("SIGKILL");
    await sleep(200);
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
