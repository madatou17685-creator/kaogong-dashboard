#!/usr/bin/env node
/**
 * M24 Session A 申论体验 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-experience -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m24/a-e2e.json
 *
 * 覆盖会话 A：
 *  1. 1440 写作期证据 0 / answerNote 不可展开
 *  2. 输入 80 字提交 → 我的答案可见 / 证据恢复 / 焦点进入复盘 / 全文只出现一次
 *  3. 1024 textarea ≥320 / 三统计卡不竖排 / 无横向溢出
 *  4. 1440 Q4 专注写作 textarea ≥800，可退出再进入
 *  5. 390 看材料抽屉 / 定位材料栏滚动并聚焦目标段落 / 无重复段落 id
 *  6. /shenlun/method 0 状态主 CTA=slm-01 / 三轴存在 / 无「自测互动 16 处」
 *  7. 方法论自测未提交无「展开解析」，提交后出现；无排除/批注
 *  8. /shenlun/method/slm-04 顶部显示「带做 0/5 步」
 *  9. 0 console error / 0 4xx-5xx / 0 外部请求
 *
 * 会话 B：
 * 10. 1536 阅读器工具栏与右栏同时显示带做状态
 * 11. Hub 零状态 CTA / 4 章方法摘要 / 无 17 链接 / 1440≤2000、390≤3400
 * 12. 2025 整卷开始 → 刷新 → 继续 → 提交 1 题 → Hub 继续整卷指回 2025
 * 13. 4 题本次会话覆盖 → 完成整卷 → Hub 整卷会话完成 1/5
 *
 * 会话 C / M26：
 * 14. 大作文专项 6 卡 → 填 2025/2024 提纲 → 刷新恢复 → 对照参考
 * 15. 句库 72 条 → 搜索「压舱石」只剩 1 条
 * 16. 2024 Q4 作答前提纲自动收起 → 展开回填 → 开始写正文聚焦
 * 17. 0 console error / 0 4xx-5xx / 0 外部请求
 *
 * 会话 D / M27：
 * 18. 模板工坊 4 骨架 → 选 AB → 填槽位 → 保存 → 套到 2024 Q4 → 作答页下拉可见
 * 19. 0 console error / 0 4xx-5xx / 0 外部请求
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
const QUESTION_PATH = "/shenlun/q/jiangsu-a-2025/q1";
const ESSAY_PATH = "/shenlun/q/jiangsu-a-2025/q4";
const ESSAY_PATH_2024 = "/shenlun/q/jiangsu-a-2024/q4";
const ANSWER_TEXT =
  "南京以沉浸式展陈吸引年轻游客，西安以街头对诗激活文化基因，山西借游戏热度推出古建线路，自贡以恐龙IP延伸产业链，苏州以文创与科技跨界融合拓宽产业空间，六地共同把文化资源转化为可体验可消费的旅游产品。";

function parseArgs(argv: readonly string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m24/a-e2e.json";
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
        "用法：npm run e2e:shenlun-experience -- [--base=<url>] [--out=<json>]",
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

/** 内容就绪等待：轮询稳定选择器，超时打印 url / selector / 已等待时长。 */
async function waitForSelector(
  cdp: Cdp,
  selector: string,
  label: string,
  timeoutMs = 10_000,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (
      await evaluate<boolean>(
        cdp,
        `!!document.querySelector(${JSON.stringify(selector)})`,
      )
    ) {
      return true;
    }
    await sleep(100);
  }
  const url = await evaluate<string>(cdp, "location.href");
  console.error(
    `[wait] timeout ${label}: url=${url} selector=${selector} waited=${Date.now() - start}ms`,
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

async function submitQuestion(
  cdp: Cdp,
  base: string,
  pagePath: string,
  text: string,
): Promise<boolean> {
  if (!(await navigate(cdp, base, pagePath))) return false;
  const ready = await waitForCondition(
    cdp,
    `(() => {
      const textarea = document.querySelector('textarea[aria-label$="题作答"]');
      const button = document.querySelector("[data-shenlun-submit]");
      return document.querySelector('[data-shenlun-ready="true"]') !== null &&
        textarea instanceof HTMLTextAreaElement &&
        button instanceof HTMLButtonElement;
    })()`,
    10_000,
  );
  if (!ready) return false;
  if (!(await typeAnswer(cdp, text))) return false;
  if (
    !(await waitForCondition(
      cdp,
      `(() => {
        const button = document.querySelector("[data-shenlun-submit]");
        return button instanceof HTMLButtonElement && !button.disabled;
      })()`,
      5_000,
    ))
  ) {
    return false;
  }
  if (!(await clickSelector(cdp, "[data-shenlun-submit]"))) return false;
  return waitForCondition(
    cdp,
    'document.querySelector("[data-shenlun-my-answer]") !== null',
    10_000,
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-experience-${process.pid}`,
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
    // M39.4：隐藏 target 的同一修复（见 e2e-lunzheng）。
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await cdp.send("Page.setWebLifecycleState", { state: "active" });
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

    // 1. 1440 写作期门控
    {
      const step = makeStep(QUESTION_PATH, "1440 写作期不泄题");
      steps.push(step);
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 Q1", await navigate(cdp, args.base, QUESTION_PATH));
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
        "1440 材料栏就绪",
        await waitForCondition(
          cdp,
          'document.querySelector(\'aside[aria-label="给定资料"]\') !== null',
          5_000,
        ),
      );
      const gate = await evaluate<{
        evidence: number;
        answerNote: number;
        hint: boolean;
      }>(
        cdp,
        `(() => ({
          evidence: document.querySelectorAll('[data-shenlun-evidence="true"]').length,
          answerNote: [...document.querySelectorAll("summary")].filter((el) =>
            (el.textContent || "").includes("展开参考答案解析与点评"),
          ).length,
          hint: document.body.innerText.includes("提交后显示参考答案解析与点评"),
        }))()`,
      );
      check(step, "写作期证据段落", gate.evidence, 0);
      check(step, "写作期 answerNote 可展开", gate.answerNote, 0);
      checkTrue(step, "写作期出现提交后提示", gate.hint);
      metrics.writingTextarea1440 = await evaluate<number>(
        cdp,
        `(() => {
          const textarea = document.querySelector('textarea[aria-label$="题作答"]');
          return textarea ? Math.round(textarea.getBoundingClientRect().width) : 0;
        })()`,
      );
    }

    // 2. 提交 → 复盘
    {
      const step = makeStep(QUESTION_PATH, "提交后进入复盘");
      steps.push(step);
      checkTrue(step, "输入 80+ 字", await typeAnswer(cdp, ANSWER_TEXT));
      checkTrue(
        step,
        "提交按钮可用",
        await waitForCondition(
          cdp,
          `(() => {
            const button = document.querySelector("[data-shenlun-submit]");
            return button instanceof HTMLButtonElement && !button.disabled;
          })()`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "点击提交",
        await clickSelector(cdp, "[data-shenlun-submit]"),
      );
      checkTrue(
        step,
        "我的答案出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-my-answer]") !== null',
          10_000,
        ),
      );
      await sleep(700);
      const review = await evaluate<{
        evidence: number;
        legend: number;
        textarea: number;
        focusText: string;
        answerVisible: number;
      }>(
        cdp,
        `(() => ({
          evidence: document.querySelectorAll('[data-shenlun-evidence="true"]').length,
          legend: document.querySelectorAll("[data-shenlun-evidence-legend]").length,
          textarea: document.querySelectorAll('textarea[aria-label$="题作答"]').length,
          focusText: (document.activeElement?.textContent || "").trim(),
          answerVisible: (document.body.innerText.split(${JSON.stringify(ANSWER_TEXT)}).length - 1),
        }))()`,
      );
      checkTrue(step, "复盘期证据高亮恢复", review.evidence > 0);
      checkTrue(step, "复盘期出现证据图例", review.legend > 0);
      check(step, "写作 textarea 已收起", review.textarea, 0);
      check(step, "焦点在「我的答案」", review.focusText, "我的答案");
      check(step, "主区全文只出现一次", review.answerVisible, 1);
      const reviewHeight = await evaluate<number>(
        cdp,
        "document.documentElement.scrollHeight",
      );
      checkTrue(step, "Q1 复盘高度 ≤3000", reviewHeight <= 3000);
      metrics.q1ReviewHeight1440 = reviewHeight;
      const sectionHeights = await evaluate<Record<string, number | number[]>>(
        cdp,
        `(() => {
          const selectors = {
            header: "section[data-shenlun-card] > header",
            stage: "section[data-shenlun-card] > div.mt-3",
            actions: "[data-shenlun-review-actions]",
            myAnswer: "[data-shenlun-my-answer]",
            summary: "[data-shenlun-review-summary]",
            question: "[data-shenlun-review-question]",
            references: "[data-shenlun-references]",
            rubric: "[data-shenlun-rubric]",
            comparison: "[data-shenlun-comparison]",
            history: "[data-shenlun-history]",
          };
          const out = {};
          for (const [key, selector] of Object.entries(selectors)) {
            const el = document.querySelector(selector);
            out[key] = el ? Math.round(el.getBoundingClientRect().height) : 0;
          }
          out.points = [...document.querySelectorAll("[data-shenlun-point]")].map((el) => Math.round(el.getBoundingClientRect().height));
          return out;
        })()`,
      );
      console.log(`Q1 复盘分区：${JSON.stringify(sectionHeights)}`);
      metrics.reviewSectionHeights = JSON.stringify(sectionHeights);
    }

    // 3. 1024 宽度
    {
      const step = makeStep(QUESTION_PATH, "1024 短题宽度与统计");
      steps.push(step);
      await setViewport(cdp, 1024, 768, 1);
      checkTrue(step, "重新打开 Q1", await navigate(cdp, args.base, QUESTION_PATH));
      checkTrue(
        step,
        "进入空白闭卷重做",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-retest]") !== null',
          10_000,
        ) && (await clickSelector(cdp, "[data-shenlun-retest]")),
      );
      checkTrue(
        step,
        "textarea 出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'textarea[aria-label$="题作答"]\') !== null',
          10_000,
        ),
      );
      const layout = await evaluate<{
        textarea: number;
        columns: string | null;
        stats: string | null;
        statTops: number[];
        scrollWidth: number;
        innerWidth: number;
      }>(
        cdp,
        `(() => {
          const textarea = document.querySelector('textarea[aria-label$="题作答"]');
          const dl = document.querySelector("[data-shenlun-stats-columns]");
          const cells = dl ? [...dl.children] : [];
          const tops = cells.map((cell) => Math.round(cell.getBoundingClientRect().top));
          return {
            textarea: textarea ? Math.round(textarea.getBoundingClientRect().width) : 0,
            columns: document.querySelector("[data-shenlun-answer-layout]")?.getAttribute("data-shenlun-answer-layout") ?? null,
            stats: dl?.getAttribute("data-shenlun-stats-columns") ?? null,
            statTops: tops,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          };
        })()`,
      );
      checkTrue(step, "textarea ≥320", layout.textarea >= 320);
      check(step, "作答布局单列", layout.columns, "1");
      checkTrue(step, "统计卡至少 2 列", layout.stats === "2" || layout.stats === "3");
      const notVertical =
        layout.stats === "3"
          ? layout.statTops.length === 3 &&
            new Set(layout.statTops).size === 1
          : layout.stats === "2"
            ? layout.statTops.length === 3 &&
              layout.statTops[0] === layout.statTops[1] &&
              (layout.statTops[2] ?? 0) > (layout.statTops[0] ?? 0)
            : false;
      checkTrue(step, "统计卡未竖排", notVertical);
      check(step, "无横向溢出", layout.scrollWidth, layout.innerWidth);
      metrics.textarea1024 = layout.textarea;
      metrics.statsColumns1024 = layout.stats ?? "unknown";
      metrics.answerColumns1024 = layout.columns ?? "unknown";

      await setViewport(cdp, 1280, 900, 1);
      checkTrue(step, "1280 重新打开 Q1", await navigate(cdp, args.base, QUESTION_PATH));
      checkTrue(
        step,
        "1280 textarea 出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'textarea[aria-label$="题作答"]\') !== null',
          10_000,
        ),
      );
      await sleep(500);
      const width1280 = await evaluate<number>(
        cdp,
        `(() => {
          const textarea = document.querySelector('textarea[aria-label$="题作答"]');
          return textarea ? Math.round(textarea.getBoundingClientRect().width) : 0;
        })()`,
      );
      checkTrue(step, "1280 textarea ≥320", width1280 >= 320);
      metrics.textarea1280 = width1280;
    }

    // 4. 1440 作文专注模式
    {
      const step = makeStep(ESSAY_PATH, "1440 作文专注写作");
      steps.push(step);
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 Q4", await navigate(cdp, args.base, ESSAY_PATH));
      checkTrue(
        step,
        "作文默认专注",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-focus-toggle][aria-pressed="true"]\') !== null',
          10_000,
        ),
      );
      const focusWidth = await evaluate<number>(
        cdp,
        `(() => {
          const textarea = document.querySelector('textarea[aria-label$="题作答"]');
          return textarea ? Math.round(textarea.getBoundingClientRect().width) : 0;
        })()`,
      );
      checkTrue(step, "专注 textarea ≥800", focusWidth >= 800);
      metrics.essayFocus1440 = focusWidth;
      checkTrue(
        step,
        "专注保留题目折叠入口",
        await evaluate<boolean>(
          cdp,
          'document.querySelector("[data-shenlun-focus-question]") !== null',
        ),
      );
      checkTrue(
        step,
        "退出专注",
        (await clickSelector(cdp, "[data-shenlun-focus-toggle]")) &&
          (await waitForCondition(
            cdp,
            'document.querySelector(\'[data-shenlun-focus-toggle][aria-pressed="false"]\') !== null',
            5_000,
          )),
      );
      checkTrue(
        step,
        "退出后材料栏渲染",
        await evaluate<boolean>(
          cdp,
          `document.querySelector('aside[aria-label="给定资料"]') !== null`,
        ),
      );
      checkTrue(
        step,
        "重新进入专注",
        (await clickSelector(cdp, "[data-shenlun-focus-toggle]")) &&
          (await waitForCondition(
            cdp,
            'document.querySelector(\'[data-shenlun-focus-toggle][aria-pressed="true"]\') !== null',
            5_000,
          )),
      );
      const focusAgain = await evaluate<number>(
        cdp,
        `(() => {
          const textarea = document.querySelector('textarea[aria-label$="题作答"]');
          return textarea ? Math.round(textarea.getBoundingClientRect().width) : 0;
        })()`,
      );
      checkTrue(step, "再次专注 ≥800", focusAgain >= 800);

      await setViewport(cdp, 1024, 768, 1);
      checkTrue(step, "1024 打开 Q4", await navigate(cdp, args.base, ESSAY_PATH));
      checkTrue(
        step,
        "1024 作文默认专注",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-focus-toggle][aria-pressed="true"]\') !== null',
          10_000,
        ),
      );
      const focus1024 = await evaluate<number>(
        cdp,
        `(() => {
          const textarea = document.querySelector('textarea[aria-label$="题作答"]');
          return textarea ? Math.round(textarea.getBoundingClientRect().width) : 0;
        })()`,
      );
      checkTrue(step, "1024 专注 textarea ≥640", focus1024 >= 640);
      metrics.essayFocus1024 = focus1024;
    }

    // 5. 390 材料抽屉与定位
    {
      const step = makeStep(QUESTION_PATH, "390 材料抽屉与定位");
      steps.push(step);
      await setViewport(cdp, 390, 844, 2);
      checkTrue(step, "重新打开 Q1", await navigate(cdp, args.base, QUESTION_PATH));
      checkTrue(
        step,
        "触发按钮可见",
        await waitForCondition(
          cdp,
          `(() => {
            const el = document.querySelector("[data-shenlun-material-trigger]");
            return el instanceof HTMLElement && el.offsetParent !== null;
          })()`,
          10_000,
        ),
      );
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
      const ids = await evaluate<{ total: number; unique: number }>(
        cdp,
        `(() => {
          const all = [...document.querySelectorAll('[id^="shenlun-paragraph-"]')].map((el) => el.id);
          return { total: all.length, unique: new Set(all).size };
        })()`,
      );
      check(step, "段落 id 无重复", ids.total, ids.unique);

      checkTrue(
        step,
        "点击定位材料栏",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const button = document.querySelector("[data-shenlun-locate-material]");
            if (!(button instanceof HTMLElement)) return false;
            button.click();
            return true;
          })()`,
        ),
      );
      await sleep(500);
      const located = await evaluate<{ inView: boolean; focused: boolean; id: string }>(
        cdp,
        `(() => {
          const active = document.activeElement;
          const id = active?.id ?? "";
          const el = id ? document.getElementById(id) : null;
          if (!el) return { inView: false, focused: false, id };
          const rect = el.getBoundingClientRect();
          return {
            inView: rect.top < window.innerHeight && rect.bottom > 0,
            focused: true,
            id,
          };
        })()`,
      );
      checkTrue(step, "目标段落进入视口", located.inView);
      checkTrue(step, "焦点在目标段落", located.focused);
      check(step, "目标是 shenlun-paragraph-*", located.id.startsWith("shenlun-paragraph-") ? "yes" : "no", "yes");
      metrics.locatedParagraph = located.id;
    }

    // 6. 方法论目录 0 状态
    {
      const step = makeStep("/shenlun/method", "方法论目录 0 状态");
      steps.push(step);
      checkTrue(step, "打开方法论目录", await navigate(cdp, args.base, "/shenlun/method"));
      checkTrue(
        step,
        "三轴出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-method-axis="read"]\') !== null && document.querySelector(\'[data-method-axis="selftest"]\') !== null && document.querySelector(\'[data-method-axis="guided"]\') !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "本机进度读取完成",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-method-cta]") !== null',
          10_000,
        ),
      );
      const catalog = await evaluate<{
        cta: string | null;
        body: string;
        links: number;
        selftestBadges: number;
      }>(
        cdp,
        `(() => ({
          cta: document.querySelector("[data-method-cta]")?.getAttribute("href") ?? null,
          body: document.body.innerText,
          links: document.querySelectorAll('[data-hub-method-grid] a[href^="/shenlun/method/"]').length,
          selftestBadges: document.querySelectorAll("[data-method-selftest-badge]").length,
        }))()`,
      );
      check(step, "0 状态主 CTA", catalog.cta, "/shenlun/method/slm-01");
      checkTrue(step, "无「自测互动 16 处」", !catalog.body.includes("自测互动"));
      checkTrue(step, "已读/自测/带做文案", catalog.body.includes("已读") && catalog.body.includes("自测") && catalog.body.includes("带做"));
      check(step, "17 节目录链接", catalog.links, 17);
      checkTrue(step, "自测徽标存在", catalog.selftestBadges > 0);
    }

    // 7. 方法论自测解析门控
    {
      const step = makeStep("/shenlun/method/slm-10", "方法论自测解析门控");
      steps.push(step);
      checkTrue(step, "打开 slm-10", await navigate(cdp, args.base, "/shenlun/method/slm-10"));
      checkTrue(
        step,
        "自测卡出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-tutorial-question]") !== null',
          10_000,
        ),
      );
      await waitForSelector(
        cdp,
        '[data-shenlun-ready="true"]',
        "slm-10 自测卡就绪",
      );
      checkTrue(
        step,
        "本机进度就绪",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("已浏览 0/17")',
          10_000,
        ),
      );
      const before = await evaluate<{ analysisButtons: number; exclude: number; annotate: number }>(
        cdp,
        `(() => {
          const card = document.querySelector("[data-tutorial-question]");
          const buttons = card ? [...card.querySelectorAll("button")] : [];
          return {
            analysisButtons: buttons.filter((b) => (b.textContent || "").includes("展开解析")).length,
            exclude: buttons.filter((b) => (b.getAttribute("aria-label") || "").includes("排除选项")).length,
            annotate: buttons.filter((b) => (b.getAttribute("aria-label") || "") === "批注本题").length,
          };
        })()`,
      );
      check(step, "未提交无展开解析", before.analysisButtons, 0);
      check(step, "无排除选项", before.exclude, 0);
      check(step, "无批注", before.annotate, 0);
      checkTrue(
        step,
        "选择第一个选项",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            const button = card?.querySelector('button[aria-label^="选择选项"]');
            if (!(button instanceof HTMLElement)) return false;
            button.click();
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "提交按钮可用",
        await waitForCondition(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            const button = card
              ? [...card.querySelectorAll("button")].find((b) => (b.textContent || "").trim() === "提交答案")
              : null;
            return button instanceof HTMLButtonElement && !button.disabled;
          })()`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "提交自测",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            const button = card
              ? [...card.querySelectorAll("button")].find((b) => (b.textContent || "").trim() === "提交答案")
              : null;
            if (!(button instanceof HTMLElement)) return false;
            button.click();
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "自测已提交",
        await waitForCondition(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            return card ? (card.textContent || "").includes("回答正确") || (card.textContent || "").includes("回答错误") : false;
          })()`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "提交后出现展开解析",
        await waitForCondition(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            return card
              ? [...card.querySelectorAll("button")].some((b) => (b.textContent || "").includes("展开解析"))
              : false;
          })()`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "点击展开解析",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            const button = card
              ? [...card.querySelectorAll("button")].find((b) => (b.textContent || "").includes("展开解析"))
              : null;
            if (!(button instanceof HTMLElement)) return false;
            button.click();
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "解析渲染",
        await waitForCondition(
          cdp,
          `(() => {
            const card = document.querySelector("[data-tutorial-question]");
            return card ? (card.textContent || "").includes("解析") : false;
          })()`,
          5_000,
        ),
      );
    }

    // 8. slm-04 顶部带做状态
    {
      const step = makeStep("/shenlun/method/slm-04", "slm-04 带做状态");
      steps.push(step);
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 slm-04", await navigate(cdp, args.base, "/shenlun/method/slm-04"));
      checkTrue(
        step,
        "顶部带做状态出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-page-guided-status]") !== null',
          10_000,
        ),
      );
      const status = await evaluate<string>(
        cdp,
        `document.querySelector("[data-shenlun-page-guided-status]")?.textContent?.trim() ?? ""`,
      );
      checkTrue(step, "带做 0/5 步", status.includes("带做 0/5 步"));
      checkTrue(
        step,
        "方法论重做文案",
        (await evaluate<string>(cdp, "document.body.innerText")).includes("重做本页自测"),
      );
    }

    // 9. 1536 阅读器右栏带做状态透传（M24 Session B）
    {
      const step = makeStep("/shenlun/method/slm-04", "1536 右栏带做状态透传");
      steps.push(step);
      await setViewport(cdp, 1536, 900, 1);
      checkTrue(
        step,
        "打开 slm-04",
        await navigate(cdp, args.base, "/shenlun/method/slm-04"),
      );
      checkTrue(
        step,
        "工具栏与右栏都出现带做状态",
        await waitForCondition(
          cdp,
          `document.querySelectorAll("[data-shenlun-page-guided-status]").length >= 2`,
          10_000,
        ),
      );
      const statuses = await evaluate<
        Array<{ text: string; inRail: boolean }>
      >(
        cdp,
        `[...document.querySelectorAll("[data-shenlun-page-guided-status]")].map((el) => ({
          text: (el.textContent || "").trim(),
          inRail: el.closest("[data-section-rail]") !== null,
        }))`,
      );
      checkTrue(step, "存在右栏状态", statuses.some((item) => item.inRail));
      checkTrue(
        step,
        "存在工具栏状态",
        statuses.some((item) => !item.inRail),
      );
      checkTrue(
        step,
        "两处都显示带做 0/5 步",
        statuses.every((item) => item.text.includes("带做 0/5 步")),
      );
    }

    // 10. Hub 零状态、方法摘要与高度（M24 Session B）
    {
      const step = makeStep("/shenlun", "Hub 零状态与方法论摘要");
      steps.push(step);
      await evaluate(cdp, "localStorage.clear()");
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(step, "打开 Hub", await navigate(cdp, args.base, "/shenlun"));
      checkTrue(
        step,
        "零状态 Hero 出现",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-next][data-shenlun-zero="true"]') !== null`,
          10_000,
        ),
      );
      const zero = await evaluate<{
        nextHref: string | null;
        compact: boolean;
        methodSummary: boolean;
        axes: string[];
        methodLinks: number;
        guideAvailable: string;
        questionLinks: number;
        typeCards: number;
        height: number;
        scrollWidth: number;
        innerWidth: number;
      }>(
        cdp,
        `(() => ({
          nextHref: document.querySelector("[data-shenlun-next] a")?.getAttribute("href") ?? null,
          compact: document.querySelector("[data-shenlun-compact-progress]") !== null,
          methodSummary: document.querySelector("[data-hub-method-summary]") !== null,
          axes: [...document.querySelectorAll("[data-method-axis-summary]")].filter((el) => el.getClientRects().length > 0).map((el) => (el.textContent || "").trim()),
          methodLinks: document.querySelectorAll('[data-hub-method-summary] a[href^="/shenlun/method/"]').length,
          guideAvailable: document.querySelector("[data-guide-available]")?.textContent?.trim() ?? "",
          questionLinks: new Set([...document.querySelectorAll('a[href^="/shenlun/q/"]')].map((a) => a.getAttribute("href"))).size,
          typeCards: [...document.querySelectorAll("[data-shenlun-type]")].filter((el) => el.getClientRects().length > 0).length,
          height: document.documentElement.scrollHeight,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }))()`,
      );
      check(step, "零状态主 CTA", zero.nextHref, "/shenlun/method/slm-01");
      check(step, "零状态不显示四张 0 KPI", zero.compact, false);
      checkTrue(step, "方法论摘要存在", zero.methodSummary);
      checkTrue(
        step,
        "三轴文案",
        zero.axes.length === 3 &&
          zero.axes.some((text) => text.includes("阅读")) &&
          zero.axes.some((text) => text.includes("自测")) &&
          zero.axes.some((text) => text.includes("带做")),
      );
      checkTrue(step, "不渲染 17 个方法页链接", zero.methodLinks <= 2);
      checkTrue(step, "7 节可带做摘要", zero.guideAvailable.includes("7"));
      checkTrue(step, "Hub 只保留当前卷 4 个题号", zero.questionLinks <= 5);
      check(step, "题型卡 4 张", zero.typeCards, 4);
      check(step, "Hub 无横向溢出", zero.scrollWidth, zero.innerWidth);
      checkTrue(step, "Hub 1440 高度 ≤2000", zero.height <= 2000);
      metrics.hubHeight1440 = zero.height;

      await setViewport(cdp, 390, 844, 2);
      await navigate(cdp, args.base, "/shenlun");
      await sleep(500);
      const narrow = await evaluate<{ height: number }>(
        cdp,
        "({ height: document.documentElement.scrollHeight })",
      );
      checkTrue(step, "Hub 390 高度 ≤3400", narrow.height <= 3400);
      metrics.hubHeight390 = narrow.height;
    }

    // 11. 整卷开始 → 刷新 → 继续 → 提交 1 题 → Hub 继续整卷
    {
      const step = makeStep("/shenlun/papers/jiangsu-a-2025", "整卷开始与继续");
      steps.push(step);
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(
        step,
        "打开 2025 整卷",
        await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2025"),
      );
      checkTrue(
        step,
        "开始按钮出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-paper-start]") !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "点击开始整卷",
        await clickSelector(cdp, "[data-shenlun-paper-start]"),
      );
      checkTrue(
        step,
        "进入 q1?from=paper",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/q/jiangsu-a-2025/q1" && location.search.includes("from=paper")`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "会话条出现",
        await waitForCondition(
          cdp,
          `(() => {
            const el = document.querySelector("[data-shenlun-paper-session-bar]");
            return el !== null && (el.textContent || "").includes("第 1/4 题") && (el.textContent || "").includes("已用时");
          })()`,
          10_000,
        ),
      );
      const activeStore = await evaluate<{
        active: Record<string, { startedAt: number }>;
        completed: Record<string, unknown>;
      }>(
        cdp,
        `(() => {
          const raw = localStorage.getItem("kg:shenlun-paper:v1");
          return raw ? JSON.parse(raw) : { active: {}, completed: {} };
        })()`,
      );
      checkTrue(
        step,
        "kg:shenlun-paper:v1 有 active",
        activeStore.active["jiangsu-a-2025"] !== undefined,
      );

      checkTrue(
        step,
        "未答题回 Hub",
        await navigate(cdp, args.base, "/shenlun"),
      );
      checkTrue(
        step,
        "Hub 不出现零状态",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-next]') !== null && document.querySelector('[data-shenlun-next][data-shenlun-zero="true"]') === null`,
          10_000,
        ),
      );
      check(
        step,
        "未答题当前卷仍为 2025",
        await evaluate<string | null>(
          cdp,
          'document.querySelector("[data-shenlun-current-paper]")?.getAttribute("data-shenlun-paper-id") ?? null',
        ),
        "jiangsu-a-2025",
      );
      checkTrue(
        step,
        "未答题下一步继续整卷 2025",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const a = document.querySelector("[data-shenlun-next] a");
            const href = a?.getAttribute("href") || "";
            const text = document.querySelector("[data-shenlun-next]")?.textContent || "";
            return href === "/shenlun/papers/jiangsu-a-2025" && text.includes("继续整卷");
          })()`,
        ),
      );

      checkTrue(
        step,
        "刷新 q1 后会话条仍在",
        (await navigate(
          cdp,
          args.base,
          "/shenlun/q/jiangsu-a-2025/q1?from=paper",
        )) &&
          (await waitForCondition(
            cdp,
            'document.querySelector("[data-shenlun-paper-session-bar]") !== null',
            10_000,
          )),
      );
      checkTrue(
        step,
        "回整卷概览",
        await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2025"),
      );
      checkTrue(
        step,
        "会话进行中",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-paper-active]") !== null',
          10_000,
        ),
      );
      const activePanel = await evaluate<{ coverage: string; continueText: string }>(
        cdp,
        `(() => ({
          coverage: document.querySelector("[data-shenlun-paper-coverage]")?.textContent?.trim() ?? "",
          continueText: document.querySelector("[data-shenlun-paper-continue]")?.textContent?.trim() ?? "",
        }))()`,
      );
      checkTrue(step, "本次会话覆盖 0/4", activePanel.coverage.includes("0/4"));
      checkTrue(step, "继续第 1 题", activePanel.continueText.includes("继续第 一 题"));
      checkTrue(
        step,
        "点击继续",
        await clickSelector(cdp, "[data-shenlun-paper-continue]"),
      );
      checkTrue(
        step,
        "回到 q1 会话",
        await waitForCondition(
          cdp,
          `location.pathname === "/shenlun/q/jiangsu-a-2025/q1" && location.search.includes("from=paper")`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "提交 q1",
        await submitQuestion(
          cdp,
          args.base,
          "/shenlun/q/jiangsu-a-2025/q1?from=paper",
          "整卷会话 E2E：南京与西安把文化资源转化为可体验的旅游产品。",
        ),
      );

      checkTrue(
        step,
        "回 Hub",
        await navigate(cdp, args.base, "/shenlun"),
      );
      checkTrue(
        step,
        "Hub 下一步为继续整卷",
        await waitForCondition(
          cdp,
          `(() => {
            const a = document.querySelector("[data-shenlun-next] a");
            const href = a?.getAttribute("href") || "";
            return href === "/shenlun/papers/jiangsu-a-2025" &&
              (document.querySelector("[data-shenlun-next]")?.textContent || "").includes("继续整卷");
          })()`,
          10_000,
        ),
      );
      check(
        step,
        "当前整卷指回 2025 会话",
        await evaluate<string | null>(
          cdp,
          'document.querySelector("[data-shenlun-current-paper]")?.getAttribute("data-shenlun-paper-id") ?? null',
        ),
        "jiangsu-a-2025",
      );
      check(
        step,
        "当前卷 CTA 为继续",
        await evaluate<string | null>(
          cdp,
          'document.querySelector("[data-shenlun-paper-cta]")?.getAttribute("data-shenlun-paper-cta") ?? null',
        ),
        "continue",
      );
    }

    // 12. 4 题本次会话覆盖 → 完成整卷 → Hub +1
    {
      const step = makeStep("/shenlun/papers/jiangsu-a-2025", "完成整卷与 Hub +1");
      steps.push(step);
      for (const questionId of ["q2", "q3", "q4"]) {
        checkTrue(
          step,
          `提交 ${questionId}`,
          await submitQuestion(
            cdp,
            args.base,
            `/shenlun/q/jiangsu-a-2025/${questionId}?from=paper`,
            `整卷会话 E2E：${questionId} 按题目要求完成作答。`,
          ),
        );
      }
      checkTrue(
        step,
        "回整卷概览",
        await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2025"),
      );
      checkTrue(
        step,
        "完成整卷按钮可用",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-paper-complete]") !== null',
          10_000,
        ),
      );
      const beforeComplete = await evaluate<{ coverage: string }>(
        cdp,
        `({ coverage: document.querySelector("[data-shenlun-paper-coverage]")?.textContent?.trim() ?? "" })`,
      );
      checkTrue(step, "本次会话覆盖 4/4", beforeComplete.coverage.includes("4/4"));
      checkTrue(
        step,
        "点击完成整卷",
        await clickSelector(cdp, "[data-shenlun-paper-complete]"),
      );
      checkTrue(
        step,
        "显示已完成",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-paper-completed]") !== null',
          10_000,
        ),
      );
      const stored = await evaluate<{
        active: Record<string, unknown>;
        completed: Record<string, { completedAt: number }>;
      }>(
        cdp,
        `(() => {
          const raw = localStorage.getItem("kg:shenlun-paper:v1");
          return raw ? JSON.parse(raw) : { active: {}, completed: {} };
        })()`,
      );
      checkTrue(
        step,
        "active 已清除",
        stored.active["jiangsu-a-2025"] === undefined,
      );
      checkTrue(
        step,
        "completed 有记录",
        stored.completed["jiangsu-a-2025"] !== undefined,
      );

      checkTrue(
        step,
        "回 Hub",
        await navigate(cdp, args.base, "/shenlun"),
      );
      checkTrue(
        step,
        "Hub 整卷会话完成 1/5",
        await waitForCondition(
          cdp,
          `(() => {
            const el = document.querySelector('[data-shenlun-kpi="papers"]');
            const text = el?.textContent?.replace(/\\s+/g, " ") || "";
            return text.includes("1") && text.includes("/ 5 套");
          })()`,
          10_000,
        ),
      );
      check(
        step,
        "完成后当前卷仍为 2025",
        await evaluate<string | null>(
          cdp,
          'document.querySelector("[data-shenlun-current-paper]")?.getAttribute("data-shenlun-paper-id") ?? null',
        ),
        "jiangsu-a-2025",
      );
      check(
        step,
        "完成后 CTA 为看题目进度",
        await evaluate<string | null>(
          cdp,
          'document.querySelector("[data-shenlun-paper-cta]")?.getAttribute("data-shenlun-paper-cta") ?? null',
        ),
        "review",
      );
      const copy = await evaluate<{ body: string }>(
        cdp,
        "({ body: document.body.innerText })",
      );
      checkTrue(
        step,
        "Hub 题型覆盖文案",
        copy.body.includes("题型覆盖") && !copy.body.includes("不并入整卷"),
      );
    }

    // 14. 2026 标签、列表 chip、h1 与 metadata（M24.10）
    {
      const step = makeStep("/shenlun/bank", "2026 标签与文案");
      steps.push(step);
      await setViewport(cdp, 1440, 900, 1);
      checkTrue(
        step,
        "打开 bank 筛选",
        await navigate(
          cdp,
          args.base,
          `/shenlun/bank?type=${encodeURIComponent("公文写作")}`,
        ),
      );
      checkTrue(
        step,
        "筛选 chip aria-current",
        await waitForCondition(
          cdp,
          `(() => {
            return [...document.querySelectorAll('a[aria-current="page"]')].some(
              (el) => (el.textContent || "").includes("公文写作"),
            );
          })()`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "bank 列表就绪",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-answer-origin="public-analysis"]\') !== null',
          10_000,
        ),
      );
      const bankCopy = await evaluate<{ body: string; chip: boolean }>(
        cdp,
        `(() => ({
          body: document.body.innerText,
          chip: document.querySelector('[data-shenlun-answer-origin="public-analysis"]') !== null,
        }))()`,
      );
      checkTrue(step, "bank 不再出现提出对策 0", !bankCopy.body.includes("提出对策"));
      checkTrue(step, "bank 有公开解析 chip", bankCopy.chip);

      checkTrue(
        step,
        "提交 2026 Q1",
        await submitQuestion(
          cdp,
          args.base,
          "/shenlun/q/jiangsu-a-2026/q1",
          "2026 标签 E2E：按材料概括六地文旅融合的做法。",
        ),
      );
      const labels = await evaluate<{ buttons: string[]; h1: string }>(
        cdp,
        `(() => ({
          buttons: [...document.querySelectorAll("button")].map((b) => (b.textContent || "").trim()),
          h1: document.querySelector("h1")?.textContent?.trim() ?? "",
        }))()`,
      );
      checkTrue(
        step,
        "2026 参考显示改写标签",
        labels.buttons.some((text) => text.includes("小马哥方法·改写")) &&
          labels.buttons.some((text) => text.includes("白鹭方法·改写")),
      );
      checkTrue(
        step,
        "不再把粉笔组织名当官方标签",
        !labels.buttons.includes("粉笔·小马哥") &&
          !labels.buttons.includes("粉笔·白鹭"),
      );
      checkTrue(
        step,
        "单题 h1 是题干",
        labels.h1.length > 0 && !labels.h1.includes("江苏 A · 第"),
      );

      checkTrue(
        step,
        "打开 2025 整卷",
        await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2025"),
      );
      const title = await evaluate<string>(cdp, "document.title");
      checkTrue(step, "paper title 用试卷名", title.includes("2025 年江苏省考申论 A 卷"));
      checkTrue(step, "paper title 不用 paperId", !title.includes("jiangsu-a-2025"));
    }

    // 15. 目标卷、计划映射、复习入口与 2025-only 错题标签（M24.9）
    {
      const step = makeStep("/shenlun/papers/jiangsu-a-2025", "目标卷与复习入口");
      steps.push(step);
      checkTrue(
        step,
        "打开 2025 整卷",
        await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2025"),
      );
      checkTrue(
        step,
        "设 2025 为目标卷",
        await waitForCondition(
          cdp,
          `(() => {
            const button = document.querySelector("[data-shenlun-set-target]");
            return button instanceof HTMLButtonElement && !button.disabled;
          })()`,
          10_000,
        ) && (await clickSelector(cdp, "[data-shenlun-set-target]")),
      );
      checkTrue(
        step,
        "显示已设为目标卷",
        await waitForCondition(
          cdp,
          `(document.querySelector("[data-shenlun-set-target]")?.textContent || "").includes("已设为目标卷")`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "打开 slm-17",
        await navigate(cdp, args.base, "/shenlun/method/slm-17"),
      );
      checkTrue(
        step,
        "计划第 4 周跟随 2025",
        await waitForCondition(
          cdp,
          `document.querySelector('a[href^="/shenlun/q/jiangsu-a-2025/q1"]') !== null`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "打开 2026 整卷",
        await navigate(cdp, args.base, "/shenlun/papers/jiangsu-a-2026"),
      );
      checkTrue(
        step,
        "切 2026 为目标卷",
        await waitForCondition(
          cdp,
          `(() => {
            const button = document.querySelector("[data-shenlun-set-target]");
            return button instanceof HTMLButtonElement && !button.disabled;
          })()`,
          10_000,
        ) && (await clickSelector(cdp, "[data-shenlun-set-target]")),
      );
      checkTrue(
        step,
        "回 slm-17 检查 2026",
        await navigate(cdp, args.base, "/shenlun/method/slm-17"),
      );
      checkTrue(
        step,
        "计划第 4 周跟随 2026",
        await waitForCondition(
          cdp,
          `document.querySelector('a[href^="/shenlun/q/jiangsu-a-2026/q1"]') !== null`,
          10_000,
        ),
      );

      checkTrue(
        step,
        "回 Hub",
        await navigate(cdp, args.base, "/shenlun"),
      );
      checkTrue(
        step,
        "Hub 当前卷就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-current-paper]") !== null',
          10_000,
        ),
      );
      const hub = await evaluate<{ body: string; currentPaper: string | null; cta: string | null }>(
        cdp,
        `(() => ({
          body: document.body.innerText,
          currentPaper: document.querySelector("[data-shenlun-current-paper]")?.getAttribute("data-shenlun-paper-id") ?? null,
          cta: document.querySelector("[data-shenlun-paper-cta]")?.getAttribute("data-shenlun-paper-cta") ?? null,
        }))()`,
      );
      check(
        step,
        "completed 仍优先于 target",
        hub.currentPaper,
        "jiangsu-a-2025",
      );
      check(step, "完成后 CTA 仍为 review", hub.cta, "review");

      checkTrue(
        step,
        "打开复盘错题本",
        await navigate(cdp, args.base, "/shenlun/review?tab=errors"),
      );
      checkTrue(
        step,
        "复盘页错题本就绪",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("2025 卷 A–H") && document.body.innerText.includes("非跨卷")',
          10_000,
        ),
      );
      const reviewBody = await evaluate<string>(
        cdp,
        "document.body.innerText",
      );
      checkTrue(
        step,
        "复盘页错题本标注 2025 / 非跨卷",
        reviewBody.includes("2025 卷 A–H") && reviewBody.includes("非跨卷"),
      );

      checkTrue(
        step,
        "复习中心 query 筛选",
        await navigate(
          cdp,
          args.base,
          "/tutorials/review?tutorial=shenlun-fangfa&tab=note",
        ),
      );
      checkTrue(
        step,
        "ReviewCenter 应用 tutorial + tab",
        await waitForCondition(
          cdp,
          `(() => {
            const select = document.querySelector("[data-review-tutorial-filter]");
            const active = document.querySelector('[data-review-tab][aria-pressed="true"]');
            return select instanceof HTMLSelectElement &&
              select.value === "shenlun-fangfa" &&
              (active?.textContent || "").includes("我的笔记");
          })()`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "打开教程首页",
        await navigate(cdp, args.base, "/tutorials"),
      );
      checkTrue(
        step,
        "教程首页复习汇总就绪",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("全部教程：待复习")',
          10_000,
        ),
      );
      const tutorialBody = await evaluate<string>(cdp, "document.body.innerText");
      checkTrue(step, "教程首页复习汇总含全部教程", tutorialBody.includes("全部教程：待复习"));
      checkTrue(step, "教程首页仍不显示申论卡", !tutorialBody.includes("申论方法论"));
    }

    // 16. 1024 方法论目录收起与正文宽度（M24.11）
    {
      const step = makeStep("/shenlun/method/slm-04", "1024 方法论阅读宽度");
      steps.push(step);
      await setViewport(cdp, 1024, 768, 1);
      checkTrue(
        step,
        "打开 slm-04",
        await navigate(cdp, args.base, "/shenlun/method/slm-04"),
      );
      checkTrue(
        step,
        "正文就绪",
        await waitForCondition(
          cdp,
          'document.querySelector(".tutorial-reader") !== null',
          10_000,
        ),
      );
      const methodLayout = await evaluate<{
        outlineVisible: boolean;
        drawerButton: boolean;
        width: number;
      }>(
        cdp,
        `(() => {
          const outline = document.querySelector("[data-reader-outline]");
          const drawer = document.querySelector('[aria-label="打开教程目录"]');
          const reader = document.querySelector(".tutorial-reader");
          return {
            outlineVisible: outline instanceof HTMLElement && outline.offsetParent !== null,
            drawerButton: drawer instanceof HTMLElement && drawer.offsetParent !== null,
            width: reader ? Math.round(reader.getBoundingClientRect().width) : 0,
          };
        })()`,
      );
      check(step, "方法论 1024 目录收起", methodLayout.outlineVisible, false);
      checkTrue(step, "方法论 1024 有目录按钮", methodLayout.drawerButton);
      checkTrue(step, "方法论 1024 正文 ≥560", methodLayout.width >= 560);
      metrics.methodReader1024 = methodLayout.width;

      checkTrue(
        step,
        "打开旧申论页",
        await navigate(cdp, args.base, "/tutorials/shenlun/c2-p1"),
      );
      await sleep(500);
      const legacyOutline = await evaluate<boolean>(
        cdp,
        `(() => {
          const outline = document.querySelector("[data-reader-outline]");
          return outline instanceof HTMLElement && outline.offsetParent !== null;
        })()`,
      );
      checkTrue(step, "其他教程 1024 仍显示目录", legacyOutline);
      checkTrue(
        step,
        "旧路由迁移提示",
        (await evaluate<string>(cdp, "document.body.innerText")).includes("申论已迁移到"),
      );
    }

    // 17. 大作文专项 / 句库 / 作答前提纲（M26）
    {
      const step = makeStep("/shenlun/essay", "大作文专项与句库");
      steps.push(step);
      await setViewport(cdp, 1440, 1000, 1);

      checkTrue(
        step,
        "打开大作文专项",
        await navigate(cdp, args.base, "/shenlun/essay"),
      );
      checkTrue(
        step,
        "大作文页就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-essay-page]") !== null',
          10_000,
        ),
      );
      // 等客户端 hydration：卡片和年份按钮在 SSR 里已存在，
      // 但 onClick 还没挂上时点击会静默丢失。
      await sleep(600);
      check(
        step,
        "6 张提纲卡",
        await evaluate<number>(
          cdp,
          'document.querySelectorAll("[data-shenlun-essay-card]").length',
        ),
        6,
      );

      await sleep(500);
      checkTrue(
        step,
        "展开 2025 提纲",
        await clickSelector(cdp, '[data-shenlun-essay-toggle="2025"]'),
      );
      checkTrue(
        step,
        "提纲表单出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-essay-panel="2025"]\') !== null',
          5_000,
        ),
      );
      checkTrue(
        step,
        "填写 2025 提纲",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const root = document.querySelector('[data-shenlun-essay-panel="2025"]');
            if (!root) return false;
            const setVal = (el, value) => {
              const proto = el.tagName === 'SELECT'
                ? HTMLSelectElement.prototype
                : el.tagName === 'TEXTAREA'
                  ? HTMLTextAreaElement.prototype
                  : HTMLInputElement.prototype;
              Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
              el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
            };
            setVal(root.querySelector('[data-shenlun-essay-field="theme"]'), '单主题多维度');
            setVal(root.querySelector('[data-shenlun-essay-field="title"]'), '以文化创新创造，激活新质生产力动能');
            setVal(root.querySelector('[data-shenlun-essay-field="thesis"]'), '唯有激发文化创新创造活力，方能赋能新质生产力、助力奋进新征程。');
            setVal(root.querySelector('[data-shenlun-essay-field="point-1"]'), '以资源活化固本，让文化创新有根可依。');
            setVal(root.querySelector('[data-shenlun-essay-field="point-2"]'), '以融合创新强筋，让新质生产力有势可乘。');
            setVal(root.querySelector('[data-shenlun-essay-field="point-3"]'), '以机制创新聚力，让创造活力有渠可泄。');
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "提纲已填状态",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("已填提纲")',
          5_000,
        ),
      );

      checkTrue(
        step,
        "刷新大作文专项",
        await navigate(cdp, args.base, "/shenlun/essay"),
      );
      checkTrue(
        step,
        "刷新后提纲仍在",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("已填提纲") && document.querySelector(\'[data-shenlun-essay-kpi="outline"]\')?.innerText.includes("1")',
          10_000,
        ),
      );
      checkTrue(
        step,
        "刷新后重新展开",
        await clickSelector(cdp, '[data-shenlun-essay-toggle="2025"]'),
      );
      checkTrue(
        step,
        "重新展开表单",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-essay-panel="2025"]\') !== null',
          5_000,
        ),
      );
      checkTrue(
        step,
        "对照参考",
        await clickSelector(cdp, '[data-shenlun-essay-reference-toggle="2025"]'),
      );
      checkTrue(
        step,
        "参考提纲展开",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-essay-reference="2025"]\')?.innerText.includes("以文化创新创造") === true',
          5_000,
        ),
      );
      check(
        step,
        "去写全文链接",
        await evaluate<string | null>(
          cdp,
          `document.querySelector('[data-shenlun-essay-write="2025"]')?.getAttribute("href") ?? null`,
        ),
        "/shenlun/q/jiangsu-a-2025/q4",
      );

      checkTrue(
        step,
        "展开 2024 提纲",
        await clickSelector(cdp, '[data-shenlun-essay-toggle="2024"]'),
      );
      checkTrue(
        step,
        "2024 表单出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-essay-panel="2024"]\') !== null',
          5_000,
        ),
      );
      checkTrue(
        step,
        "填写 2024 提纲",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const root = document.querySelector('[data-shenlun-essay-panel="2024"]');
            if (!root) return false;
            const setVal = (el, value) => {
              const proto = el.tagName === 'SELECT'
                ? HTMLSelectElement.prototype
                : el.tagName === 'TEXTAREA'
                  ? HTMLTextAreaElement.prototype
                  : HTMLInputElement.prototype;
              Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
              el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
            };
            setVal(root.querySelector('[data-shenlun-essay-field="theme"]'), '双主题 AB');
            setVal(root.querySelector('[data-shenlun-essay-field="title"]'), '以书香涵养人生 以阅读照亮未来');
            setVal(root.querySelector('[data-shenlun-essay-field="thesis"]'), '诗书满腹方能拓展人生，全民阅读才能引领未来。');
            setVal(root.querySelector('[data-shenlun-essay-field="point-1"]'), '诗书满腹，拓展人生的宽度与厚度。');
            setVal(root.querySelector('[data-shenlun-essay-field="point-2"]'), '全民阅读，提升国家的软实力与凝聚力。');
            setVal(root.querySelector('[data-shenlun-essay-field="point-3"]'), '以个体之读带动全民之读，让书香成为中国式现代化的底色。');
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "2024 提纲已填",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-essay-panel="2024"]\') !== null && document.body.innerText.includes("已填提纲")',
          5_000,
        ),
      );

      checkTrue(
        step,
        "打开句库",
        await navigate(cdp, args.base, "/shenlun/sentences"),
      );
      checkTrue(
        step,
        "句库就绪",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-sentence-page]") !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "句库 ≥50 条",
        (await evaluate<number>(
          cdp,
          'document.querySelectorAll("[data-shenlun-sentence]").length',
        )) >= 50,
      );
      // 等客户端 hydration 完成，避免原生 setter 触发不到 React onChange。
      await sleep(800);
      checkTrue(
        step,
        "搜索压舱石",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const el = document.querySelector('[data-shenlun-sentence-search]');
            if (!(el instanceof HTMLInputElement)) return false;
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(el, '压舱石');
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "搜索结果只剩 1 条",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-sentence-count]")?.innerText.includes("1") === true && document.querySelectorAll("[data-shenlun-sentence]").length === 1',
          5_000,
        ),
      );

      checkTrue(
        step,
        "打开 2024 Q4",
        await navigate(cdp, args.base, ESSAY_PATH_2024),
      );
      checkTrue(
        step,
        "作答前提纲面板出现",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-outline-question-key="jiangsu-a-2024/q4"]\') !== null',
          10_000,
        ),
      );
      checkTrue(
        step,
        "作答页 hydrate 完成",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-ready="true"]\') !== null',
          25_000,
        ),
      );
      checkTrue(
        step,
        "共享提纲已填且自动收起",
        await waitForCondition(
          cdp,
          `(() => {
            const panel = document.querySelector("[data-shenlun-outline]");
            return panel?.getAttribute("data-shenlun-outline-open") === "false" &&
              (panel.textContent || "").includes("已列提纲");
          })()`,
          15_000,
        ),
      );
      checkTrue(
        step,
        "展开作答提纲",
        await clickSelector(cdp, "[data-shenlun-outline-toggle]"),
      );
      checkTrue(
        step,
        "共享标题回填",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-outline-field="title"]')?.value === '以书香涵养人生 以阅读照亮未来'`,
          5_000,
        ),
      );
      checkTrue(
        step,
        "开始写正文",
        await clickSelector(cdp, "[data-shenlun-outline-start]"),
      );
      checkTrue(
        step,
        "焦点进入作答框",
        await waitForCondition(
          cdp,
          `document.activeElement?.getAttribute("aria-label")?.includes("题作答") === true`,
          5_000,
        ),
      );
    }

    // 18. 模板工坊 + 套到作答提纲（M27）
    {
      const step = makeStep("/shenlun/template", "模板工坊与套提纲");
      steps.push(step);
      await setViewport(cdp, 1440, 1000, 1);

      checkTrue(
        step,
        "打开模板工坊",
        await navigate(
          cdp,
          args.base,
          "/shenlun/template?question=jiangsu-a-2024%2Fq4",
        ),
      );
      checkTrue(
        step,
        "模板工坊就绪",
        await waitForCondition(
          cdp,
          `document.querySelectorAll('[data-shenlun-template-option]').length === 4 &&
            document.querySelectorAll('[data-shenlun-template-field]').length === 7`,
          15_000,
        ),
      );
      check(
        step,
        "默认题目为 2024 Q4",
        await evaluate<string | null>(
          cdp,
          `document.querySelector('[data-shenlun-template-question]')?.value ?? null`,
        ),
        "jiangsu-a-2024/q4",
      );
      checkTrue(
        step,
        "切换到双主题 AB",
        await clickSelector(cdp, '[data-shenlun-template-option="dual-ab"]'),
      );
      await sleep(400);
      checkTrue(
        step,
        "AB 模板已选中",
        await waitForCondition(
          cdp,
          `document.querySelector('[data-shenlun-template-option="dual-ab"]')?.getAttribute("aria-pressed") === "true"`,
          5_000,
        ),
      );

      checkTrue(
        step,
        "填写 AB 模板槽位",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const setVal = (el, value) => {
              const proto = el.tagName === 'TEXTAREA'
                ? HTMLTextAreaElement.prototype
                : HTMLInputElement.prototype;
              Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
              el.dispatchEvent(new Event('input', { bubbles: true }));
            };
            const set = (id, value) => {
              const el = document.querySelector('[data-shenlun-template-field="' + id + '"]');
              if (!el) return false;
              setVal(el, value);
              return true;
            };
            const ok = [
              set('title', '以书香涵养人生 以阅读照亮未来'),
              set('thesis', '诗书满腹方能拓展人生，全民阅读才能引领未来。'),
              set('point-1', '诗书满腹，拓展人生的宽度与厚度。'),
              set('point-2', '全民阅读，提升国家的软实力与凝聚力。'),
              set('point-3', '以个体之读带动全民之读，让书香成为中国式现代化的底色。'),
            ];
            ['m8-p2','m8-p3','m8-p4'].forEach((value, index) => {
              const el = document.querySelector('[data-shenlun-template-basis="point-' + (index + 1) + '"]');
              if (el) setVal(el, value);
            });
            return ok.every(Boolean);
          })()`,
        ),
      );
      checkTrue(
        step,
        "必填项已填完",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("必填项已填完")',
          5_000,
        ),
      );

      checkTrue(
        step,
        "填写模板名称",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const el = document.querySelector('[data-shenlun-template-name]');
            if (!(el instanceof HTMLInputElement)) return false;
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(el, '我的 AB 模板 v1');
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          })()`,
        ),
      );
      checkTrue(
        step,
        "保存模板",
        await clickSelector(cdp, "[data-shenlun-template-save]"),
      );
      checkTrue(
        step,
        "我的模板出现",
        await waitForCondition(
          cdp,
          'document.querySelectorAll("[data-shenlun-template-saved]").length === 1',
          5_000,
        ),
      );

      checkTrue(
        step,
        "提纲存储就绪",
        await waitForCondition(
          cdp,
          `(() => {
            const button = document.querySelector("[data-shenlun-template-apply]");
            return button instanceof HTMLButtonElement && !button.disabled;
          })()`,
          10_000,
        ),
      );
      checkTrue(
        step,
        "套到本题提纲",
        await clickSelector(cdp, "[data-shenlun-template-apply]"),
      );
      await sleep(200);
      if (
        await evaluate<boolean>(
          cdp,
          'document.querySelector("[data-shenlun-template-confirm-apply]") !== null',
        )
      ) {
        await clickSelector(cdp, "[data-shenlun-template-confirm-apply]");
      }
      checkTrue(
        step,
        "套用成功",
        await waitForCondition(
          cdp,
          'document.body.innerText.includes("已套到本题提纲")',
          5_000,
        ),
      );
      checkTrue(
        step,
        "提纲已写入本机",
        await evaluate<boolean>(
          cdp,
          `(() => {
            const raw = localStorage.getItem("kg:shenlun-essay-outline:v1");
            return typeof raw === "string" && raw.includes("以书香涵养人生");
          })()`,
        ),
      );

      checkTrue(
        step,
        "打开 2024 Q4 作答页",
        await navigate(cdp, args.base, ESSAY_PATH_2024),
      );
      checkTrue(
        step,
        "作答页 hydrate 完成",
        await waitForCondition(
          cdp,
          'document.querySelector(\'[data-shenlun-ready="true"]\') !== null',
          25_000,
        ),
      );
      checkTrue(
        step,
        "提纲已填并收起",
        await waitForCondition(
          cdp,
          `(() => {
            const panel = document.querySelector('[data-shenlun-outline-question-key="jiangsu-a-2024/q4"]');
            return panel?.getAttribute("data-shenlun-outline-open") === "false";
          })()`,
          15_000,
        ),
      );
      checkTrue(
        step,
        "展开作答提纲",
        await clickSelector(cdp, "[data-shenlun-outline-toggle]"),
      );
      checkTrue(
        step,
        "模板下拉出现",
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-outline-template]") !== null',
          5_000,
        ),
      );
      checkTrue(
        step,
        "我的模板可在作答页选择",
        await evaluate<boolean>(
          cdp,
          `[...document.querySelectorAll('[data-shenlun-outline-template] option')].some(
            (option) => option.textContent?.includes("我的 AB 模板 v1"),
          )`,
        ),
      );
      check(
        step,
        "作答页标题来自模板",
        await evaluate<string | null>(
          cdp,
          `document.querySelector('[data-shenlun-outline-field="title"]')?.value ?? null`,
        ),
        "以书香涵养人生 以阅读照亮未来",
      );
    }

    // 19. 运行时边界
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
