#!/usr/bin/env node
/**
 * M23 申论方法论 · 真题带做 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-guided -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m23/session-1-e2e.json
 *
 * 覆盖：
 *  - slm-06 完整走通：单选（错→改对）→ 单选 → 排序 → 草稿 → 草稿 → 单选
 *  - slm-07 完整走通：句意草稿 → 事例多选 → 怎么办单选 → 结构排序 → 收束草稿 → 3W 单选
 *  - slm-09 完整走通：文种单选 → 事实要素多选 → 亮点多选 → 导语草稿 → 结构排序 → 结尾单选
 *  - slm-13 完整走通：主题落点多选 → 标题草稿 → 总论点草稿 → 开头成分排序 → 文无定式单选
 *  - slm-14 完整走通：分论点草稿 → 例证多选 → 例后解释草稿 → 段末回扣单选 → 五步辨析单选
 *  - 两级提示、证据揭示、参考中间产物、完整参考答案只在最后一步
 *  - 下一步 / 上一步修改 / 刷新恢复 / 重新开始（二次确认）
 *  - 跳转 /shenlun/q/jiangsu-a-2025/q1、/shenlun/q/jiangsu-a-2023/q2、/shenlun/q/jiangsu-a-2025/q3、/shenlun/q/jiangsu-a-2025/q4
 *  - slm-03 / slm-04 带做入口与页内锚点；目录累计 0→1/7→2/7→3/7→4/7
 *  - 带做不写 kg:shenlun:v1、不自测 answers、不自动标记已读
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
const GUIDED_KEY = "kg:shenlun-method-guide:v1";
const SHENLUN_KEY = "kg:shenlun:v1";
const TUTORIAL_KEY = "kg:tutorial:v1:shenlun-fangfa";

const SHENLUN_SEED = JSON.stringify({
  schemaVersion: 1,
  drafts: {},
  attempts: {},
});
const TUTORIAL_SEED = JSON.stringify({
  schemaVersion: 2,
  lastPageId: "slm-01",
  lastVisitedAt: 1000,
  pages: { "slm-01": { readAt: 1000, percent: 100 } },
  answers: {
    "slm-06-q1": { choice: "A", correct: false, at: 1000 },
  },
  attempts: {
    "slm-06-q1": [{ choice: "A", correct: false, at: 1000, attempt: 1 }],
  },
  drafts: {},
  bookmarks: [],
  favorites: [],
  notes: { "slm-06-guided": { text: "M23 哨兵笔记", updatedAt: 1000 } },
  annotations: {},
});

function parseArgs(argv: readonly string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m23/session-1-e2e.json";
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
        "用法：npm run e2e:shenlun-guided -- [--base=<url>] [--out=<json>]",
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
  return waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(expectedPath)} && document.readyState === "complete"`,
    15_000,
  );
}

async function reload(cdp: Cdp): Promise<boolean> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 25_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  return waitForCondition(cdp, `document.readyState === "complete"`, 15_000);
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
      el.click();
      return true;
    })()`,
  );
}

async function clickByAriaLabel(cdp: Cdp, label: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = Array.from(document.querySelectorAll("[aria-label]")).find(
        (node) => node.getAttribute("aria-label") === ${JSON.stringify(label)},
      );
      if (!el) return false;
      el.click();
      return true;
    })()`,
  );
}

async function pickAndSubmit(
  cdp: Cdp,
  keys: readonly string[],
): Promise<void> {
  for (const key of keys) {
    await clickSelector(cdp, `[data-guided-option="${key}"] input`);
    await sleep(80);
  }
  await clickSelector(cdp, "[data-guided-submit]");
  await sleep(250);
}

async function typeDraft(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector("textarea[data-guided-draft]");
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

async function readStorage(cdp: Cdp, key: string): Promise<string | null> {
  return evaluate<string | null>(
    cdp,
    `(() => { try { return localStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`,
  );
}

function guidedReadyExpression(guideId?: string): string {
  const selector = guideId
    ? `[data-shenlun-guided=${JSON.stringify(guideId)}]`
    : "[data-shenlun-guided]";
  return `document.querySelector(${JSON.stringify(selector)})?.getAttribute("data-guided-ready") === "1"`;
}

function parseJson(value: string | null): Record<string, unknown> | null {
  if (value === null) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function guideState(store: Record<string, unknown> | null, guideId: string) {
  const guides = store?.guides;
  if (typeof guides !== "object" || guides === null) return null;
  const state = (guides as Record<string, unknown>)[guideId];
  return typeof state === "object" && state !== null
    ? (state as Record<string, unknown>)
    : null;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-guided-${process.pid}`,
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

    // 先在同源页面写入哨兵，再进入带做，验证隔离。
    const seedStep = makeStep("/overview", "写入哨兵存储");
    const seeded = await navigate(cdp, args.base, "/overview");
    checkTrue(seedStep, "同源页面可打开", seeded);
    await evaluate(cdp, `localStorage.setItem(${JSON.stringify(SHENLUN_KEY)}, ${JSON.stringify(SHENLUN_SEED)})`);
    await evaluate(cdp, `localStorage.setItem(${JSON.stringify(TUTORIAL_KEY)}, ${JSON.stringify(TUTORIAL_SEED)})`);
    await evaluate(cdp, `localStorage.removeItem(${JSON.stringify(GUIDED_KEY)})`);
    check(seedStep, "正式作答哨兵", await readStorage(cdp, SHENLUN_KEY), SHENLUN_SEED);
    check(seedStep, "教程进度哨兵", await readStorage(cdp, TUTORIAL_KEY), TUTORIAL_SEED);
    steps.push(seedStep);

    // 1. slm-06 带做入口与真实题干
    const entryStep = makeStep("/shenlun/method/slm-06", "带做入口与题库题干");
    const opened = await navigate(cdp, args.base, "/shenlun/method/slm-06");
    checkTrue(entryStep, "页面打开", opened);
    checkTrue(
      entryStep,
      "带做区出现并完成本机恢复",
      await waitForCondition(cdp, guidedReadyExpression(), 15_000),
    );
    check(
      entryStep,
      "当前步骤",
      await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "1",
    );
    checkTrue(
      entryStep,
      "页内导航有「真题带做」锚点",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('a[href="#tutorial-block-slm-06-guided"]')`,
      ),
    );
    checkTrue(
      entryStep,
      "题干来自题库（给定资料1-4 / 250字）",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-shenlun-guided]')?.textContent ?? ""; return t.includes("给定资料1-4") && t.includes("不超过250字"); })()`,
      ),
    );
    checkTrue(
      entryStep,
      "第一步展示南京材料（来自题库）",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("江宁织造博物馆")`,
      ),
    );
    checkTrue(
      entryStep,
      "常驻「本题材料」入口存在",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-all-materials]')`,
      ),
    );
    steps.push(entryStep);

    // 2. 客观步骤：错 → 解析 → 改对
    const objectiveStep = makeStep("/shenlun/method/slm-06", "客观步骤作答与选项解析");
    await clickSelector(cdp, `[data-guided-option="B"] input`);
    await sleep(120);
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    check(
      objectiveStep,
      "错误提交显示选错",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("选错了")`,
      ),
      true,
    );
    checkTrue(
      objectiveStep,
      "选项级解析已展开",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-option="C"]')?.textContent ?? "").includes("正确项解析")`,
      ),
    );
    await clickSelector(cdp, `[data-guided-option="C"] input`);
    await sleep(120);
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    check(
      objectiveStep,
      "改选后判定正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
      true,
    );
    steps.push(objectiveStep);

    // 3. 两级提示 + 证据
    const hintStep = makeStep("/shenlun/method/slm-06", "两级提示与证据揭示");
    await clickSelector(cdp, '[data-guided-hint="1"]');
    await sleep(150);
    check(
      hintStep,
      "第一级提示",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-hint-text="1"]')`,
      ),
      true,
    );
    await clickSelector(cdp, '[data-guided-hint="2"]');
    await sleep(150);
    check(
      hintStep,
      "第二级提示",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-hint-text="2"]')`,
      ),
      true,
    );
    check(
      hintStep,
      "已看提示 2/2",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("已看 2/2")`,
      ),
      true,
    );
    await clickSelector(cdp, "[data-guided-evidence]");
    await sleep(200);
    checkTrue(
      hintStep,
      "证据列表出现",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-evidence-list]')`,
      ),
    );
    checkTrue(
      hintStep,
      "证据 quote 来自题库",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-evidence-list]')?.textContent ?? "").includes("决定回去重读原著")`,
      ),
    );
    steps.push(hintStep);

    // 4. 下一步 / 排序步骤
    const sortStep = makeStep("/shenlun/method/slm-06", "排序步骤与下一步");
    await clickSelector(cdp, "[data-guided-next]");
    checkTrue(
      sortStep,
      "进入第 2 步",
      await waitForCondition(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "2"`,
        5_000,
      ),
    );
    await clickSelector(cdp, `[data-guided-option="C"] input`);
    await sleep(120);
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(200);
    await clickSelector(cdp, "[data-guided-next]");
    checkTrue(
      sortStep,
      "进入第 3 步（排序）",
      await waitForCondition(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "3"`,
        5_000,
      ),
    );
    checkTrue(
      sortStep,
      "排序步骤展示五地区首次出现段落",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-guided-materials]')?.textContent ?? ""; return ["南京","西安","山西","自贡","苏州"].every((region) => t.includes(region)); })()`,
      ),
    );
    // 初始顺序：苏州 / 南京 / 自贡 / 西安 / 山西；逐步上移成材料顺序。
    for (const [label, times] of [
      ["上移「南京」", 1],
      ["上移「西安」", 2],
      ["上移「山西」", 2],
      ["上移「自贡」", 1],
    ] as const) {
      for (let i = 0; i < times; i += 1) {
        await clickByAriaLabel(cdp, label);
        await sleep(80);
      }
    }
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    check(
      sortStep,
      "排序提交正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("顺序正确")`,
      ),
      true,
    );
    steps.push(sortStep);

    // 5. 草稿 + 参考中间产物 + 刷新恢复
    const draftStep = makeStep("/shenlun/method/slm-06", "开放草稿与刷新恢复");
    await clickSelector(cdp, "[data-guided-next]");
    checkTrue(
      draftStep,
      "进入第 4 步（草稿）",
      await waitForCondition(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "4"`,
        5_000,
      ),
    );
    const draft1 = "南京：打造《大梦·红楼》沉浸展陈，带动年轻人重读经典。";
    checkTrue(draftStep, "输入草稿", await typeDraft(cdp, draft1));
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      draftStep,
      "参考中间产物按需揭示",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("南京：打造")`,
      ),
    );
    await reload(cdp);
    await waitForCondition(cdp, guidedReadyExpression(), 15_000);
    check(
      draftStep,
      "刷新后仍在第 4 步",
      await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "4",
    );
    check(
      draftStep,
      "刷新后草稿恢复",
      await evaluate<string>(
        cdp,
        `document.querySelector('textarea[data-guided-draft]')?.value`,
      ),
      draft1,
    );
    steps.push(draftStep);

    // 6. 上一步修改
    const backStep = makeStep("/shenlun/method/slm-06", "上一步修改并保留后续草稿");
    await clickSelector(cdp, "[data-guided-prev]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "3"`,
      5_000,
    );
    check(
      backStep,
      "上一步回到排序",
      await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "3",
    );
    await clickByAriaLabel(cdp, "上移「苏州」");
    await sleep(100);
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    check(
      backStep,
      "修改后提交判错",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("顺序还不对")`,
      ),
      true,
    );
    await clickByAriaLabel(cdp, "下移「苏州」");
    await sleep(100);
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    check(
      backStep,
      "改回后再次判对",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("顺序正确")`,
      ),
      true,
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "4"`,
      5_000,
    );
    check(
      backStep,
      "返回后草稿仍在",
      await evaluate<string>(
        cdp,
        `document.querySelector('textarea[data-guided-draft]')?.value`,
      ),
      draft1,
    );
    steps.push(backStep);

    // 7. 完成剩余步骤，揭示完整答案与实战链接
    const finishStep = makeStep("/shenlun/method/slm-06", "完成带做并跳独立实战");
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "5"`,
      5_000,
    );
    await typeDraft(cdp, "自贡：以恐龙为核心打造超级 IP，延伸产业链。");
    await sleep(300);
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "6"`,
      5_000,
    );
    await clickSelector(cdp, `[data-guided-option="A"] input`);
    await sleep(120);
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    checkTrue(
      finishStep,
      "出现完整参考答案按钮",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-reference]')`),
    );
    await clickSelector(cdp, "[data-guided-reference]");
    await sleep(200);
    checkTrue(
      finishStep,
      "完整答案来自题库",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-reference-list]')?.textContent ?? "").includes("南京在江宁织造博物馆")`,
      ),
    );
    checkTrue(
      finishStep,
      "完成面板出现",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-complete]')`),
    );
    check(
      finishStep,
      "实战链接准确",
      await evaluate<string>(
        cdp,
        `document.querySelector('[data-guided-practice]')?.getAttribute('href')`,
      ),
      "/shenlun/q/jiangsu-a-2025/q1",
    );

    const guidedStore = parseJson(await readStorage(cdp, GUIDED_KEY));
    const completedState = guideState(guidedStore, "slm-06-q1-summary");
    checkTrue(
      finishStep,
      "本机记录完成时间",
      typeof completedState?.completedAt === "number",
    );
    check(
      finishStep,
      "状态版本与 guide 一致",
      completedState?.guideVersion,
      "2026-11-05.1",
    );
    steps.push(finishStep);

    // 8. 跳转独立实战
    const practiceStep = makeStep("/shenlun/q/jiangsu-a-2025/q1", "从带做跳独立实战");
    await clickSelector(cdp, "[data-guided-practice]");
    checkTrue(
      practiceStep,
      "进入 Q1 作答页",
      await waitForCondition(
        cdp,
        `location.pathname === "/shenlun/q/jiangsu-a-2025/q1"`,
        15_000,
      ),
    );
    checkTrue(
      practiceStep,
      "作答页有题目",
      await waitForCondition(
        cdp,
        `!!document.querySelector("[data-shenlun-ready]")`,
        15_000,
      ),
    );
    steps.push(practiceStep);

    // 9. 目录带做进度与继续入口
    const catalogStep = makeStep("/shenlun/method", "目录带做进度与已读口径");
    await navigate(cdp, args.base, "/shenlun/method");
    checkTrue(
      catalogStep,
      "目录出现带做进度",
      await waitForCondition(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress") === "1/7"`,
        15_000,
      ),
    );
    check(
      catalogStep,
      "目录带做 1/7",
      await evaluate<string | null>(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress")`,
      ),
      "1/7",
    );
    check(
      catalogStep,
      "已完成节徽标",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="completed"]').length`,
      ),
      1,
    );
    check(
      catalogStep,
      "可带做节徽标",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="available"]').length`,
      ),
      6,
    );
    check(
      catalogStep,
      "待接入节徽标",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="planned"]').length`,
      ),
      0,
    );
    check(
      catalogStep,
      "继续带做入口指向下一节",
      await evaluate<string | null>(
        cdp,
        `document.querySelector("[data-method-guided-next] a")?.getAttribute("href")`,
      ),
      "/shenlun/method/slm-03#tutorial-block-slm-03-guided",
    );
    checkTrue(
      catalogStep,
      "已读口径为 85% 并短暂停留",
      await evaluate<boolean>(
        cdp,
        `(document.body.textContent ?? "").includes("阅读至页内约 85% 并短暂停留后记录")`,
      ),
    );
    steps.push(catalogStep);

    // 10. 删除内部草稿后重新开始；确认只清本 guide
    const resetStep = makeStep("/shenlun/method/slm-06", "重新开始只清本 guide");
    await navigate(cdp, args.base, "/shenlun/method/slm-06");
    await waitForCondition(cdp, guidedReadyExpression(), 15_000);
    check(
      resetStep,
      "回到时恢复第 6 步",
      await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "6",
    );
    await clickSelector(cdp, "[data-guided-reset]");
    await sleep(150);
    checkTrue(
      resetStep,
      "出现二次确认",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-reset-confirm]')`),
    );
    await clickSelector(cdp, "[data-guided-reset-confirm-button]");
    await sleep(700);
    check(
      resetStep,
      "重置回到第 1 步",
      await evaluate<string>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "1",
    );
    const resetStore = parseJson(await readStorage(cdp, GUIDED_KEY));
    check(
      resetStep,
      "本 guide 状态已删除",
      guideState(resetStore, "slm-06-q1-summary"),
      null,
    );
    check(
      resetStep,
      "正式作答哨兵未变",
      await readStorage(cdp, SHENLUN_KEY),
      SHENLUN_SEED,
    );
    const tutorialAfter = parseJson(await readStorage(cdp, TUTORIAL_KEY));
    check(
      resetStep,
      "自测答案未变",
      tutorialAfter?.answers,
      JSON.parse(TUTORIAL_SEED).answers,
    );
    check(
      resetStep,
      "自测 attempts 未变",
      tutorialAfter?.attempts,
      JSON.parse(TUTORIAL_SEED).attempts,
    );
    check(
      resetStep,
      "哨兵笔记未变",
      tutorialAfter?.notes,
      JSON.parse(TUTORIAL_SEED).notes,
    );
    check(
      resetStep,
      "带做未自动标记已读",
      (tutorialAfter?.pages as Record<string, unknown> | undefined)?.["slm-06"],
      undefined,
    );
    steps.push(resetStep);

    // 11. slm-03 / slm-04 入口
    const otherStep = makeStep("/shenlun/method/slm-03,slm-04", "三节导航与共享题干");
    for (const [pageId, guideId] of [
      ["slm-03", "slm-03-q1-review"],
      ["slm-04", "slm-04-q1-reading"],
    ] as const) {
      await navigate(cdp, args.base, `/shenlun/method/${pageId}`);
      checkTrue(
        otherStep,
        `${pageId} 带做出现`,
        await waitForCondition(cdp, guidedReadyExpression(guideId), 15_000),
      );
      checkTrue(
        otherStep,
        `${pageId} 页内锚点`,
        await evaluate<boolean>(
          cdp,
          `!!document.querySelector('a[href="#tutorial-block-${pageId}-guided"]')`,
        ),
      );
      checkTrue(
        otherStep,
        `${pageId} 与 slm-06 同题干`,
        await evaluate<boolean>(
          cdp,
          `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("给定资料1-4")`,
        ),
      );
    }
    steps.push(otherStep);

    // 12. slm-07 2023 Q2 综合分析完整路径
    const analysisStep = makeStep(
      "/shenlun/method/slm-07",
      "2023 Q2 综合分析完整带做",
    );
    await navigate(cdp, args.base, "/shenlun/method/slm-07");
    checkTrue(
      analysisStep,
      "带做区出现",
      await waitForCondition(
        cdp,
        guidedReadyExpression("slm-07-q2-analysis"),
        15_000,
      ),
    );
    check(
      analysisStep,
      "当前步骤",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "1",
    );
    checkTrue(
      analysisStep,
      "页内锚点",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('a[href="#tutorial-block-slm-07-guided"]')`,
      ),
    );
    checkTrue(
      analysisStep,
      "题干来自题库（游必有方 / 250字）",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-shenlun-guided]')?.textContent ?? ""; return t.includes("游必有方") && t.includes("250字左右"); })()`,
      ),
    );
    checkTrue(
      analysisStep,
      "第一步展示 m5-p1 材料",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("几千年来一直是儒家文化的经典语录")`,
      ),
    );
    check(
      analysisStep,
      "第一步不提前出现完整答案",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
      false,
    );
    checkTrue(
      analysisStep,
      "输入句意草稿",
      await typeDraft(
        cdp,
        "这句话今天强调孝亲敬老仍是前提，尽孝不必固守不远游，游必有方重在安排。",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      analysisStep,
      "句意参考中间产物",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("孝亲敬老仍是前提")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "2"`,
      5_000,
    );
    await pickAndSubmit(cdp, ["A", "B", "C"]);
    checkTrue(
      analysisStep,
      "事例多选判定正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
    );
    checkTrue(
      analysisStep,
      "错误选项有选项级解析",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-option="D"]')?.textContent ?? "").includes("过度推论")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "3"`,
      5_000,
    );
    await pickAndSubmit(cdp, ["A"]);
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "4"`,
      5_000,
    );
    for (const [label, times] of [
      ["上移「总括：孝亲敬老仍是前提，尽孝方式可以多元」", 2],
      ["上移「分层一：小万辞职回家陪伴爷爷，陪伴优先」", 1],
      ["上移「分层二：黄旭华隐姓埋名，对国家尽忠即对父母尽孝」", 2],
      ["上移「分层三：周先生回乡工作，忠孝可以两全」", 1],
    ] as const) {
      for (let i = 0; i < times; i += 1) {
        await clickByAriaLabel(cdp, label);
        await sleep(80);
      }
    }
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    checkTrue(
      analysisStep,
      "答案骨架排序正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("顺序正确")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "5"`,
      5_000,
    );
    checkTrue(
      analysisStep,
      "输入收束草稿",
      await typeDraft(
        cdp,
        "所以，当代青年尽孝，应把父母晚年、事业与国家需要放在一起权衡，做出适合自己的安排。",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "6"`,
      5_000,
    );
    check(
      analysisStep,
      "最后一步前仍无完整答案",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
      false,
    );
    await pickAndSubmit(cdp, ["B"]);
    checkTrue(
      analysisStep,
      "最后一步出现完整答案按钮",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
    );
    await clickSelector(cdp, "[data-guided-reference]");
    await sleep(200);
    checkTrue(
      analysisStep,
      "完整答案来自题库",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-guided-reference-list]')?.textContent ?? ""; return t.includes("陪伴父母长辈应当是我们的优先考量") && t.includes("黄旭华"); })()`,
      ),
    );
    check(
      analysisStep,
      "实战链接准确",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-guided-practice]')?.getAttribute('href')`,
      ),
      "/shenlun/q/jiangsu-a-2023/q2",
    );
    checkTrue(
      analysisStep,
      "完成面板出现",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-complete]')`),
    );
    const analysisStore = parseJson(await readStorage(cdp, GUIDED_KEY));
    checkTrue(
      analysisStep,
      "本机记录完成时间",
      typeof guideState(analysisStore, "slm-07-q2-analysis")?.completedAt ===
        "number",
    );
    check(
      analysisStep,
      "正式作答哨兵未变",
      await readStorage(cdp, SHENLUN_KEY),
      SHENLUN_SEED,
    );
    const tutorialAfterAnalysis = parseJson(await readStorage(cdp, TUTORIAL_KEY));
    check(
      analysisStep,
      "自测答案未变",
      tutorialAfterAnalysis?.answers,
      JSON.parse(TUTORIAL_SEED).answers,
    );
    steps.push(analysisStep);

    const analysisCatalogStep = makeStep(
      "/shenlun/method",
      "完成 slm-07 后目录 1/7",
    );
    await navigate(cdp, args.base, "/shenlun/method");
    checkTrue(
      analysisCatalogStep,
      "目录读取到 1/7",
      await waitForCondition(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress") === "1/7"`,
        15_000,
      ),
    );
    check(
      analysisCatalogStep,
      "目录累计 1/7",
      await evaluate<string | null>(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress")`,
      ),
      "1/7",
    );
    check(
      analysisCatalogStep,
      "已完成 1 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="completed"]').length`,
      ),
      1,
    );
    check(
      analysisCatalogStep,
      "七节全部已接入",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="planned"]').length`,
      ),
      0,
    );
    steps.push(analysisCatalogStep);

    // 13. slm-09 2025 Q3 简讯完整路径
    const briefingStep = makeStep(
      "/shenlun/method/slm-09",
      "2025 Q3 简讯完整带做",
    );
    await navigate(cdp, args.base, "/shenlun/method/slm-09");
    checkTrue(
      briefingStep,
      "带做区出现",
      await waitForCondition(
        cdp,
        guidedReadyExpression("slm-09-q3-briefing"),
        15_000,
      ),
    );
    check(
      briefingStep,
      "当前步骤",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "1",
    );
    checkTrue(
      briefingStep,
      "页内锚点",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('a[href="#tutorial-block-slm-09-guided"]')`,
      ),
    );
    checkTrue(
      briefingStep,
      "题干来自题库（简讯 / 350字）",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-shenlun-guided]')?.textContent ?? ""; return t.includes("简讯") && t.includes("350字左右"); })()`,
      ),
    );
    check(
      briefingStep,
      "第一步不提前出现完整答案",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
      false,
    );
    await pickAndSubmit(cdp, ["A"]);
    checkTrue(
      briefingStep,
      "文种格式判定正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "2"`,
      5_000,
    );
    checkTrue(
      briefingStep,
      "第二步展示 m6-p1 材料",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("2024年5月28日上午")`,
      ),
    );
    await pickAndSubmit(cdp, ["A", "B", "C", "D"]);
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "3"`,
      5_000,
    );
    await pickAndSubmit(cdp, ["A", "B", "C"]);
    checkTrue(
      briefingStep,
      "三个亮点判定正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "4"`,
      5_000,
    );
    checkTrue(
      briefingStep,
      "输入导语草稿",
      await typeDraft(
        cdp,
        "2024年5月28日上午，扬州市第三届大运河青年文创产业合作大会在扬州广陵公共文化中心举行，青年创客与院校、企业、产业基金嘉宾相聚京杭大运河畔。",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      briefingStep,
      "导语参考中间产物",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("2024 年 5 月 28 日上午")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "5"`,
      5_000,
    );
    for (const [label, times] of [
      ["上移「标题：点明大会举行」", 1],
      ["上移「导语：时间、地点、事件、与会人员」", 2],
      ["上移「主体一：发布版权服务平台」", 3],
      ["上移「主体二：文创展厅授牌」", 2],
    ] as const) {
      for (let i = 0; i < times; i += 1) {
        await clickByAriaLabel(cdp, label);
        await sleep(80);
      }
    }
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    checkTrue(
      briefingStep,
      "简讯骨架排序正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("顺序正确")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "6"`,
      5_000,
    );
    check(
      briefingStep,
      "最后一步前仍无完整答案",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
      false,
    );
    await pickAndSubmit(cdp, ["A"]);
    checkTrue(
      briefingStep,
      "最后一步出现完整答案按钮",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
    );
    await clickSelector(cdp, "[data-guided-reference]");
    await sleep(200);
    checkTrue(
      briefingStep,
      "完整答案来自题库",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-guided-reference-list]')?.textContent ?? ""; return t.includes("扬州市第三届大运河青年文创产业合作大会胜利召开") && t.includes("保护创作者权益"); })()`,
      ),
    );
    check(
      briefingStep,
      "实战链接准确",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-guided-practice]')?.getAttribute('href')`,
      ),
      "/shenlun/q/jiangsu-a-2025/q3",
    );
    checkTrue(
      briefingStep,
      "完成面板出现",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-complete]')`),
    );
    check(
      briefingStep,
      "文种对照表仍在带做之后",
      await evaluate<boolean>(
        cdp,
        `(() => {
          const guided = document.querySelector('[data-shenlun-guided]');
          const map = document.querySelector('[id="tutorial-block-slm-09-example-map"]');
          if (!guided || !map) return false;
          return (guided.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        })()`,
      ),
      true,
    );
    const briefingStore = parseJson(await readStorage(cdp, GUIDED_KEY));
    checkTrue(
      briefingStep,
      "本机记录完成时间",
      typeof guideState(briefingStore, "slm-09-q3-briefing")?.completedAt ===
        "number",
    );
    checkTrue(
      briefingStep,
      "slm-07 进度未被覆盖",
      typeof guideState(briefingStore, "slm-07-q2-analysis")?.completedAt ===
        "number",
    );
    check(
      briefingStep,
      "正式作答哨兵未变",
      await readStorage(cdp, SHENLUN_KEY),
      SHENLUN_SEED,
    );
    steps.push(briefingStep);

    // 14. slm-13 2025 Q4 标题、总论点与开头
    const openingStep = makeStep(
      "/shenlun/method/slm-13",
      "2025 Q4 标题与开头完整带做",
    );
    await navigate(cdp, args.base, "/shenlun/method/slm-13");
    checkTrue(
      openingStep,
      "带做区出现",
      await waitForCondition(
        cdp,
        guidedReadyExpression("slm-13-q4-opening"),
        15_000,
      ),
    );
    check(
      openingStep,
      "当前步骤",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "1",
    );
    checkTrue(
      openingStep,
      "页内锚点",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('a[href="#tutorial-block-slm-13-guided"]')`,
      ),
    );
    checkTrue(
      openingStep,
      "题干来自题库（Q4 / 1000字左右）",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-shenlun-guided]')?.textContent ?? ""; return t.includes("文化创新赋能新质生产力") && t.includes("1000字左右"); })()`,
      ),
    );
    checkTrue(
      openingStep,
      "无材料步骤写明真实原因",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-guided-material-note]')?.textContent ?? ""; return t.includes("故意不给材料"); })()`,
      ),
    );
    await pickAndSubmit(cdp, ["A", "B", "C"]);
    checkTrue(
      openingStep,
      "主题与两个落点判定正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "2"`,
      5_000,
    );
    checkTrue(
      openingStep,
      "输入标题草稿",
      await typeDraft(
        cdp,
        "以文化创新创造，激活新质生产力动能",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      openingStep,
      "标题参考中间产物",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("以文化创新创造，激活新质生产力动能")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "3"`,
      5_000,
    );
    checkTrue(
      openingStep,
      "输入总论点草稿",
      await typeDraft(
        cdp,
        "新征程上，唯有激发文化创新创造活力，方能赋能新质生产力、助力奋进新征程。",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      openingStep,
      "总论点参考中间产物",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("方能赋能新质生产力、助力奋进新征程")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "4"`,
      5_000,
    );
    for (const [label, times] of [
      ["上移「名言：惟创新者进，惟创新者强，惟创新者胜」", 2],
      ["上移「背景 / 指示：要着力激发全民族文化创新创造活力」", 2],
      ["上移「影响：文化创新创造，既是文化繁荣的生命线，也是动能接续转换的源头水」", 1],
    ] as const) {
      for (let i = 0; i < times; i += 1) {
        await clickByAriaLabel(cdp, label);
        await sleep(80);
      }
    }
    await clickSelector(cdp, "[data-guided-submit]");
    await sleep(250);
    checkTrue(
      openingStep,
      "开头成分排序正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("顺序正确")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "5"`,
      5_000,
    );
    check(
      openingStep,
      "最后一步前仍无完整答案",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
      false,
    );
    await pickAndSubmit(cdp, ["B"]);
    checkTrue(
      openingStep,
      "最后一步出现完整答案按钮",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
    );
    await clickSelector(cdp, "[data-guided-reference]");
    await sleep(200);
    checkTrue(
      openingStep,
      "完整答案来自题库",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-guided-reference-list]')?.textContent ?? ""; return t.includes("以文化创新创造，激活新质生产力动能") && t.includes("以文化创新之笔，绘新质生产力蓝图"); })()`,
      ),
    );
    check(
      openingStep,
      "实战链接准确",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-guided-practice]')?.getAttribute('href')`,
      ),
      "/shenlun/q/jiangsu-a-2025/q4",
    );
    checkTrue(
      openingStep,
      "完成面板出现",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-complete]')`),
    );
    check(
      openingStep,
      "Q4 静态对照表仍在带做之后",
      await evaluate<boolean>(
        cdp,
        `(() => {
          const guided = document.querySelector('[data-shenlun-guided]');
          const table = document.querySelector('[id="tutorial-block-slm-13-q4"]');
          if (!guided || !table) return false;
          return (guided.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        })()`,
      ),
      true,
    );
    const openingStore = parseJson(await readStorage(cdp, GUIDED_KEY));
    checkTrue(
      openingStep,
      "本机记录完成时间",
      typeof guideState(openingStore, "slm-13-q4-opening")?.completedAt ===
        "number",
    );
    checkTrue(
      openingStep,
      "slm-09 进度未被覆盖",
      typeof guideState(openingStore, "slm-09-q3-briefing")?.completedAt ===
        "number",
    );
    check(
      openingStep,
      "正式作答哨兵未变",
      await readStorage(cdp, SHENLUN_KEY),
      SHENLUN_SEED,
    );
    const tutorialAfterOpening = parseJson(await readStorage(cdp, TUTORIAL_KEY));
    check(
      openingStep,
      "自测答案未变（Q4 带做不写自测）",
      tutorialAfterOpening?.answers,
      JSON.parse(TUTORIAL_SEED).answers,
    );
    check(
      openingStep,
      "带做未自动标记已读",
      (tutorialAfterOpening?.pages as Record<string, unknown> | undefined)?.[
        "slm-13"
      ],
      undefined,
    );
    steps.push(openingStep);

    const finalCatalogStep = makeStep(
      "/shenlun/method",
      "完成三节后目录 3/7",
    );
    await navigate(cdp, args.base, "/shenlun/method");
    checkTrue(
      finalCatalogStep,
      "目录读取到 3/7",
      await waitForCondition(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress") === "3/7"`,
        15_000,
      ),
    );
    check(
      finalCatalogStep,
      "目录累计 3/7",
      await evaluate<string | null>(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress")`,
      ),
      "3/7",
    );
    check(
      finalCatalogStep,
      "已完成 3 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="completed"]').length`,
      ),
      3,
    );
    check(
      finalCatalogStep,
      "可带做 4 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="available"]').length`,
      ),
      4,
    );
    check(
      finalCatalogStep,
      "待接入 0 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="planned"]').length`,
      ),
      0,
    );
    steps.push(finalCatalogStep);

    // 15. slm-14 2025 Q4 分论点与论证
    const argumentStep = makeStep(
      "/shenlun/method/slm-14",
      "2025 Q4 分论点与论证完整带做",
    );
    await navigate(cdp, args.base, "/shenlun/method/slm-14");
    checkTrue(
      argumentStep,
      "带做区出现",
      await waitForCondition(
        cdp,
        guidedReadyExpression("slm-14-q4-argument"),
        15_000,
      ),
    );
    check(
      argumentStep,
      "当前步骤",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step')`,
      ),
      "1",
    );
    checkTrue(
      argumentStep,
      "页内锚点",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('a[href="#tutorial-block-slm-14-guided"]')`,
      ),
    );
    checkTrue(
      argumentStep,
      "题干来自题库（Q4）",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-shenlun-guided]')?.textContent ?? ""; return t.includes("文化创新赋能新质生产力") && t.includes("1000字左右"); })()`,
      ),
    );
    checkTrue(
      argumentStep,
      "输入分论点草稿",
      await typeDraft(
        cdp,
        "以资源活化固本，让文化创新「有根可依」。",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      argumentStep,
      "分论点参考中间产物",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("以资源活化固本")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "2"`,
      5_000,
    );
    checkTrue(
      argumentStep,
      "第二步展示南京与苏州材料",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-shenlun-guided]')?.textContent ?? ""; return t.includes("江宁织造博物馆") && t.includes("吴王夫差剑"); })()`,
      ),
    );
    await pickAndSubmit(cdp, ["A", "B"]);
    checkTrue(
      argumentStep,
      "例证选择正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "3"`,
      5_000,
    );
    checkTrue(
      argumentStep,
      "输入例后解释草稿",
      await typeDraft(
        cdp,
        "其共性是把沉睡的文化资源转化为可感知、可参与、可消费的体验。",
      ),
    );
    await sleep(700);
    await clickSelector(cdp, "[data-guided-sample]");
    await sleep(200);
    checkTrue(
      argumentStep,
      "例后解释参考中间产物",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-guided-sample-text]')?.textContent ?? "").includes("可感知、可参与、可消费")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "4"`,
      5_000,
    );
    await pickAndSubmit(cdp, ["C"]);
    checkTrue(
      argumentStep,
      "段末回扣判定正确",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector('[data-shenlun-guided]')?.textContent ?? "").includes("本题选对了")`,
      ),
    );
    await clickSelector(cdp, "[data-guided-next]");
    await waitForCondition(
      cdp,
      `document.querySelector('[data-shenlun-guided]')?.getAttribute('data-guided-step') === "5"`,
      5_000,
    );
    check(
      argumentStep,
      "最后一步前仍无完整答案",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
      false,
    );
    await pickAndSubmit(cdp, ["B"]);
    checkTrue(
      argumentStep,
      "最后一步出现完整答案按钮",
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector('[data-guided-reference]')`,
      ),
    );
    await clickSelector(cdp, "[data-guided-reference]");
    await sleep(200);
    checkTrue(
      argumentStep,
      "完整答案来自题库",
      await evaluate<boolean>(
        cdp,
        `(() => { const t = document.querySelector('[data-guided-reference-list]')?.textContent ?? ""; return t.includes("以文化创新创造，激活新质生产力动能") && t.includes("以文化创新之笔，绘新质生产力蓝图"); })()`,
      ),
    );
    check(
      argumentStep,
      "实战链接准确",
      await evaluate<string | null>(
        cdp,
        `document.querySelector('[data-guided-practice]')?.getAttribute('href')`,
      ),
      "/shenlun/q/jiangsu-a-2025/q4",
    );
    checkTrue(
      argumentStep,
      "完成面板出现",
      await evaluate<boolean>(cdp, `!!document.querySelector('[data-guided-complete]')`),
    );
    check(
      argumentStep,
      "Q4 静态对照表仍在带做之后",
      await evaluate<boolean>(
        cdp,
        `(() => {
          const guided = document.querySelector('[data-shenlun-guided]');
          const table = document.querySelector('[id="tutorial-block-slm-14-q4"]');
          if (!guided || !table) return false;
          return (guided.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        })()`,
      ),
      true,
    );
    const argumentStore = parseJson(await readStorage(cdp, GUIDED_KEY));
    checkTrue(
      argumentStep,
      "本机记录完成时间",
      typeof guideState(argumentStore, "slm-14-q4-argument")?.completedAt ===
        "number",
    );
    checkTrue(
      argumentStep,
      "slm-13 进度未被覆盖",
      typeof guideState(argumentStore, "slm-13-q4-opening")?.completedAt ===
        "number",
    );
    check(
      argumentStep,
      "Q4 两节进度彼此独立",
      Object.keys(
        (argumentStore?.guides as Record<string, unknown> | undefined) ?? {},
      )
        .filter(
          (guideId) =>
            guideId === "slm-13-q4-opening" ||
            guideId === "slm-14-q4-argument",
        )
        .sort(),
      ["slm-13-q4-opening", "slm-14-q4-argument"],
    );
    check(
      argumentStep,
      "正式作答哨兵未变",
      await readStorage(cdp, SHENLUN_KEY),
      SHENLUN_SEED,
    );
    steps.push(argumentStep);

    const finalSevenStep = makeStep(
      "/shenlun/method",
      "完成四节后目录 4/7",
    );
    await navigate(cdp, args.base, "/shenlun/method");
    checkTrue(
      finalSevenStep,
      "目录读取到 4/7",
      await waitForCondition(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress") === "4/7"`,
        15_000,
      ),
    );
    check(
      finalSevenStep,
      "目录累计 4/7",
      await evaluate<string | null>(
        cdp,
        `document.querySelector("[data-method-guided-progress]")?.getAttribute("data-method-guided-progress")`,
      ),
      "4/7",
    );
    check(
      finalSevenStep,
      "已完成 4 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="completed"]').length`,
      ),
      4,
    );
    check(
      finalSevenStep,
      "可带做 3 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="available"]').length`,
      ),
      3,
    );
    check(
      finalSevenStep,
      "待接入 0 节",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[data-guided-flag="planned"]').length`,
      ),
      0,
    );
    check(
      finalSevenStep,
      "继续带做指向未完成的 slm-03",
      await evaluate<string | null>(
        cdp,
        `document.querySelector("[data-method-guided-next] a")?.getAttribute("href")`,
      ),
      "/shenlun/method/slm-03#tutorial-block-slm-03-guided",
    );
    steps.push(finalSevenStep);

    // 16. 390 响应式
    const mobileStep = makeStep("/shenlun/method/slm-06", "390 无横向溢出");
    await setViewport(cdp, 390, 844, 2);
    await navigate(cdp, args.base, "/shenlun/method/slm-06");
    await waitForCondition(cdp, guidedReadyExpression(), 15_000);
    await sleep(500);
    const overflow = await evaluate<{ scrollWidth: number; innerWidth: number }>(
      cdp,
      `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })`,
    );
    check(mobileStep, "390 页面宽度", overflow.scrollWidth, overflow.innerWidth);
    checkTrue(
      mobileStep,
      "390 带做仍可操作",
      await evaluate<boolean>(cdp, `!!document.querySelector("[data-guided-submit]")`),
    );
    steps.push(mobileStep);

    const failedSteps = steps.filter((step) => !step.pass);
    const assertions = steps.flatMap((step) => step.assertions);
    const failedAssertions = assertions.filter((assertion) => !assertion.pass);
    const networkStep = makeStep("network", "网络与运行时");
    check(networkStep, "外部请求", externalRequests, []);
    check(networkStep, "非 GET 请求", nonGetRequests, []);
    check(networkStep, "console error", consoleErrors, []);
    check(networkStep, "页面异常", exceptions, []);
    steps.push(networkStep);

    const allAssertions = steps.flatMap((step) => step.assertions);
    const allPass = steps.every((step) => step.pass);
    const summary = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      steps: steps.length,
      passedSteps: steps.filter((step) => step.pass).length,
      assertions: allAssertions.length,
      passedAssertions: allAssertions.filter((assertion) => assertion.pass).length,
      failed: allAssertions.filter((assertion) => !assertion.pass),
      externalRequests,
      nonGetRequests,
      consoleErrors,
      exceptions,
      pass: allPass,
    };

    mkdirSync(path.dirname(args.out), { recursive: true });
    writeFileSync(
      args.out,
      `${JSON.stringify({ summary, steps }, null, 2)}\n`,
      "utf8",
    );

    console.log(
      `[e2e:shenlun-guided] ${summary.passedSteps}/${summary.steps} 步 · ${summary.passedAssertions}/${summary.assertions} 断言`,
    );
    if (failedAssertions.length > 0 || !allPass) {
      for (const step of failedSteps) {
        console.error(`✗ ${step.page} · ${step.step}`);
        for (const assertion of step.assertions) {
          if (!assertion.pass) {
            console.error(
              `  - ${assertion.name}: 期望 ${JSON.stringify(assertion.expected)}，实际 ${JSON.stringify(assertion.actual)}`,
            );
          }
        }
      }
      process.exitCode = 1;
      return;
    }
    console.log(`[e2e:shenlun-guided] 证据写入 ${args.out}`);
  } finally {
    ws?.close();
    chrome.kill("SIGTERM");
    await sleep(300);
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
