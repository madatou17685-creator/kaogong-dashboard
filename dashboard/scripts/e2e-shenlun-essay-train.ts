#!/usr/bin/env node
/**
 * M29 申论大作文方法训练 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-essay-train -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m29/e2e.json
 *
 * 覆盖：
 *  1. 2025 题四段训练：4 tab / 6 题 / 三步作答 / 总结卡
 *  2. 填模板：推荐骨架 / 5 槽位 / 套到提纲 / localStorage
 *  3. 上手写：门禁 / 自动保存 / 提交 / 100% 对照 / 自评 / 待重写
 *  4. 刷新恢复：进度 / 提纲 / 模板草稿 / 写作记录
 *  5. 句库：本题相关 / 搜索 / 关联真题
 *  6. 未拆题题目的写作门禁
 *  7. 0 console error / 0 4xx-5xx / 0 非 GET / 0 外部请求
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
const TRAIN_PATH = "/shenlun/essay/train?question=jiangsu-a-2025/q4";
const TRAIN_KEY = "kg:shenlun-essay-train:v1";
const OUTLINE_KEY = "kg:shenlun-essay-outline:v1";
const TEMPLATE_KEY = "kg:shenlun-template:v1";

const TITLE = "以文化创新创造，激活新质生产力动能";
const THESIS =
  "新征程上，唯有激发文化创新创造活力，让资源活起来、业态新起来、机制顺起来，方能赋能新质生产力、助力奋进新征程。";
const POINT_1 = "以资源活化固本，让文化创新“有根可依”。";
const POINT_2 = "以融合创新强筋，让新质生产力“有势可乘”。";
const POINT_3 = "以机制创新聚力，让创造活力“有渠可泄”。";
const OPENING =
  "“惟创新者进，惟创新者强，惟创新者胜。”文化创新创造，既是文化繁荣的生命线，也是动能接续转换的源头水。";
const ENDING =
  "文化创新创造，一头连着中华文明根脉，一头连着中国式现代化未来。";
const ESSAY = [OPENING, THESIS, POINT_1, POINT_2, POINT_3, ENDING].join("\n");

function parseArgs(argv: readonly string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m29/e2e.json";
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
        "用法：npm run e2e:shenlun-essay-train -- [--base=<url>] [--out=<json>]",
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

async function navigate(cdp: Cdp, base: string, pagePath: string): Promise<boolean> {
  const [pathname = pagePath, search = ""] = pagePath.split("?");
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 25_000);
  await cdp.send("Page.navigate", { url: `${base}${pagePath}` });
  await loaded;
  return waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(pathname)}${
      search.length > 0 ? ` && location.search === ${JSON.stringify(`?${search}`)}` : ""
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

async function clickText(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = [...document.querySelectorAll('button')].find((node) =>
        (node.textContent ?? "").includes(${JSON.stringify(text)}),
      );
      if (!(el instanceof HTMLElement)) return false;
      el.focus();
      el.click();
      return true;
    })()`,
  );
}

async function setTextarea(cdp: Cdp, selector: string, value: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!(el instanceof HTMLTextAreaElement)) return false;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set;
      if (!setter) return false;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`,
  );
}

async function setInput(cdp: Cdp, selector: string, value: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!(el instanceof HTMLInputElement)) return false;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      if (!setter) return false;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`,
  );
}

async function pageText(cdp: Cdp): Promise<string> {
  return evaluate<string>(
    cdp,
    `document.querySelector('[data-shenlun-essay-train-page]')?.innerText ?? ''`,
  );
}

async function readStore(cdp: Cdp, key: string): Promise<unknown> {
  return evaluate<unknown>(
    cdp,
    `(() => {
      const raw = localStorage.getItem(${JSON.stringify(key)});
      if (!raw) return null;
      try { return JSON.parse(raw); } catch { return null; }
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
    `kg-e2e-shenlun-essay-train-${process.pid}`,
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
  let ws: WebSocket | null = null;

  try {
    const port = await waitForChrome(userDataDir);
    const target = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then((response) => response.json() as Promise<{ webSocketDebuggerUrl: string }>);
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
      const entry = params as { request?: { url?: string; method?: string } };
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
      const entry = params as { response?: { url?: string; status?: number } };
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
      exceptions.push(JSON.stringify(params).slice(0, 500));
    });

    // 1. 打开 2025 训练页并清空本机训练存储
    {
      const step = makeStep(TRAIN_PATH, "四段训练壳");
      steps.push(step);
      checkTrue(step, "打开训练页", await navigate(cdp, args.base, TRAIN_PATH));
      await evaluate(cdp, `localStorage.clear()`);
      await reload(cdp);
      checkTrue(
        step,
        "训练页就绪",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-page]') !== null`,
          10_000,
        ),
      );
      check(
        step,
        "3 个步骤 tab",
        await evaluate<number>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-train-tab]').length`,
        ),
        3,
      );
      checkTrue(
        step,
        "本题句库抽屉存在",
        await evaluate<boolean>(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-phrases]') !== null`,
        ),
      );
      check(
        step,
        "6 个题目 pill",
        await evaluate<number>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-train-question]').length`,
        ),
        6,
      );
      checkTrue(
        step,
        "默认选中 2025",
        await evaluate<boolean>(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-question="jiangsu-a-2025/q4"]')?.getAttribute('aria-pressed') === 'true'`,
        ),
      );
      check(
        step,
        "第 1 步 5 个选项",
        await evaluate<number>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-step1]').length`,
        ),
        5,
      );
    }

    // 2. 第 1 步判主题类型
    {
      const step = makeStep(TRAIN_PATH, "第 1 步 · 判主题类型");
      steps.push(step);
      checkTrue(step, "选单主题多维度", await clickSelector(cdp, '[data-shenlun-essay-step1="1"]'));
      checkTrue(
        step,
        "出现判对反馈",
        await waitForCondition(cdp, `document.body.innerText.includes('✓ 判对了')`, 5_000),
      );
      checkTrue(
        step,
        "反馈含单主题多维度",
        (await pageText(cdp)).includes("本题属于「单主题多维度」"),
      );
      checkTrue(step, "进入圈题干", await clickText(cdp, "下一步 · 圈题干"));
      checkTrue(
        step,
        "角色按钮 4 个",
        await waitForCondition(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-role]').length === 4`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "题干块 5 个",
        await evaluate<boolean>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-chunk]').length === 5`,
        ),
      );
    }

    // 3. 第 2 步圈题干
    {
      const step = makeStep(TRAIN_PATH, "第 2 步 · 圈题干");
      steps.push(step);
      checkTrue(step, "选材料范围", await clickSelector(cdp, '[data-shenlun-essay-role="material"]'));
      checkTrue(step, "圈块 0", await clickSelector(cdp, '[data-shenlun-essay-chunk="0"]'));
      checkTrue(step, "选主题词", await clickSelector(cdp, '[data-shenlun-essay-role="topic"]'));
      checkTrue(step, "圈块 1", await clickSelector(cdp, '[data-shenlun-essay-chunk="1"]'));
      checkTrue(step, "圈块 2", await clickSelector(cdp, '[data-shenlun-essay-chunk="2"]'));
      checkTrue(step, "选写作任务", await clickSelector(cdp, '[data-shenlun-essay-role="task"]'));
      checkTrue(step, "圈块 3", await clickSelector(cdp, '[data-shenlun-essay-chunk="3"]'));
      checkTrue(step, "检查圈选", await clickText(cdp, "检查圈选"));
      checkTrue(
        step,
        "圈选判对",
        await waitForCondition(
          cdp,
          `document.body.innerText.includes('材料范围：✓') && document.body.innerText.includes('主题词：✓')`,
          5_000,
        ),
      );
      checkTrue(step, "进入定骨架", await clickText(cdp, "下一步 · 定骨架"));
    }

    // 4. 第 3 步定骨架 + 总结卡
    {
      const step = makeStep(TRAIN_PATH, "第 3 步 · 定骨架与总结");
      steps.push(step);
      check(
        step,
        "骨架选项 4 个",
        await evaluate<number>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-step3]').length`,
        ),
        4,
      );
      checkTrue(step, "选三个并列维度", await clickSelector(cdp, '[data-shenlun-essay-step3="0"]'));
      checkTrue(
        step,
        "骨架判对",
        await waitForCondition(cdp, `document.body.innerText.includes('本题骨架：三个并列维度')`, 5_000),
      );
      checkTrue(step, "看拆题总结", await clickText(cdp, "看拆题总结"));
      const text = await pageText(cdp);
      checkTrue(step, "总结有参考提纲", text.includes("参考提纲"));
      checkTrue(step, "总结有 6 段骨架", text.includes("6 段骨架"));
      checkTrue(step, "总结有参考标题", text.includes("以文化创新创造，激活新质生产力动能"));
      checkTrue(step, "总结有本题句", text.includes("本题相关句"));
      checkTrue(step, "统计已完成 1/6", text.includes("已完成 1/6"));
    }

    // 5. 填模板 + 套到提纲
    {
      const step = makeStep(TRAIN_PATH, "填模板与套提纲");
      steps.push(step);
      checkTrue(step, "切到填模板", await clickSelector(cdp, '[data-shenlun-essay-train-tab="template"]'));
      checkTrue(
        step,
        "推荐单主题骨架",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-template]')?.value === 'single-argument'`,
          5_000,
        ),
      );
      const filled: boolean[] = [];
      filled.push(await setInput(cdp, '[data-shenlun-template-field="title"]', TITLE));
      filled.push(await setTextarea(cdp, '[data-shenlun-template-field="thesis"]', THESIS));
      filled.push(await setInput(cdp, '[data-shenlun-template-field="point-1"]', POINT_1));
      filled.push(await setInput(cdp, '[data-shenlun-template-field="point-2"]', POINT_2));
      filled.push(await setInput(cdp, '[data-shenlun-template-field="point-3"]', POINT_3));
      check(step, "5 个槽位可填", filled, [true, true, true, true, true]);
      checkTrue(
        step,
        "实时检查 5/5",
        await waitForCondition(cdp, `document.body.innerText.includes('5/5 必填')`, 5_000),
      );
      checkTrue(
        step,
        "套到提纲按钮可用",
        await waitForCondition(
          cdp,
          `(() => { const el = document.querySelector('[data-shenlun-essay-train-apply]'); return el instanceof HTMLButtonElement && !el.disabled; })()`,
          5_000,
        ),
      );
      checkTrue(step, "套到提纲", await clickSelector(cdp, '[data-shenlun-essay-train-apply]'));
      checkTrue(
        step,
        "提示已套到提纲",
        await waitForCondition(cdp, `document.body.innerText.includes('已套到本题提纲')`, 5_000),
      );
      const outline = (await readStore(cdp, OUTLINE_KEY)) as {
        outlines?: Record<string, { title?: string; points?: string[] }>;
      } | null;
      check(step, "提纲标题落盘", outline?.outlines?.["jiangsu-a-2025/q4"]?.title, TITLE);
      check(step, "提纲三条分论点落盘", outline?.outlines?.["jiangsu-a-2025/q4"]?.points?.length, 3);
      const template = (await readStore(cdp, TEMPLATE_KEY)) as {
        drafts?: Record<string, unknown>;
      } | null;
      checkTrue(
        step,
        "模板草稿落盘",
        Boolean(template?.drafts?.["single-argument::jiangsu-a-2025/q4"]),
      );
    }

    // 6. 上手写 + 逐段对照 + 自评
    {
      const step = makeStep(TRAIN_PATH, "上手写与对照自评");
      steps.push(step);
      checkTrue(step, "切到上手写", await clickSelector(cdp, '[data-shenlun-essay-train-tab="write"]'));
      checkTrue(
        step,
        "门禁已通过，写作框出现",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-text]') !== null`,
          8_000,
        ),
      );
      checkTrue(step, "填入整篇", await setTextarea(cdp, '[data-shenlun-essay-train-text]', ESSAY));
      checkTrue(
        step,
        "字数大于 0",
        await waitForCondition(
          cdp,
          `document.body.innerText.includes('已写 0 字') === false && document.body.innerText.includes('已写')`,
          3_000,
        ),
      );
      checkTrue(step, "提交对照", await clickText(cdp, "对照 6 段骨架"));
      checkTrue(
        step,
        "整体覆盖 100%",
        await waitForCondition(cdp, `document.body.innerText.includes('整体覆盖 100%')`, 8_000),
      );
      checkTrue(
        step,
        "建议已掌握",
        (await pageText(cdp)).includes("建议：已掌握"),
      );
      checkTrue(
        step,
        "选需复习",
        await clickSelector(cdp, '[data-shenlun-essay-train-eval="wrong"]'),
      );
      checkTrue(
        step,
        "统计待重写 1",
        await waitForCondition(cdp, `document.body.innerText.includes('待重写 1')`, 5_000),
      );
      const train = (await readStore(cdp, TRAIN_KEY)) as {
        entries?: Record<string, { attempts?: unknown[]; draft?: string }>;
      } | null;
      check(step, "训练提交落盘", train?.entries?.["jiangsu-a-2025/q4"]?.attempts?.length, 1);
      check(step, "训练草稿落盘", train?.entries?.["jiangsu-a-2025/q4"]?.draft, ESSAY);
    }

    // 7. 刷新恢复
    {
      const step = makeStep(TRAIN_PATH, "刷新恢复");
      steps.push(step);
      await reload(cdp);
      checkTrue(
        step,
        "刷新后训练页就绪",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-page]') !== null`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "刷新后训练记录就绪",
        await waitForCondition(
          cdp,
          `document.body.innerText.includes("已完成 1/6")`,
          10_000,
        ),
      );
      const text = await pageText(cdp);
      checkTrue(step, "已完成 1/6", text.includes("已完成 1/6"));
      checkTrue(step, "已写 1/6", text.includes("已写 1/6"));
      checkTrue(step, "待重写 1", text.includes("待重写 1"));
      checkTrue(
        step,
        "2025 pill 带 ✓",
        await evaluate<boolean>(
          cdp,
          `(document.querySelector('[data-shenlun-essay-train-question="jiangsu-a-2025/q4"]')?.textContent ?? '').includes('✓')`,
        ),
      );
      checkTrue(step, "切到写作", await clickSelector(cdp, '[data-shenlun-essay-train-tab="write"]'));
      checkTrue(
        step,
        "写作 pill 带需重写",
        await waitForCondition(
          cdp,
          `(document.querySelector('[data-shenlun-essay-train-question="jiangsu-a-2025/q4"]')?.textContent ?? '').includes('需重写')`,
          5_000,
        ),
      );
    }

    // 8. 句库与未拆题门禁
    {
      const step = makeStep(TRAIN_PATH, "句库与写作门禁");
      steps.push(step);
      checkTrue(step, "展开本题句库", await clickSelector(cdp, '[data-shenlun-essay-train-phrases] summary'));
      checkTrue(
        step,
        "本题相关 6",
        await waitForCondition(cdp, `document.body.innerText.includes('本题相关 6')`, 5_000),
      );
      checkTrue(
        step,
        "搜索压舱石",
        await setInput(cdp, 'input[type="search"]', "压舱石"),
      );
      checkTrue(
        step,
        "搜索结果 1 条",
        await waitForCondition(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-train-phrase]').length === 1`,
          5_000,
        ),
      );
      checkTrue(step, "切到写作", await clickSelector(cdp, '[data-shenlun-essay-train-tab="write"]'));
      checkTrue(
        step,
        "选 2024（未拆题）",
        await clickSelector(cdp, '[data-shenlun-essay-train-question="jiangsu-a-2024/q4"]'),
      );
      checkTrue(
        step,
        "显示门禁",
        await waitForCondition(cdp, `document.body.innerText.includes('还差两步才能写')`, 5_000),
      );
      check(
        step,
        "门禁下无写作框",
        await evaluate<number>(
          cdp,
          `document.querySelectorAll('[data-shenlun-essay-train-text]').length`,
        ),
        0,
      );
      await sleep(300);
      checkTrue(
        step,
        "回 2025 可写",
        await clickSelector(cdp, '[data-shenlun-essay-train-question="jiangsu-a-2025/q4"]'),
      );
      checkTrue(
        step,
        "2025 题目选中",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-question="jiangsu-a-2025/q4"]')?.getAttribute("aria-pressed") === "true"`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "写作框恢复",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-essay-train-text]') !== null`,
          5_000,
        ),
      );
    }

    // 9. 运行时边界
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
