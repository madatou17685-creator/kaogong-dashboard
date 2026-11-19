#!/usr/bin/env node
/**
 * M18.2 / M18.3 申论 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:shenlun -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m18/e2e.json
 *
 * 覆盖：
 *  - 空答案不能提交；中文 / 英文 / 数字 / 标点 / 换行计数与方格一致
 *  - 中文 IME composition 期间不拦截、不改写输入
 *  - 500ms 自动保存；刷新恢复草稿
 *  - 首次提交生成不可变 attempt，之后才展开参考答案（n=3 / Q4 n=2，粉笔系同源）
 *  - 逐点未评完不能完成复盘；评完后首页 / 全卷复盘同步
 *  - 二稿同版本可比较；模拟 rubricVersion 变化后只保留快照、不重写历史
 *  - 待复盘只取每题最新 attempt，不累计旧稿
 *  - localStorage 抛错：文本未丢、错误可见、复制兜底
 *  - Q4 评分点 4 证据跳到资料 6 准确段落；资料 1 跨页段落锚点完整
 *  - 只有作答、未达 85% 阅读进度时，首页仍能续学
 *  - 作答过程 0 外部请求 / 0 模型请求 / 0 非 GET 请求（无 DB 写路径）
 *  - 结束后清理 localStorage 与临时 profile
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
import { parseShenlunPaper, computeShenlunQuestionHash } from "@kg/tutorial";
import { createDefaultProfile, layoutBlock } from "@kg/tutorial/shenlun-layout";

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

interface NetworkEntry {
  url: string;
  method: string;
  type: string;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const KEY = "kg:shenlun:v1";
const C2P1 = "/tutorials/shenlun/c2-p1";
const C2P4 = "/tutorials/shenlun/c2-p4";
const C1P1 = "/tutorials/shenlun/c1-p1";
const C2P2 = "/tutorials/shenlun/c2-p2";
const C3P0 = "/tutorials/shenlun/c3-p0";
const HOME = "/tutorials";
const HUB = "/shenlun";
const BANK = "/shenlun/bank";

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m18/e2e.json";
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
      console.log("用法：npm run e2e:shenlun -- [--base=<url>] [--out=<json>]");
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!base.startsWith("http://") && !base.startsWith("https://")) {
    throw new Error(`--base 不是合法 URL：${base}`);
  }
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
  await waitForCondition(
    cdp,
    "document.querySelector('[data-reader-toolbar]') !== null",
    10_000,
  );
  await sleep(250);
}

async function reload(cdp: Cdp): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  await waitForCondition(cdp, 'document.readyState === "complete"', 10_000);
  await sleep(350);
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

async function readProgress(cdp: Cdp): Promise<Record<string, unknown> | null> {
  return evaluate<Record<string, unknown> | null>(
    cdp,
    `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null"); } catch { return null; } })()`,
  );
}

interface AttemptShape {
  attemptId: string;
  questionKey: string;
  questionHash: string;
  rubricVersion: string;
  answerText: string;
  logicalCharacterCount: number;
  usedCellCount: number;
  startedAt: number;
  submittedAt: number;
  durationSeconds: number;
  reviews: Record<
    string,
    { status: string; cause: string | null; note: string; updatedAt: number }
  >;
  reviewCompletedAt: number | null;
  mode?: string;
  targetPointIds?: string[];
  basedOnAttemptId?: string | null;
  essayReviews?: Record<
    string,
    {
      rating: string;
      cause: string | null;
      note: string;
      updatedAt: number;
    }
  >;
}

function attemptsOf(
  progress: Record<string, unknown> | null,
  questionKey: string,
): AttemptShape[] {
  const attempts = progress?.attempts;
  if (typeof attempts !== "object" || attempts === null) return [];
  const list = (attempts as Record<string, unknown>)[questionKey];
  return Array.isArray(list) ? (list as AttemptShape[]) : [];
}

function draftsOf(progress: Record<string, unknown> | null): Record<string, unknown> {
  const drafts = progress?.drafts;
  return typeof drafts === "object" && drafts !== null
    ? (drafts as Record<string, unknown>)
    : {};
}

/** 与页面一致的输入辅助：React 受控组件要走原生 setter + input 事件 */
const HELPERS = String.raw`
window.__sl = {
  q: function (selector, root) { return (root || document).querySelector(selector); },
  all: function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); },
  text: function (selector) { var el = this.q(selector); return el ? (el.innerText || el.textContent || "").trim() : null; },
  textarea: function () { return document.querySelector('textarea[aria-label^="第 "]'); },
  submit: function () {
    var button = document.querySelector('[data-shenlun-submit]');
    if (!button) return false;
    button.click();
    return true;
  },
  clickText: function (text) {
    var button = this.all('button').find(function (b) { return (b.textContent || '').includes(text); });
    if (!button) return false;
    button.click();
    return true;
  },
  stageText: function () { return document.body.innerText; },
  essay: function (criterionId) { return document.querySelector('[data-shenlun-essay-criterion="' + criterionId + '"]'); },
  essayRating: function (criterionId, label) {
    var root = this.essay(criterionId);
    if (!root) return false;
    var button = this.all('button', root).find(function (b) { return (b.textContent || '').trim() === label; });
    if (!button) return false;
    button.click();
    return true;
  },
  setEssayNote: function (criterionId, note) {
    var root = this.essay(criterionId);
    if (!root) return false;
    return this.setValue(root.querySelector('textarea'), note);
  },
  type: function (value) {
    var ta = this.textarea();
    if (!ta) return false;
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    return true;
  },
  setValue: function (el, value) {
    if (!el) return false;
    var proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  },
  point: function (pointId) { return document.querySelector('[data-shenlun-point="' + pointId + '"]'); },
  status: function (pointId, label) {
    var root = this.point(pointId);
    if (!root) return false;
    var button = this.all('button', root).find(function (b) { return (b.textContent || '').trim() === label; });
    if (!button) return false;
    button.click();
    return true;
  },
  setCause: function (pointId, cause) {
    var root = this.point(pointId);
    if (!root) return false;
    return this.setValue(root.querySelector('select'), cause);
  },
  setNote: function (pointId, note) {
    var root = this.point(pointId);
    if (!root) return false;
    return this.setValue(root.querySelector('textarea'), note);
  },
  failStorage: function () {
    window.__slOrigSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException('quota exceeded', 'QuotaExceededError'); };
    return true;
  },
  restoreStorage: function () {
    if (window.__slOrigSetItem) Storage.prototype.setItem = window.__slOrigSetItem;
    return true;
  },
  evidenceHref: function (pointId) {
    var root = this.point(pointId);
    if (!root) return null;
    var link = this.all('a', root).find(function (a) { return (a.textContent || '').includes('跳到原文'); });
    return link ? link.getAttribute('href') : null;
  },
  gridCells: function () { return document.querySelectorAll('[data-shenlun-grid] [role="img"] > div > span').length; },
  scrollToPoint: function (pointId) {
    var el = this.point(pointId);
    if (!el) return false;
    el.scrollIntoView({ block: 'center' });
    return true;
  }
};
`;

