#!/usr/bin/env node
/**
 * YTW-V2-4 Chrome CDP 端到端验证（不新增 npm 依赖）。
 *
 * 覆盖：
 *  1. /tutorials/yituowu/yituowu-c3-p1：盲测练进入分屏 MaterialSetRunner、切换问 1→问 2 共享题干保持挂载、结构化槽位草稿保持；
 *  2. /tutorials/yituowu/yituowu-c7-p2：切换到第 4 题（5×5 异形粗线宫），验证 SudokuGrid 粗线宫界 > 细线边框，交互点击填入草稿词；
 *  3. /tutorials/practice?course=yituowu&mode=recognize：验证作答前隐藏来源标签、作答后揭示且 4 个分类选项可点。
 *
 * 用法：
 *   node --experimental-strip-types scripts/e2e-yituowu.ts --base=http://127.0.0.1:3199
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function parseBase(argv: string[]): string {
  let base = "http://127.0.0.1:3199";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg.startsWith("--base=")) {
      base = arg.slice("--base=".length).replace(/\/+$/, "");
    } else if (arg === "--base" && argv[i + 1]) {
      base = (argv[i + 1] ?? "").replace(/\/+$/, "");
      i += 1;
    }
  }
  return base;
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
      const msg = JSON.parse(String(event.data)) as {
        id?: number;
        method?: string;
        params?: unknown;
        result?: unknown;
        error?: unknown;
      };
      if (typeof msg.id === "number") {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
        else p.resolve(msg.result);
        return;
      }
      if (msg.method) {
        const handlers = this.listeners.get(msg.method);
        if (handlers) for (const h of handlers) h(msg.params);
      }
    });
  }

  send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: (v) => resolve(v as T), reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method: string, handler: (params: unknown) => void): () => void {
    const set = this.listeners.get(method) ?? new Set();
    set.add(handler);
    this.listeners.set(method, set);
    return () => set.delete(handler);
  }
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
  throw new Error("Chrome failed to write DevToolsActivePort");
}

async function evaluate<T>(cdp: Cdp, expression: string): Promise<T> {
  const res = await cdp.send<{
    result?: { value?: T };
    exceptionDetails?: unknown;
  }>("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`Page eval error: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value as T;
}

async function waitFor(cdp: Cdp, expr: string, timeoutMs = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evaluate<boolean>(cdp, expr)) return;
    await sleep(100);
  }
  throw new Error(`Timeout waiting for: ${expr}`);
}

async function navigate(cdp: Cdp, url: string): Promise<void> {
  await cdp.send("Page.navigate", { url });
  await waitFor(
    cdp,
    `document.readyState === "complete" && (document.body?.innerText?.trim().length ?? 0) > 20`,
    15000,
  );
  await sleep(300);
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function main(): Promise<void> {
  const base = parseBase(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`Chrome binary not found at ${CHROME}`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-yituowu-${process.pid}`,
  );
  rmSync(userDataDir, { recursive: true, force: true });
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
  const pageErrors: string[] = [];

  try {
    const port = await waitForChrome(userDataDir);
    const target = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then(
      (r) => r.json() as Promise<{ webSocketDebuggerUrl: string; id: string }>,
    );

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws?.addEventListener("open", () => resolve(), { once: true });
      ws?.addEventListener("error", () => reject(new Error("CDP WebSocket error")), {
        once: true,
      });
    });

    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on("Runtime.exceptionThrown", (params) => {
      pageErrors.push(`RuntimeException: ${JSON.stringify(params)}`);
    });

    // 1) Teach-mode MindMap compact/full toggle + CTA + split-pane MaterialSetRunner on yituowu-c3-p1
    await navigate(cdp, `${base}/tutorials/yituowu/yituowu-c3-p1`);
    await waitFor(
      cdp,
      `Boolean(document.querySelector('[aria-label="脑图显示模式"]'))`,
    );
    const compactHiddenBefore = await evaluate<boolean>(
      cdp,
      `(document.body.innerText || '').includes('有研发 ⇒ [研发 后勤 法务]')`,
    );
    assert(!compactHiddenBefore, "精简模式下 compactHidden 节点应默认折叠");
    const clickedFullToggle = await evaluate<boolean>(
      cdp,
      `(() => {
        const toggleGroup = document.querySelector('[aria-label="脑图显示模式"]');
        const fullBtn = Array.from(toggleGroup?.querySelectorAll('button') || []).find((b) => (b.textContent || '').includes('完整细节'));
        if (!fullBtn) return false;
        fullBtn.click();
        return true;
      })()`,
    );
    assert(clickedFullToggle, "应存在脑图「完整细节」切换按钮");
    await waitFor(
      cdp,
      `(document.body.innerText || '').includes('有研发 ⇒ [研发 后勤 法务]')`,
    );
    const hasCtaHref = await evaluate<boolean>(
      cdp,
      `Boolean(Array.from(document.querySelectorAll('a')).find((a) => (a.getAttribute('href') || '').includes('yituowu-c3-p2')))`,
    );
    assert(hasCtaHref, "c3-p1 缺少指向 yituowu-c3-p2 的 CTA 链接");

    const clickedPractice1 = await evaluate<boolean>(
      cdp,
      `(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('盲测练'));
        if (!btn) return false;
        btn.click();
        return true;
      })()`,
    );
    assert(clickedPractice1, "c3-p1 应存在盲测练切换按钮");
    await waitFor(
      cdp,
      `Boolean(document.querySelector('[data-testid="material-set-runner"]'))`,
    );

    // 展开结构化槽位草稿并在公共草稿 位 1 填入「法务」
    const typedDraft = await evaluate<boolean>(
      cdp,
      `(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('结构化槽位草稿'));
        if (!btn) return false;
        btn.click();
        return true;
      })()`,
    );
    assert(typedDraft, "应能展开结构化槽位草稿");
    await waitFor(
      cdp,
      `Boolean(document.querySelector('input[aria-label="公共草稿 位 1"]'))`,
    );
    await evaluate<void>(
      cdp,
      `(() => {
        const inp = document.querySelector('input[aria-label="公共草稿 位 1"]');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(inp, '法务');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      })()`,
    );
    await sleep(150);

    // 给左侧共享材料 DOM 标个运行时标记，验证切换子问不卸载重构左侧 DOM
    const switchedToQ2 = await evaluate<boolean>(
      cdp,
      `(() => {
        const stemEl = document.querySelector('[data-testid="shared-material-stem"]');
        if (!stemEl) return false;
        window.__ytwStemNode = stemEl;
        const tab2 = Array.from(document.querySelectorAll('[role="tab"]')).find((b) => (b.textContent || '').trim() === '问 2');
        if (!tab2) return false;
        tab2.click();
        return true;
      })()`,
    );
    assert(switchedToQ2, "应能切换到 问 2");
    await waitFor(
      cdp,
      `(document.body.innerText || '').includes('【问 2】')`,
    );

    const splitState = await evaluate<{
      sameStemNode: boolean;
      commonVal: string;
    }>(
      cdp,
      `(() => ({
        sameStemNode: window.__ytwStemNode === document.querySelector('[data-testid="shared-material-stem"]'),
        commonVal: document.querySelector('input[aria-label="公共草稿 位 1"]')?.value || '',
      }))()`,
    );
    assert(splitState.sameStemNode, "切换问 1→问 2 左侧共享题干 DOM 必须保持挂载");
    assert(splitState.commonVal === "法务", `公共草稿 位 1 期望「法务」，实际 ${splitState.commonVal}`);
    console.log("✓ Check 1 (yituowu-c3-p1 split-pane + slot scratchpad persistence) passed");

    // 2) SudokuGrid on yituowu-c7-p2 q04 (5×5 异形粗线宫)
    await navigate(cdp, `${base}/tutorials/yituowu/yituowu-c7-p2`);
    await evaluate<boolean>(
      cdp,
      `(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('盲测练'));
        if (!btn) return false;
        btn.click();
        return true;
      })()`,
    );
    await waitFor(
      cdp,
      `Boolean(document.querySelector('[data-testid="sudoku-grid"]'))`,
    );

    // 切到第 4 题（页码按钮「4」）
    const pickedQ4 = await evaluate<boolean>(
      cdp,
      `(() => {
        const b4 = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === '4');
        if (!b4) return false;
        b4.click();
        return true;
      })()`,
    );
    assert(pickedQ4, "c7-p2 应能切换到第 4 题");
    await waitFor(
      cdp,
      `document.querySelector('[data-testid="sudoku-grid"]')?.getAttribute('data-has-regions') === 'true'`,
    );

    const borderCheck = await evaluate<{
      innerRight: number;
      regionRight: number;
    }>(
      cdp,
      `(() => {
        const c0 = document.querySelector('[data-cell="0-0"]');
        const c2 = document.querySelector('[data-cell="0-2"]');
        return {
          innerRight: c0 ? parseFloat(getComputedStyle(c0).borderRightWidth) : 0,
          regionRight: c2 ? parseFloat(getComputedStyle(c2).borderRightWidth) : 0,
        };
      })()`,
    );
    assert(
      borderCheck.regionRight >= 2 && borderCheck.innerRight < 2,
      `异形粗线宫边框宽度异常：inner=${borderCheck.innerRight}, region=${borderCheck.regionRight}`,
    );

    // 点击 (0,0) 并填入「道路」
    const clickedCell = await evaluate<boolean>(
      cdp,
      `(() => {
        const cell = document.querySelector('[data-cell="0-0"]');
        if (!cell) return false;
        cell.click();
        return true;
      })()`,
    );
    assert(clickedCell, "应能选中数独格子 (0,0)");
    await waitFor(
      cdp,
      `Boolean(document.querySelector('[data-testid="sudoku-symbol-picker"]'))`,
    );
    await evaluate<void>(
      cdp,
      `(() => {
        const picker = document.querySelector('[data-testid="sudoku-symbol-picker"]');
        const sym = Array.from(picker.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === '道路');
        sym?.click();
      })()`,
    );
    await sleep(100);
    const cellDraftText = await evaluate<string>(
      cdp,
      `document.querySelector('[data-cell="0-0"]')?.textContent || ''`,
    );
    assert(cellDraftText.includes("道路"), `填入草稿后格子文本期望含「道路」，实际 ${cellDraftText}`);
    console.log("✓ Check 2 (yituowu-c7-p2 SudokuGrid bold region borders & interactive draft) passed");

    // 3) Recognition drill (/tutorials/practice?course=yituowu&mode=recognize)
    await navigate(cdp, `${base}/tutorials/practice?course=yituowu&mode=recognize`);
    await waitFor(
      cdp,
      `Boolean(document.querySelector('[data-recognition-question]'))`,
    );
    const preAnswer = await evaluate<{
      optionCount: number;
      hasSubtleSourceBeforeSubmit: boolean;
    }>(
      cdp,
      `(() => {
        const card = document.querySelector('[data-recognition-question]');
        if (!card) return { optionCount: 0, hasSubtleSourceBeforeSubmit: true };
        const leftBadges = card.firstElementChild?.firstElementChild;
        const subtleSpans = leftBadges ? leftBadges.querySelectorAll('.text-subtle') : [];
        const opts = card.querySelectorAll('.grid button');
        return {
          optionCount: opts.length,
          hasSubtleSourceBeforeSubmit: subtleSpans.length > 0,
        };
      })()`,
    );
    assert(preAnswer.optionCount === 4, `识别训练应展示 4 选项，实际 ${preAnswer.optionCount}`);
    assert(!preAnswer.hasSubtleSourceBeforeSubmit, "作答前不应渲染来源标签");

    // 点击第 1 个分类选项后应揭示来源标签
    const clickedRecog = await evaluate<boolean>(
      cdp,
      `(() => {
        const card = document.querySelector('[data-recognition-question]');
        const btn = card?.querySelector('.grid button');
        if (!btn) return false;
        btn.click();
        return true;
      })()`,
    );
    assert(clickedRecog, "应能点击识别训练分类选项");
    await waitFor(
      cdp,
      `(() => {
        const card = document.querySelector('[data-recognition-question]');
        const leftBadges = card?.firstElementChild?.firstElementChild;
        return Boolean(leftBadges?.querySelector('.text-subtle')?.textContent?.trim());
      })()`,
    );
    const sourceTextAfter = await evaluate<string>(
      cdp,
      `document.querySelector('[data-recognition-question]')?.firstElementChild?.firstElementChild?.querySelector('.text-subtle')?.textContent?.trim() || ''`,
    );
    assert(sourceTextAfter.length > 0, "作答后应揭示来源标签");
    console.log("✓ Check 3 (recognition drill pre-answer source spoiler hidden & post-answer reveal) passed");

    assert(pageErrors.length === 0, `Page errors occurred: ${pageErrors.join(" | ")}`);
    console.log("[e2e-yituowu] ALL 3 CHECKS PASSED (0 page errors)");
  } finally {
    ws?.close();
    chrome.kill("SIGKILL");
    await sleep(200);
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  console.error(`✗ [e2e-yituowu] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
