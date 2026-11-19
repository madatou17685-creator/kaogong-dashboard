#!/usr/bin/env node
/**
 * M22.2 申论题库 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-bank -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m22/e2e.json
 *
 * 覆盖：
 *  - /overview 侧栏「申论」→ /shenlun，hub 显示题库计数与下一步；
 *    28 题全量列表在 /shenlun/bank 子页校验
 *  - 单题：材料同屏（inline，不出现「打开材料页」/c1-p* 链接）
 *  - 写作期不显示证据高亮；提交后由 e2e-shenlun-experience 覆盖恢复
 *  - 输入 → 500ms+ 自动保存 → 提交 → 逐点自评 → 参考对照 → 返回整卷
 *  - 回到 hub 后 KPI 同步（题型覆盖 1/28、整卷会话 0/5、待自评 4 条）
 *  - 移动端材料抽屉 role=dialog / aria-modal / Esc 关闭 / 焦点回归
 *  - 0 外部请求 / 0 非 GET / 0 页面异常 / 0 console error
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
const KEY = "kg:shenlun:v1";
const PAPER_ID = "jiangsu-a-2025";
const QUESTION_PATH = `/shenlun/q/${PAPER_ID}/q1`;
const ANSWER_TEXT =
  "南京以沉浸式展陈吸引年轻游客，西安以街头对诗激活文化基因，山西借游戏热度推出古建线路，自贡以恐龙 IP 延伸产业链，苏州以文创与科技跨界融合拓宽产业空间。";

function parseArgs(argv: readonly string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m22/e2e.json";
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
      console.log("用法：npm run e2e:shenlun-bank -- [--base=<url>] [--out=<json>]");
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

/**
 * 内容就绪等待（M38.3 loading 骨架之后）：
 * 轮询稳定选择器，超时打印 url / selector / 已等待时长后返回 false。
 */
async function waitForSelector(
  cdp: Cdp,
  selector: string,
  label: string,
  timeoutMs = 10_000,
): Promise<boolean> {
  return waitForExpression(
    cdp,
    `!!document.querySelector(${JSON.stringify(selector)})`,
    `${label} selector=${selector}`,
    timeoutMs,
  );
}

/** 等元素出现且可见（offsetParent 非空），用于移动端抽屉触发按钮。 */
async function waitForVisibleSelector(
  cdp: Cdp,
  selector: string,
  label: string,
  timeoutMs = 10_000,
): Promise<boolean> {
  return waitForExpression(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      return el instanceof HTMLElement && el.offsetParent !== null;
    })()`,
    `${label} selector=${selector} visible`,
    timeoutMs,
  );
}

async function waitForExpression(
  cdp: Cdp,
  expression: string,
  label: string,
  timeoutMs: number,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evaluate<boolean>(cdp, expression)) return true;
    await sleep(100);
  }
  const url = await evaluate<string>(cdp, "location.href");
  console.error(
    `[wait] timeout ${label}: url=${url} waited=${Date.now() - start}ms`,
  );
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
  return waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(expectedPath)} && document.readyState === "complete"`,
    15_000,
  );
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