async function injectHelpers(cdp: Cdp): Promise<void> {
  await evaluate(cdp, HELPERS);
}

async function insertText(cdp: Cdp, text: string): Promise<void> {
  await cdp.send("Input.insertText", { text });
  await sleep(150);
}

async function readPaper() {
  const file = path.join(
    PROJECT_ROOT,
    "packages/tutorial/src/shenlun-bank/source/paper.json",
  );
  const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
  const parsed = parseShenlunPaper(raw);
  if (!parsed.ok || !parsed.paper) {
    throw new Error(`paper.json 校验失败：${parsed.errors.slice(0, 3).join("；")}`);
  }
  return parsed.paper;
}

function expectedLayout(text: string, capacity: number) {
  const layout = layoutBlock(
    { blockId: "e2e", blockTitle: "e2e", text, capacity },
    createDefaultProfile(),
  );
  return {
    logicalChars: layout.logicalCharCount,
    usedCells: layout.occupiedCellCount,
    rows: layout.rows.length,
    overflow: layout.overflowCells,
  };
}

async function runEmptySubmit(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  await navigate(cdp, base, C2P1);
  await evaluate(cdp, `localStorage.removeItem(${JSON.stringify(KEY)}); true`);
  await reload(cdp);
  await injectHelpers(cdp);
  const step = makeStep(C2P1, "空答案拒绝提交");
  steps.push(step);

  checkTrue(
    step,
    "作答块存在",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-block-type=\"shenlun-practice\"]') !== null",
    ),
  );
  check(
    step,
    "提交按钮禁用",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-shenlun-submit]').disabled",
    ),
    true,
  );
  checkTrue(
    step,
    "提示空答案不能提交",
    await evaluate<boolean>(cdp, "document.body.innerText.includes('空答案不能提交')"),
  );
  checkTrue(
    step,
    "点击也不产生 attempt",
    await evaluate<boolean>(
      cdp,
      "(() => { document.querySelector('[data-shenlun-submit]').click(); return localStorage.getItem('kg:shenlun:v1') === null; })()",
    ),
  );
  checkTrue(
    step,
    "未提交不展开参考答案",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-shenlun-references]') === null",
    ),
  );
}

async function runTypingAndCounting(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
): Promise<string> {
  const question = paper.questions[0];
  if (!question) throw new Error("paper 缺少第 1 题");
  const questionKey = `${paper.paperId}/${question.questionId}`;
  const capacity = question.wordLimit?.max ?? 0;

  await navigate(cdp, base, C2P1);
  await injectHelpers(cdp);
  const step = makeStep(C2P1, "中英数标点换行计数与方格 + IME");
  steps.push(step);

  await evaluate<boolean>(cdp, "window.__sl.type('')");
  const first = "文化创意与旅游深度融合，2025 年接待游客 1.2 亿人次。\n第二行：GDP 增长 5%！";
  await insertText(cdp, first);

  // IME composition：composition 期间输入中文，页面不得拦截或改写
  await evaluate(
    cdp,
    `(() => {
      var ta = window.__sl.textarea();
      ta.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
      return true;
    })()`,
  );
  await insertText(cdp, "中文输入法");
  await evaluate(
    cdp,
    `(() => {
      var ta = window.__sl.textarea();
      ta.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '中文输入法' }));
      return true;
    })()`,
  );

  const fullText = `${first}中文输入法`;
  const expected = expectedLayout(fullText, capacity);
  check(
    step,
    "textarea 保留 IME 文本",
    await evaluate<string>(cdp, "window.__sl.textarea().value"),
    fullText,
  );
  check(
    step,
    "正文字符数",
    await evaluate<number>(
      cdp,
      "Number(document.querySelector('[data-shenlun-char-count]').textContent.trim())",
    ),
    expected.logicalChars,
  );
  check(
    step,
    "已用格数",
    await evaluate<number>(
      cdp,
      "Number(document.querySelector('[data-shenlun-cell-count]').textContent.trim().split('/')[0].trim())",
    ),
    expected.usedCells,
  );
  check(
    step,
    "方格 aria-label 与占格一致",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-grid] [role=\"img\"]').getAttribute('aria-label')",
    ),
    `方格预览：${expected.usedCells} 格已用，每行 20 格`,
  );
  checkTrue(
    step,
    "换行在方格中产生新行",
    await evaluate<boolean>(
      cdp,
      `document.querySelector('[data-shenlun-grid] [role="img"]').querySelectorAll(':scope > div').length >= ${expected.rows}`,
    ),
  );
  check(
    step,
    "500ms 后保存状态为已保存",
    await evaluate<string>(
      cdp,
      "new Promise((resolve) => setTimeout(() => resolve(document.querySelector('[data-shenlun-save-state]').getAttribute('data-shenlun-save-state')), 800))",
    ),
    "saved",
  );
  const progress = await readProgress(cdp);
  check(
    step,
    "草稿写入 localStorage",
    (draftsOf(progress)[questionKey] as { text?: string } | undefined)?.text,
    fullText,
  );
  return fullText;
}

