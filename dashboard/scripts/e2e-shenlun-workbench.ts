#!/usr/bin/env node
/**
 * M63 小题方法工作台 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun-workbench -- --base=http://127.0.0.1:3107 \
 *     --out=/tmp/e2e-workbench.json
 *
 * 覆盖：
 *  - 江苏 Q1：审题 6 约束 → 找点 5 条 → 命中统计；材料每段只渲染一次
 *  - 江苏 Q3：工作台 assembled → handoff → 作答页 textarea 回填；不生成 attempt
 *  - 江苏 Q1：复盘 A1/B2 → 显式同步错题本；刷新后不累加
 *  - 浙江 Q1：单版本复盘说明；不伪造小马哥/白鹭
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
const WORKBENCH_KEY = "kg:shenlun-method-workbench:v1";
const SHENLUN_KEY = "kg:shenlun:v1";
const HUB_ERRORS_KEY = "kg:shenlun-hub:v1:errors";
const HANDOFF_KEY = "kg:shenlun-draft-handoff:v1";
const MODEL_MANIFEST = path.resolve(
  process.cwd(),
  "content/shenlun/method-models/manifest.json",
);

function readModelCountByProvince(prefix: string, fallback: number): number {
  try {
    const manifest = JSON.parse(readFileSync(MODEL_MANIFEST, "utf8")) as {
      models?: Array<{ paperId?: string }>;
    };
    const count = (manifest.models ?? []).filter((model) =>
      model.paperId?.startsWith(prefix),
    ).length;
    return count > 0 ? count : fallback;
  } catch {
    return fallback;
  }
}

function readTotalModelCount(): number {
  try {
    const manifest = JSON.parse(readFileSync(MODEL_MANIFEST, "utf8")) as {
      models?: unknown[];
    };
    return manifest.models?.length ?? 12;
  } catch {
    return 12;
  }
}

const JIANGSU_MODEL_COUNT = readModelCountByProvince("jiangsu-a-", 10);
const ZHEJIANG_MODEL_COUNT = readModelCountByProvince("zhejiang-a-", 10);
const TOTAL_MODEL_COUNT = readTotalModelCount();

function parseArgs(argv: string[]): Args {
  const args: Args = {
    base: "http://127.0.0.1:3107",
    out: "/tmp/e2e-workbench.json",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg?.startsWith("--base=")) args.base = arg.slice("--base=".length);
    else if (arg?.startsWith("--out=")) args.out = arg.slice("--out=".length);
    else throw new Error(`未知参数：${String(arg)}`);
  }
  return args;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

class Cdp {
  private nextId = 0;
  private pending = new Map<number, Pending>();
  private listeners = new Map<string, Set<(params: unknown) => void>>();
  private ws: WebSocket;

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (event) => {
      const payload = JSON.parse(String(event.data)) as {
        id?: number;
        result?: unknown;
        error?: { message?: string };
        method?: string;
        params?: unknown;
      };
      if (payload.id !== undefined) {
        const entry = this.pending.get(payload.id);
        if (!entry) return;
        this.pending.delete(payload.id);
        if (payload.error) {
          entry.reject(new Error(payload.error.message ?? "CDP error"));
        } else {
          entry.resolve(payload.result);
        }
        return;
      }
      if (payload.method) {
        const handlers = this.listeners.get(payload.method);
        if (handlers) for (const handler of handlers) handler(payload.params);
      }
    });
  }

  send<T = unknown>(
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
      });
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
      const lines = readFileSync(portFile, "utf8").trim().split("\n");
      const port = Number(lines[0]);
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

function checkAtMost(
  step: Step,
  name: string,
  actual: number,
  max: number,
): void {
  const pass = Number.isFinite(actual) && actual <= max;
  step.assertions.push({ name, expected: `≤${max}`, actual, pass });
  if (!pass) step.pass = false;
}

async function navigate(
  cdp: Cdp,
  base: string,
  pagePath: string,
): Promise<boolean> {
  const expectedPath = new URL(`${base}${pagePath}`).pathname;
  await cdp.send("Page.navigate", { url: `${base}${pagePath}` });
  return waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(expectedPath)} && document.readyState === "complete"`,
    15_000,
  );
}

async function clickSelector(cdp: Cdp, selector: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const el = nodes.find((node) => !node.closest("[hidden]")) ?? nodes[0];
      if (!(el instanceof HTMLElement)) return false;
      el.click();
      return true;
    })()`,
  );
}

async function clickByText(
  cdp: Cdp,
  selector: string,
  text: string,
): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const el = nodes.find((node) => !node.closest("[hidden]") && (node.textContent || "").includes(${JSON.stringify(text)})) ?? nodes.find((node) => (node.textContent || "").includes(${JSON.stringify(text)}));
      if (!(el instanceof HTMLElement)) return false;
      el.click();
      return true;
    })()`,
  );
}

async function setInput(
  cdp: Cdp,
  selector: string,
  value: string,
): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const el = nodes.find((node) => !node.closest("[hidden]")) ?? nodes[0];
      if (!(el instanceof HTMLInputElement)) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      if (!setter) return false;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`,
  );
}

async function setSelect(
  cdp: Cdp,
  selector: string,
  value: string,
): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const el = nodes.find((node) => !node.closest("[hidden]")) ?? nodes[0];
      if (!(el instanceof HTMLSelectElement)) return false;
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event("change", { bubbles: true }));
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

async function writeStorage(
  cdp: Cdp,
  key: string,
  value: string,
): Promise<void> {
  await evaluate(
    cdp,
    `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)})`,
  );
}

async function clearStorage(cdp: Cdp, key: string): Promise<void> {
  await evaluate(
    cdp,
    `localStorage.removeItem(${JSON.stringify(key)})`,
  );
}

/** Next 的流式 SSR 会在 body 下留一个 hidden 的 S:1 外壳；查询时过滤 hidden，不要手动删除节点。 */