async function readProgress(
  cdp: Cdp,
): Promise<Record<string, unknown> | null> {
  return evaluate<Record<string, unknown> | null>(
    cdp,
    `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null"); } catch { return null; } })()`,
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

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-bank-${process.pid}`,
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

    // 1. /overview → 侧栏「申论」→ /shenlun
    {
      const step = makeStep("/overview", "侧栏进入申论");
      steps.push(step);
      checkTrue(step, "overview 打开", await navigate(cdp, args.base, "/overview"));
      const nav = await evaluate<{ count: number; text: string }>(
        cdp,
        `(() => {
          const links = [...document.querySelectorAll('a[href="/shenlun"]')];
          return { count: links.length, text: links[0]?.textContent?.trim() ?? "" };
        })()`,
      );
      check(step, "侧栏申论入口数量", nav.count, 1);
      check(step, "侧栏申论文案", nav.text, "申论");
      checkTrue(step, "点击申论入口", await clickSelector(cdp, 'a[href="/shenlun"]'));
      checkTrue(
        step,
        "进入 /shenlun",
        await waitForCondition(cdp, 'location.pathname === "/shenlun"', 10_000),
      );
      await waitForCondition(cdp, "document.querySelector('[data-shenlun-next]') !== null", 10_000);
      const hub = await evaluate<{
        h1: string;
        body: string;
        hasBankEntry: boolean;
        next: string;
      }>(
        cdp,
        `(() => ({
          h1: document.querySelector("h1")?.textContent?.trim() ?? "",
          body: document.body.innerText,
          hasBankEntry: document.querySelector('a[href="/shenlun/bank"]') !== null,
          next: document.querySelector("[data-shenlun-next]")?.textContent?.trim() ?? "",
        }))()`,
      );
      check(step, "hub 标题", hub.h1, "申论");
      checkTrue(step, "hub 含题库计数", hub.body.includes("题库") && hub.body.includes("整卷"));
      checkTrue(step, "hub 有题库入口", hub.hasBankEntry);
      checkTrue(step, "题库 28 题", hub.body.includes("28") && hub.body.includes("题库"));
      checkTrue(step, "整卷 10 套", hub.body.includes("10") && hub.body.includes("整卷"));
      checkTrue(step, "下一步卡存在", hub.next.length > 0);
    }

    // 2. 题库子页：28 题全量只在子页
    {
      const step = makeStep("/shenlun/bank", "题库 28 题列表");
      steps.push(step);
      checkTrue(
        step,
        "打开题库",
        await navigate(cdp, args.base, "/shenlun/bank"),
      );
      checkTrue(
        step,
        "题目列表就绪",
        await waitForCondition(
          cdp,
          `document.querySelectorAll('a[href^="/shenlun/q/"]').length >= 28`,
          10_000,
        ),
      );
      const bank = await evaluate<{ unique: number; body: string }>(
        cdp,
        `(() => ({
          unique: new Set(
            [...document.querySelectorAll('a[href^="/shenlun/q/"]')].map((a) => (a.getAttribute("href") || "").split("?")[0]),
          ).size,
          body: document.body.innerText,
        }))()`,
      );
      check(step, "题目链接去重数", bank.unique, 28);
      checkTrue(
        step,
        "题型覆盖文案",
        bank.body.includes("题型覆盖") && !bank.body.includes("不并入整卷"),
      );
    }

    // 2b. 状态筛选 / 排序 / 下一题
    {
      const step = makeStep("/shenlun/bank", "状态筛选与下一题");
      steps.push(step);
      checkTrue(
        step,
        "状态筛选就绪",
        await waitForCondition(
          cdp,
          'document.querySelectorAll("[data-shenlun-state-chip]").length === 6',
          10_000,
        ),
      );
      checkTrue(
        step,
        "下一题 CTA 存在",
        await evaluate<boolean>(
          cdp,
          'document.querySelector("[data-shenlun-bank-next]") !== null',
        ),
      );
      checkTrue(
        step,
        "切到待自评",
        await clickSelector(cdp, '[data-shenlun-state-chip="pending"]'),
      );
      checkTrue(
        step,
        "state 写入 URL",
        await waitForCondition(
          cdp,
          'location.search.includes("state=pending")',
          10_000,
        ),
      );
      checkTrue(
        step,
        "切到待改进排序",
        await clickSelector(cdp, '[data-shenlun-sort-chip="weak"]'),
      );
      checkTrue(
        step,
        "sort 写入 URL",
        await waitForCondition(
          cdp,
          'location.search.includes("sort=weak")',
          10_000,
        ),
      );
      checkTrue(
        step,
        "回到全部状态",
        await clickSelector(cdp, '[data-shenlun-state-chip="all"]'),
      );
    }

    // 2c. 连续训练队列（跨卷）
    {
      const step = makeStep("/shenlun/bank", "连续训练队列");
      steps.push(step);
      checkTrue(
        step,
        "队列入口就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-queue-start]") !== null',
          10_000,
        ),
      );
      const firstHref = await evaluate<string | null>(
        cdp,
        'document.querySelector("[data-shenlun-queue-start]")?.getAttribute("href") ?? null',
      );
      checkTrue(
        step,
        "开始连续训练",
        await clickSelector(cdp, '[data-shenlun-queue-start]'),
      );
      checkTrue(
        step,
        "进入队列首题",
        await waitForCondition(
          cdp,
          'location.search.includes("from=queue") && document.querySelector("[data-shenlun-queue-bar]") !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "队列下一题",
        await clickSelector(cdp, '[data-shenlun-queue-next]'),
      );
      checkTrue(
        step,
        "队列题号变化",
        await waitForCondition(
          cdp,
          `location.search.includes("from=queue") && (location.pathname + location.search) !== ${JSON.stringify(firstHref ?? "")}`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "下一题队列条就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-queue-bar]") !== null && document.querySelector("[data-shenlun-queue-end]") !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "结束队列",
        await clickSelector(cdp, '[data-shenlun-queue-end]'),
      );
      checkTrue(
        step,
        "队列已清空",
        await waitForCondition(
          cdp,
          'localStorage.getItem("kg:shenlun-queue:v1") === null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "回题库",
        await navigate(cdp, args.base, "/shenlun/bank"),
      );
    }

    // 2. 单题：材料同屏 + 写作期不显示证据高亮 + 无材料页链接
    {
      const step = makeStep(QUESTION_PATH, "写作期不显示证据高亮");
      steps.push(step);
      checkTrue(
        step,
        "打开单题",
        await navigate(cdp, args.base, QUESTION_PATH),
      );
      await waitForCondition(
        cdp,
        "document.querySelector('[data-shenlun-material-panel]') !== null",
        10_000,
      );
      const view = await evaluate<{
        panel: number;
        paragraphs: number;
        evidence: number;
        textarea: number;
        openMaterial: number;
        legacyMaterialLinks: number;
        prompt: boolean;
        desktopAside: boolean;
      }>(
        cdp,
        `(() => {
          const aside = document.querySelector('aside[aria-label="给定资料"]');
          return {
            panel: document.querySelectorAll("[data-shenlun-material-panel]").length,
            paragraphs: document.querySelectorAll("[data-shenlun-paragraph]").length,
            evidence: document.querySelectorAll('[data-shenlun-evidence="true"]').length,
            textarea: document.querySelectorAll('textarea[aria-label$="题作答"]').length,
            openMaterial: [...document.querySelectorAll("a")].filter((a) => a.textContent?.includes("打开材料页")).length,
            legacyMaterialLinks: document.querySelectorAll('a[href*="/tutorials/shenlun/c1-"]').length,
            prompt: document.body.innerText.includes("文化创意与地方旅游深度融合"),
            desktopAside: aside !== null && getComputedStyle(aside).display !== "none",
          };
        })()`,
      );
      check(step, "材料栏数量", view.panel, 1);
      checkTrue(step, "材料段落已渲染", view.paragraphs > 0);
      check(step, "写作期证据段落数", view.evidence, 0);
      check(step, "作答框数量", view.textarea, 1);
      check(step, "打开材料页链接", view.openMaterial, 0);
      check(step, "旧 /c1-p* 材料链接", view.legacyMaterialLinks, 0);
      checkTrue(step, "题干可见", view.prompt);
      checkTrue(step, "桌面材料栏可见", view.desktopAside);
    }

    // 3. 自动保存
    {
      const step = makeStep(QUESTION_PATH, "自动保存");
      steps.push(step);
      checkTrue(
        step,
        "作答卡就绪",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-ready="true"]\') !== null',
          10_000,
        ),
      );
      checkTrue(step, "输入答案", await typeAnswer(cdp, ANSWER_TEXT));
      checkTrue(
        step,
        "等待 500ms 防抖保存",
        await waitForCondition(
          cdp,
          `(() => {
            try {
              const p = JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null");
              return p?.drafts?.["${PAPER_ID}/q1"]?.text === ${JSON.stringify(ANSWER_TEXT)};
            } catch { return false; }
          })()`,
          5_000,
        ),
      );
      const progress = await readProgress(cdp);
      const drafts = (progress?.drafts ?? {}) as Record<string, { text?: string }>;
      check(step, "草稿文本", drafts[`${PAPER_ID}/q1`]?.text, ANSWER_TEXT);
      checkTrue(step, "保存三态出现已保存", (await evaluate<string>(cdp, "document.body.innerText")).includes("已保存"));
    }

    // 4. 提交 + 逐点自评
    {
      const step = makeStep(QUESTION_PATH, "提交与自评");
      steps.push(step);
      const submitState = await evaluate<{
        exists: boolean;
        disabled: boolean;
        text: string;
      }>(
        cdp,
        `(() => {
          const button = document.querySelector("[data-shenlun-submit]");
          return {
            exists: button !== null,
            disabled: button instanceof HTMLButtonElement ? button.disabled : true,
            text: button?.textContent?.trim() ?? "",
          };
        })()`,
      );
      checkTrue(step, "提交按钮存在", submitState.exists);
      check(step, "提交按钮文案", submitState.text, "提交答案");
      check(step, "提交按钮可用", submitState.disabled, false);
      checkTrue(step, "点击提交", await clickSelector(cdp, "[data-shenlun-submit]"));
      if (
        !(await waitForCondition(
          cdp,
          "document.querySelector('[data-shenlun-review-progress]') !== null",
          10_000,
        ))
      ) {
        const diagnostic = await evaluate<string>(
          cdp,
          `(() => {
            const button = document.querySelector("[data-shenlun-submit]");
            return JSON.stringify({
              disabled: button instanceof HTMLButtonElement ? button.disabled : null,
              detail: button?.parentElement?.textContent?.trim().slice(0, 160) ?? "",
              draft: (() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null")?.drafts; } catch (e) { return String(e); } })(),
              attempts: (() => { try { return Object.keys(JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null")?.attempts ?? {}); } catch (e) { return String(e); } })(),
            });
          })()`,
        );
        console.log(`提交诊断：${diagnostic}`);
      }
      checkTrue(
        step,
        "提交后进入复盘",
        await waitForCondition(
          cdp,
          "document.querySelector('[data-shenlun-review-progress]') !== null",
          10_000,
        ),
      );
      const before = await evaluate<{ progress: string; references: boolean }>(
        cdp,
        `(() => ({
          progress: document.querySelector("[data-shenlun-review-progress]")?.textContent?.trim() ?? "",
          references: document.body.innerText.includes("参考答案"),
        }))()`,
      );
      checkTrue(step, "复盘进度从 0 开始", before.progress.includes("已评 0/5 项"));
      checkTrue(step, "参考答案展开", before.references);
      const clicked = await evaluate<boolean>(
        cdp,
        `(() => {
          const point = document.querySelector('[data-shenlun-point="q1-p1"]');
          if (!point) return false;
          const button = [...point.querySelectorAll("button")].find(
            (item) => item.textContent?.trim() === "已覆盖",
          );
          if (!(button instanceof HTMLElement)) return false;
          button.click();
          return true;
        })()`,
      );
      checkTrue(step, "勾选第一个要点", clicked);
      checkTrue(
        step,
        "要点状态更新",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-point="q1-p1"]')?.getAttribute("data-shenlun-point-status") === "covered"`,
          5_000,
        ),
      );
      const after = await evaluate<string>(
        cdp,
        `document.querySelector("[data-shenlun-review-progress]")?.textContent?.trim() ?? ""`,
      );
      checkTrue(step, "复盘进度 1/5", after.includes("已评 1/5 项"));
      checkTrue(
        step,
        "参考要点口径文案",
        (
          await evaluate<string>(cdp, "document.body.innerText")
        ).includes("参考要点（据参考答案拆条，非官方评分标准）"),
      );
      checkTrue(
        step,
        "逐点复盘落盘",
        await waitForCondition(
          cdp,
          `(() => {
            try {
              const p = JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null");
              const attempt = p?.attempts?.["${PAPER_ID}/q1"]?.[0];
              return attempt?.reviews?.["q1-p1"]?.status === "covered";
            } catch { return false; }
          })()`,
          5_000,
        ),
      );

      const progress = await readProgress(cdp);
      const attempts = (progress?.attempts ?? {}) as Record<
        string,
        Array<{ questionHash?: string; reviews?: Record<string, unknown> }>
      >;
      const list = attempts[`${PAPER_ID}/q1`] ?? [];
      check(step, "attempt 数量", list.length, 1);
      checkTrue(
        step,
        "attempt 哈希为 2025 基线",
        (list[0]?.questionHash ?? "").startsWith("727c4ba9bf21"),
      );
      checkTrue(
        step,
        "attempt 已记录 covered",
        list[0]?.reviews?.["q1-p1"] !== undefined,
      );
    }

    // 5. 返回整卷 → hub KPI 同步
    {
      const step = makeStep("/shenlun", "返回与统计同步");
      steps.push(step);
      checkTrue(
        step,
        "点返回整卷",
        await clickSelector(cdp, `a[href="/shenlun/papers/${PAPER_ID}"]`),
      );
      checkTrue(
        step,
        "进入整卷概览",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/papers/${PAPER_ID}"`,
          10_000,
        ),
      );
      const paperBody = await evaluate<string>(cdp, "document.body.innerText");
      checkTrue(step, "整卷标题", paperBody.includes("2025 年江苏省考申论 A 卷"));
      checkTrue(step, "整卷题序 4 题", paperBody.includes("收录 4 题"));

      checkTrue(
        step,
        "回 hub",
        await clickSelector(cdp, 'a[href="/shenlun"]'),
      );
      checkTrue(
        step,
        "进入 hub",
        await waitForCondition(cdp, 'location.pathname === "/shenlun"', 10_000),
      );
      await waitForCondition(cdp, "document.querySelector('[data-shenlun-kpi=\"answered\"]') !== null", 10_000);
      const kpi = await evaluate<{
        answered: string;
        papers: string;
        weak: string;
        method: string;
      }>(
        cdp,
        `(() => ({
          answered: document.querySelector('[data-shenlun-kpi="answered"]')?.innerText?.replace(/\\s+/g, " ").trim() ?? "",
          papers: document.querySelector('[data-shenlun-kpi="papers"]')?.innerText?.replace(/\\s+/g, " ").trim() ?? "",
          weak: document.querySelector('[data-shenlun-kpi="weak"]')?.innerText?.replace(/\\s+/g, " ").trim() ?? "",
          method: document.querySelector('[data-shenlun-kpi="method"]')?.innerText?.replace(/\\s+/g, " ").trim() ?? "",
        }))()`,
      );
      checkTrue(step, "题型覆盖 1/28", kpi.answered.includes("1") && kpi.answered.includes("/ 28 题"));
      checkTrue(step, "整卷会话 0/5", kpi.papers.includes("0") && kpi.papers.includes("/ 5 套"));
      checkTrue(step, "待改进 0 条", kpi.weak.includes("0"));
      checkTrue(step, "方法阅读 0/17", kpi.method.includes("0") && kpi.method.includes("/ 17 节"));

      checkTrue(
        step,
        "打开题库",
        await navigate(cdp, args.base, "/shenlun/bank"),
      );
      checkTrue(
        step,
        "q1 行就绪",
        await waitForCondition(
          cdp,
          `document.querySelector('a[href^="/shenlun/q/${PAPER_ID}/q1"]') !== null`,
          10_000,
        ),
      );
      const bankQ1 = await evaluate<string>(
        cdp,
        `[...document.querySelectorAll('a[href^="/shenlun/q/${PAPER_ID}/q1"]')].map((a) => a.textContent ?? "").join(" ")`,
      );
      checkTrue(step, "题目行待自评 4 点", bankQ1.includes("待自评 4 点"));
      checkTrue(step, "题目行要点 1/5", bankQ1.includes("要点 1/5"));
    }

    // 6. 移动端材料抽屉
    {
      const step = makeStep(QUESTION_PATH, "移动端材料抽屉");
      steps.push(step);
      await setViewport(cdp, 390, 844, 2);
      checkTrue(step, "打开单题", await navigate(cdp, args.base, QUESTION_PATH));
      await waitForVisibleSelector(
        cdp,
        "[data-shenlun-material-trigger]",
        "移动端材料触发按钮",
      );
      const triggerVisible = await evaluate<boolean>(
        cdp,
        `(() => {
          const el = document.querySelector("[data-shenlun-material-trigger]");
          return el instanceof HTMLElement && el.offsetParent !== null;
        })()`,
      );
      checkTrue(step, "移动端触发按钮可见", triggerVisible);
      checkTrue(
        step,
        "点击看材料",
        await clickSelector(cdp, "[data-shenlun-material-trigger]"),
      );
      checkTrue(
        step,
        "抽屉打开",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-material-dialog][role="dialog"][aria-modal="true"]\') !== null',
          5_000,
        ),
      );
      const dialogInfo = await evaluate<{ labelledby: string; paragraphs: number }>(
        cdp,
        `(() => {
          const dialog = document.querySelector("[data-shenlun-material-dialog]");
          return {
            labelledby: dialog?.getAttribute("aria-labelledby") ?? "",
            paragraphs: dialog?.querySelectorAll("[data-shenlun-paragraph]").length ?? 0,
          };
        })()`,
      );
      check(step, "aria-labelledby", dialogInfo.labelledby, "shenlun-material-title");
      checkTrue(step, "抽屉内材料段落", dialogInfo.paragraphs > 0);

      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
      checkTrue(
        step,
        "Esc 关闭抽屉",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-material-dialog]") === null',
          5_000,
        ),
      );
      const focusReturned = await evaluate<boolean>(
        cdp,
        `document.activeElement?.hasAttribute("data-shenlun-material-trigger") === true`,
      );
      checkTrue(step, "焦点回到触发按钮", focusReturned);
    }

    // 7. 2026 题来源标注
    {
      const step = makeStep("/shenlun/q/jiangsu-a-2026/q1", "2026 来源标注");
      steps.push(step);
      checkTrue(
        step,
        "打开 2026 q1",
        await navigate(cdp, args.base, "/shenlun/q/jiangsu-a-2026/q1"),
      );
      const origin = await evaluate<{ badge: string; prompt: boolean }>(
        cdp,
        `(() => {
          const badge = document.querySelector('[data-shenlun-origin="public-analysis"]');
          return {
            badge: badge?.textContent?.trim() ?? "",
            prompt: document.body.innerText.includes("讲好中国品牌故事"),
          };
        })()`,
      );
      check(step, "来源标注", origin.badge, "网络公开解析 · 非粉笔官方");
      checkTrue(step, "2026 题干可见", origin.prompt);
    }

    // 8. 题型四卡 → 专项列表
    {
      const step = makeStep("/shenlun", "题型四卡→专项");
      steps.push(step);
      checkTrue(step, "打开 hub", await navigate(cdp, args.base, "/shenlun"));
      checkTrue(
        step,
        "点击公文写作卡",
        await clickSelector(cdp, '[data-shenlun-type="公文写作"]'),
      );
      checkTrue(
        step,
        "进入 bank 并带 type",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/bank" && location.search.includes("type=")`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "筛选结果稳定为 9 题",
        await waitForCondition(
          cdp,
          `new Set([...document.querySelectorAll('a[href^="/shenlun/q/"]')].filter((a) => a.getClientRects().length > 0).map((a) => (a.getAttribute("href") || "").split("?")[0])).size === 9`,
          10_000,
        ),
      );
      const count = await evaluate<number>(
        cdp,
        `new Set([...document.querySelectorAll('a[href^="/shenlun/q/"]')].filter((a) => a.getClientRects().length > 0).map((a) => (a.getAttribute("href") || "").split("?")[0])).size`,
      );
      check(step, "公文题数", count, 9);
    }

    // 9. 整卷 → 2024 第三题 → 作答 → 返回
    {
      const step = makeStep("/shenlun/papers", "整卷作答闭环");
      steps.push(step);
      checkTrue(
        step,
        "打开整卷列表",
        await navigate(cdp, args.base, "/shenlun/papers"),
      );
      const paperCount = await evaluate<number>(
        cdp,
        `new Set([...document.querySelectorAll('a[href^="/shenlun/papers/"]')].map((a) => a.getAttribute("href"))).size`,
      );
      check(step, "整卷数", paperCount, 10);
      await waitForSelector(
        cdp,
        'a[href="/shenlun/papers/jiangsu-a-2024"]',
        "整卷列表 2024 卷",
      );
      checkTrue(
        step,
        "打开 2024 卷",
        await clickSelector(cdp, 'a[href="/shenlun/papers/jiangsu-a-2024"]'),
      );
      checkTrue(
        step,
        "进入 2024 卷概览",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/papers/jiangsu-a-2024"`,
          10_000,
        ),
      );
      await waitForSelector(
        cdp,
        'a[href^="/shenlun/q/jiangsu-a-2024/q3"]',
        "2024 卷题目列表",
      );
      checkTrue(
        step,
        "点击第三题",
        await clickSelector(cdp, 'a[href^="/shenlun/q/jiangsu-a-2024/q3"]'),
      );
      checkTrue(
        step,
        "进入 2024 q3",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/q/jiangsu-a-2024/q3"`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "作答卡就绪",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-ready="true"]\') !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "输入 2024 q3 答案",
        await typeAnswer(cdp, "2024 第三题 E2E 作答：按公文要素作答。"),
      );
      checkTrue(
        step,
        "提交 2024 q3",
        await clickSelector(cdp, "[data-shenlun-submit]"),
      );
      checkTrue(
        step,
        "提交后进入复盘",
        await waitForCondition(
          cdp,
          "document.querySelector('[data-shenlun-review-progress]') !== null",
          10_000,
        ),
      );
      checkTrue(
        step,
        "返回整卷",
        await clickSelector(cdp, 'a[href="/shenlun/papers/jiangsu-a-2024"]'),
      );
      checkTrue(
        step,
        "回到 2024 卷概览",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/papers/jiangsu-a-2024"`,
          10_000,
        ),
      );
    }

    // 10. 方法论目录 → slm-01 → 进度 key
    {
      const step = makeStep("/shenlun/method", "方法论目录与阅读");
      steps.push(step);
      checkTrue(
        step,
        "打开方法论目录",
        await navigate(cdp, args.base, "/shenlun/method"),
      );
      checkTrue(
        step,
        "17 节目录",
        await waitForCondition(
          cdp,
          `document.querySelectorAll('[data-hub-method-grid] a[href^="/shenlun/method/"]').length === 17`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "打开 slm-01",
        await clickSelector(cdp, 'a[href="/shenlun/method/slm-01"]'),
      );
      checkTrue(
        step,
        "进入阅读页",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/method/slm-01" && document.querySelector('[data-reader-toolbar]') !== null`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "返回方法论目录",
        await evaluate<boolean>(
          cdp,
          `[...document.querySelectorAll("a")].some((a) =>
            (a.textContent || "").trim() === "方法论目录" &&
            (a.getAttribute("href") || "").startsWith("/shenlun/method")
          )`,
        ),
      );
      await evaluate(cdp, "window.scrollTo(0, document.documentElement.scrollHeight)");
      await sleep(2_200);
      checkTrue(
        step,
        "阅读进度写回 kg:tutorial:v1:shenlun-fangfa",
        await evaluate<boolean>(
          cdp,
          `(() => { try { const p = JSON.parse(localStorage.getItem("kg:tutorial:v1:shenlun-fangfa") || "null"); return p?.pages?.["slm-01"]?.readAt !== undefined; } catch { return false; } })()`,
        ),
      );
    }

    // 11. 旧路由兼容
    {
      const step = makeStep("legacy", "旧路由兼容");
      steps.push(step);
      checkTrue(
        step,
        "/tutorials/shenlun-hub 重定向",
        await navigate(
          cdp,
          args.base,
          "/tutorials/shenlun-hub",
          "/shenlun",
        ),
      );
      checkTrue(
        step,
        "落到 /shenlun 且新 hub 就绪",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun" && document.querySelector('[data-shenlun-next]') !== null`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "/tutorials/shenlun/c2-p1 可加载",
        await navigate(cdp, args.base, "/tutorials/shenlun/c2-p1"),
      );
      checkTrue(
        step,
        "作答卡关键 DOM",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-submit]') !== null`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "/tutorials/shenlun-fangfa/slm-01 可加载",
        await navigate(cdp, args.base, "/tutorials/shenlun-fangfa/slm-01"),
      );
      checkTrue(
        step,
        "阅读器关键 DOM",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-reader-toolbar]') !== null`,
          10_000,
        ),
      );
    }

    // 12. 运行时边界
    {
      const step = makeStep("global", "运行时边界");
      steps.push(step);
      check(step, "外部请求", externalRequests, []);
      check(step, "非 GET 请求", nonGetRequests, []);
      check(step, "页面异常", exceptions, []);
      check(step, "console error", consoleErrors, []);
    }

    const pass = steps.every((step) => step.pass);
    const summary = {
      base: args.base,
      ranAt: new Date().toISOString(),
      pass,
      steps,
      externalRequests,
      nonGetRequests,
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