async function runDraftRestore(
  cdp: Cdp,
  base: string,
  steps: Step[],
  fullText: string,
): Promise<void> {
  await reload(cdp);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    "document.querySelector('textarea[aria-label^=\"第 \"]') !== null",
    10_000,
  );
  const step = makeStep(C2P1, "刷新恢复草稿");
  steps.push(step);
  await waitForCondition(
    cdp,
    `window.__sl.textarea().value === ${JSON.stringify(fullText)}`,
    5_000,
  );
  check(
    step,
    "草稿文本恢复",
    await evaluate<string>(cdp, "window.__sl.textarea().value"),
    fullText,
  );
  check(
    step,
    "恢复后状态为已恢复草稿",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-save-state]').getAttribute('data-shenlun-save-state')",
    ),
    "idle",
  );
}

async function runSubmitAndReview(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
  fullText: string,
): Promise<void> {
  const question = paper.questions[0];
  if (!question) throw new Error("paper 缺少第 1 题");
  const questionKey = `${paper.paperId}/${question.questionId}`;
  const pointIds = question.rubric.points.map((point) => point.pointId);
  const capacity = question.wordLimit?.max ?? 0;
  const expected = expectedLayout(fullText, capacity);

  await navigate(cdp, base, C2P1);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    `window.__sl.textarea() !== null && window.__sl.textarea().value === ${JSON.stringify(fullText)}`,
    10_000,
  );
  const step = makeStep(C2P1, "首次提交 → 不可变 attempt + 参考答案");
  steps.push(step);

  const answerProbe = (question.references[0]?.answerText ?? "")
    .replace(/\s+/gu, "")
    .slice(0, 18);
  const materialProbe = (paper.materials[0]?.paragraphs[0]?.text ?? "")
    .replace(/\s+/gu, "")
    .slice(0, 12);
  const searchBeforeSubmit = await evaluate<{
    answerResults: number;
    materialResults: number;
  }>(
    cdp,
    `Promise.all([
      fetch('/api/tutorials/search?key=shenlun&q=${encodeURIComponent(answerProbe)}').then(function (r) { return r.json(); }),
      fetch('/api/tutorials/search?key=shenlun&q=${encodeURIComponent(materialProbe)}').then(function (r) { return r.json(); })
    ]).then(function (items) {
      return { answerResults: items[0].results.length, materialResults: items[1].results.length };
    })`,
  );
  check(step, "提交前搜索不返回参考答案", searchBeforeSubmit.answerResults, 0);
  checkTrue(
    step,
    "提交前仍可搜索材料正文",
    searchBeforeSubmit.materialResults > 0,
  );
  check(
    step,
    "提交前页面不渲染参考答案",
    await evaluate<number>(
      cdp,
      "document.querySelectorAll('[data-shenlun-references]').length",
    ),
    0,
  );
  checkTrue(step, "提交", await evaluate<boolean>(cdp, "window.__sl.submit()"));
  checkTrue(
    step,
    "展开参考答案",
    await waitForCondition(
      cdp,
      "document.querySelector('[data-shenlun-references]') !== null",
      5_000,
    ),
  );

  const progress = await readProgress(cdp);
  const attempts = attemptsOf(progress, questionKey);
  check(step, "attempt 数量", attempts.length, 1);
  const first = attempts[0];
  check(step, "attempt questionKey", first?.questionKey, questionKey);
  check(step, "attempt answerText", first?.answerText, fullText);
  check(step, "attempt 正文字符数", first?.logicalCharacterCount, expected.logicalChars);
  check(step, "attempt 已用格数", first?.usedCellCount, expected.usedCells);
  check(step, "attempt rubricVersion", first?.rubricVersion, question.rubric.rubricVersion);
  check(
    step,
    "attempt questionHash 为 64 位",
    (first?.questionHash ?? "").length,
    64,
  );
  checkTrue(step, "attempt 用时非负", (first?.durationSeconds ?? -1) >= 0);
  check(step, "attempt 尚未完成复盘", first?.reviewCompletedAt, null);
  check(step, "提交后清草稿", questionKey in draftsOf(progress), false);

  check(
    step,
    "参考答案 n=3",
    await evaluate<number>(
      cdp,
      "window.__sl.all('button[aria-pressed]', document.querySelector('[data-shenlun-references]')).filter(function (b) { return !(b.textContent || '').includes('并排比较'); }).length",
    ),
    3,
  );
  checkTrue(
    step,
    "显示粉笔系同源 · 同源组 1",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-references]'); return el !== null && el.innerText.includes('粉笔系同源 · 同源组 1'); })()",
    ),
  );
  checkTrue(
    step,
    "不声称独立机构共识",
    await evaluate<boolean>(
      cdp,
      "!document.body.innerText.includes('独立机构共识') || document.body.innerText.includes('不构成独立机构共识')",
    ),
  );

  checkTrue(
    step,
    "提交后收起编辑器与答案同屏",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('textarea[aria-label^=\"第 \"]') === null",
    ),
  );
  checkTrue(
    step,
    "提供针对性改写",
    await evaluate<boolean>(cdp, "window.__sl.clickText('针对性改写')"),
  );
  await waitForCondition(
    cdp,
    `window.__sl.textarea() !== null && window.__sl.textarea().value === ${JSON.stringify(fullText)}`,
    5_000,
  );
  checkTrue(
    step,
    "改写时收起参考答案",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-shenlun-references]') === null",
    ),
  );

  // 不可变：改写输入只写草稿，不改旧 attempt
  await evaluate<boolean>(cdp, "window.__sl.type('')");
  await insertText(cdp, "（二稿草稿）");
  await sleep(800);
  const afterEdit = await readProgress(cdp);
  check(
    step,
    "旧 attempt 原文不被改写",
    attemptsOf(afterEdit, questionKey)[0]?.answerText,
    fullText,
  );
  const editDraft = draftsOf(afterEdit)[questionKey] as
    | { text?: string; mode?: string; targetPointIds?: string[] }
    | undefined;
  checkTrue(
    step,
    "新输入进入草稿",
    String(editDraft?.text ?? "").includes("（二稿草稿）"),
  );
  check(step, "草稿标记为改写", editDraft?.mode, "revision");
  checkTrue(
    step,
    "改写草稿记录目标项或允许为空",
    Array.isArray(editDraft?.targetPointIds),
  );
  checkTrue(
    step,
    "返回复盘且保留草稿",
    await evaluate<boolean>(cdp, "window.__sl.clickText('返回复盘')"),
  );
  await waitForCondition(
    cdp,
    "document.querySelector('[data-shenlun-references]') !== null",
    5_000,
  );

  // 逐点复盘
  const reviewStep = makeStep(C2P1, "逐点复盘：未评完不能完成，评完同步");
  steps.push(reviewStep);
  checkTrue(
    reviewStep,
    "显示 0/5 未评",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-review-progress]'); return el !== null && el.innerText.includes('已评 0/5 项'); })()",
    ),
  );
  checkTrue(
    reviewStep,
    "未评完不能标记完成",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-review-progress]'); return el !== null && el.innerText.includes('不能标记完成'); })()",
    ),
  );

  for (const pointId of pointIds.slice(0, -1)) {
    checkTrue(
      reviewStep,
      `${pointId} covered`,
      await evaluate<boolean>(
        cdp,
        `window.__sl.status(${JSON.stringify(pointId)}, '已覆盖')`,
      ),
    );
  }
  await sleep(700);
  const partialProgress = await readProgress(cdp);
  check(
    reviewStep,
    "少评一点仍为未完成",
    attemptsOf(partialProgress, questionKey)[0]?.reviewCompletedAt,
    null,
  );

  const lastPoint = pointIds.at(-1);
  if (lastPoint) {
    checkTrue(
      reviewStep,
      `${lastPoint} covered`,
      await evaluate<boolean>(
        cdp,
        `window.__sl.status(${JSON.stringify(lastPoint)}, '已覆盖')`,
      ),
    );
  }
  await sleep(800);
  const reviewedProgress = await readProgress(cdp);
  const reviewedAttempt = attemptsOf(reviewedProgress, questionKey)[0];
  checkTrue(
    reviewStep,
    "全部评点后写入 reviewCompletedAt",
    (reviewedAttempt?.reviewCompletedAt ?? null) !== null,
  );
  check(
    reviewStep,
    "5 个评分点都有状态",
    Object.keys(reviewedAttempt?.reviews ?? {}).length,
    5,
  );
  checkTrue(
    reviewStep,
    "界面显示完成复盘",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-review-progress]'); return el !== null && el.innerText.includes('完成复盘'); })()",
    ),
  );

  // 错因 / 备注
  checkTrue(
    reviewStep,
    "设置错因",
    await evaluate<boolean>(
      cdp,
      `window.__sl.setCause(${JSON.stringify(pointIds[0])}, 'material-reading')`,
    ),
  );
  checkTrue(
    reviewStep,
    "设置备注",
    await evaluate<boolean>(
      cdp,
      `window.__sl.setNote(${JSON.stringify(pointIds[0])}, 'E2E 备注')`,
    ),
  );
  await sleep(800);
  const noted = await readProgress(cdp);
  const notedReview = attemptsOf(noted, questionKey)[0]?.reviews[pointIds[0] ?? ""];
  check(reviewStep, "错因已保存", notedReview?.cause, "material-reading");
  check(reviewStep, "备注已保存", notedReview?.note, "E2E 备注");

  // hub / 全卷复盘同步（M22.4：申论已从教程首页迁到 /shenlun）
  await navigate(cdp, base, HUB);
  await waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-kpi="answered"]') !== null`,
    10_000,
  );
  await sleep(500);
  const hubAnswered = await evaluate<string>(
    cdp,
    `document.querySelector('[data-shenlun-kpi="answered"]')?.innerText ?? ""`,
  );
  const hubWeak = await evaluate<string>(
    cdp,
    `document.querySelector('[data-shenlun-kpi="weak"]')?.innerText ?? ""`,
  );
  checkTrue(
    reviewStep,
    "hub 题型覆盖 1/28",
    hubAnswered.includes("1") && hubAnswered.includes("/ 28 题"),
  );
  checkTrue(reviewStep, "hub 待改进 0", hubWeak.includes("0"));

  await navigate(cdp, base, BANK);
  await waitForCondition(
    cdp,
    `document.querySelector('a[href^="/shenlun/q/jiangsu-a-2025/q1"]') !== null`,
    10_000,
  );
  const bankQ1Text = await evaluate<string>(
    cdp,
    `[...document.querySelectorAll('a[href^="/shenlun/q/jiangsu-a-2025/q1"]')].map(function (a) { return a.textContent || ""; }).join(" ")`,
  );
  checkTrue(reviewStep, "题库题目行已复盘", bankQ1Text.includes("已复盘"));
  checkTrue(reviewStep, "题库题目行要点 5/5", bankQ1Text.includes("要点 5/5"));

  await navigate(cdp, base, C3P0);
  await waitForCondition(
    cdp,
    "document.querySelector('[data-shenlun-stat=\"reviewed\"]') !== null",
    10_000,
  );
  await sleep(400);
  check(
    reviewStep,
    "复盘页完成复盘 1/4",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-stat=\"reviewed\"]').textContent.trim()",
    ),
    "1/4",
  );
  check(
    reviewStep,
    "复盘页待复盘 0",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-stat=\"pending\"]').textContent.trim()",
    ),
    "0",
  );
  check(
    reviewStep,
    "复盘页自评覆盖 5/5",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-stat=\"coverage\"]').textContent.trim()",
    ),
    "5/5",
  );
}

