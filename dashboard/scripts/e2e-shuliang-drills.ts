#!/usr/bin/env node
/**
 * M56.3 训练场 E2E（CDP，不引依赖，隔离临时 profile）
 *
 * 用法：
 *   npm run e2e:shuliang-drills -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m56/e2e-shuliang-drills.json
 *
 * 覆盖：
 *  - 4 个 tab；识别训练 10 题 → 结果 → 刷新后记录仍在；
 *  - 训练记录与页内记录分开（页内 wrong 只影响回炉数量）；
 *  - 错题回炉能取到页内最近一次答错的题；
 *  - 限时小测能开始、显示倒计时、答一题进入下一题；
 *  - 390px 无横向溢出。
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

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function drillKey(tutorial: string): string {
  return `kg:tutorial-drill:v1:${tutorial}`;
}

function pageKey(tutorial: string): string {
  return `kg:tutorial:v1:${tutorial}`;
}

function drillPath(tutorial: string): string {
  return `/tutorials/${tutorial}/drills`;
}

interface Args {
  base: string;
  out: string;
  tutorial: "shuliang" | "tuxing";
  wrongBlockId: string;
}

interface Assertion {
  name: string;
  expected: unknown;
  actual: unknown;
  pass: boolean;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out: string | null = null;
  let tutorial: "shuliang" | "tuxing" = "shuliang";
  let wrongBlockId: string | null = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg) continue;
    if (arg.startsWith("--base=")) {
      base = arg.slice("--base=".length).replace(/\/+$/u, "");
    } else if (arg === "--base") {
      const value = argv[index + 1];
      if (!value) throw new Error("--base 需要 URL");
      base = value.replace(/\/+$/u, "");
      index += 1;
    } else if (arg.startsWith("--out=")) {
      out = arg.slice("--out=".length);
    } else if (arg === "--out") {
      const value = argv[index + 1];
      if (!value) throw new Error("--out 需要文件路径");
      out = value;
      index += 1;
    } else if (arg.startsWith("--tutorial=")) {
      const value = arg.slice("--tutorial=".length);
      if (value !== "shuliang" && value !== "tuxing") {
        throw new Error(`--tutorial 只支持 shuliang/tuxing：${value}`);
      }
      tutorial = value;
    } else if (arg === "--tutorial") {
      const value = argv[index + 1];
      if (value !== "shuliang" && value !== "tuxing") {
        throw new Error(`--tutorial 只支持 shuliang/tuxing：${value ?? ""}`);
      }
      tutorial = value;
      index += 1;
    } else if (arg.startsWith("--wrong-block=")) {
      wrongBlockId = arg.slice("--wrong-block=".length);
    } else if (arg === "--wrong-block") {
      const value = argv[index + 1];
      if (!value) throw new Error("--wrong-block 需要 blockId");
      wrongBlockId = value;
      index += 1;
    }
  }
  if (!base.startsWith("http://") && !base.startsWith("https://")) {
    throw new Error(`--base 不是合法 URL：${base}`);
  }
  const defaultOut =
    tutorial === "tuxing"
      ? "docs/evidence/m60/e2e-tuxing-drills.json"
      : "docs/evidence/m56/e2e-shuliang-drills.json";
  const resolvedOut = out ?? defaultOut;
  return {
    base,
    out: path.isAbsolute(resolvedOut)
      ? resolvedOut
      : path.join(PROJECT_ROOT, resolvedOut),
    tutorial,
    wrongBlockId:
      wrongBlockId ??
      (tutorial === "tuxing" ? "tuxing-c1-p3-q01" : "shuliang-c1-p1-q01"),
  };
}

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
        if (message.error) {
          pending.reject(new Error(JSON.stringify(message.error)));
        } else {
          pending.resolve(message.result);
        }
        return;
      }
      if (message.method) {
        const handlers = this.listeners.get(message.method);
        if (handlers) for (const handler of handlers) handler(message.params);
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
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result?.value as T;
}

async function waitForEvent(
  cdp: Cdp,
  method: string,
  timeoutMs: number,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(new Error(`等待 ${method} 超时`));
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
  timeoutMs = 12_000,
): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await evaluate<boolean>(cdp, expression)) return true;
    await sleep(100);
  }
  return false;
}

async function waitForChrome(userDataDir: string): Promise<number> {
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  for (let index = 0; index < 150; index += 1) {
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, "utf8").trim().split("\n");
      const port = Number(lines[0]);
      if (Number.isInteger(port) && port > 0) return port;
    }
    await sleep(100);
  }
  throw new Error("Chrome 没有写出 DevToolsActivePort");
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
  await sleep(250);
}

async function clickText(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const target = [...document.querySelectorAll("button, a")].find((node) =>
        (node.textContent || "").trim() === ${JSON.stringify(text)}
      );
      if (!target) return false;
      target.click();
      return true;
    })()`,
  );
}

async function clickSelector(cdp: Cdp, selector: string, index = 0): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const nodes = document.querySelectorAll(${JSON.stringify(selector)});
      const target = nodes[${index}];
      if (!target) return false;
      target.click();
      return true;
    })()`,
  );
}

async function setViewport(
  cdp: Cdp,
  width: number,
  height: number,
): Promise<void> {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(200);
}

function check(
  assertions: Assertion[],
  name: string,
  actual: unknown,
  expected: unknown,
): void {
  assertions.push({
    name,
    expected,
    actual,
    pass: JSON.stringify(actual) === JSON.stringify(expected),
  });
}

function checkTrue(
  assertions: Assertion[],
  name: string,
  actual: boolean,
): void {
  assertions.push({ name, expected: true, actual, pass: actual === true });
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }
  const assertions: Assertion[] = [];
  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-m56-${process.pid}`,
  );
  rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 });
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
      ws?.addEventListener("error", () => reject(new Error("CDP 连接失败")), {
        once: true,
      });
    });
    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    await setViewport(cdp, 1280, 900);
    await navigate(cdp, args.base, drillPath(args.tutorial));
    checkTrue(
      assertions,
      "训练场标题出现",
      await waitForCondition(
        cdp,
        `document.body.innerText.includes("识别 · 限时 · 回炉")`,
      ),
    );
    check(
      assertions,
      "4 个 tab",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[role="tab"]').length`,
      ),
      4,
    );

    // 识别训练：10 题 → 结果
    checkTrue(
      assertions,
      "开始识别训练",
      await clickText(cdp, "开始识别训练"),
    );
    await waitForCondition(
      cdp,
      `document.querySelector('[aria-label="选择组"]') !== null`,
    );
    check(
      assertions,
      "识别选项 4 个",
      await evaluate<number>(
        cdp,
        `document.querySelectorAll('[aria-label="选择组"] button').length`,
      ),
      4,
    );
    checkTrue(
      assertions,
      "识别题干有文字或图片",
      await waitForCondition(
        cdp,
        `(() => {
          const text = document.querySelector('[data-drill-stem]')?.textContent?.trim() || "";
          const img = document.querySelector('[data-drill-stem-media]');
          return Boolean(text) || Boolean(img && img.complete && img.naturalWidth > 0);
        })()`,
      ),
    );
    for (let index = 0; index < 10; index += 1) {
      await clickSelector(cdp, '[aria-label="选择组"] button', 0);
      await waitForCondition(
        cdp,
        `document.querySelector('[role="status"]')?.textContent.includes("答对") ||
         document.querySelector('[role="status"]')?.textContent.includes("答错")`,
      );
      await clickText(cdp, "下一题");
      await sleep(120);
    }
    checkTrue(
      assertions,
      "识别 10 题后出现结果",
      await waitForCondition(
        cdp,
        `document.body.innerText.includes("本组结束")`,
      ),
    );
    const drillAfterRecognition = await evaluate<{
      attempts?: unknown[];
      runs?: unknown[];
    } | null>(
      cdp,
      `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(drillKey(args.tutorial))}) || "null"); } catch { return null; } })()`,
    );
    check(
      assertions,
      "独立训练记录 10 次作答 / 1 组",
      [
        drillAfterRecognition?.attempts?.length ?? 0,
        drillAfterRecognition?.runs?.length ?? 0,
      ],
      [10, 1],
    );
    check(
      assertions,
      "页内记录未被训练写入",
      await evaluate<boolean>(
        cdp,
        `localStorage.getItem(${JSON.stringify(pageKey(args.tutorial))}) === null`,
      ),
      true,
    );

    // 刷新后记录仍在
    const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
    await cdp.send("Page.reload", { ignoreCache: false });
    await loaded;
    await waitForCondition(
      cdp,
      `document.body.innerText.includes("识别 · 限时 · 回炉")`,
    );
    checkTrue(assertions, "刷新后进入训练记录", await clickText(cdp, "训练记录"));
    checkTrue(
      assertions,
      "训练记录显示 10 次作答",
      await waitForCondition(
        cdp,
        `document.body.innerText.includes("训练作答") &&
         (document.querySelector('[data-drill-stat="训练作答"]')?.textContent || "").includes("10")`,
      ),
    );

    // 页内错题 → 回炉
    const wrongBlockId = args.wrongBlockId;
    await evaluate(
      cdp,
      `(() => {
        const value = {
          schemaVersion: 3,
          lastPageId: ${JSON.stringify(wrongBlockId.replace(/-q\d+$/u, ""))},
          lastVisitedAt: Date.now(),
          pages: {},
          answers: { ${JSON.stringify(wrongBlockId)}: { choice: "A", correct: false, at: Date.now() } },
          attempts: { ${JSON.stringify(wrongBlockId)}: [{ choice: "A", correct: false, at: Date.now(), attempt: 1 }] },
          drafts: {},
          bookmarks: [],
          favorites: [],
          notes: {},
          annotations: {},
          errorTags: {}
        };
        localStorage.setItem(${JSON.stringify(pageKey(args.tutorial))}, JSON.stringify(value));
        return true;
      })()`,
    );
    const reloaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
    await cdp.send("Page.reload", { ignoreCache: false });
    await reloaded;
    await waitForCondition(
      cdp,
      `document.body.innerText.includes("识别 · 限时 · 回炉")`,
    );
    await clickText(cdp, "错题回炉");
    checkTrue(
      assertions,
      "回炉识别到 1 道页内错题",
      await waitForCondition(
        cdp,
        `/当前可回炉\\s*1\\s*道/u.test(document.body.innerText)`,
      ),
    );
    checkTrue(assertions, "开始回炉", await clickText(cdp, "开始回炉"));
    checkTrue(
      assertions,
      "回炉出现题干与选项",
      await waitForCondition(
        cdp,
        `document.querySelector('[aria-label="选择答案"] button') !== null`,
      ),
    );

    // 限时小测
    await evaluate(cdp, "location.reload()");
    await sleep(800);
    await waitForCondition(
      cdp,
      `document.body.innerText.includes("识别 · 限时 · 回炉")`,
    );
    await clickText(cdp, "限时小测");
    checkTrue(assertions, "开始限时小测", await clickText(cdp, "开始限时小测"));
    checkTrue(
      assertions,
      "倒计时出现",
      await waitForCondition(
        cdp,
        `document.body.innerText.includes("剩余")`,
      ),
    );
    checkTrue(
      assertions,
      "限时题有选项",
      await waitForCondition(
        cdp,
        `document.querySelector('[aria-label="选择答案"] button') !== null`,
      ),
    );
    checkTrue(
      assertions,
      "限时题干与选项都有文字或图片",
      await waitForCondition(
        cdp,
        `(() => {
          const stemText = document.querySelector('[data-drill-stem]')?.textContent?.trim() || "";
          const stemImg = document.querySelector('[data-drill-stem-media]');
          if (!stemText && !(stemImg && stemImg.complete && stemImg.naturalWidth > 0)) return false;
          const buttons = [...document.querySelectorAll('[aria-label="选择答案"] button')];
          if (buttons.length === 0) return false;
          return buttons.every((button) => {
            const text = button.textContent?.trim() || "";
            const img = button.querySelector('[data-drill-option-media]');
            return Boolean(text) || Boolean(img && img.complete && img.naturalWidth > 0);
          });
        })()`,
      ),
    );
    await clickSelector(cdp, '[aria-label="选择答案"] button', 0);
    checkTrue(assertions, "限时答一题进入下一题", await clickText(cdp, "下一题"));
    checkTrue(
      assertions,
      "限时进度到 2/10",
      await waitForCondition(
        cdp,
        `document.body.innerText.includes("2/10")`,
      ),
    );

    // 390px 无横向溢出
    await setViewport(cdp, 390, 844);
    const overflowReload = waitForEvent(cdp, "Page.loadEventFired", 20_000);
    await cdp.send("Page.reload", { ignoreCache: false });
    await overflowReload;
    await waitForCondition(
      cdp,
      `document.body.innerText.includes("识别 · 限时 · 回炉")`,
    );
    checkTrue(
      assertions,
      "390px 无横向溢出",
      await waitForCondition(
        cdp,
        `document.documentElement.scrollWidth <= window.innerWidth + 1`,
      ),
    );
  } finally {
    ws?.close();
    chrome.kill("SIGTERM");
    await sleep(300);
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 });
  }

  const failed = assertions.filter((item) => !item.pass);
  const output = {
    generatedAt: new Date().toISOString(),
    base: args.base,
    path: drillPath(args.tutorial),
    total: assertions.length,
    passed: assertions.filter((item) => item.pass).length,
    failed: failed.length,
    assertions,
  };
  mkdirSync(path.dirname(args.out), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  for (const item of assertions) {
    console.log(
      `${item.pass ? "✓" : "✗"} ${item.name}${item.pass ? "" : `（actual=${JSON.stringify(item.actual)}）`}`,
    );
  }
  console.log(
    `\n${output.passed}/${output.total} assertions passed · ${args.out}`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
