#!/usr/bin/env node
/**
 * M31 浙江 A 省份视图与进度隔离 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-zhejiang -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m31/e2e.json
 *
 * 覆盖：
 *  - /shenlun 默认江苏 28 题 / 10 年 / 5 套完整；切浙江 15 题 / 5 年 / 5 套 / 5 年无 2022
 *  - 浙江题库 15 个唯一题目链接；题型 1/1/8/5；浙江整卷 5 卷 × 3 题
 *  - /shenlun/q/zhejiang-a-2026/q1 材料 / 题干 / 20 分 / 350 字 / 参考答案 / 采分点
 *  - 提交 + 自评后浙江覆盖 1/15，江苏仍 0/28
 *  - 目标卷按省隔离：设浙江目标卷不改写江苏 key
 *  - 浙江错题本只显示 zhejiang-a-2026；江苏只显示 jiangsu-a-2025
 *  - 浙江题材料批注：仅本题可见，切题/切省不串，且不生成 attempt
 *  - 切省链接裁剪目标省不存在的 year / type；真实空态不出现 43 分母
 *  - 刷新后省份、作答、目标卷恢复
 *  - 0 外部请求 / 0 非 GET / 0 页面异常 / 0 console error
 *
 * 浏览器状态：临时 user-data-dir（kg-e2e-shenlun-zhejiang-<pid>），结束后删除；
 * 不读取、不写入本机日常浏览器 profile。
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

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PROGRESS_KEY = "kg:shenlun:v1";
const TARGET_JS_KEY = "kg:shenlun-hub:v1:target";
const TARGET_ZJ_KEY = "kg:shenlun-hub:v1:target:zhejiang-a";
const ERRORS_KEY = "kg:shenlun-hub:v1:errors";
const ANNOTATION_KEY = "kg:shenlun-annotation:v1";
const TRAIN_KEY = "kg:shenlun-essay-train:v1";
const TEMPLATE_KEY = "kg:shenlun-template:v1";
const OUTLINE_KEY = "kg:shenlun-essay-outline:v1";
const ZJ_Q1 = "/shenlun/q/zhejiang-a-2026/q1";
const ZJ_Q2 = "/shenlun/q/zhejiang-a-2026/q2";
const ANNOTATION_QUOTE = "工厂“停三开四”成为常态";
const ANSWER_TEXT =
  "浙江电力从本世纪初严重缺电，走向外电入浙、核电与新能源并举的结构；现今形成煤电、核电、水电、光伏、风电、抽蓄多元互补的电力格局。";

function parseArgs(argv: readonly string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m31/e2e.json";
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
        "用法：npm run e2e:shenlun-zhejiang -- [--base=<url>] [--out=<json>]",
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
  expectedPath: string = pagePath,
): Promise<boolean> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 25_000);
  await cdp.send("Page.navigate", { url: `${base}${pagePath}` });
  await loaded;
  const expected = new URL(expectedPath, base);
  return waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(expected.pathname)} && location.search === ${JSON.stringify(expected.search)} && document.readyState === "complete"`,
    15_000,
  );
}

async function reload(cdp: Cdp): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 25_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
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

async function readStorage<T>(cdp: Cdp, key: string): Promise<T | null> {
  return evaluate<T | null>(
    cdp,
    `(() => { try { const raw = localStorage.getItem(${JSON.stringify(key)}); return raw ? JSON.parse(raw) : null; } catch { return null; } })()`,
  );
}

async function writeStorage(cdp: Cdp, key: string, value: unknown): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => { localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))}); return true; })()`,
  );
}

async function clickSelector(cdp: Cdp, selector: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!(el instanceof HTMLElement)) return false;
      el.click();
      return true;
    })()`,
  );
}

async function setFieldValue(
  cdp: Cdp,
  selector: string,
  value: string,
): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
      const proto = el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (!setter) return false;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`,
  );
}

async function clickButtonText(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const button = [...document.querySelectorAll("button")].find(
        (item) => (item.textContent ?? "").trim().includes(${JSON.stringify(text)}),
      );
      if (!(button instanceof HTMLElement)) return false;
      button.click();
      return true;
    })()`,
  );
}

async function typeAnswer(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector('textarea[aria-label$="题作答"]');
      if (!(el instanceof HTMLTextAreaElement)) return false;
      el.focus();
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

async function normalizedBody(cdp: Cdp): Promise<string> {
  return evaluate<string>(
    cdp,
    `document.body.innerText.replace(/\\s+/gu, "")`,
  );
}

async function selectQuote(
  cdp: Cdp,
  paragraphSelector: string,
  quote: string,
): Promise<boolean> {
  const result = await evaluate<{ ok: boolean }>(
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
      return { ok: true };
    })()`,
  );
  return result.ok;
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

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-zhejiang-${process.pid}`,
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
  const externalRequests: string[] = [];
  const nonGetRequests: string[] = [];
  const httpErrors: string[] = [];
  const consoleErrors: string[] = [];
  const exceptions: string[] = [];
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
    await cdp.send("Network.enable");
    await setViewport(cdp, 1440, 900);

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

    // 1. Hub 默认江苏
    {
      const step = makeStep("/shenlun", "默认江苏 28 题 / 10 年 / 5 套完整");
      steps.push(step);
      checkTrue(step, "打开 Hub", await navigate(cdp, args.base, "/shenlun"));
      checkTrue(
        step,
        "切省控件就绪",
        await waitForCondition(cdp, 'document.querySelector("[data-province-switch]") !== null', 10_000),
      );
      const hub = await evaluate<{ body: string; active: string | null; zjText: string }>(
        cdp,
        `(() => {
          const body = document.body.innerText.replace(/\\s+/gu, "");
          return {
            body,
            active: document.querySelector('[data-province-option="jiangsu-a"]')?.getAttribute("aria-current"),
            zjText: (document.querySelector('[data-province-option="zhejiang-a"]')?.textContent ?? "").replace(/\\s+/gu, ""),
          };
        })()`,
      );
      check(step, "江苏选项 active", hub.active, "page");
      checkTrue(step, "题库 28 题", hub.body.includes("题库28题"));
      checkTrue(step, "整卷 10 年 / 5 完整 / 5 部分", hub.body.includes("整卷10年（5套完整+5份部分卷）"));
      checkTrue(step, "浙江选项显示 15 题 / 5 套完整", hub.zjText.includes("15题") && hub.zjText.includes("5套完整"));
      check(step, "不出现 43 题分母", hub.body.includes("43题"), false);
      check(
        step,
        "江苏不显示浙江考情卡",
        await evaluate<number>(cdp, 'document.querySelectorAll("[data-shenlun-province-guide]").length'),
        0,
      );
    }

    // 2. 点击切到浙江
    {
      const step = makeStep("/shenlun", "切到浙江 15 题 / 5 年 / 5 套");
      steps.push(step);
      checkTrue(step, "点击浙江", await clickSelector(cdp, '[data-province-option="zhejiang-a"]'));
      checkTrue(
        step,
        "进入浙江视图",
        await waitForCondition(
          cdp,
          `location.search.includes("province=zhejiang-a") && document.querySelector('[data-province-current="zhejiang-a"]') !== null`,
          10_000,
        ),
      );
      const body = await normalizedBody(cdp);
      checkTrue(step, "浙江标题", body.includes("浙江A类真题题库"));
      checkTrue(step, "题库 15 题", body.includes("题库15题"));
      checkTrue(step, "整卷 5 年 / 5 完整 / 0 部分", body.includes("整卷5年（5套完整+0份部分卷）"));
      checkTrue(step, "2022 缺卷说明", body.includes("2022年浙江A卷粉笔题库未收录"));
      check(step, "无 43 题分母", body.includes("43题"), false);
      checkTrue(
        step,
        "浙江 4 周计划占位",
        (await evaluate<boolean>(cdp, 'document.querySelector("[data-hub-plan-pending]") !== null')) &&
          !(await evaluate<boolean>(cdp, 'document.querySelector("[data-hub-plan-summary]") !== null')),
      );
      checkTrue(
        step,
        "方法论共用说明",
        await evaluate<boolean>(cdp, 'document.querySelector("[data-shenlun-method-shared]") !== null'),
      );
      checkTrue(
        step,
        "考情卡就绪",
        await evaluate<boolean>(cdp, 'document.querySelector(\'[data-shenlun-province-guide="zhejiang-a"]\') !== null'),
      );
      for (const text of [
        "浙江A考情",
        "5卷",
        "15题",
        "每卷3题·总分100",
        "年份：2021、2023、2024、2025、2026",
        "分值结构：20/30/50",
        "归纳概括1",
        "综合分析1",
        "公文写作8",
        "综合写作5",
        "Q3·50分·1000–1200字",
        "复习建议（非官方备考要求）",
        "公文/短评题库",
        "2022年浙江A卷粉笔题库未收录",
      ]) {
        checkTrue(step, `考情卡含「${text}」`, body.includes(text));
      }
      checkTrue(step, "大作文入口 5 道浙江 A", body.includes("5道浙江A真题"));
      check(step, "不再显示浙江专项待补", body.includes("浙江大作文专项待补"), false);
    }

    // 3. 浙江题库
    {
      const step = makeStep("/shenlun/bank?province=zhejiang-a", "15 题目 / 题型 1/1/8/5");
      steps.push(step);
      checkTrue(step, "打开浙江题库", await navigate(cdp, args.base, "/shenlun/bank?province=zhejiang-a"));
      checkTrue(
        step,
        "15 个题目链接",
        await waitForCondition(
          cdp,
          `new Set([...document.querySelectorAll('a[href^="/shenlun/q/"]')].map((a) => (a.getAttribute("href") || "").split("?")[0])).size === 15`,
          10_000,
        ),
      );
      const bank = await evaluate<{
        unique: number;
        nonZhejiang: number;
        types: string[];
        years: string[];
      }>(
        cdp,
        `(() => ({
          unique: new Set([...document.querySelectorAll('a[href^="/shenlun/q/"]')].map((a) => (a.getAttribute("href") || "").split("?")[0])).size,
          nonZhejiang: [...document.querySelectorAll('a[href^="/shenlun/q/"]')].filter((a) => !(a.getAttribute("href") ?? "").startsWith("/shenlun/q/zhejiang-a-")).length,
          types: [...document.querySelectorAll("[data-shenlun-type-chip]")].map((el) => (el.textContent ?? "").replace(/\\s+/gu, "")),
          years: [...document.querySelectorAll("[data-shenlun-year-chip]")].map((el) => (el.textContent ?? "").replace(/\\s+/gu, "")),
        }))()`,
      );
      check(step, "唯一题目链接", bank.unique, 15);
      check(step, "非浙江题目链接", bank.nonZhejiang, 0);
      check(step, "题型计数", bank.types, ["全部", "归纳概括1", "综合分析1", "公文写作8", "综合写作5"]);
      check(step, "年份", bank.years, ["全部", "2026", "2025", "2024", "2023", "2021"]);
      checkTrue(step, "覆盖 0 / 15", (await normalizedBody(cdp)).includes("覆盖题目0/15题"));
      checkTrue(step, "点公文写作筛选", await clickSelector(cdp, '[data-shenlun-type-chip="公文写作"]'));
      checkTrue(
        step,
        "筛选链接保留 province",
        await waitForCondition(
          cdp,
          `location.search.includes("province=zhejiang-a") && location.search.includes("type=") && new Set([...document.querySelectorAll('a[href^="/shenlun/q/zhejiang-a-"]')].map((a) => (a.getAttribute("href") || "").split("?")[0])).size === 8`,
          10_000,
        ),
      );
    }

    // 4. 浙江整卷
    {
      const step = makeStep("/shenlun/papers?province=zhejiang-a", "5 卷 × 3 题");
      steps.push(step);
      checkTrue(step, "打开浙江整卷", await navigate(cdp, args.base, "/shenlun/papers?province=zhejiang-a"));
      checkTrue(
        step,
        "5 个整卷链接",
        await waitForCondition(
          cdp,
          `document.querySelectorAll('a[href^="/shenlun/papers/zhejiang-a-"]').length === 5`,
          10_000,
        ),
      );
      const papers = await evaluate<{ rows: string[]; body: string }>(
        cdp,
        `(() => ({
          rows: [...document.querySelectorAll('a[href^="/shenlun/papers/zhejiang-a-"]')].map((a) => (a.textContent ?? "").replace(/\\s+/gu, "")),
          body: document.body.innerText.replace(/\\s+/gu, ""),
        }))()`,
      );
      check(step, "每卷 3 题", papers.rows.filter((row) => row.includes("收录3题")).length, 5);
      checkTrue(step, "5 个年份 / 5 完整", papers.body.includes("5个年份·完整5套+部分0份"));
      check(step, "无 2022", papers.body.includes("2022"), false);
    }

    // 5. 浙江作文页：5 张 Q3 卡、无江苏与跨省例题
    {
      const step = makeStep(
        "/shenlun/essay?province=zhejiang-a",
        "5 张浙江 Q3 卡 / 无江苏与跨省例题",
      );
      steps.push(step);
      checkTrue(
        step,
        "打开浙江作文页",
        await navigate(cdp, args.base, "/shenlun/essay?province=zhejiang-a"),
      );
      checkTrue(
        step,
        "作文页就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-essay-page]") !== null',
          10_000,
        ),
      );
      await sleep(500);
      checkTrue(step, "展开第一张卡", await clickSelector(cdp, "[data-shenlun-essay-toggle]"));
      checkTrue(
        step,
        "训练链接出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-essay-train-link]") !== null',
          5_000,
        ),
      );
      const essay = await evaluate<{
        count: number;
        ids: string[];
        keys: string[];
        cross: number;
        trainHref: string | null;
        body: string;
      }>(
        cdp,
        `(() => ({
          count: document.querySelectorAll("[data-shenlun-essay-card]").length,
          ids: [...document.querySelectorAll("[data-shenlun-essay-card]")].map((el) => el.getAttribute("data-shenlun-essay-question-id") ?? ""),
          keys: [...document.querySelectorAll("[data-shenlun-essay-card]")].map((el) => el.getAttribute("data-shenlun-essay-question-key") ?? ""),
          cross: document.querySelectorAll("[data-shenlun-essay-cross]").length,
          trainHref: document.querySelector("[data-shenlun-essay-train-link]")?.getAttribute("href") ?? null,
          body: document.body.innerText.replace(/\\s+/gu, ""),
        }))()`,
      );
      check(step, "作文卡数量", essay.count, 5);
      check(step, "全部是 Q3", essay.ids, ["q3", "q3", "q3", "q3", "q3"]);
      check(step, "全部是浙江题", essay.keys.every((key) => key.startsWith("zhejiang-a-")), true);
      check(step, "跨省例题数量", essay.cross, 0);
      checkTrue(step, "标题 5 道浙江 A", essay.body.includes("5道浙江A真题"));
      check(step, "不出现 6 道江苏 A", essay.body.includes("6道江苏A"), false);
      checkTrue(
        step,
        "训练链接保留 province + question",
        (essay.trainHref ?? "").includes("province=zhejiang-a") &&
          (essay.trainHref ?? "").includes("question=zhejiang-a-2026%2Fq3"),
      );
      const kpi = await evaluate<string>(
        cdp,
        `(document.querySelector('[data-shenlun-essay-kpi="outline"]')?.textContent ?? "").replace(/\\s+/gu, "")`,
      );
      checkTrue(step, "提纲分母 /5", kpi.includes("/5"));
    }

    // 6. 浙江三步训练 + 刷新恢复
    {
      const step = makeStep(
        "/shenlun/essay/train?province=zhejiang-a&question=zhejiang-a-2026/q3",
        "三步判定 / 5 道分母 / 刷新恢复",
      );
      steps.push(step);
      checkTrue(
        step,
        "打开浙江训练",
        await navigate(
          cdp,
          args.base,
          "/shenlun/essay/train?province=zhejiang-a&question=zhejiang-a-2026/q3",
        ),
      );
      checkTrue(
        step,
        "训练页就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-essay-train-page]") !== null',
          10_000,
        ),
      );
      let body = await normalizedBody(cdp);
      checkTrue(step, "默认落到 2026 Q3", body.includes("2026年·浙江AQ3"));
      checkTrue(step, "分母 5", body.includes("已完成0/5"));
      // 等客户端 hydration 完成，避免 SSR 按钮存在但事件未挂载。
      await sleep(800);

      checkTrue(step, "第 1 步选单主题多维度", await clickSelector(cdp, '[data-shenlun-essay-step1="1"]'));
      checkTrue(
        step,
        "第 1 步判对",
        await waitForCondition(cdp, 'document.body.innerText.includes("判对了")', 5_000),
      );
      checkTrue(step, "进入第 2 步", await clickButtonText(cdp, "下一步 · 圈题干"));
      checkTrue(
        step,
        "圈选界面出现",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-essay-role="material"]\') !== null', 5_000),
      );
      for (const [role, chunks] of [
        ["material", [0]],
        ["topic", [1]],
        ["limit", [2, 3, 4]],
        ["task", [5]],
      ] as const) {
        checkTrue(step, `选角色 ${role}`, await clickSelector(cdp, `[data-shenlun-essay-role="${role}"]`));
        for (const index of chunks) {
          checkTrue(
            step,
            `圈 chunk ${index}`,
            await clickSelector(cdp, `[data-shenlun-essay-chunk="${index}"]`),
          );
        }
      }
      checkTrue(step, "检查圈选", await clickButtonText(cdp, "检查圈选"));
      checkTrue(
        step,
        "圈选判对",
        await waitForCondition(cdp, 'document.body.innerText.includes("判对了")', 5_000),
      );
      checkTrue(step, "进入第 3 步", await clickButtonText(cdp, "下一步 · 定骨架"));
      checkTrue(
        step,
        "第 3 步选单主题多维度骨架",
        await clickSelector(cdp, '[data-shenlun-essay-step3="0"]'),
      );
      checkTrue(step, "看拆题总结", await clickButtonText(cdp, "看拆题总结"));
      checkTrue(
        step,
        "总结出现参考标题",
        await waitForCondition(
          cdp,
          `document.body.innerText.includes("以“电力自由”筑牢产业竞争新优势")`,
          5_000,
        ),
      );
      body = await normalizedBody(cdp);
      for (const text of [
        "低价稳定的要素供给",
        "低价、稳定的电力供应为实体经济降本增效。",
        "充沛、高质量的电力供应护航产业结构升级和新质生产力。",
        "持续巩固和深化涵盖稳、优、绿、智的“电力自由”",
      ]) {
        checkTrue(step, `训练总结含「${text}」`, body.includes(text));
      }
      checkTrue(
        step,
        "统计 1/5",
        await waitForCondition(cdp, 'document.body.innerText.replace(/\\s+/gu, "").includes("已完成1/5")', 5_000),
      );
      const trainStore = await readStorage<{
        entries?: Record<string, { step1?: { passed?: boolean }; step2?: { passed?: boolean }; step3?: { passed?: boolean } }>;
      }>(cdp, TRAIN_KEY);
      const zjEntry = trainStore?.entries?.["zhejiang-a-2026/q3"];
      check(step, "三步已记录", [zjEntry?.step1?.passed, zjEntry?.step2?.passed, zjEntry?.step3?.passed], [true, true, true]);
      const progressBefore = await readStorage<{ attempts?: Record<string, unknown[]> }>(cdp, PROGRESS_KEY);
      check(step, "训练不生成正式 attempt", progressBefore?.attempts?.["zhejiang-a-2026/q3"] ?? null, null);

      await reload(cdp);
      checkTrue(
        step,
        "刷新后统计仍 1/5",
        await waitForCondition(cdp, 'document.body.innerText.replace(/\\s+/gu, "").includes("已完成1/5")', 10_000),
      );
      body = await normalizedBody(cdp);
      checkTrue(step, "刷新后仍选中 2026 Q3", body.includes("2026年·浙江AQ3"));
    }

    // 7. 非法 / 跨省 question 回退
    {
      const step = makeStep("/shenlun/essay/train", "非法 / 跨省 question 回退默认题");
      steps.push(step);
      checkTrue(
        step,
        "浙江带江苏 question",
        await navigate(
          cdp,
          args.base,
          "/shenlun/essay/train?province=zhejiang-a&question=jiangsu-a-2025/q4",
        ),
      );
      checkTrue(
        step,
        "浙江回退 2026 Q3",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-question="zhejiang-a-2026/q3"]')?.getAttribute("aria-pressed") === "true"`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "江苏带浙江 question",
        await navigate(
          cdp,
          args.base,
          "/shenlun/essay/train?question=zhejiang-a-2026/q3",
        ),
      );
      checkTrue(
        step,
        "江苏回退 2026 Q4",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-question="jiangsu-a-2026/q4"]')?.getAttribute("aria-pressed") === "true"`,
          10_000,
        ),
      );
      const body = await normalizedBody(cdp);
      checkTrue(step, "江苏分母 6", body.includes("已完成0/6"));
      check(step, "江苏不出现浙江题", body.includes("zhejiang-a-2026/q3"), false);
    }

    // 8. 浙江模板：填槽 / 套提纲 / 刷新恢复
    {
      const step = makeStep(
        "/shenlun/template?province=zhejiang-a&question=zhejiang-a-2026/q3",
        "模板深链 / 填槽 / 套提纲 / 隔离",
      );
      steps.push(step);
      checkTrue(
        step,
        "打开浙江模板",
        await navigate(
          cdp,
          args.base,
          "/shenlun/template?province=zhejiang-a&question=zhejiang-a-2026/q3",
        ),
      );
      checkTrue(
        step,
        "模板页就绪",
        await waitForCondition(cdp, 'document.querySelector("[data-shenlun-template-page]") !== null', 10_000),
      );
      checkTrue(
        step,
        "深链选中 2026 Q3",
        await waitForCondition(
          cdp,
          `document.querySelector("[data-shenlun-template-question]")?.value === "zhejiang-a-2026/q3"`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "模板槽位就绪",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-template-field="title"]\') !== null',
          10_000,
        ),
      );
      const title = "以电力自由筑牢产业优势";
      const thesis = "电力自由通过稳定供给与技术输出，把要素优势转化为产业竞争优势。";
      const points = [
        "以低价稳定电力为实体经济降本增效。",
        "以高质量电力护航产业升级与新质生产力。",
        "以成熟电力技术体系赢得全球竞争主动。",
      ];
      checkTrue(step, "填标题", await setFieldValue(cdp, '[data-shenlun-template-field="title"]', title));
      checkTrue(step, "填总论点", await setFieldValue(cdp, '[data-shenlun-template-field="thesis"]', thesis));
      for (let index = 0; index < points.length; index += 1) {
        checkTrue(
          step,
          `填分论点 ${index + 1}`,
          await setFieldValue(
            cdp,
            `[data-shenlun-template-field="point-${index + 1}"]`,
            points[index]!,
          ),
        );
      }
      checkTrue(step, "点套到提纲", await clickSelector(cdp, "[data-shenlun-template-apply]"));
      checkTrue(
        step,
        "套提纲成功",
        await waitForCondition(cdp, 'document.body.innerText.includes("已套到本题提纲")', 5_000),
      );
      const outlineStore = await readStorage<{
        outlines?: Record<string, { title?: string; thesis?: string; points?: string[] }>;
      }>(cdp, OUTLINE_KEY);
      check(step, "浙江提纲标题", outlineStore?.outlines?.["zhejiang-a-2026/q3"]?.title, title);
      check(step, "江苏 2025 Q4 无提纲", outlineStore?.outlines?.["jiangsu-a-2025/q4"] ?? null, null);
      check(step, "浙江 2025 Q3 无提纲", outlineStore?.outlines?.["zhejiang-a-2025/q3"] ?? null, null);
      const templateStore = await readStorage<{
        drafts?: Record<string, { values?: Record<string, string> }>;
      }>(cdp, TEMPLATE_KEY);
      const draftKey = Object.keys(templateStore?.drafts ?? {}).find((key) =>
        key.includes("zhejiang-a-2026/q3"),
      );
      check(step, "模板 draft 已保存", Boolean(draftKey), true);
      checkTrue(
        step,
        "模板 draft 含标题",
        templateStore?.drafts?.[draftKey ?? ""]?.values?.title === title,
      );
      checkTrue(
        step,
        "链接保留 province + question",
        await evaluate<boolean>(
          cdp,
          `[...document.querySelectorAll("a")].some((a) => {
            const href = a.getAttribute("href") ?? "";
            return href.includes("province=zhejiang-a") && href.includes("question=zhejiang-a-2026%2Fq3");
          })`,
        ),
      );
      await reload(cdp);
      checkTrue(
        step,
        "刷新后模板恢复",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-template-field="title"]')?.value === ${JSON.stringify(title)}`,
          10_000,
        ),
      );

      checkTrue(
        step,
        "浙江模板带江苏 question",
        await navigate(
          cdp,
          args.base,
          "/shenlun/template?province=zhejiang-a&question=jiangsu-a-2025/q4",
        ),
      );
      checkTrue(
        step,
        "浙江模板回退 Q3",
        await waitForCondition(
          cdp,
          `document.querySelector("[data-shenlun-template-question]")?.value === "zhejiang-a-2026/q3"`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "江苏模板带浙江 question",
        await navigate(
          cdp,
          args.base,
          "/shenlun/template?question=zhejiang-a-2026/q3",
        ),
      );
      checkTrue(
        step,
        "江苏模板回退 Q4",
        await waitForCondition(
          cdp,
          `document.querySelector("[data-shenlun-template-question]")?.value === "jiangsu-a-2026/q4"`,
          10_000,
        ),
      );
      const jiangsuTitle = await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-template-field="title"]')?.value ?? ""`,
      );
      check(step, "江苏未串入浙江模板", jiangsuTitle, "");
    }

    // 9. 训练页进入浙江正式作答
    {
      const step = makeStep(
        "/shenlun/q/zhejiang-a-2026/q3",
        "训练入口进入正式作答且不生成 attempt",
      );
      steps.push(step);
      checkTrue(
        step,
        "回浙江训练",
        await navigate(
          cdp,
          args.base,
          "/shenlun/essay/train?province=zhejiang-a&question=zhejiang-a-2026/q3",
        ),
      );
      checkTrue(
        step,
        "切到上手写",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-essay-train-tab="write"]\') !== null', 10_000) &&
          (await clickSelector(cdp, '[data-shenlun-essay-train-tab="write"]')),
      );
      checkTrue(
        step,
        "正式作答入口就绪",
        await waitForCondition(cdp, 'document.querySelector("[data-shenlun-essay-train-formal]") !== null', 5_000),
      );
      checkTrue(step, "点正式作答", await clickSelector(cdp, "[data-shenlun-essay-train-formal]"));
      checkTrue(
        step,
        "进入浙江 Q3 作答页",
        await waitForCondition(
          cdp,
          'location.pathname === "/shenlun/q/zhejiang-a-2026/q3"',
          10_000,
        ),
      );
      const body = await normalizedBody(cdp);
      checkTrue(step, "显示浙江 A", body.includes("浙江A"));
      checkTrue(step, "显示第三题", body.includes("第三题"));
      checkTrue(step, "50 分", body.includes("50分"));
      checkTrue(step, "1000-1200 字", body.includes("1000-1200字"));
      const progress = await readStorage<{ attempts?: Record<string, unknown[]> }>(cdp, PROGRESS_KEY);
      check(step, "仍无正式 attempt", progress?.attempts?.["zhejiang-a-2026/q3"] ?? null, null);
    }

    // 10. 两省训练 / 模板隔离
    {
      const step = makeStep("/shenlun/essay/train", "江苏 6 / 浙江 5 统计隔离");
      steps.push(step);
      checkTrue(step, "打开江苏训练", await navigate(cdp, args.base, "/shenlun/essay/train"));
      checkTrue(
        step,
        "江苏分母 6 且未完成",
        await waitForCondition(cdp, 'document.body.innerText.replace(/\\s+/gu, "").includes("已完成0/6")', 10_000),
      );
      check(
        step,
        "江苏不出现浙江训练题",
        await evaluate<number>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-train-question^="zhejiang-a-"]').length`,
        ),
        0,
      );
      const trainStore = await readStorage<{ entries?: Record<string, unknown> }>(cdp, TRAIN_KEY);
      check(step, "浙江 2026 Q3 记录仍在", Boolean(trainStore?.entries?.["zhejiang-a-2026/q3"]), true);
      check(step, "江苏 2025 Q4 无记录", trainStore?.entries?.["jiangsu-a-2025/q4"] ?? null, null);
      check(step, "浙江 2025 Q3 无记录", trainStore?.entries?.["zhejiang-a-2025/q3"] ?? null, null);
      const outlineStore = await readStorage<{ outlines?: Record<string, unknown> }>(cdp, OUTLINE_KEY);
      check(step, "浙江提纲保留", Boolean(outlineStore?.outlines?.["zhejiang-a-2026/q3"]), true);
      check(step, "江苏 2025 Q4 提纲未生成", outlineStore?.outlines?.["jiangsu-a-2025/q4"] ?? null, null);

      checkTrue(step, "打开江苏作文页", await navigate(cdp, args.base, "/shenlun/essay"));
      checkTrue(
        step,
        "江苏作文卡就绪",
        await waitForCondition(cdp, 'document.querySelector("[data-shenlun-essay-page]") !== null', 10_000),
      );
      const jiangsuEssay = await evaluate<{
        count: number;
        keys: string[];
        cross: number;
      }>(
        cdp,
        `(() => ({
          count: document.querySelectorAll("[data-shenlun-essay-card]").length,
          keys: [...document.querySelectorAll("[data-shenlun-essay-card]")].map((el) => el.getAttribute("data-shenlun-essay-question-key") ?? ""),
          cross: document.querySelectorAll("[data-shenlun-essay-cross]").length,
        }))()`,
      );
      check(step, "江苏作文 6 道", jiangsuEssay.count, 6);
      check(step, "江苏全部江苏题", jiangsuEssay.keys.every((key) => key.startsWith("jiangsu-a-")), true);
      check(step, "江苏 3 道跨省例题", jiangsuEssay.cross, 3);
    }

    // 11. 作文页移动端冒烟
    {
      const step = makeStep("global", "390 作文三页无横向溢出");
      steps.push(step);
      await setViewport(cdp, 390, 844, 2);
      for (const [path, marker] of [
        ["/shenlun/essay?province=zhejiang-a", "[data-shenlun-essay-page]"],
        ["/shenlun/essay/train?province=zhejiang-a&question=zhejiang-a-2026/q3", "[data-shenlun-essay-train-page]"],
        ["/shenlun/template?province=zhejiang-a&question=zhejiang-a-2026/q3", "[data-shenlun-template-page]"],
      ] as const) {
        checkTrue(step, `${path} 打开`, await navigate(cdp, args.base, path));
        checkTrue(
          step,
          `${path} 标记就绪`,
          await waitForCondition(cdp, `document.querySelector('${marker}') !== null`, 10_000),
        );
        const width = await evaluate<{ scroll: number; inner: number }>(
          cdp,
          `({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth })`,
        );
        checkTrue(step, `${path} 无横向溢出`, width.scroll <= width.inner);
      }
      await setViewport(cdp, 1440, 900, 1);
    }

    // 5. 浙江单题内容
    {
      const step = makeStep(ZJ_Q1, "浙江 Q1 材料 / 题干 / 20 分 / 350 字");
      steps.push(step);
      checkTrue(step, "打开浙江 Q1", await navigate(cdp, args.base, ZJ_Q1));
      checkTrue(
        step,
        "作答卡就绪",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-ready="true"]\') !== null', 10_000),
      );
      checkTrue(
        step,
        "材料栏就绪",
        await waitForCondition(cdp, 'document.querySelector(\'aside[aria-label="给定资料"]\') !== null', 5_000),
      );
      const view = await evaluate<{ body: string; paragraph: string }>(
        cdp,
        `(() => ({
          body: document.body.innerText.replace(/\\s+/gu, ""),
          paragraph: document.querySelector('[data-shenlun-annotation-paragraph="m3-p1"]')?.textContent ?? "",
        }))()`,
      );
      checkTrue(step, "题干可见", view.body.includes("不再缺电电力结构面貌一新"));
      checkTrue(step, "标题可见", view.body.includes("浙江电力蝶变简报"));
      checkTrue(step, "20 分", view.body.includes("20分"));
      checkTrue(step, "不超过 350 字", view.body.includes("不超过350字"));
      checkTrue(step, "材料 m3-p1 可见", view.paragraph.includes("停三开四"));
      checkTrue(step, "题序 1/3", view.body.includes("1/3"));
    }

    // 6. 提交 + 自评
    {
      const step = makeStep(ZJ_Q1, "提交 + 自评 1 点");
      steps.push(step);
      checkTrue(step, "输入答案", await typeAnswer(cdp, ANSWER_TEXT));
      checkTrue(
        step,
        "草稿已保存",
        await waitForCondition(
          cdp,
          `(() => {
            try {
              const p = JSON.parse(localStorage.getItem(${JSON.stringify(PROGRESS_KEY)}) || "null");
              return p?.drafts?.["zhejiang-a-2026/q1"]?.text === ${JSON.stringify(ANSWER_TEXT)};
            } catch { return false; }
          })()`,
          5_000,
        ),
      );
      checkTrue(step, "点击提交", await clickSelector(cdp, "[data-shenlun-submit]"));
      checkTrue(
        step,
        "进入复盘",
        await waitForCondition(cdp, 'document.querySelector("[data-shenlun-review-progress]") !== null', 10_000),
      );
      const body = await normalizedBody(cdp);
      checkTrue(step, "复盘 0/5", body.includes("已评0/5项"));
      checkTrue(step, "参考答案可见", body.includes("参考答案"));
      checkTrue(step, "参考答案正文", body.includes("拉闸限电范围最大"));
      checkTrue(step, "采分点可见", body.includes("格式：使用给定标题"));
      const clicked = await evaluate<boolean>(
        cdp,
        `(() => {
          const point = document.querySelector('[data-shenlun-point="q1-p1"]');
          if (!point) return false;
          const button = [...point.querySelectorAll("button")].find((item) => item.textContent?.trim() === "已覆盖");
          if (!(button instanceof HTMLElement)) return false;
          button.click();
          return true;
        })()`,
      );
      checkTrue(step, "勾选 q1-p1", clicked);
      checkTrue(
        step,
        "复盘 1/5",
        await waitForCondition(
          cdp,
          `document.querySelector("[data-shenlun-review-progress]")?.textContent?.includes("已评 1/5 项") === true`,
          5_000,
        ),
      );
      const progress = await readStorage<{ attempts?: Record<string, unknown[]> }>(cdp, PROGRESS_KEY);
      check(step, "浙江 attempt 数", progress?.attempts?.["zhejiang-a-2026/q1"]?.length, 1);
      check(step, "江苏 attempt 数", progress?.attempts?.["jiangsu-a-2026/q1"]?.length ?? 0, 0);
    }

    // 7. 覆盖隔离
    {
      const step = makeStep("/shenlun", "浙江覆盖 1/15；江苏 0/28");
      steps.push(step);
      checkTrue(step, "浙江 Hub", await navigate(cdp, args.base, "/shenlun?province=zhejiang-a"));
      checkTrue(
        step,
        "浙江 KPI 1/15",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-kpi="answered"]')?.textContent?.replace(/\\s+/gu, "") === "1/15题"`,
          10_000,
        ),
      );
      checkTrue(step, "浙江题库覆盖 1/15", await navigate(cdp, args.base, "/shenlun/bank?province=zhejiang-a"));
      checkTrue(
        step,
        "浙江 bank 覆盖",
        await waitForCondition(cdp, `document.body.innerText.replace(/\\s+/gu, "").includes("覆盖题目1/15题")`, 10_000),
      );
      checkTrue(step, "江苏题库", await navigate(cdp, args.base, "/shenlun/bank"));
      checkTrue(
        step,
        "江苏 bank 覆盖 0/28",
        await waitForCondition(cdp, `document.body.innerText.replace(/\\s+/gu, "").includes("覆盖题目0/28题")`, 10_000),
      );
      check(step, "江苏题量", (await normalizedBody(cdp)).includes("43题"), false);
    }

    // 8. 目标卷隔离
    {
      const step = makeStep("/shenlun/papers", "浙江目标卷不改写江苏 key");
      steps.push(step);
      checkTrue(step, "打开江苏 2024", await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2024"));
      checkTrue(
        step,
        "江苏目标卷按钮就绪",
        await waitForCondition(
          cdp,
          `(() => { const b = document.querySelector("[data-shenlun-set-target]"); return b instanceof HTMLButtonElement && !b.disabled; })()`,
          10_000,
        ),
      );
      checkTrue(step, "点击设目标", await clickSelector(cdp, "[data-shenlun-set-target]"));
      checkTrue(
        step,
        "江苏 target 写入",
        await waitForCondition(
          cdp,
          `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(TARGET_JS_KEY)}) || "null")?.paperId === "jiangsu-a-2024"; } catch { return false; } })()`,
          5_000,
        ),
      );
      const jiangsuTarget = await readStorage<{ paperId?: string }>(cdp, TARGET_JS_KEY);
      check(step, "江苏 key", jiangsuTarget?.paperId, "jiangsu-a-2024");

      checkTrue(step, "打开浙江 2025", await navigate(cdp, args.base, "/shenlun/papers/zhejiang-a-2025"));
      checkTrue(
        step,
        "浙江目标卷按钮就绪",
        await waitForCondition(
          cdp,
          `(() => { const b = document.querySelector("[data-shenlun-set-target]"); return b instanceof HTMLButtonElement && !b.disabled; })()`,
          10_000,
        ),
      );
      checkTrue(step, "点击设目标", await clickSelector(cdp, "[data-shenlun-set-target]"));
      checkTrue(
        step,
        "浙江 target 写入",
        await waitForCondition(
          cdp,
          `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(TARGET_ZJ_KEY)}) || "null")?.paperId === "zhejiang-a-2025"; } catch { return false; } })()`,
          5_000,
        ),
      );
      const zhejiangTarget = await readStorage<{ paperId?: string }>(cdp, TARGET_ZJ_KEY);
      const jiangsuAfter = await readStorage<{ paperId?: string }>(cdp, TARGET_JS_KEY);
      check(step, "浙江 key", zhejiangTarget?.paperId, "zhejiang-a-2025");
      check(step, "江苏 key 未被改写", jiangsuAfter?.paperId, "jiangsu-a-2024");
      check(step, "江苏 key 只有一条", Object.keys(jiangsuAfter ?? {}).sort(), ["paperId", "schemaVersion"]);
    }

    // 9. Hub 当前整卷按省
    {
      const step = makeStep("/shenlun", "当前整卷按省读取 target");
      steps.push(step);
      checkTrue(step, "浙江 Hub", await navigate(cdp, args.base, "/shenlun?province=zhejiang-a"));
      checkTrue(
        step,
        "浙江当前卷 2025",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-paper-id="zhejiang-a-2025"]\') !== null', 10_000),
      );
      checkTrue(step, "江苏 Hub", await navigate(cdp, args.base, "/shenlun"));
      checkTrue(
        step,
        "江苏当前卷 2024",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-paper-id="jiangsu-a-2024"]\') !== null', 10_000),
      );
    }

    // 10. 错题本按省隔离
    {
      const step = makeStep("/shenlun", "错题本只读本卷");
      steps.push(step);
      await writeStorage(cdp, ERRORS_KEY, {
        schemaVersion: 1,
        entries: {
          "jiangsu-a-2025/q1/A1": {
            errorCode: "A1",
            cause: null,
            note: "",
            occurrences: 1,
            firstAt: 1,
            lastAt: 1,
          },
          "zhejiang-a-2026/q1/A1": {
            errorCode: "A1",
            cause: null,
            note: "",
            occurrences: 1,
            firstAt: 2,
            lastAt: 2,
          },
        },
      });
      checkTrue(
        step,
        "浙江复盘错题本",
        await navigate(
          cdp,
          args.base,
          "/shenlun/review?tab=errors&province=zhejiang-a",
        ),
      );
      checkTrue(
        step,
        "浙江错题本就绪",
        await waitForCondition(cdp, 'document.querySelectorAll("[data-hub-error-entry]").length === 1', 10_000),
      );
      const zjErrors = await evaluate<{ keys: string[]; text: string }>(
        cdp,
        `(() => ({
          keys: [...document.querySelectorAll("[data-hub-error-entry]")].map((el) => el.getAttribute("data-hub-error-entry") ?? ""),
          text: document.body.innerText.replace(/\\s+/gu, ""),
        }))()`,
      );
      check(step, "浙江错题条数", zjErrors.keys.length, 1);
      check(step, "浙江错题 key", zjErrors.keys[0], "zhejiang-a-2026/q1/A1");
      checkTrue(step, "标题 2026 卷", zjErrors.text.includes("2026卷错因记录"));
      checkTrue(step, "说明本卷 3 题", zjErrors.text.includes("浙江A卷3题") && zjErrors.text.includes("不冒充全省题库"));
      checkTrue(step, "浙江只读提示", zjErrors.text.includes("本卷错因录入入口待补"));
      check(step, "浙江无 slm-16 入口", await evaluate<number>(cdp, `document.querySelectorAll('[data-hub-error-book] a[href*="slm-16"]').length`), 0);

      checkTrue(
        step,
        "江苏复盘错题本",
        await navigate(cdp, args.base, "/shenlun/review?tab=errors"),
      );
      checkTrue(
        step,
        "江苏错题本就绪",
        await waitForCondition(cdp, 'document.querySelectorAll("[data-hub-error-entry]").length === 1', 10_000),
      );
      const jsErrors = await evaluate<{ keys: string[]; text: string }>(
        cdp,
        `(() => ({
          keys: [...document.querySelectorAll("[data-hub-error-entry]")].map((el) => el.getAttribute("data-hub-error-entry") ?? ""),
          text: document.body.innerText.replace(/\\s+/gu, ""),
        }))()`,
      );
      check(step, "江苏错题条数", jsErrors.keys.length, 1);
      check(step, "江苏错题 key", jsErrors.keys[0], "jiangsu-a-2025/q1/A1");
      checkTrue(step, "江苏旧标题", jsErrors.text.includes("2025卷A–H错因记录"));
      checkTrue(step, "江苏本卷 4 题", jsErrors.text.includes("江苏A卷4题") && jsErrors.text.includes("不冒充全省题库"));
    }

    // 11. 批注冒烟（浙江题）
    {
      const step = makeStep(ZJ_Q1, "浙江批注隔离且不生成 attempt");
      steps.push(step);
      checkTrue(step, "打开浙江 Q1", await navigate(cdp, args.base, ZJ_Q1));
      checkTrue(
        step,
        "材料就绪",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-annotation-paragraph="m3-p1"]\') !== null', 10_000),
      );
      checkTrue(step, "选中原文", await selectQuote(cdp, '[data-shenlun-annotation-paragraph="m3-p1"]', ANNOTATION_QUOTE));
      checkTrue(
        step,
        "创建浮层",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-annotation-popover="create"]\') !== null', 5_000),
      );
      checkTrue(step, "点青绿高亮", await clickSelector(cdp, '[data-shenlun-annotation-color="accent"]'));
      checkTrue(step, "高亮出现", await waitForMark(cdp, ANNOTATION_QUOTE));
      const store = await readStorage<{ questions?: Record<string, unknown[]> }>(cdp, ANNOTATION_KEY);
      check(step, "浙江批注条数", store?.questions?.["zhejiang-a-2026/q1"]?.length, 1);
      check(step, "江苏批注未受影响", store?.questions?.["jiangsu-a-2026/q1"]?.length ?? 0, 0);
      const progress = await readStorage<{ attempts?: Record<string, unknown[]> }>(cdp, PROGRESS_KEY);
      check(step, "批注不新增 attempt", progress?.attempts?.["zhejiang-a-2026/q1"]?.length, 1);

      checkTrue(step, "切到 Q2", await navigate(cdp, args.base, ZJ_Q2));
      checkTrue(
        step,
        "Q2 作答卡就绪",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-ready="true"]\') !== null', 10_000),
      );
      check(step, "Q2 不显示批注", await evaluate<number>(cdp, `document.querySelectorAll("[data-shenlun-annotation]").length`), 0);
      checkTrue(step, "回 Q1", await navigate(cdp, args.base, ZJ_Q1));
      checkTrue(
        step,
        "回 Q1 批注恢复",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-ready="true"]\') !== null', 10_000),
      );
      checkTrue(step, "批注仍在", await waitForMark(cdp, ANNOTATION_QUOTE));
      const after = await readStorage<{ questions?: Record<string, unknown[]> }>(cdp, ANNOTATION_KEY);
      check(step, "批注条数仍为 1", after?.questions?.["zhejiang-a-2026/q1"]?.length, 1);
    }

    // 12. 刷新恢复
    {
      const step = makeStep("/shenlun?province=zhejiang-a", "刷新恢复省份 / 作答 / 目标卷");
      steps.push(step);
      checkTrue(step, "打开浙江 Hub", await navigate(cdp, args.base, "/shenlun?province=zhejiang-a"));
      await reload(cdp);
      checkTrue(
        step,
        "浙江省份恢复",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-province-current="zhejiang-a"]') !== null && location.search.includes("province=zhejiang-a")`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "浙江 KPI 1/15",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-kpi="answered"]')?.textContent?.replace(/\\s+/gu, "") === "1/15题"`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "浙江当前卷 2025",
        await waitForCondition(cdp, 'document.querySelector(\'[data-shenlun-paper-id="zhejiang-a-2025"]\') !== null', 10_000),
      );
      const progress = await readStorage<{ attempts?: Record<string, unknown[]> }>(cdp, PROGRESS_KEY);
      const jiangsuTarget = await readStorage<{ paperId?: string }>(cdp, TARGET_JS_KEY);
      const zhejiangTarget = await readStorage<{ paperId?: string }>(cdp, TARGET_ZJ_KEY);
      check(step, "作答恢复", progress?.attempts?.["zhejiang-a-2026/q1"]?.length, 1);
      check(step, "江苏 target 恢复", jiangsuTarget?.paperId, "jiangsu-a-2024");
      check(step, "浙江 target 恢复", zhejiangTarget?.paperId, "zhejiang-a-2025");
    }

    // 13. 切省链接裁剪 + 真实空态
    {
      const step = makeStep("/shenlun/bank", "江苏 2022 / 提出对策 切浙江被裁剪");
      steps.push(step);
      checkTrue(step, "江苏 year=2022", await navigate(cdp, args.base, "/shenlun/bank?year=2022"));
      checkTrue(
        step,
        "江苏 2022 有题",
        await waitForCondition(cdp, `new Set([...document.querySelectorAll('a[href^="/shenlun/q/jiangsu-a-"]')].map((a) => (a.getAttribute("href") || "").split("?")[0])).size === 4`, 10_000),
      );
      checkTrue(step, "点击浙江", await clickSelector(cdp, '[data-province-option="zhejiang-a"]'));
      checkTrue(
        step,
        "浙江 URL 去掉 year",
        await waitForCondition(cdp, `location.search === "?province=zhejiang-a"`, 10_000),
      );
      check(
        step,
        "浙江 15 题",
        await evaluate<number>(cdp, `new Set([...document.querySelectorAll('a[href^="/shenlun/q/"]')].map((a) => (a.getAttribute("href") || "").split("?")[0])).size`),
        15,
      );

      checkTrue(step, "江苏 提出对策", await navigate(cdp, args.base, "/shenlun/bank?type=%E6%8F%90%E5%87%BA%E5%AF%B9%E7%AD%96"));
      checkTrue(
        step,
        "江苏空列表",
        await waitForCondition(cdp, `document.body.innerText.includes("这个筛选下没有题")`, 10_000),
      );
      checkTrue(step, "点击浙江", await clickSelector(cdp, '[data-province-option="zhejiang-a"]'));
      checkTrue(
        step,
        "浙江 URL 去掉 type",
        await waitForCondition(cdp, `location.search === "?province=zhejiang-a"`, 10_000),
      );

      checkTrue(step, "浙江 year=2022 直接访问", await navigate(cdp, args.base, "/shenlun/bank?province=zhejiang-a&year=2022"));
      checkTrue(
        step,
        "真实空态",
        await waitForCondition(cdp, `document.body.innerText.includes("这个筛选下没有题")`, 10_000),
      );
      check(step, "空态无 43 分母", (await normalizedBody(cdp)).includes("43题"), false);
    }

    // 15. 共享方法页省份门禁（M62.3）
    {
      const step = makeStep(
        "/shenlun/method/slm-16?province=zhejiang-a",
        "浙江只读待补，不写江苏数据",
      );
      steps.push(step);
      checkTrue(
        step,
        "打开浙江错题页",
        await navigate(
          cdp,
          args.base,
          "/shenlun/method/slm-16?province=zhejiang-a",
        ),
      );
      checkTrue(
        step,
        "待补卡出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-method-pending="error-book"]\') !== null',
          10_000,
        ),
      );
      check(
        step,
        "浙江不渲染勾选表单",
        await evaluate<number>(
          cdp,
          'document.querySelectorAll("[data-shenlun-error-checklist]").length',
        ),
        0,
      );
      checkTrue(
        step,
        "错题文案",
        (
          await evaluate<string>(cdp, "document.body.innerText")
        ).includes("浙江 A 错因记录待补"),
      );

      checkTrue(
        step,
        "打开浙江计划页",
        await navigate(
          cdp,
          args.base,
          "/shenlun/method/slm-17?province=zhejiang-a",
        ),
      );
      checkTrue(
        step,
        "计划待补出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-method-pending="plan"]\') !== null',
          10_000,
        ),
      );
      check(
        step,
        "浙江不渲染计划勾选",
        await evaluate<number>(
          cdp,
          'document.querySelectorAll("[data-shenlun-plan-checklist]").length',
        ),
        0,
      );

      checkTrue(
        step,
        "打开江苏错题页",
        await navigate(cdp, args.base, "/shenlun/method/slm-16"),
      );
      checkTrue(
        step,
        "江苏仍渲染勾选表单",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-error-checklist]") !== null',
          10_000,
        ),
      );
    }

    // 14. 运行时边界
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
      profile: path.basename(userDataDir),
      steps,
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