async function runSecondAttempt(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
): Promise<void> {
  const question = paper.questions[0];
  if (!question) throw new Error("paper 缺少第 1 题");
  const questionKey = `${paper.paperId}/${question.questionId}`;
  const pointIds = question.rubric.points.map((point) => point.pointId);

  await navigate(cdp, base, C2P1);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    "window.__sl.textarea() !== null && window.__sl.textarea().value.length > 0",
    10_000,
  );
  const step = makeStep(C2P1, "第二稿：改写模式、同版本比较与最新稿待改进");
  steps.push(step);

  // 第二稿：追加一句后提交
  await evaluate<boolean>(cdp, "window.__sl.type('')");
  await insertText(cdp, "第二稿补充一句。");
  checkTrue(step, "提交第二稿", await evaluate<boolean>(cdp, "window.__sl.submit()"));
  await sleep(600);
  const progress = await readProgress(cdp);
  const attempts = attemptsOf(progress, questionKey);
  check(step, "attempt 数量 2", attempts.length, 2);
  check(step, "第二稿未复盘", attempts[1]?.reviewCompletedAt, null);
  check(step, "第二稿标记为看反馈后改写", attempts[1]?.mode, "revision");
  check(
    step,
    "第二稿记录基于第一稿",
    attempts[1]?.basedOnAttemptId,
    attempts[0]?.attemptId,
  );
  checkTrue(
    step,
    "第二稿记录改写目标列表",
    Array.isArray(attempts[1]?.targetPointIds),
  );

  checkTrue(
    step,
    "二稿同版本可比较",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-shenlun-comparison]') !== null && document.querySelector('[data-shenlun-comparison]').innerText.includes('同一 questionHash 与 rubricVersion')",
    ),
  );

  // 只评 1 点 missed → 待复盘 1，覆盖 0/1，且不累计第一稿的 5 点
  checkTrue(
    step,
    "第二稿第 1 点评为遗漏",
    await evaluate<boolean>(
      cdp,
      `window.__sl.status(${JSON.stringify(pointIds[0])}, '遗漏')`,
    ),
  );
  await sleep(800);

  await navigate(cdp, base, HUB);
  await waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-kpi="weak"]') !== null`,
    10_000,
  );
  await sleep(500);
  const hubWeak2 = await evaluate<string>(
    cdp,
    `document.querySelector('[data-shenlun-kpi="weak"]')?.innerText ?? ""`,
  );
  const hubAnswered2 = await evaluate<string>(
    cdp,
    `document.querySelector('[data-shenlun-kpi="answered"]')?.innerText ?? ""`,
  );
  checkTrue(step, "hub 待改进只取最新稿（1）", hubWeak2.includes("1"));
  checkTrue(
    step,
    "hub 题型覆盖仍 1/28",
    hubAnswered2.includes("1") && hubAnswered2.includes("/ 28 题"),
  );

  await navigate(cdp, base, BANK);
  await waitForCondition(
    cdp,
    `document.querySelector('a[href^="/shenlun/q/jiangsu-a-2025/q1"]') !== null`,
    10_000,
  );
  const bankQ1Text2 = await evaluate<string>(
    cdp,
    `[...document.querySelectorAll('a[href^="/shenlun/q/jiangsu-a-2025/q1"]')].map(function (a) { return a.textContent || ""; }).join(" ")`,
  );
  checkTrue(
    step,
    "题库题目行待自评 4（新稿未评完）",
    bankQ1Text2.includes("待自评 4 点"),
  );
  checkTrue(step, "题库题目行要点 1/5", bankQ1Text2.includes("要点 1/5"));

  // 模拟 rubricVersion 变化：只保留历史快照，不错误比较、不重写历史
  await navigate(cdp, base, C2P1);
  await injectHelpers(cdp);
  await evaluate(
    cdp,
    `(() => {
      var raw = JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}));
      var list = raw.attempts[${JSON.stringify(questionKey)}];
      list[list.length - 1].rubricVersion = 'E2E-changed-rubric';
      localStorage.setItem(${JSON.stringify(KEY)}, JSON.stringify(raw));
      return true;
    })()`,
  );
  await reload(cdp);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    "document.querySelector('[data-shenlun-comparison]') !== null",
    10_000,
  );
  checkTrue(
    step,
    "版本变化后只保留历史快照",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-comparison]'); return el !== null && el.innerText.includes('版本不同，仅保留历史快照'); })()",
    ),
  );
  checkTrue(
    step,
    "旧版本逐点复盘只读",
    await evaluate<boolean>(
      cdp,
      "Array.prototype.slice.call(document.querySelectorAll('[data-shenlun-point=\"q1-p1\"] button')).every(function (b) { return b.disabled; })",
    ),
  );
  const afterVersion = await readProgress(cdp);
  const versioned = attemptsOf(afterVersion, questionKey);
  check(step, "历史仍保留 2 稿", versioned.length, 2);
  check(
    step,
    "历史第一稿原文未被重写",
    versioned[0]?.answerText,
    attempts[0]?.answerText,
  );
  check(
    step,
    "历史第一稿 rubricVersion 未变",
    versioned[0]?.rubricVersion,
    question.rubric.rubricVersion,
  );
}