function workbenchStore(state: Record<string, unknown>): string {
  return JSON.stringify({
    schemaVersion: 1,
    workbenches: { [String(state.questionKey)]: state },
  });
}

function reviewState(
  questionKey: string,
  methodVersion: string,
  statuses: Record<string, string>,
  causes: Record<string, string>,
  assembled = "",
  allStages = false,
): Record<string, unknown> {
  const now = Date.now();
  return {
    schemaVersion: 1,
    questionKey,
    methodVersion,
    stage: "review",
    audit: {
      fields: {
        questionType: "",
        object: "",
        scope: "",
        form: "",
        score: "",
        wordLimit: "",
      },
      submitted: allStages,
    },
    find: { picks: [], submitted: allStages, hintLevel: allStages ? 2 : 0 },
    group: { buckets: [], submitted: allStages, hintLevel: allStages ? 2 : 0 },
    write: { sentences: {}, assembled, checksRun: Boolean(assembled) },
    review: { statuses, causes, submitted: true },
    startedAt: now,
    updatedAt: now,
    completedAt: now,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }
  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-workbench-${process.pid}`,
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
      (response) => response.json() as Promise<{ webSocketDebuggerUrl: string }>,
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
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on("Network.requestWillBeSent", (params) => {
      const entry = params as {
        request?: { url?: string; method?: string };
      };
      const url = entry.request?.url ?? "";
      const method = entry.request?.method ?? "GET";
      if (url.startsWith("data:") || url.startsWith("blob:")) return;
      if (url.startsWith("ws://") || url.startsWith("wss://")) return;
      if (!url.startsWith(args.base)) {
        externalRequests.push(url);
        return;
      }
      if (method !== "GET") nonGetRequests.push(`${method} ${url}`);
    });
    cdp.on("Runtime.consoleAPICalled", (params) => {
      const entry = params as {
        type?: string;
        args?: Array<{
          value?: unknown;
          description?: string;
          className?: string;
          preview?: unknown;
        }>;
      };
      if (entry.type !== "error") return;
      consoleErrors.push(
        (entry.args ?? [])
          .map((item) => {
            if (typeof item.description === "string" && item.description) {
              return item.description;
            }
            if (item.value !== undefined) return String(item.value);
            if (item.preview !== undefined) return JSON.stringify(item.preview);
            return item.className ?? "";
          })
          .join(" ")
          .slice(0, 2000),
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

    // 0. 清空本机工作台/作答/错题本，避免旧状态干扰。
    const seed = makeStep("/overview", "清理本机状态");
    checkTrue(seed, "打开同源页面", await navigate(cdp, args.base, "/overview"));
    await clearStorage(cdp, WORKBENCH_KEY);
    await clearStorage(cdp, SHENLUN_KEY);
    await clearStorage(cdp, HUB_ERRORS_KEY);
    check(seed, "工作台 key 已清空", await readStorage(cdp, WORKBENCH_KEY), null);
    steps.push(seed);

    // 0.1 Hub 轻接入：零状态仍保留工作台入口，且高度不超预算。
    const hubZero = makeStep("/shenlun", "Hub 工作台入口");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    checkTrue(hubZero, "打开申论 Hub", await navigate(cdp, args.base, "/shenlun"));
    checkTrue(
      hubZero,
      "零状态工作台入口出现",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll("[data-shenlun-workbench-link]")].some((el) => !el.closest("[hidden]") && el.textContent?.includes("工作台 0/${JIANGSU_MODEL_COUNT}"))`,
        15_000,
      ),
    );
    check(
      hubZero,
      "入口指向目录",
      await evaluate<string | null>(
        cdp,
        '[...document.querySelectorAll("[data-shenlun-workbench-link]")].find((el) => !el.closest("[hidden]"))?.getAttribute("href") ?? null',
      ),
      "/shenlun/workbench",
    );
    checkAtMost(
      hubZero,
      "零状态高度 ≤2000",
      await (async () => {
        await waitForCondition(
          cdp,
          'document.querySelector("[data-shenlun-next][data-shenlun-zero=\\"true\\"]") !== null',
          15_000,
        );
        return evaluate<number>(
          cdp,
          "Math.round(document.documentElement.scrollHeight)",
        );
      })(),
      2000,
    );
    steps.push(hubZero);

    // 0.2 目录：12 个模型、题型/省份筛选、提出对策占位、同类题标签。
    const directory = makeStep("/shenlun/workbench", "工作台目录与筛选");
    checkTrue(
      directory,
      "打开工作台目录",
      await navigate(cdp, args.base, "/shenlun/workbench"),
    );
    checkTrue(
      directory,
      `${TOTAL_MODEL_COUNT} 张模型卡`,
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll("[data-workbench-directory-card]")].filter((el) => !el.closest("[hidden]")).length === ${TOTAL_MODEL_COUNT}`,
        15_000,
      ),
    );
    check(
      directory,
      "提出对策占位",
      await evaluate<boolean>(
        cdp,
        '[...document.querySelectorAll("[data-workbench-directory-no-real]")].some((el) => !el.closest("[hidden]"))',
      ),
      true,
    );
    // 等客户端 hydration：卡片/筛选按钮在 SSR 里已存在，
    // onClick 还没挂上时点击会静默丢失。
    await sleep(600);
    checkTrue(
      directory,
      "2026 Q1 同类题标签",
      await evaluate<boolean>(
        cdp,
        `[...document.querySelectorAll('[data-workbench-directory-card="jiangsu-a-2026/q1"]')].find((el) => !el.closest("[hidden]"))?.textContent?.includes("2025 江苏 A Q1 · 归纳概括")`,
      ),
    );
    checkTrue(
      directory,
      "全部覆盖行",
      await evaluate<boolean>(
        cdp,
        `(() => {
          const el = [...document.querySelectorAll("[data-workbench-coverage]")].find((node) => !node.closest("[hidden]"));
          return el?.getAttribute("data-workbench-coverage-total") === "43" &&
            el?.getAttribute("data-workbench-coverage-small") === "32" &&
            el?.getAttribute("data-workbench-coverage-modeled") === "${TOTAL_MODEL_COUNT}";
        })()`,
      ),
    );
    await clickSelector(cdp, '[data-workbench-directory-type="综合分析"]');
    await sleep(200);
    check(
      directory,
      "分析筛选 5 张",
      await evaluate<number>(
        cdp,
        '[...document.querySelectorAll("[data-workbench-directory-card]")].filter((el) => !el.closest("[hidden]")).length',
      ),
      5,
    );
    await clickSelector(cdp, '[data-workbench-directory-type="all"]');
    await clickSelector(cdp, '[data-workbench-directory-province="zhejiang-a"]');
    await sleep(200);
    check(
      directory,
      `浙江筛选 ${ZHEJIANG_MODEL_COUNT} 张`,
      await evaluate<number>(
        cdp,
        '[...document.querySelectorAll("[data-workbench-directory-card]")].filter((el) => !el.closest("[hidden]")).length',
      ),
      ZHEJIANG_MODEL_COUNT,
    );
    checkTrue(
      directory,
      "浙江覆盖行",
      await evaluate<boolean>(
        cdp,
        `(() => {
          const el = [...document.querySelectorAll("[data-workbench-coverage]")].find((node) => !node.closest("[hidden]"));
          return el?.getAttribute("data-workbench-coverage-total") === "15" &&
            el?.getAttribute("data-workbench-coverage-small") === "10" &&
            el?.getAttribute("data-workbench-coverage-modeled") === "${ZHEJIANG_MODEL_COUNT}";
        })()`,
      ),
    );
    await clickSelector(cdp, '[data-workbench-directory-province="all"]');
    await sleep(200);
    check(
      directory,
      `清除筛选后 ${TOTAL_MODEL_COUNT} 张`,
      await evaluate<number>(
        cdp,
        '[...document.querySelectorAll("[data-workbench-directory-card]")].filter((el) => !el.closest("[hidden]")).length',
      ),
      TOTAL_MODEL_COUNT,
    );
    steps.push(directory);

    // 1. 江苏 Q1：审题 → 找点
    const q1 = makeStep("/shenlun/workbench/jiangsu-a-2025/q1", "Q1 审题与找点");
    checkTrue(q1, "打开 Q1 工作台", await navigate(cdp, args.base, "/shenlun/workbench/jiangsu-a-2025/q1"));
    checkTrue(
      q1,
      "工作台就绪",
      await waitForCondition(
        cdp,
        '[...document.querySelectorAll("[data-shenlun-workbench]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-workbench-ready") === "1")',
        15_000,
      ),
    );
    check(
      q1,
      "5 个阶段",
      await evaluate<number>(cdp, '(() => { const root = [...document.querySelectorAll("[data-shenlun-workbench]")].find((el) => !el.closest("[hidden]")); return root ? root.querySelectorAll("[data-workbench-stage-nav] button").length : 0; })()'),
      5,
    );
    check(
      q1,
      "m1-p4 只渲染一次",
      await evaluate<number>(
        cdp,
        '(() => { const root = [...document.querySelectorAll("[data-shenlun-workbench]")].find((el) => !el.closest("[hidden]")); return root ? root.querySelectorAll(\'[data-shenlun-annotation-paragraph="m1-p4"]\').length : 0; })()',
      ),
      1,
    );
    await setSelect(cdp, "[data-workbench-card='audit'] select", "归纳概括");
    const auditInputs = await evaluate<number>(
      cdp,
      '(() => { const root = [...document.querySelectorAll("[data-shenlun-workbench]")].find((el) => !el.closest("[hidden]")); return root ? root.querySelectorAll("[data-workbench-card=\'audit\'] input").length : 0; })()',
    );
    check(q1, "审题 5 个输入", auditInputs, 5);
    await evaluate(
      cdp,
      `(() => {
        const root = [...document.querySelectorAll("[data-shenlun-workbench]")].find((el) => !el.closest("[hidden]"));
        const inputs = root ? [...root.querySelectorAll("[data-workbench-card='audit'] input")] : [];
        const values = ["资料 1–4", "文化创意与地方旅游融合的成效", "一段话", "20 分", "250 字"];
        for (let i = 0; i < inputs.length; i += 1) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
          if (setter && values[i]) {
            setter.call(inputs[i], values[i]);
            inputs[i].dispatchEvent(new Event("input", { bubbles: true }));
          }
        }
      })()`,
    );
    checkTrue(q1, "提交审题", await clickSelector(cdp, "[data-workbench-action='submit-audit']"));
    checkTrue(
      q1,
      "审题反馈出现",
      await waitForCondition(cdp, 'document.querySelector("[data-workbench-audit-feedback]") !== null', 5_000),
    );
    checkTrue(q1, "进入找点", await clickSelector(cdp, "[data-workbench-action='next-stage']"));
    checkTrue(
      q1,
      "找点区出现",
      await waitForCondition(cdp, 'document.querySelector("[data-workbench-card=\\"find\\"]") !== null', 5_000),
    );
    await evaluate(
      cdp,
      `(() => {
        const panel = document.querySelector("[data-workbench-candidate-panel]");
        if (panel) panel.open = true;
      })()`,
    );
    await sleep(150);
    checkTrue(
      q1,
      "自选要点入口",
      await evaluate<boolean>(
        cdp,
        'document.querySelector("[data-workbench-action=\\"add-manual-pick\\"]") !== null',
      ),
    );
    for (const candidateId of ["c-nj-1", "c-xa-2", "c-sx-1", "c-zg-1", "c-sz-1"]) {
      await evaluate(
        cdp,
        `(() => {
          const root = [...document.querySelectorAll("[data-shenlun-workbench]")].find((el) => !el.closest("[hidden]"));
          const card = root && root.querySelector('[data-workbench-candidate="${candidateId}"]');
          const btn = card && [...card.querySelectorAll("button")].find((node) => (node.textContent || "").includes("选入要点篮"));
          if (btn) btn.click();
        })()`,
      );
      await sleep(80);
    }
    checkTrue(q1, "提交找点", await clickSelector(cdp, "[data-workbench-action='submit-find']"));
    await sleep(300);
    checkTrue(
      q1,
      "命中 5 条",
      await evaluate<boolean>(
        cdp,
        `(() => { const root = [...document.querySelectorAll("[data-shenlun-workbench]")].find((el) => !el.closest("[hidden]")); return (root?.querySelector("[data-workbench-card='find']")?.textContent ?? "").includes("命中 5 条"); })()`,
      ),
    );
    steps.push(q1);

    // 1.1 目录回显：刚做过的 Q1 显示进行中。
    const directoryProgress = makeStep("/shenlun/workbench", "目录进度回显");
    checkTrue(
      directoryProgress,
      "回到目录",
      await navigate(cdp, args.base, "/shenlun/workbench"),
    );
    checkTrue(
      directoryProgress,
      "Q1 进行中",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll('[data-workbench-directory-card="jiangsu-a-2025/q1"]')].find((el) => !el.closest("[hidden]"))?.getAttribute("data-workbench-directory-status") === "in-progress"`,
        15_000,
      ),
    );
    steps.push(directoryProgress);

    // 1.2 完成一个工作台后，目录显示已完成；复盘页同类题用标签而非裸 key。
    const completed = reviewState(
      "jiangsu-a-2023/q2",
      "2026-11-19.1",
      {
        "q2-p1": "covered",
        "q2-p2": "covered",
        "q2-p3": "covered",
        "q2-p4": "covered",
        "q2-p5": "covered",
      },
      {},
      "这句话强调孝亲敬老，但尽孝方式应随时代而变；陪伴、尽忠、两全都是当代尽孝。",
      true,
    );
    const directoryCompleted = makeStep("/shenlun/workbench", "目录已完成与同类题标签");
    await navigate(cdp, args.base, "/overview");
    await writeStorage(cdp, WORKBENCH_KEY, workbenchStore(completed));
    checkTrue(
      directoryCompleted,
      "打开目录",
      await navigate(cdp, args.base, "/shenlun/workbench"),
    );
    checkTrue(
      directoryCompleted,
      "2023 Q2 已完成",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll('[data-workbench-directory-card="jiangsu-a-2023/q2"]')].find((el) => !el.closest("[hidden]"))?.getAttribute("data-workbench-directory-status") === "completed"`,
        15_000,
      ),
    );
    checkTrue(
      directoryCompleted,
      `完成计数 1/${TOTAL_MODEL_COUNT}`,
      await evaluate<boolean>(
        cdp,
        `document.body.textContent?.includes("1 / ${TOTAL_MODEL_COUNT} 已完成") === true`,
      ),
    );
    checkTrue(
      directoryCompleted,
      "打开 2023 Q2 复盘",
      await navigate(
        cdp,
        args.base,
        "/shenlun/workbench/jiangsu-a-2023/q2",
      ),
    );
    checkTrue(
      directoryCompleted,
      "同类题显示年份/省份/题型",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll("[data-workbench-next-question]")].filter((el) => !el.closest("[hidden]")).some((node) => (node.textContent ?? "").includes("2025 江苏 A Q2 · 综合分析"))`,
        15_000,
      ),
    );
    checkTrue(
      directoryCompleted,
      `Hub 工作台 1/${JIANGSU_MODEL_COUNT}`,
      await navigate(cdp, args.base, "/shenlun"),
    );
    checkTrue(
      directoryCompleted,
      "Hub 完成计数回显",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll("[data-shenlun-workbench-link]")].some((el) => !el.closest("[hidden]") && el.textContent?.includes("工作台 1/${JIANGSU_MODEL_COUNT}"))`,
        15_000,
      ),
    );
    steps.push(directoryCompleted);

    // 1.3 目录筛选：URL 初始筛选 + 计数联动。
    const filteredDirectory = makeStep(
      "/shenlun/workbench?province=zhejiang-a&type=综合分析",
      "目录筛选与 URL",
    );
    checkTrue(
      filteredDirectory,
      "打开筛选",
      await navigate(
        cdp,
        args.base,
        `/shenlun/workbench?province=zhejiang-a&type=${encodeURIComponent("综合分析")}`,
      ),
    );
    checkTrue(
      filteredDirectory,
      "省份筛选激活",
      await waitForCondition(
        cdp,
        `document.querySelector('[data-workbench-directory-province="zhejiang-a"]')?.getAttribute("aria-pressed") === "true"`,
        15_000,
      ),
    );
    checkTrue(
      filteredDirectory,
      "题型筛选激活",
      await evaluate<boolean>(
        cdp,
        `document.querySelector('[data-workbench-directory-type="综合分析"]')?.getAttribute("aria-pressed") === "true"`,
      ),
    );
    checkTrue(
      filteredDirectory,
      "只剩 1 题",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll("[data-workbench-directory-card]")].filter((el) => !el.closest("[hidden]")).length === 1`,
        5_000,
      ),
    );
    checkTrue(
      filteredDirectory,
      "筛选汇总 0/1",
      await waitForCondition(
        cdp,
        `[...document.querySelectorAll("[data-workbench-directory-summary]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-workbench-directory-summary") === "0/1")`,
        5_000,
      ),
    );
    steps.push(filteredDirectory);

    // 2. 江苏 Q3：assembled → handoff → 作答页
    const handoff = makeStep("/shenlun/workbench/jiangsu-a-2026/q3", "handoff 到作答页");
    const q3Sentences = {
      "b-js-format": "在“从秦制到中国标准”专题讲座上的总结\n各位领导、各位来宾、同志们：",
      "b-js-history": "一、讲座回顾了标准化历史，从秦朝书同文、车同轨、统一度量衡到明清官窑规制，展现三千年标准化积淀。",
      "b-js-role": "二、讲座阐释了标准化体系，ISO、IEC、ITU三大国际组织与国家标准化管理委员会等各司其职，标准是衔接技术、市场与全球治理的桥梁。",
      "b-js-jiangsu": "三、讲座介绍了江苏实践，南京政务服务、苏州智能制造、无锡物联网、徐州工程机械等案例，展现标准对高质量发展的赋能作用。",
      "b-js-close": "李教授还就标准化服务中小企业等问题逐一答疑。希望大家学标准、用标准、建标准，为质量强市建设贡献力量。谢谢大家！",
    };
    const q3Assembled = Object.values(q3Sentences).join("\n");
    const q3State = reviewState(
      "jiangsu-a-2026/q3",
      "2026-11-19.2",
      {},
      {},
      q3Assembled,
    );
    q3State.stage = "write";
    q3State.review = { statuses: {}, causes: {}, submitted: false };
    q3State.group = {
      buckets: [
        { bucketId: "b-js-format", label: "格式：标题＋称谓＋分条总结＋结束语", candidateIds: [] },
        { bucketId: "b-js-history", label: "回顾历史", candidateIds: ["c-js-h-1", "c-js-h-2"] },
        { bucketId: "b-js-role", label: "阐释作用", candidateIds: ["c-js-r-1", "c-js-r-2", "c-js-r-3"] },
        { bucketId: "b-js-jiangsu", label: "介绍江苏", candidateIds: ["c-js-j-1", "c-js-j-2"] },
        { bucketId: "b-js-close", label: "收束：致谢＋互动", candidateIds: ["c-js-c-1", "c-js-c-2", "c-js-c-3"] },
      ],
      submitted: true,
      hintLevel: 0,
    };
    q3State.write = {
      sentences: q3Sentences,
      assembled: q3Assembled,
      checksRun: true,
    };
    await navigate(cdp, args.base, "/overview");
    await writeStorage(cdp, WORKBENCH_KEY, workbenchStore(q3State));
    checkTrue(handoff, "打开 Q3 工作台", await navigate(cdp, args.base, "/shenlun/workbench/jiangsu-a-2026/q3"));
    checkTrue(
      handoff,
      "Q3 工作台就绪",
      await waitForCondition(
        cdp,
        '[...document.querySelectorAll("[data-shenlun-workbench]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-workbench-ready") === "1")',
        15_000,
      ),
    );
    checkTrue(
      handoff,
      "Q3 组装答案出现",
      await waitForCondition(
        cdp,
        '[...document.querySelectorAll("[data-workbench-assembled]")].some((el) => !el.closest("[hidden]"))',
        15_000,
      ),
    );
    checkTrue(
      handoff,
      "公文格式自检出现",
      await waitForCondition(
        cdp,
        '[...document.querySelectorAll("[data-workbench-format-check]")].some((el) => !el.closest("[hidden]"))',
        5_000,
      ),
    );
    checkTrue(handoff, "点击去作答页", await clickSelector(cdp, "[data-workbench-action='handoff']"));
    checkTrue(
      handoff,
      "跳转到作答页",
      await waitForCondition(cdp, 'location.pathname === "/shenlun/q/jiangsu-a-2026/q3"', 15_000),
    );
    await waitForCondition(
      cdp,
      `[...document.querySelectorAll("[data-shenlun-ready]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-shenlun-ready") === "true")`,
      15_000,
    );
    await waitForCondition(
      cdp,
      `[...document.querySelectorAll("[data-shenlun-handoff-notice]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-shenlun-handoff-notice") === "applied")`,
      15_000,
    );
    checkTrue(
      handoff,
      "作答页回填工作台草稿",
      await evaluate<boolean>(
        cdp,
        `(() => {
          const textarea = [...document.querySelectorAll('textarea[aria-label*="作答"]')].find((el) => !el.closest("[hidden]"));
          return textarea instanceof HTMLTextAreaElement && textarea.value.includes("专题讲座上的总结");
        })()`,
      ),
    );
    check(
      handoff,
      "handoff 提示 applied",
      await evaluate<string | null>(
        cdp,
        `(() => {
          const el = [...document.querySelectorAll("[data-shenlun-handoff-notice]")].find((node) => !node.closest("[hidden]"));
          return el?.getAttribute("data-shenlun-handoff-notice") ?? null;
        })()`,
      ),
      "applied",
    );
    const shenlunStore = await readStorage(cdp, SHENLUN_KEY);
    const parsedShenlun = shenlunStore ? JSON.parse(shenlunStore) : null;
    check(
      handoff,
      "未生成 attempt",
      Object.keys(parsedShenlun?.attempts ?? {}).length,
      0,
    );
    check(
      handoff,
      "handoff 已消费",
      await evaluate<string | null>(cdp, `sessionStorage.getItem("${HANDOFF_KEY}")`),
      null,
    );
    steps.push(handoff);

    // 3. 江苏 Q1：复盘错因 → 显式同步
    const sync = makeStep("/shenlun/workbench/jiangsu-a-2025/q1", "复盘错因同步");
    const q1Review = reviewState(
      "jiangsu-a-2025/q1",
      "2026-11-19.1",
      {
        "q1-p1": "partial",
        "q1-p2": "missed",
        "q1-p3": "covered",
        "q1-p4": "unverified",
        "q1-p5": "unverified",
      },
      { "q1-p1": "A1", "q1-p2": "B2", "q1-p3": "C1" },
      "南京：A；西安：B。",
    );
    await navigate(cdp, args.base, "/overview");
    await writeStorage(cdp, WORKBENCH_KEY, workbenchStore(q1Review));
    await clearStorage(cdp, HUB_ERRORS_KEY);
    checkTrue(sync, "打开 Q1 复盘", await navigate(cdp, args.base, "/shenlun/workbench/jiangsu-a-2025/q1"));
    checkTrue(
      sync,
      "Q1 复盘就绪",
      await waitForCondition(
        cdp,
        '[...document.querySelectorAll("[data-shenlun-workbench]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-workbench-ready") === "1")',
        15_000,
      ),
    );
    checkTrue(
      sync,
      "错因同步区出现",
      await waitForCondition(cdp, '[...document.querySelectorAll("[data-workbench-error-sync]")].some((el) => !el.closest("[hidden]"))', 15_000),
    );
    checkTrue(
      sync,
      "待同步 2 条",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector("[data-workbench-error-sync]")?.textContent ?? "").includes("待同步 2")`,
      ),
    );
    checkTrue(
      sync,
      "同步按钮就绪",
      await waitForCondition(
        cdp,
        'document.querySelector("[data-workbench-action=\\"sync-errors\\"]")?.disabled === false',
        5_000,
      ),
    );
    checkTrue(sync, "点击同步", await clickSelector(cdp, "[data-workbench-action='sync-errors']"));
    await sleep(1_200);
    const hubRaw = await readStorage(cdp, HUB_ERRORS_KEY);
    const hub = hubRaw ? JSON.parse(hubRaw) : null;
    check(
      sync,
      "错题本新增 2 条",
      Object.keys(hub?.entries ?? {}).length,
      2,
    );
    check(
      sync,
      "occurrences 仍为 1",
      Object.values(hub?.entries ?? {}).map(
        (entry) => (entry as { occurrences?: number }).occurrences,
      ),
      [1, 1],
    );
    checkTrue(
      sync,
      "按钮变为已收录",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector("[data-workbench-action='sync-errors']")?.textContent ?? "").includes("0 条")`,
      ),
    );
    steps.push(sync);

    // 4. 浙江 Q1：单版本复盘
    const single = makeStep("/shenlun/workbench/zhejiang-a-2026/q1", "浙江单版本复盘");
    const zjState = reviewState(
      "zhejiang-a-2026/q1",
      "2026-11-19.2",
      {},
      {},
      "“缺电大省”不再缺电 电力结构面貌一新",
    );
    await navigate(cdp, args.base, "/overview");
    await writeStorage(cdp, WORKBENCH_KEY, workbenchStore(zjState));
    checkTrue(single, "打开浙江 Q1", await navigate(cdp, args.base, "/shenlun/workbench/zhejiang-a-2026/q1"));
    checkTrue(
      single,
      "浙江复盘就绪",
      await waitForCondition(
        cdp,
        '[...document.querySelectorAll("[data-shenlun-workbench]")].some((el) => !el.closest("[hidden]") && el.getAttribute("data-workbench-ready") === "1")',
        15_000,
      ),
    );
    checkTrue(
      single,
      "复盘区出现",
      await waitForCondition(cdp, '[...document.querySelectorAll("[data-workbench-card=\\"review\\"]")].some((el) => !el.closest("[hidden]"))', 15_000),
    );
    checkTrue(
      single,
      "单版本说明",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector("[data-workbench-card='review']")?.textContent ?? "").includes("单版本")`,
      ),
    );
    checkTrue(
      single,
      "不伪造第二版",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector("[data-workbench-card='review']")?.textContent ?? "").includes("不伪造")`,
      ),
    );
    checkTrue(
      single,
      "格式点显示我的标题",
      await evaluate<boolean>(
        cdp,
        `(document.querySelector("[data-workbench-card='review']")?.textContent ?? "").includes("缺电大省")`,
      ),
    );
    steps.push(single);

    // 5. 运行时边界
    const runtime = makeStep("global", "运行时边界");
    check(runtime, "0 外部请求", externalRequests, []);
    check(runtime, "0 非 GET", nonGetRequests, []);
    check(runtime, "0 console error", consoleErrors, []);
    check(runtime, "0 页面异常", exceptions, []);
    steps.push(runtime);
  } finally {
    ws?.close();
    chrome.kill("SIGTERM");
    await sleep(200);
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  const assertions = steps.flatMap((step) => step.assertions);
  const failed = assertions.filter((assertion) => !assertion.pass);
  const report = {
    generatedAt: new Date().toISOString(),
    base: args.base,
    steps: steps.length,
    assertions: assertions.length,
    passed: assertions.length - failed.length,
    failed: failed.length,
    externalRequests,
    nonGetRequests,
    consoleErrors,
    exceptions,
    details: steps,
  };
  mkdirSync(path.dirname(args.out), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(
    `[e2e:shenlun-workbench] ${steps.length} 步 · ${assertions.length - failed.length}/${assertions.length} 断言`,
  );
  for (const step of steps.filter((entry) => !entry.pass)) {
    console.log(`✗ ${step.page} · ${step.step}`);
    for (const assertion of step.assertions.filter((entry) => !entry.pass)) {
      console.log(
        `  - ${assertion.name}: 期望 ${JSON.stringify(assertion.expected)}，实际 ${JSON.stringify(assertion.actual)}`,
      );
    }
  }
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`[e2e:shenlun-workbench] 失败：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
