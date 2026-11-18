#!/usr/bin/env node
/**
 * M34.3 + M34.4 E2E（CDP，不引依赖，隔离临时 profile）
 *
 * 用法：
 *   npm run e2e:tutorial-m34 -- --base=http://127.0.0.1:3109 \
 *     --out=docs/evidence/m34/e2e-m34.json
 *
 * 覆盖：
 *  - 计时：首次交互开始，提交写入 durationMs；提交后显示用时；本页累计用时
 *  - 答题卡：只列 example-reveal；全部/未做/错题筛选；点击跳转并聚焦；390 折叠
 *  - 隐藏提示：开关持久化；未提交隐藏 title；显示提示；提交后恢复
 *  - 考点练习：badge 链接；path 精确/前缀/无匹配回退；branch 与 path 并存时 path 优先
 *  - 全局搜索：scope=all、分组、原稿筛选、无结果、当前教程兼容
 *  - 导入：preview、未知 key、确认前不写、备份文件、merge 结果；坏文件不写
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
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

interface AttemptShape {
  choice: string;
  correct: boolean;
  at: number;
  attempt: number;
  durationMs?: number;
}

interface ProgressShape {
  schemaVersion?: number;
  lastPageId?: string | null;
  lastVisitedAt?: number | null;
  pages?: Record<string, { readAt: number; percent: number }>;
  answers?: Record<
    string,
    { choice: string; correct: boolean; at: number }
  >;
  attempts?: Record<string, AttemptShape[]>;
  bookmarks?: string[];
  favorites?: string[];
  notes?: Record<string, { text: string; updatedAt: number }>;
  errorTags?: Record<string, unknown>;
  firstAttemptUntraceable?: Record<string, boolean>;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TUXING_KEY = "kg:tutorial:v1:tuxing";
const TEXT_PAGE = "/tutorials/tuxing/tuxing-c2-p5";
const MODULE_NAME = "判断推理";

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3109";
  let out = "docs/evidence/m34/e2e-m34.json";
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
      console.log(
        "用法：npm run e2e:tutorial-m34 -- [--base=<url>] [--out=<json>]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!base.startsWith("http://") && !base.startsWith("https://")) {
    throw new Error(`--base 不是合法 URL：${base}`);
  }
  return {
    base,
    out: path.isAbsolute(out) ? out : path.join(process.cwd(), out),
  };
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
      const message = JSON.parse(String(event.data)) as {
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
    await sleep(120);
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
  waitExpression = "document.querySelector('[data-reader-toolbar]') !== null",
): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.navigate", { url: `${base}${pagePath}` });
  await loaded;
  const expectedPath = pagePath.split("?")[0]?.split("#")[0] ?? pagePath;
  await waitForCondition(
    cdp,
    `location.pathname === ${JSON.stringify(expectedPath)} && document.readyState === "complete"`,
    10_000,
  );
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await waitForCondition(cdp, waitExpression, 15_000);
  await sleep(300);
}

async function reload(
  cdp: Cdp,
  waitExpression = "document.querySelector('[data-reader-toolbar]') !== null",
): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await waitForCondition(cdp, waitExpression, 15_000);
  await sleep(300);
}

async function readProgress(
  cdp: Cdp,
  key: string,
): Promise<ProgressShape | null> {
  return evaluate<ProgressShape | null>(
    cdp,
    `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(key)}) || "null"); } catch { return null; } })()`,
  );
}

async function readRaw(cdp: Cdp, key: string): Promise<string | null> {
  return evaluate<string | null>(
    cdp,
    `localStorage.getItem(${JSON.stringify(key)})`,
  );
}

async function setProgress(
  cdp: Cdp,
  key: string,
  value: unknown,
): Promise<void> {
  await evaluate(
    cdp,
    `(() => { localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(
      JSON.stringify(value),
    )}); return true; })()`,
  );
}

async function clearProgress(cdp: Cdp, key: string): Promise<void> {
  await evaluate(
    cdp,
    `(() => { localStorage.removeItem(${JSON.stringify(key)}); return true; })()`,
  );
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

async function click(cdp: Cdp, selector: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => { const el = document.querySelector(${JSON.stringify(
      selector,
    )}); if (!el) return false; el.click(); return true; })()`,
  );
}

async function text(cdp: Cdp): Promise<string> {
  return evaluate<string>(cdp, "document.body.innerText");
}

async function count(cdp: Cdp, selector: string): Promise<number> {
  return evaluate<number>(
    cdp,
    `document.querySelectorAll(${JSON.stringify(selector)}).length`,
  );
}

async function setInput(cdp: Cdp, selector: string, value: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const input = document.querySelector(${JSON.stringify(selector)});
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`,
  );
}

async function chooseAndSubmit(
  cdp: Cdp,
  cardIndex: number,
  key: string,
): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const card = document.querySelectorAll('[data-block-type="example-reveal"]')[${cardIndex}];
      if (!card) return false;
      const option = card.querySelector('[aria-label="选择选项 ${key}"]');
      if (!option) return false;
      option.click();
      const submit = Array.prototype.slice.call(card.querySelectorAll("button")).find(
        (button) => (button.textContent || "").trim() === "提交答案",
      );
      if (!submit) return false;
      submit.click();
      return true;
    })()`,
  );
}

async function measureOverflow(
  cdp: Cdp,
): Promise<{ inner: number; scroll: number; offenders: number }> {
  return evaluate(
    cdp,
    `(() => {
      const inner = window.innerWidth;
      const scroll = document.documentElement.scrollWidth;
      let offenders = 0;
      for (const el of document.querySelectorAll("body *")) {
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && (rect.right > inner + 1 || rect.left < -1)) offenders += 1;
      }
      return { inner, scroll, offenders };
    })()`,
  );
}

async function runTimingAndIndex(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M34.3 计时与答题卡", "timing-answer-index");
  await navigate(cdp, base, TEXT_PAGE);
  await clearProgress(cdp, TUXING_KEY);
  await reload(cdp);

  const exampleCount = await count(cdp, '[data-block-type="example-reveal"]');
  checkTrue(step, "本页有例题卡", exampleCount > 0);
  const firstBlockId = await evaluate<string | null>(
    cdp,
    `document.querySelector('[data-block-type="example-reveal"] [data-tutorial-question]')?.getAttribute("data-tutorial-question") ?? null`,
  );
  checkTrue(step, "拿到首题 blockId", typeof firstBlockId === "string");

  await evaluate(
    cdp,
    `(() => {
      const card = document.querySelectorAll('[data-block-type="example-reveal"]')[0];
      const option = card?.querySelector('[aria-label="选择选项 B"]');
      if (!option) return false;
      option.click();
      return true;
    })()`,
  );
  await sleep(450);
  await evaluate(
    cdp,
    `(() => {
      const card = document.querySelectorAll('[data-block-type="example-reveal"]')[0];
      const submit = Array.prototype.slice.call(card.querySelectorAll("button")).find(
        (button) => (button.textContent || "").trim() === "提交答案",
      );
      if (!submit) return false;
      submit.click();
      return true;
    })()`,
  );
  await sleep(400);

  const progress = await readProgress(cdp, TUXING_KEY);
  const attempt = firstBlockId
    ? progress?.attempts?.[firstBlockId]?.[0]
    : undefined;
  checkTrue(
    step,
    "提交写入 durationMs (0, 30min]",
    typeof attempt?.durationMs === "number" &&
      attempt.durationMs > 0 &&
      attempt.durationMs <= 30 * 60 * 1000,
  );
  checkTrue(
    step,
    "durationMs 只进 attempts，不进 answers",
    firstBlockId !== null &&
      progress?.answers?.[firstBlockId] !== undefined &&
      !("durationMs" in (progress.answers[firstBlockId] ?? {})),
  );
  const bodyAfterSubmit = await text(cdp);
  checkTrue(step, "题卡显示用时", bodyAfterSubmit.includes("用时 "));
  checkTrue(
    step,
    "本页累计用时上屏",
    bodyAfterSubmit.includes("本页用时"),
  );

  // M52-ZLX 起答题卡纳入 step-drill / calc-input 等全部互动块（M60 给本页加了 sd01），
  // chip 总数 = 例题数 + 推演/填空块数；已答 N 与未做筛选都按互动块总数算。
  const chips = await count(cdp, "[data-question-index-item]");
  const drillBlocks =
    (await count(cdp, '[data-block-type="step-drill"]')) +
    (await count(cdp, '[data-block-type="calc-input"]'));
  check(step, "答题卡 chip 数 = 互动块总数", chips, exampleCount + drillBlocks);
  checkTrue(
    step,
    "答题卡显示已答 1/N",
    bodyAfterSubmit.includes(`已答 1/${chips}`),
  );

  await click(cdp, '[data-question-index-filter="unanswered"]');
  await sleep(150);
  check(
    step,
    "未做筛选计数",
    await count(cdp, "[data-question-index-item]"),
    chips - 1,
  );

  const isWrong = progress?.answers?.[firstBlockId ?? ""]?.correct === false;
  await click(cdp, '[data-question-index-filter="wrong"]');
  await sleep(150);
  check(
    step,
    "错题筛选计数（当前 answers）",
    await count(cdp, "[data-question-index-item]"),
    isWrong ? 1 : 0,
  );

  await click(cdp, '[data-question-index-filter="all"]');
  await sleep(150);
  await evaluate(
    cdp,
    `(() => {
      const chip = document.querySelector('[data-question-index-item]');
      if (!chip) return false;
      chip.click();
      return true;
    })()`,
  );
  await sleep(700);
  const focusInfo = await evaluate<{ id: string | null; block: string | null }>(
    cdp,
    `(() => {
      const active = document.activeElement;
      return {
        id: active?.id || null,
        block: active?.closest('[data-tutorial-question]')?.getAttribute('data-tutorial-question') || null,
      };
    })()`,
  );
  check(
    step,
    "点击 chip 聚焦对应题卡",
    focusInfo.id ?? focusInfo.block,
    `tutorial-block-${firstBlockId}`,
  );
  steps.push(step);
}

async function runHiddenHints(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M34.3 隐藏提示", "hide-hints-persist-submit");
  await setViewport(cdp, 1440, 900, 1);
  await navigate(cdp, base, TEXT_PAGE);
  await clearProgress(cdp, TUXING_KEY);
  await reload(cdp);

  const visibleBefore = await evaluate<boolean>(
    cdp,
    `document.querySelector('[data-block-type="example-reveal"] [data-question-title]') !== null`,
  );
  checkTrue(step, "默认显示题目标题", visibleBefore);

  await click(cdp, '[data-more-trigger]');
  await sleep(150);
  checkTrue(
    step,
    "更多面板含隐藏提示开关",
    await evaluate<boolean>(
      cdp,
      `document.querySelector('[data-hide-hints-toggle]') !== null`,
    ),
  );
  await click(cdp, '[data-hide-hints-toggle]');
  await sleep(200);
  await click(cdp, '[aria-label="关闭更多设置"]');
  await sleep(200);
  const hiddenState = await evaluate<{
    hidden: boolean;
    title: boolean;
    toggle: boolean;
  }>(
    cdp,
    `(() => {
      const card = document.querySelector('[data-block-type="example-reveal"]');
      return {
        hidden: card?.querySelector('[data-question-hint-hidden]') !== null,
        title: card?.querySelector('[data-question-title]') !== null,
        toggle: card?.querySelector('[data-question-hint-toggle]') !== null,
      };
    })()`,
  );
  checkTrue(step, "开启后隐藏标题", hiddenState.hidden && !hiddenState.title);
  checkTrue(step, "提供单题显示提示", hiddenState.toggle);

  await reload(cdp);
  const afterReload = await evaluate<boolean>(
    cdp,
    `document.querySelector('[data-block-type="example-reveal"] [data-question-hint-hidden]') !== null`,
  );
  checkTrue(step, "开关刷新后保留", afterReload);

  await evaluate(
    cdp,
    `(() => {
      const button = document.querySelector('[data-block-type="example-reveal"] [data-question-hint-toggle]');
      if (!button) return false;
      button.click();
      return true;
    })()`,
  );
  await sleep(150);
  const revealed = await evaluate<boolean>(
    cdp,
    `document.querySelector('[data-block-type="example-reveal"] [data-question-title]') !== null`,
  );
  checkTrue(step, "单题显示提示后恢复标题", revealed);

  await chooseAndSubmit(cdp, 0, "A");
  await sleep(300);
  const afterSubmit = await evaluate<boolean>(
    cdp,
    `document.querySelector('[data-block-type="example-reveal"] [data-question-title]') !== null`,
  );
  checkTrue(step, "提交后标题恢复", afterSubmit);
  steps.push(step);
}

async function runKeypointPractice(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M34.3 考点练习", "keypoint-practice-path-filter");
  await setViewport(cdp, 1440, 900, 1);
  await navigate(cdp, base, TEXT_PAGE);
  const link = await evaluate<string | null>(
    cdp,
    `document.querySelector('a[data-keypoint-practice]')?.getAttribute('href') ?? null`,
  );
  checkTrue(
    step,
    "考点 badge 有练这个考点链接",
    typeof link === "string" && link.startsWith(`/modules/`),
  );
  checkTrue(
    step,
    "链接带 path 与 #keypoints",
    typeof link === "string" &&
      (link.includes("path=") || link.includes("%E5%88%A4%E6%96%AD")) &&
      link.includes("#keypoints"),
  );

  if (typeof link !== "string") {
    steps.push(step);
    return;
  }
  const url = new URL(link, base);
  const exactPath = url.searchParams.get("path") ?? "";
  checkTrue(step, "path 已解码", exactPath.includes(" > "));

  await navigate(cdp, base, `${url.pathname}${url.search}`, `document.querySelector("#keypoints") !== null`);
  const exactText = await text(cdp);
  checkTrue(step, "模块页显示来自教程 chip", exactText.includes("来自教程："));
  checkTrue(step, "精确匹配不回退", (await count(cdp, "[data-path-fallback]")) === 0);
  const exactRows = await count(cdp, "#keypoints tbody tr");
  checkTrue(step, "精确匹配有行", exactRows > 0);

  const parentPath = exactPath.split(" > ").slice(0, -1).join(" > ");
  const prefixUrl = `/modules/${encodeURIComponent(MODULE_NAME)}?path=${encodeURIComponent(parentPath)}#keypoints`;
  await navigate(cdp, base, prefixUrl, `document.querySelector("#keypoints") !== null`);
  checkTrue(step, "前缀匹配不回退", (await count(cdp, "[data-path-fallback]")) === 0);
  const prefixRows = await count(cdp, "#keypoints tbody tr");
  checkTrue(step, "前缀匹配行数 ≥ 精确", prefixRows >= exactRows);

  const withBranchUrl = `/modules/${encodeURIComponent(MODULE_NAME)}?path=${encodeURIComponent(exactPath)}&branch=1#keypoints`;
  await navigate(cdp, base, withBranchUrl, `document.querySelector("#keypoints") !== null`);
  const branchText = await text(cdp);
  checkTrue(step, "path 优先于 branch（仍显示来自教程）", branchText.includes("来自教程："));
  checkTrue(step, "path 优先时不叠加 branch chip", !branchText.includes("当前："));

  const missingPath = `${exactPath} > 不存在的叶子`;
  const fallbackUrl = `/modules/${encodeURIComponent(MODULE_NAME)}?path=${encodeURIComponent(missingPath)}#keypoints`;
  await navigate(cdp, base, fallbackUrl, `document.querySelector("#keypoints") !== null`);
  checkTrue(step, "无匹配显示回退提示", (await count(cdp, "[data-path-fallback]")) === 1);
  const fallbackText = await text(cdp);
  checkTrue(step, "回退提示文案", fallbackText.includes("教程路径未在报告树中找到"));
  const fallbackRows = await count(cdp, "#keypoints tbody tr");
  checkTrue(step, "无匹配回退全部（有行）", fallbackRows > 0);
  steps.push(step);
}

async function waitForSearchIdle(cdp: Cdp): Promise<void> {
  await waitForCondition(
    cdp,
    `document.body.innerText.includes("搜索中…") === false`,
    10_000,
  );
  await sleep(200);
}

async function runGlobalSearch(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M34.4 全局搜索", "global-search-scope-filter");
  await navigate(cdp, base, TEXT_PAGE);
  checkTrue(step, "打开搜索弹窗", await click(cdp, '[aria-label="搜索教程"]'));
  await waitForCondition(
    cdp,
    `document.querySelector('[role="dialog"][aria-label="搜索教程"]') !== null`,
    5_000,
  );

  await click(cdp, '[data-search-scope="all"]');
  await setInput(cdp, '[aria-label="搜索关键词"]', "主题词");
  await waitForSearchIdle(cdp);
  const groups = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-search-group]')).map((el) => el.getAttribute('data-search-group') || '')`,
  );
  checkTrue(step, "scope=all 有结果分组", groups.length > 0);
  checkTrue(step, "scope=all 含言语教程", groups.includes("yanyu"));
  checkTrue(
    step,
    "scope=all 不含申论",
    !groups.includes("shenlun") && !groups.includes("shenlun-fangfa"),
  );
  const hrefs = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-search-group] a')).map((a) => a.getAttribute('href') || '')`,
  );
  checkTrue(
    step,
    "结果链接带 basePath",
    hrefs.length > 0 && hrefs.every((href) => href.startsWith("/tutorials/")),
  );

  await click(cdp, '[data-search-filter="scan"]');
  await sleep(250);
  const scanRows = await count(cdp, "[data-search-group] li");
  checkTrue(step, "原稿筛选有命中", scanRows > 0);
  const scanText = await text(cdp);
  checkTrue(step, "原稿筛选只显示原稿", scanText.includes("原稿命中"));

  await setInput(cdp, '[aria-label="搜索关键词"]', "不存在的关键词xyz");
  await waitForSearchIdle(cdp);
  checkTrue(step, "无结果与错误分开", (await text(cdp)).includes("没有找到"));

  await click(cdp, '[data-search-filter="all"]');
  await click(cdp, '[data-search-scope="current"]');
  await setInput(cdp, '[aria-label="搜索关键词"]', "平移");
  await waitForSearchIdle(cdp);
  const currentGroups = await evaluate<string[]>(
    cdp,
    `Array.from(document.querySelectorAll('[data-search-group]')).map((el) => el.getAttribute('data-search-group') || '')`,
  );
  checkTrue(
    step,
    "当前教程兼容（只返回 tuxing）",
    currentGroups.length > 0 && currentGroups.every((key) => key === "tuxing"),
  );
  await evaluate(cdp, "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await sleep(200);
  checkTrue(
    step,
    "Esc 关闭搜索",
    (await evaluate<boolean>(
      cdp,
      `document.querySelector('[role="dialog"][aria-label="搜索教程"]') === null`,
    )),
  );
  steps.push(step);
}

async function setFileInput(cdp: Cdp, filePath: string): Promise<void> {
  await cdp.send("DOM.enable");
  const document = await cdp.send<{ root: { nodeId: number } }>(
    "DOM.getDocument",
    { depth: -1 },
  );
  const node = await cdp.send<{ nodeId: number }>("DOM.querySelector", {
    nodeId: document.root.nodeId,
    selector: 'input[type="file"]',
  });
  if (!node.nodeId) throw new Error("找不到导入文件 input");
  await cdp.send("DOM.setFileInputFiles", {
    files: [filePath],
    nodeId: node.nodeId,
  });
}

async function waitForDownload(
  dir: string,
  predicate: (name: string) => boolean,
  timeoutMs: number,
): Promise<string | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(dir)) {
      const found = readdirSync(dir).find(predicate);
      if (found) return path.join(dir, found);
    }
    await sleep(150);
  }
  return null;
}

async function runImport(
  cdp: Cdp,
  base: string,
  steps: Step[],
  workDir: string,
): Promise<void> {
  const step = makeStep("M34.4 进度导入", "import-preview-merge-backup");
  const downloadDir = path.join(workDir, "downloads");
  mkdirSync(downloadDir, { recursive: true });
  try {
    await cdp.send("Browser.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: downloadDir,
      eventsEnabled: true,
    });
  } catch {
    await cdp.send("Page.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: downloadDir,
    });
  }

  await navigate(
    cdp,
    base,
    "/tutorials",
    `document.body.innerText.includes("学习中心") && document.querySelectorAll(".animate-pulse").length === 0`,
  );
  await setProgress(cdp, TUXING_KEY, {
    schemaVersion: 3,
    lastPageId: "tuxing-c1-p3",
    lastVisitedAt: 1000,
    pages: { "tuxing-c1-p3": { readAt: 100, percent: 100 } },
    answers: {
      "tuxing-c1-p3-q01": { choice: "A", correct: false, at: 100 },
    },
    attempts: {
      "tuxing-c1-p3-q01": [
        { choice: "A", correct: false, at: 100, attempt: 1, durationMs: 3000 },
      ],
    },
    drafts: {},
    bookmarks: ["tuxing-c1-p3"],
    favorites: ["local-fav"],
    notes: {
      "tuxing-c1-p3-q01": { text: "本地笔记", updatedAt: 100 },
    },
    annotations: {},
    errorTags: {},
  });
  await reload(
    cdp,
    `document.body.innerText.includes("学习中心") && document.querySelectorAll(".animate-pulse").length === 0`,
  );

  const localBefore = await readRaw(cdp, TUXING_KEY);
  const importFile = path.join(workDir, "import.json");
  writeFileSync(
    importFile,
    JSON.stringify(
      {
        schemaVersion: 1,
        exportedAt: "2026-11-14T00:00:00.000Z",
        tutorials: {
          tuxing: {
            schemaVersion: 3,
            lastPageId: "tuxing-c2-p5",
            lastVisitedAt: 2000,
            pages: { "tuxing-c2-p5": { readAt: 200, percent: 100 } },
            answers: {
              "tuxing-c2-p5-q01": { choice: "B", correct: true, at: 200 },
            },
            attempts: {
              "tuxing-c2-p5-q01": [
                {
                  choice: "B",
                  correct: true,
                  at: 200,
                  attempt: 1,
                  durationMs: 5000,
                },
              ],
            },
            bookmarks: ["tuxing-c2-p5"],
            favorites: ["import-fav"],
            notes: {
              "tuxing-c2-p5-q01": { text: "导入笔记", updatedAt: 2000 },
            },
            annotations: {},
            errorTags: {},
          },
          "unknown-key": { schemaVersion: 3 },
        },
      },
      null,
      2,
    ),
  );

  await setFileInput(cdp, importFile);
  await waitForCondition(
    cdp,
    `document.querySelector('[data-import-preview-key="tuxing"]') !== null`,
    10_000,
  );
  const previewText = await text(cdp);
  checkTrue(step, "preview 显示 tuxing", previewText.includes("导入预览"));
  checkTrue(step, "preview 显示冲突计数", previewText.includes("导入较新"));
  checkTrue(step, "preview 列出未知 key", previewText.includes("unknown-key"));
  check(step, "确认前不写 localStorage", await readRaw(cdp, TUXING_KEY), localBefore);

  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await click(cdp, "[data-import-confirm]");
  await loaded;
  await waitForCondition(
    cdp,
    `document.body.innerText.includes("学习中心") && document.querySelectorAll(".animate-pulse").length === 0`,
    15_000,
  );

  const backupPath = await waitForDownload(
    downloadDir,
    (name) => name.startsWith("tutorial-progress-backup-") && name.endsWith(".json"),
    10_000,
  );
  checkTrue(step, "合并前生成备份文件", backupPath !== null);
  if (backupPath) {
    const backup = JSON.parse(readFileSync(backupPath, "utf8")) as {
      tutorials?: Record<string, ProgressShape>;
    };
    check(
      step,
      "备份包含合并前本地收藏",
      backup.tutorials?.tuxing?.favorites,
      ["local-fav"],
    );
  }

  const merged = await readProgress(cdp, TUXING_KEY);
  check(step, "合并后 schemaVersion", merged?.schemaVersion, 3);
  check(step, "收藏取并集", merged?.favorites, ["local-fav", "import-fav"]);
  check(
    step,
    "书签取并集",
    merged?.bookmarks,
    ["tuxing-c1-p3", "tuxing-c2-p5"],
  );
  check(
    step,
    "两页都在",
    Object.keys(merged?.pages ?? {}).sort(),
    ["tuxing-c1-p3", "tuxing-c2-p5"],
  );
  check(
    step,
    "导入笔记保留",
    merged?.notes?.["tuxing-c2-p5-q01"]?.text,
    "导入笔记",
  );
  check(
    step,
    "attempts 重编号从 1 开始",
    merged?.attempts?.["tuxing-c2-p5-q01"]?.[0]?.attempt,
    1,
  );
  check(
    step,
    "attempts 保留 duration",
    merged?.attempts?.["tuxing-c2-p5-q01"]?.[0]?.durationMs,
    5000,
  );
  check(
    step,
    "导入 lastPageId（lastVisitedAt 较新）",
    merged?.lastPageId,
    "tuxing-c2-p5",
  );
  check(
    step,
    "未知 key 不写入",
    await evaluate<boolean>(
      cdp,
      `localStorage.getItem("kg:tutorial:v1:unknown-key") === null`,
    ),
    true,
  );

  const beforeBad = await readRaw(cdp, TUXING_KEY);
  const badFile = path.join(workDir, "bad.json");
  writeFileSync(badFile, "{bad");
  await setFileInput(cdp, badFile);
  await waitForCondition(
    cdp,
    `document.querySelector('[data-import-error]') !== null`,
    10_000,
  );
  const badText = await text(cdp);
  checkTrue(step, "坏文件显示错误", badText.includes("文件不是合法 JSON"));
  checkTrue(step, "坏文件提示未写入", badText.includes("未写入任何 localStorage"));
  check(step, "坏文件不写 localStorage", await readRaw(cdp, TUXING_KEY), beforeBad);
  steps.push(step);
}

async function runResponsive(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("M34.3 响应式", "question-index-390");
  await setViewport(cdp, 390, 844, 2);
  await navigate(cdp, base, TEXT_PAGE);
  const overflow = await measureOverflow(cdp);
  check(step, "390 scrollWidth === innerWidth", overflow.scroll, overflow.inner);
  check(step, "390 超宽 offender", overflow.offenders, 0);
  const collapsed = await evaluate<number>(
    cdp,
    `Array.from(document.querySelectorAll("[data-question-index-item]")).filter((el) => el.offsetParent !== null).length`,
  );
  check(step, "390 默认折叠（chip 在隐藏面板）", collapsed, 0);
  await evaluate(
    cdp,
    `(() => {
      const button = Array.prototype.slice.call(document.querySelectorAll("button")).find(
        (item) => (item.textContent || "").trim().startsWith("展开"),
      );
      if (!button) return false;
      button.click();
      return true;
    })()`,
  );
  await sleep(200);
  checkTrue(
    step,
    "390 展开后显示 chip",
    (await evaluate<number>(
      cdp,
      `Array.from(document.querySelectorAll("[data-question-index-item]")).filter((el) => el.offsetParent !== null).length`,
    )) > 0,
  );
  steps.push(step);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const workDir = path.join(os.tmpdir(), `kg-e2e-m34-${process.pid}`);
  const userDataDir = path.join(workDir, "profile");
  rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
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
        response.json() as Promise<{
          webSocketDebuggerUrl: string;
          id: string;
        }>,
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

    await runTimingAndIndex(cdp, args.base, steps);
    await runHiddenHints(cdp, args.base, steps);
    await runKeypointPractice(cdp, args.base, steps);
    await runGlobalSearch(cdp, args.base, steps);
    await runImport(cdp, args.base, steps, workDir);
    await runResponsive(cdp, args.base, steps);

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      profile: "temporary",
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
          `  ✗ ${assertion.name}  expected=${JSON.stringify(
            assertion.expected,
          )} actual=${JSON.stringify(assertion.actual)}`,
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
    rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