async function runStorageFailure(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
): Promise<void> {
  const question = paper.questions[3] ?? paper.questions[0];
  if (!question) throw new Error("paper 缺少题目");
  const questionKey = `${paper.paperId}/${question.questionId}`;
  const pagePath = `/tutorials/shenlun/c2-p${question.ordinal}`;

  await navigate(cdp, base, pagePath);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    "document.querySelector('textarea[aria-label^=\"第 \"]') !== null",
    10_000,
  );
  const step = makeStep(pagePath, "localStorage 抛错：文本未丢、错误可见、可复制");
  steps.push(step);

  checkTrue(step, "注入写失败", await evaluate<boolean>(cdp, "window.__sl.failStorage()"));
  await evaluate<boolean>(cdp, "window.__sl.type('')");
  const answer = "存储失败时这段文字必须保留。";
  await insertText(cdp, answer);
  await sleep(900);

  check(
    step,
    "保存状态为失败",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-save-state]').getAttribute('data-shenlun-save-state')",
    ),
    "error",
  );
  checkTrue(
    step,
    "错误可见",
    await evaluate<boolean>(
      cdp,
      "document.querySelector('[data-shenlun-storage-error]') !== null",
    ),
  );
  check(
    step,
    "编辑器文本未丢",
    await evaluate<string>(cdp, "window.__sl.textarea().value"),
    answer,
  );
  checkTrue(
    step,
    "提供复制答案兜底",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-storage-error]'); return el !== null && el.innerText.includes('复制答案'); })()",
    ),
  );
  const progress = await readProgress(cdp);
  check(
    step,
    "没有伪造已保存的草稿",
    questionKey in draftsOf(progress),
    false,
  );

  checkTrue(
    step,
    "恢复 localStorage",
    await evaluate<boolean>(cdp, "window.__sl.restoreStorage()"),
  );
  checkTrue(
    step,
    "重试保存",
    await evaluate<boolean>(
      cdp,
      "(() => { var b = Array.prototype.slice.call(document.querySelectorAll('[data-shenlun-storage-error] button')).find(function (x) { return (x.textContent || '').includes('重试保存'); }); if (!b) return false; b.click(); return true; })()",
    ),
  );
  await sleep(500);
  const retried = await readProgress(cdp);
  check(
    step,
    "重试后草稿写入",
    (draftsOf(retried)[questionKey] as { text?: string } | undefined)?.text,
    answer,
  );
}

async function runEvidence(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
): Promise<void> {
  const q4 = paper.questions[3];
  if (!q4) throw new Error("paper 缺少第 4 题");
  const point = q4.rubric.points[3];
  if (!point) throw new Error("Q4 缺少第 4 个评分点");
  const evidence = point.materialEvidence[0];
  if (!evidence) throw new Error("Q4 评分点 4 缺少证据");
  const pagePath = `/tutorials/shenlun/c2-p${q4.ordinal}`;

  await navigate(cdp, base, pagePath);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    "document.querySelector('textarea[aria-label^=\"第 \"]') !== null",
    10_000,
  );
  // 提交一段短答，展开评分点
  await evaluate<boolean>(cdp, "window.__sl.type('')");
  await insertText(cdp, "E2E 证据跳转测试作答。");
  await evaluate<boolean>(cdp, "window.__sl.submit()");
  await waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-point="${point.pointId}"]') !== null`,
    5_000,
  );
  const step = makeStep(pagePath, "Q4 资料 6 证据跳转 + 资料 1 跨页锚点");
  steps.push(step);

  checkTrue(
    step,
    "Q4 参考答案 n=2 且粉笔系同源",
    await evaluate<boolean>(
      cdp,
      "document.body.innerText.includes('参考答案 2 份 · 粉笔系同源 · 同源组 1')",
    ),
  );
  const href = await evaluate<string | null>(
    cdp,
    `window.__sl.evidenceHref(${JSON.stringify(point.pointId)})`,
  );
  const expectedEvidencePath = `/tutorials/shenlun/c1-p${paper.materials[5]?.ordinal ?? 6}#shenlun-paragraph-${evidence.paragraphId}`;
  checkTrue(
    step,
    "证据链接指向资料 6 准确段落并带返题路径",
    typeof href === "string" &&
      href.startsWith(expectedEvidencePath.split("#")[0] ?? "") &&
      href.includes("returnTo=") &&
      href.endsWith(`#shenlun-paragraph-${evidence.paragraphId}`),
  );
  checkTrue(
    step,
    "评分点显示资料 6（不是资料 7）",
    await evaluate<boolean>(
      cdp,
      `(() => { var el = document.querySelector('[data-shenlun-point="${point.pointId}"]'); return el !== null && el.innerText.includes(${JSON.stringify(paper.materials[5]?.label ?? "资料 6")}); })()`,
    ),
  );

  checkTrue(
    step,
    "Q4 展示独立篇章维度",
    await evaluate<boolean>(
      cdp,
      "(() => { var el = document.querySelector('[data-shenlun-rubric]'); return el !== null && el.innerText.includes('篇章维度') && el.innerText.includes('审题与立意'); })()",
    ),
  );
  const essayIds = q4.rubric.essayCriteria.map(
    (criterion) => criterion.criterionId,
  );
  check(
    step,
    "Q4 篇章维度数量",
    await evaluate<number>(
      cdp,
      "document.querySelectorAll('[data-shenlun-essay-criterion]').length",
    ),
    essayIds.length,
  );
  for (const criterionId of essayIds) {
    checkTrue(
      step,
      `${criterionId} 标记基本达成`,
      await evaluate<boolean>(
        cdp,
        `window.__sl.essayRating(${JSON.stringify(criterionId)}, '基本达成')`,
      ),
    );
  }
  if (essayIds[0]) {
    await evaluate<boolean>(
      cdp,
      `window.__sl.setEssayNote(${JSON.stringify(essayIds[0])}, 'E2E 篇章改法')`,
    );
  }
  await sleep(800);
  const q4Key = `${paper.paperId}/${q4.questionId}`;
  const q4Progress = await readProgress(cdp);
  const q4Attempt = attemptsOf(q4Progress, q4Key)[0] as
    | { essayReviews?: Record<string, { rating?: string; note?: string }>; mode?: string }
    | undefined;
  check(
    step,
    "Q4 五个篇章维度均写入本机",
    Object.keys(q4Attempt?.essayReviews ?? {}).length,
    essayIds.length,
  );
  check(
    step,
    "Q4 首个维度备注已保存",
    q4Attempt?.essayReviews?.[essayIds[0] ?? ""]?.note,
    "E2E 篇章改法",
  );
  check(step, "Q4 初稿模式", q4Attempt?.mode, "initial");
  check(
    step,
    "Q4 attempt questionHash 与源一致",
    (q4Attempt as { questionHash?: string } | undefined)?.questionHash,
    computeShenlunQuestionHash(q4),
  );
  check(
    step,
    "Q4 attempt rubricVersion 与源一致",
    (q4Attempt as { rubricVersion?: string } | undefined)?.rubricVersion,
    q4.rubric.rubricVersion,
  );

  if (href) {
    await navigate(cdp, base, href.split("#")[0] ?? href);
    const anchorOk = await evaluate<boolean>(
      cdp,
      `(() => {
        var el = document.getElementById(${JSON.stringify(`shenlun-paragraph-${evidence.paragraphId}`)});
        if (!el) return false;
        return el.innerText.replace(/\\s+/g, "").includes(${JSON.stringify(evidence.quote.replace(/\s+/gu, ""))});
      })()`,
    );
    checkTrue(step, "资料 6 段落锚点存在且包含证据原文", anchorOk);
    checkTrue(
      step,
      "材料页提供返回本题",
      await evaluate<boolean>(
        cdp,
        "Array.prototype.slice.call(document.querySelectorAll('a')).some(function (a) { return (a.textContent || '').includes('返回本题') && (a.getAttribute('href') || '').indexOf('/tutorials/shenlun/c2-p') === 0; })",
      ),
    );
  }

  // 资料 1 跨页合并段落：全部 paragraphId 锚点存在且文本一致
  const m1 = paper.materials[0];
  if (!m1) throw new Error("paper 缺少资料 1");
  await navigate(cdp, base, `/tutorials/shenlun/c1-p${m1.ordinal}`);
  const anchorReport = await evaluate<{
    missing: string[];
    mismatch: string[];
    count: number;
  }>(
    cdp,
    `(() => {
      var expected = ${JSON.stringify(
        m1.paragraphs.map((paragraph) => ({
          id: paragraph.paragraphId,
          text: paragraph.text.replace(/\s+/gu, ""),
        })),
      )};
      var missing = [];
      var mismatch = [];
      expected.forEach(function (item) {
        var el = document.getElementById('shenlun-paragraph-' + item.id);
        if (!el) { missing.push(item.id); return; }
        var actual = (el.innerText || '').replace(/\s+/g, '');
        if (actual.indexOf(item.text) < 0) mismatch.push(item.id);
      });
      return { missing: missing, mismatch: mismatch, count: expected.length };
    })()`,
  );
  check(step, "资料 1 段落数", anchorReport.count, m1.paragraphs.length);
  check(step, "资料 1 缺失锚点", anchorReport.missing, []);
  check(step, "资料 1 锚点文本不一致", anchorReport.mismatch, []);
}


async function runFlushOnHide(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
): Promise<void> {
  const question = paper.questions[1];
  if (!question) throw new Error("paper 缺少第 2 题");
  const questionKey = `${paper.paperId}/${question.questionId}`;
  const text = "页面隐藏前必须落盘的草稿。";

  await navigate(cdp, base, C2P2);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    "document.querySelector('textarea[aria-label^=\"第 \"]') !== null",
    10_000,
  );
  const step = makeStep(C2P2, "页面隐藏 / 卸载前 flush");
  steps.push(step);

  await evaluate<boolean>(cdp, "window.__sl.type('')");
  await insertText(cdp, text);
  // 小于 500ms 防抖窗口就离开页面，只能靠 pagehide / 卸载 flush
  await sleep(80);
  await navigate(cdp, base, C2P1);
  await sleep(150);
  const progress = await readProgress(cdp);
  check(
    step,
    "离开页面时草稿已落盘",
    (draftsOf(progress)[questionKey] as { text?: string } | undefined)?.text,
    text,
  );

  await navigate(cdp, base, C2P2);
  await injectHelpers(cdp);
  await waitForCondition(
    cdp,
    `window.__sl.textarea() && window.__sl.textarea().value === ${JSON.stringify(text)}`,
    5_000,
  );
  check(
    step,
    "返回页面恢复草稿",
    await evaluate<string>(cdp, "window.__sl.textarea().value"),
    text,
  );
}

async function runOrphan(
  cdp: Cdp,
  base: string,
  steps: Step[],
  paper: Awaited<ReturnType<typeof readPaper>>,
): Promise<void> {
  const orphanKey = `${paper.paperId}/removed-q`;
  const step = makeStep(C3P0, "内容更新后的旧 attempt orphan");
  steps.push(step);

  await navigate(cdp, base, C3P0);
  await evaluate(
    cdp,
    `(() => {
      var raw = JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}));
      var keys = Object.keys(raw.attempts || {});
      var template = keys.length > 0 ? raw.attempts[keys[0]][0] : null;
      if (!template) return false;
      var orphan = JSON.parse(JSON.stringify(template));
      orphan.attemptId = 'orphan-1';
      orphan.questionKey = ${JSON.stringify(orphanKey)};
      raw.attempts[${JSON.stringify(orphanKey)}] = [orphan];
      localStorage.setItem(${JSON.stringify(KEY)}, JSON.stringify(raw));
      return true;
    })()`,
  );
  await reload(cdp);
  await waitForCondition(
    cdp,
    "document.querySelector('[data-shenlun-stat=\"answered\"]') !== null",
    10_000,
  );
  await sleep(400);

  const orphanUi = await evaluate<{ exists: boolean; text: string }>(
    cdp,
    `(() => {
      var el = document.querySelector('[data-shenlun-orphans]');
      return { exists: el !== null, text: el ? el.innerText : '' };
    })()`,
  );
  check(step, "orphan 区块可见", orphanUi.exists, true);
  check(
    step,
    "Q4 由当前版本统计",
    await evaluate<string | null>(
      cdp,
      "document.querySelector('[data-shenlun-question=\"q4\"]')?.getAttribute('data-shenlun-question-stage') ?? null",
    ),
    "reviewing",
  );
  check(
    step,
    "Q1 旧 rubric 只留历史",
    await evaluate<string | null>(
      cdp,
      "document.querySelector('[data-shenlun-question=\"q1\"]')?.getAttribute('data-shenlun-question-stage') ?? null",
    ),
    "stale",
  );
  checkTrue(
    step,
    "orphan 明确列出 questionKey 与稿数",
    orphanUi.text.includes(orphanKey) && orphanUi.text.includes("1 稿"),
  );
  check(
    step,
    "orphan 不并入已作答；旧 rubric 的 Q1 也不计入",
    await evaluate<string>(
      cdp,
      "document.querySelector('[data-shenlun-stat=\"answered\"]').textContent.trim()",
    ),
    "1/4",
  );

  await navigate(cdp, base, HUB);
  await waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-kpi="answered"]') !== null && document.querySelector('[data-shenlun-next]') !== null`,
    10_000,
  );
  await sleep(500);
  await navigate(cdp, base, BANK);
  await waitForCondition(
    cdp,
    `document.querySelector('a[href^="/shenlun/q/jiangsu-a-2025/q1"]') !== null`,
    10_000,
  );
  const orphanRow = await evaluate<string>(
    cdp,
    `[...document.querySelectorAll('a[href^="/shenlun/q/jiangsu-a-2025/q1"]')].map(function (a) { return a.textContent || ""; }).join(" ")`,
  );
  checkTrue(step, "题库题目行提示需重做", orphanRow.includes("需重做"));
}

async function runContinueAfterAnswer(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep(HUB, "有草稿时 hub 优先继续草稿");
  steps.push(step);
  // 先回到最近作答页（不滚动 → 方法阅读进度仍为 0），再回 hub 看下一步。
  await navigate(cdp, base, C2P1);
  await sleep(500);
  await navigate(cdp, base, HUB);
  await waitForCondition(
    cdp,
    `document.querySelector('[data-shenlun-kpi="answered"]') !== null`,
    10_000,
  );
  await sleep(500);
  const answered = await evaluate<string>(
    cdp,
    `document.querySelector('[data-shenlun-kpi="answered"]')?.innerText ?? ""`,
  );
  checkTrue(step, "已作答题数 > 0", !answered.startsWith("0/"));
  checkTrue(
    step,
    "下一步入口存在",
    await evaluate<boolean>(
      cdp,
      `document.querySelector('[data-shenlun-next] a') !== null`,
    ),
  );
  checkTrue(
    step,
    "下一步优先草稿",
    await evaluate<boolean>(
      cdp,
      `(() => { var a = document.querySelector('[data-shenlun-next] a'); var h = a ? (a.getAttribute('href') || '') : ''; return h === '/shenlun/q/jiangsu-a-2025/q2'; })()`,
    ),
  );
  checkTrue(
    step,
    "下一步文案为继续草稿",
    await evaluate<boolean>(
      cdp,
      `(() => { var el = document.querySelector('[data-shenlun-next]'); return el !== null && el.innerText.includes('继续草稿'); })()`,
    ),
  );
  checkTrue(
    step,
    "方法阅读仍为 0/17",
    await evaluate<boolean>(
      cdp,
      `(() => { var el = document.querySelector('[data-shenlun-kpi="method"]'); return el !== null && el.innerText.includes("/ 17 节"); })()`,
    ),
  );
}

async function runResponsive(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const pages = [C2P1, C2P4, C3P0];
  for (const pagePath of pages) {
    for (const width of [390, 768, 1440]) {
      await setViewport(cdp, width, 900, 1);
      await navigate(cdp, base, pagePath);
      const step = makeStep(pagePath, `${width}px 无横向溢出`);
      steps.push(step);
      const result = await evaluate<{
        innerWidth: number;
        scrollWidth: number;
        bodyScrollWidth: number;
        offenders: string[];
      }>(
        cdp,
        `(() => {
          var vw = window.innerWidth;
          var offenders = [];
          Array.prototype.slice.call(document.querySelectorAll('body *')).forEach(function (el) {
            var style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            if (el.closest('[aria-hidden="true"]') !== null) return;
            var r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return;
            if (r.right <= vw + 1 && r.left >= -1) return;
            var container = el.closest('.overflow-x-auto, [data-scroll-container]');
            if (container !== null && container !== el) return;
            offenders.push(el.tagName + '.' + (typeof el.className === 'string' ? el.className.slice(0, 120) : ''));
          });
          return {
            innerWidth: vw,
            scrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            offenders: offenders.slice(0, 5)
          };
        })()`,
      );
      check(step, "innerWidth", result.innerWidth, width);
      check(step, "scrollWidth===innerWidth", result.scrollWidth, result.innerWidth);
      checkTrue(step, "body 不横向溢出", result.bodyScrollWidth <= result.innerWidth);
      check(step, "越界元素", result.offenders, []);
    }
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const paper = await readPaper();
  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-shenlun-${process.pid}`,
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
  const network: NetworkEntry[] = [];
  let ws: WebSocket | null = null;
  try {
    const port = await waitForChrome(userDataDir);
    const target = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then(
      (response) =>
        response.json() as Promise<{ webSocketDebuggerUrl: string; id: string }>,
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
    cdp.on("Network.requestWillBeSent", (params) => {
      const entry = params as {
        request?: { url?: string; method?: string };
        type?: string;
      };
      const url = entry.request?.url ?? "";
      if (url.startsWith("data:") || url.startsWith("blob:")) return;
      network.push({
        url,
        method: entry.request?.method ?? "GET",
        type: entry.type ?? "",
      });
    });

    await runEmptySubmit(cdp, args.base, steps);
    const fullText = await runTypingAndCounting(cdp, args.base, steps, paper);
    await runDraftRestore(cdp, args.base, steps, fullText);
    await runFlushOnHide(cdp, args.base, steps, paper);
    await runSubmitAndReview(cdp, args.base, steps, paper, fullText);

    await runSecondAttempt(cdp, args.base, steps, paper);
    await runStorageFailure(cdp, args.base, steps, paper);
    await runEvidence(cdp, args.base, steps, paper);
    await runOrphan(cdp, args.base, steps, paper);
    await runContinueAfterAnswer(cdp, args.base, steps);
    await runResponsive(cdp, args.base, steps);

    // 运行时边界
    const boundary = makeStep(
      "global",
      "运行时边界：0 外部 / 0 模型 / 0 非 GET（内部搜索 GET 允许）",
    );
    steps.push(boundary);
    const origin = new URL(args.base).origin;
    const external = network.filter((entry) => !entry.url.startsWith(origin));
    const nonGet = network.filter((entry) => entry.method !== "GET");
    const apiCalls = network.filter((entry) => entry.url.includes("/api/"));
    const unexpectedApiCalls = apiCalls.filter(
      (entry) => !entry.url.includes("/api/tutorials/search"),
    );
    const modelCalls = network.filter((entry) =>
      /openai|anthropic|deepseek|dashscope|chat\/completions|generativelanguage/i.test(
        entry.url,
      ),
    );
    check(boundary, "外部请求", external.map((entry) => entry.url), []);
    check(boundary, "非 GET 请求（无 DB 写路径）", nonGet.map((entry) => `${entry.method} ${entry.url}`), []);
    check(
      boundary,
      "除教程搜索外的 API 请求",
      unexpectedApiCalls.map((entry) => entry.url),
      [],
    );
    check(boundary, "模型请求", modelCalls.map((entry) => entry.url), []);
    checkTrue(boundary, "记录到同源请求", network.length > 0);

    // 清理：删除本机测试作答
    await navigate(cdp, args.base, C2P1);
    const cleaned = await evaluate<boolean>(
      cdp,
      `(() => { localStorage.removeItem(${JSON.stringify(KEY)}); return localStorage.getItem(${JSON.stringify(KEY)}) === null; })()`,
    );
    const cleanup = makeStep("global", "清理测试作答");
    steps.push(cleanup);
    checkTrue(cleanup, "localStorage 已清空", cleaned);
    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      profile: "temporary",
      tutorial: "shenlun",
      paperId: paper.paperId,
      network: {
        total: network.length,
        external: external.length,
        nonGet: nonGet.length,
        api: apiCalls.length,
        model: modelCalls.length,
      },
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
          `  ✗ ${assertion.name}  expected=${JSON.stringify(assertion.expected)} actual=${JSON.stringify(assertion.actual)}`,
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
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
