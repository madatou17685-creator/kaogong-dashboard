#!/usr/bin/env node
/**
 * M20 SS4 速算练习 E2E（CDP，不引依赖，隔离临时 profile）
 *
 *   npm run e2e:suansuan -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m20/e2e.json
 *
 * 覆盖：
 *  - 从 /overview 点侧栏「速算练习」进入 /suansuan；首页 1,316/1,736、
 *    1,269 对照、47 公式、2 excluded、4 KPI、下一步、6 张方法卡
 *  - 单题型 seed 选题与 `selectSuansuanSession` 直接计算一致（不硬编码题）
 *  - 练习模式：正确「正确」、错误「再看一遍 + 参考答案 + 方法提示」、跳过「未作答」
 *  - 比较题键盘 < / >；假设分配 A→Enter→X，A、X 分别在容差内判对（不要求 A+X=B）
 *  - 计时模式提交后不显示对错；Esc/按钮暂停（遮题、冻结）；手动恢复
 *  - 汇总：correct/answered(n)、未作答、分节用时、题量不匹配不评级、
 *    未完成分节「继续练 + 未作答 N 题」、错题清单、重练本组错题/未作答
 *  - 刷新首页：今日已练/正确率/待重练/连续天数与 localStorage 统计一致；
 *    attempt/session/perSection 计数正确；lastConfig 只在整套/单题型写
 *  - localStorage 抛错：saveState=error、错误可见、可复制备份、不显示「已保存」
 *  - 62期作业十三开始门显示「答案 PDF 缺失，47 题由公式计算」
 *  - 0 外部请求 / 非 GET 与 API 仅允许同源 /api/learning（不碰 fenbi.db 或其他写接口） / 0 console error
 *  - 强制要求隔离 KG_LEARNING_DB_PATH（禁止污染真实 data/learning.db）
 *  - 结束清理 localStorage 与临时 profile
 *
 * 说明：自动暂停（visibilitychange）不用合成事件伪造通过；E2E 只断言稳定的
 * 手动暂停，自动暂停的验证方式见 docs/suansuan-module.md「暂停」一节。
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import {
  SUANSUAN_STORAGE_KEY,
  buildSuansuanStats,
  expectedSuansuanAnswerText,
  parseSuansuanConfig,
  parseSuansuanStorage,
  selectSuansuanSession,
  type SuansuanConfig,
  type SuansuanQuestion,
  type SuansuanStorageV1,
} from "@kg/suansuan";
import { readSuansuanBank } from "@kg/suansuan/bank";
import {
  DEFAULT_CDP_BASE,
  assertIsolatedLearningDbPath,
  resolveChromeBinary,
} from "./cdp-common.ts";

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

const KEY = SUANSUAN_STORAGE_KEY;

const URL_SUM = "/suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=final";
const URL_COMPARE =
  "/suansuan/drill?mode=type&type=compare&count=4&practice=practice&seed=compare";
const URL_ASSUME =
  "/suansuan/drill?mode=type&type=assume&count=3&practice=practice&seed=assume";
const URL_TIMED =
  "/suansuan/drill?mode=type&type=sum&count=2&practice=timed&seed=timed";
const URL_MULTIPLY =
  "/suansuan/drill?mode=type&type=multiply&count=2&practice=practice&seed=tolerance";
const URL_62_13 =
  "/suansuan/drill?mode=assignment&cohort=62&assignment=13&practice=practice&seed=e2e13";
const URL_FAIL =
  "/suansuan/drill?mode=type&type=sum&count=1&practice=practice&seed=fail";
const URL_SCRATCH =
  "/suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=scratch";

function parseArgs(argv: string[]): Args {
  let base = DEFAULT_CDP_BASE;
  let out = "docs/evidence/m20/e2e.json";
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
      console.log("用法：npm run e2e:suansuan -- [--base=<url>] [--out=<json>]");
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

function checkIncludes(step: Step, name: string, haystack: string, needle: string): void {
  checkTrue(step, `${name}（含「${needle}」）`, haystack.includes(needle));
}

async function navigate(cdp: Cdp, base: string, route: string): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.navigate", { url: `${base}${route}` });
  await loaded;
  await waitForCondition(
    cdp,
    'document.readyState === "complete"',
    10_000,
  );
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await sleep(250);
}

async function reload(cdp: Cdp): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  await waitForCondition(cdp, 'document.readyState === "complete"', 10_000);
  await sleep(350);
}

/** 与页面一致的输入辅助：React 受控组件走原生 setter + input/change 事件 */
const HELPERS = String.raw`
window.__ss = {
  q: function (selector, root) { return (root || document).querySelector(selector); },
  all: function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); },
  norm: function (value) { return String(value || "").replace(/\s+/g, " ").trim(); },
  body: function () { return this.norm(document.body.innerText); },
  btn: function (label, root) {
    var scope = root || document;
    return this.all("button", scope).find(function (b) { return (b.textContent || "").trim() === label; }) || null;
  },
  click: function (label, root) { var b = this.btn(label, root); if (!b) return false; b.click(); return true; },
  enabled: function (label) { var b = this.btn(label); return !!b && !b.disabled; },
  clickLink: function (label) {
    var link = this.all("a").find(function (a) { return (a.textContent || "").trim() === label; });
    if (!link) return false;
    link.click();
    return true;
  },
  phase: function () {
    var el = document.querySelector("[data-suansuan-phase]");
    return el ? el.getAttribute("data-suansuan-phase") : null;
  },
  qid: function () {
    var el = document.querySelector("[data-suansuan-question]");
    return el ? el.getAttribute("data-suansuan-question") : null;
  },
  feedback: function () {
    var el = document.querySelector("[data-suansuan-feedback]");
    return el ? el.getAttribute("data-suansuan-feedback") : null;
  },
  feedbackText: function () {
    var el = document.querySelector("[data-suansuan-feedback]");
    return el ? this.norm(el.innerText) : "";
  },
  summaryText: function () {
    var el = document.querySelector("[data-suansuan-summary]");
    return el ? this.norm(el.innerText) : "";
  },
  hasSummary: function () { return document.querySelector("[data-suansuan-summary]") !== null; },
  saveState: function () {
    var el = document.querySelector("[data-suansuan-save-state]");
    return el ? el.getAttribute("data-suansuan-save-state") : null;
  },
  saveText: function () {
    var el = document.querySelector("[data-suansuan-save-state]");
    return el ? this.norm(el.innerText) : "";
  },
  storageErrorText: function () {
    var el = this.q("[role='alert']");
    return el ? this.norm(el.innerText) : "";
  },
  setValue: function (el, value) {
    if (!el) return false;
    var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  },
  answerEl: function () { return document.querySelector('input[id$="-answer"]'); },
  aEl: function () { return document.querySelector('input[id$="-a"]'); },
  xEl: function () { return document.querySelector('input[id$="-x"]'); },
  setAnswer: function (value) { return this.setValue(this.answerEl(), value); },
  setA: function (value) { return this.setValue(this.aEl(), value); },
  setX: function (value) { return this.setValue(this.xEl(), value); },
  answerValue: function () { var el = this.answerEl(); return el ? el.value : null; },
  submit: function () { return this.click("提交"); },
  next: function () { return this.click("下一题") || this.click("查看汇总"); },
  skip: function () { return this.click("跳过"); },
  pause: function () { return this.click("暂停"); },
  resume: function () { return this.click("继续"); },
  start: function () { return this.click("开始"); },
  compare: function (symbol) {
    var label = symbol === "<" ? "小于" : "大于";
    var b = this.all("button").find(function (item) { return (item.textContent || "").indexOf(label) === 0; });
    if (!b) return false;
    b.click();
    return true;
  },
  key: function (key) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: key, bubbles: true, cancelable: true }));
    return true;
  },
  pressEnter: function (el) {
    if (!el) return false;
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    return true;
  },
  activeId: function () { return document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null; },
  failStorage: function () {
    window.__ssOrigSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException("quota exceeded", "QuotaExceededError"); };
    return true;
  },
  restoreStorage: function () {
    if (window.__ssOrigSetItem) Storage.prototype.setItem = window.__ssOrigSetItem;
    return true;
  },
  storageRaw: function () { return localStorage.getItem("kg:suansuan:v1"); },
  storage: function () { try { return JSON.parse(localStorage.getItem("kg:suansuan:v1") || "null"); } catch (e) { return null; } },
  removeStorage: function () {
    localStorage.removeItem("kg:suansuan:v1");
    return localStorage.getItem("kg:suansuan:v1") === null;
  },
  pauseDialog: function () {
    var el = document.querySelector('[data-suansuan-phase="paused"]');
    return el ? this.norm(el.innerText) : "";
  },
  scratchToggle: function () { return this.click("草稿") || this.click("收起草稿"); },
  scratchOpen: function () { return document.querySelector('[data-suansuan-scratch]') !== null; },
  scratchOnCard: function () {
    var surface = document.querySelector('[data-suansuan-scratch-surface]');
    var frame = document.querySelector('[data-suansuan-question-frame]');
    if (!surface || !frame) return false;
    var s = surface.getBoundingClientRect();
    var f = frame.getBoundingClientRect();
    return frame.contains(surface) &&
      frame.querySelector('[role="img"]') !== null &&
      Math.abs(s.top - f.top) <= 2 &&
      Math.abs(s.height - f.height) <= 2;
  },
  scratchAboveInput: function () {
    var surface = document.querySelector('[data-suansuan-scratch-surface]');
    var input = document.querySelector('[data-suansuan-question] input');
    if (!surface || !input) return false;
    return surface.getBoundingClientRect().bottom <=
      input.getBoundingClientRect().top + 1;
  },
  scratchCount: function () {
    var canvas = document.querySelector('[data-ink-canvas="scratch"]');
    if (!canvas) return -1;
    var raw = canvas.getAttribute('data-ink-count');
    return raw === null ? -1 : parseInt(raw, 10);
  },
  scratchTool: function () {
    var surface = document.querySelector('[data-suansuan-scratch-surface]');
    return surface ? surface.getAttribute('data-suansuan-scratch-tool') : null;
  },
  scratchTouchAction: function () {
    var surface = document.querySelector('[data-suansuan-scratch-surface]');
    if (!surface) return "";
    var layer = surface.querySelector('div[aria-hidden="true"]');
    return layer ? getComputedStyle(layer).touchAction : "";
  },
  scratchClick: function (label) {
    var panel = document.querySelector('[data-suansuan-scratch]');
    if (!panel) return false;
    var b = this.all("button", panel).find(function (item) {
      return (item.getAttribute("aria-label") || "") === label ||
        (item.textContent || "").trim() === label;
    });
    if (!b) return false;
    b.click();
    return true;
  },
  scratchSurface: function () {
    var surface = document.querySelector('[data-suansuan-scratch-surface]');
    if (!surface) return null;
    var layer = surface.querySelector('div[aria-hidden="true"]');
    if (!layer) return null;
    return { layer: layer, rect: layer.getBoundingClientRect() };
  },
  // 书写层必须吃掉触摸默认行为，否则 iPad 上手一动页面就跟着滚
  scratchTouchBlocked: function () {
    var target = this.scratchSurface();
    if (!target) return false;
    var start = new TouchEvent("touchstart", { bubbles: true, cancelable: true });
    var move = new TouchEvent("touchmove", { bubbles: true, cancelable: true });
    return (
      target.layer.dispatchEvent(start) === false &&
      target.layer.dispatchEvent(move) === false
    );
  },
  scratchFire: function (target, type, point, buttons, pointerId, pointerType) {
    target.layer.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: pointerId,
      pointerType: pointerType,
      isPrimary: true,
      button: 0,
      buttons: buttons,
      clientX: target.rect.left + point[0],
      clientY: target.rect.top + point[1],
      pressure: 0.5
    }));
  },
  scratchDraw: function (points, pointerType) {
    var target = this.scratchSurface();
    if (!target) return false;
    var kind = pointerType || "mouse";
    var id = kind === "pen" ? 12 : kind === "touch" ? 11 : 7;
    this.scratchFire(target, "pointerdown", points[0], 1, id, kind);
    for (var i = 1; i < points.length; i += 1) {
      this.scratchFire(target, "pointermove", points[i], 1, id, kind);
    }
    this.scratchFire(target, "pointerup", points[points.length - 1], 0, id, kind);
    return true;
  },
  // 掌先落屏并移动，笔随后落下：掌迹应被丢弃，只提交笔迹
  scratchPalmThenPen: function (palm, pen) {
    var target = this.scratchSurface();
    if (!target) return false;
    this.scratchFire(target, "pointerdown", palm[0], 1, 21, "touch");
    for (var i = 1; i < palm.length; i += 1) {
      this.scratchFire(target, "pointermove", palm[i], 1, 21, "touch");
    }
    this.scratchFire(target, "pointerdown", pen[0], 1, 22, "pen");
    for (var j = 1; j < pen.length; j += 1) {
      this.scratchFire(target, "pointermove", pen[j], 1, 22, "pen");
    }
    this.scratchFire(target, "pointerup", pen[pen.length - 1], 0, 22, "pen");
    this.scratchFire(target, "pointerup", palm[palm.length - 1], 0, 21, "touch");
    return true;
  },
  // 笔书写期间插入掌/指事件：笔迹不受影响
  scratchPenThenTouch: function (pen, touch) {
    var target = this.scratchSurface();
    if (!target) return false;
    this.scratchFire(target, "pointerdown", pen[0], 1, 22, "pen");
    for (var i = 1; i < pen.length; i += 1) {
      this.scratchFire(target, "pointermove", pen[i], 1, 22, "pen");
    }
    this.scratchFire(target, "pointerdown", touch[0], 1, 21, "touch");
    for (var j = 1; j < touch.length; j += 1) {
      this.scratchFire(target, "pointermove", touch[j], 1, 21, "touch");
    }
    this.scratchFire(target, "pointerup", touch[touch.length - 1], 0, 21, "touch");
    this.scratchFire(target, "pointerup", pen[pen.length - 1], 0, 22, "pen");
    return true;
  },
  scratchUndoKey: function (shift) {
    document.body.dispatchEvent(new KeyboardEvent("keydown", {
      key: "z",
      metaKey: true,
      shiftKey: !!shift,
      bubbles: true,
      cancelable: true
    }));
    return true;
  }
};
`;

async function injectHelpers(cdp: Cdp): Promise<void> {
  await evaluate(cdp, HELPERS);
}

async function readRawStorage(cdp: Cdp): Promise<Record<string, unknown> | null> {
  return evaluate<Record<string, unknown> | null>(cdp, "window.__ss.storage()");
}

async function storageOf(cdp: Cdp): Promise<SuansuanStorageV1> {
  const raw = await readRawStorage(cdp);
  return parseSuansuanStorage(raw === null ? "null" : JSON.stringify(raw));
}

async function waitForHome(cdp: Cdp): Promise<boolean> {
  return waitForCondition(
    cdp,
    `document.querySelector('[data-suansuan-home][data-suansuan-ready="true"]') !== null`,
    15_000,
  );
}

async function waitForGate(cdp: Cdp): Promise<boolean> {
  return waitForCondition(cdp, `window.__ss.enabled("开始")`, 15_000);
}

async function waitForAnswering(cdp: Cdp): Promise<boolean> {
  return waitForCondition(cdp, `window.__ss.phase() === "answering"`, 10_000);
}

async function waitForFeedback(
  cdp: Cdp,
  expected?: "correct" | "wrong" | "skipped",
): Promise<boolean> {
  const expression =
    expected === undefined
      ? `window.__ss.feedback() !== null`
      : `window.__ss.feedback() === ${JSON.stringify(expected)}`;
  return waitForCondition(cdp, expression, 10_000);
}

async function waitForSummary(cdp: Cdp): Promise<boolean> {
  return waitForCondition(cdp, "window.__ss.hasSummary()", 10_000);
}

interface BankContext {
  questions: Map<string, SuansuanQuestion>;
  questionIds: string[];
}

function configFor(route: string): SuansuanConfig {
  const parsed = parseSuansuanConfig(
    new URL(route, "http://127.0.0.1:3108").searchParams,
  );
  if (!parsed.ok) throw new Error(`参数解析失败（${route}）：${parsed.error}`);
  return parsed.config;
}

function expectedIds(route: string, bank: BankContext): string[] {
  const selection = selectSuansuanSession(
    { questionIds: bank.questionIds },
    configFor(route),
  );
  if (!selection.ok) throw new Error(`选题失败（${route}）：${selection.error}`);
  return selection.ids;
}

function questionOf(bank: BankContext, id: string): SuansuanQuestion {
  const question = bank.questions.get(id);
  if (question === undefined) throw new Error(`题库缺少题目：${id}`);
  return question;
}

function assumeOf(
  bank: BankContext,
  id: string,
): Extract<SuansuanQuestion, { type: "assume" }> {
  const question = questionOf(bank, id);
  if (question.type !== "assume") {
    throw new Error(`期望假设分配题，实际是 ${question.type}：${id}`);
  }
  return question;
}

function compareOf(
  bank: BankContext,
  id: string,
): Extract<SuansuanQuestion, { type: "compare" }> {
  const question = questionOf(bank, id);
  if (question.type !== "compare") {
    throw new Error(`期望比较题，实际是 ${question.type}：${id}`);
  }
  return question;
}

/** 该题的「错误但可解析」作答（用于制造错题） */
function wrongAnswerText(question: SuansuanQuestion): string {
  switch (question.type) {
    case "sum":
    case "subtract":
      return String(question.exact + 1);
    case "multiply": {
      const tolerance = Math.max(0.05, Math.abs(question.exact) * 0.01);
      return (question.exact + tolerance * 2).toFixed(1);
    }
    case "divide": {
      const tolerance = Math.max(0.005, Math.abs(question.exactPct) * 0.01);
      return (question.exactPct + tolerance * 2).toFixed(2);
    }
    case "compare":
      return question.answer === "<" ? ">" : "<";
    case "assume": {
      const tolerance = Math.max(1, Math.abs(question.exactA) * 0.01);
      return `${question.answerA + Math.ceil(tolerance) + 1}，${question.answerX}`;
    }
  }
}

function numericAnswerText(question: SuansuanQuestion): string {
  switch (question.type) {
    case "sum":
    case "subtract":
      return String(question.exact);
    case "multiply":
      return question.exact.toFixed(1);
    case "divide":
      return question.exactPct.toFixed(2);
    case "compare":
      return question.answer;
    case "assume":
      return `${question.answerA}，${question.answerX}`;
  }
}

async function fillPair(
  cdp: Cdp,
  a: number,
  x: number,
  viaEnter: boolean,
): Promise<void> {
  await evaluate(cdp, `window.__ss.setA(${JSON.stringify(String(a))})`);
  if (viaEnter) {
    await evaluate(
      cdp,
      `window.__ss.pressEnter(window.__ss.aEl())`,
    );
    await sleep(120);
    await evaluate(cdp, `window.__ss.setX(${JSON.stringify(String(x))})`);
    await evaluate(cdp, `window.__ss.pressEnter(window.__ss.xEl())`);
  } else {
    await evaluate(cdp, `window.__ss.setX(${JSON.stringify(String(x))})`);
    await evaluate(cdp, `window.__ss.submit()`);
  }
}

async function sessionSums(storage: SuansuanStorageV1): Promise<{
  sessions: number;
  attempts: number;
  answered: number;
  perTypeOk: boolean;
  perSectionOk: boolean;
}> {
  const sessions = storage.sessions.length;
  const attempts = Object.values(storage.attempts).reduce(
    (sum, list) => sum + list.length,
    0,
  );
  const answered = storage.sessions.reduce(
    (sum, session) => sum + session.answeredCount,
    0,
  );
  const perTypeOk = storage.sessions.every((session) => {
    const count = Object.values(session.perType).reduce(
      (sum, item) => sum + item.count,
      0,
    );
    const answers = Object.values(session.perType).reduce(
      (sum, item) => sum + item.answered,
      0,
    );
    return count === session.itemCount && answers === session.answeredCount;
  });
  const perSectionOk = storage.sessions.every((session) => {
    const count = Object.values(session.perSection).reduce(
      (sum, item) => sum + item.count,
      0,
    );
    const answers = Object.values(session.perSection).reduce(
      (sum, item) => sum + item.answered,
      0,
    );
    const correct = Object.values(session.perSection).reduce(
      (sum, item) => sum + item.correct,
      0,
    );
    const activeMs = Object.values(session.perSection).reduce(
      (sum, item) => sum + item.activeMs,
      0,
    );
    return (
      count === session.itemCount &&
      answers === session.answeredCount &&
      correct === session.correctCount &&
      Math.abs(activeMs - session.activeMs) <= 2
    );
  });
  return { sessions, attempts, answered, perTypeOk, perSectionOk };
}

// ---------------------------------------------------------------------------
// 步骤
// ---------------------------------------------------------------------------

async function runHomeEntry(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep("/overview", "侧栏进入速算练习 + 首页口径/KPI/下一步/方法卡");
  steps.push(step);

  await navigate(cdp, base, "/overview");
  await injectHelpers(cdp);
  checkTrue(
    step,
    "点侧栏「速算练习」",
    await evaluate<boolean>(cdp, "window.__ss.clickLink('速算练习')"),
  );
  checkTrue(
    step,
    "进入 /suansuan 且 home ready",
    await waitForCondition(cdp, `location.pathname === "/suansuan"`, 10_000),
  );
  checkTrue(step, "首页 data-suansuan-ready", await waitForHome(cdp));
  await sleep(400);
  await injectHelpers(cdp);

  const body = await evaluate<string>(cdp, "window.__ss.body()");
  checkIncludes(step, "题量", body, "1,316 题 / 1,736 作答");
  checkIncludes(step, "答案对照", body, "1,269 题有答案 PDF");
  checkIncludes(step, "排除项", body, "matched 1,267 + excluded 2");
  checkIncludes(step, "公式计算", body, "47 题");
  checkIncludes(step, "62期十三说明", body, "62期作业十三缺答案 PDF");
  checkIncludes(step, "网页评级表头", body, "优秀（网页）");
  checkIncludes(step, "网页优秀时间", body, "07:10");
  checkIncludes(step, "材料原值小字", body, "材料 06:00");
  check(
    step,
    "KPI 数量",
    await evaluate<number>(
      cdp,
      "document.querySelectorAll('[data-suansuan-kpi]').length",
    ),
    4,
  );
  check(
    step,
    "下一步 kind",
    await evaluate<string | null>(
      cdp,
      "document.querySelector('[data-next-action-kind]')?.getAttribute('data-next-action-kind') ?? null",
    ),
    "start",
  );
  check(
    step,
    "下一步 href",
    await evaluate<string | null>(
      cdp,
      "document.querySelector('[data-next-action-href]')?.getAttribute('data-next-action-href') ?? null",
    ) !== null,
    true,
  );
  check(
    step,
    "方法卡 6 张",
    await evaluate<number>(
      cdp,
      "document.querySelectorAll('[data-suansuan-method]').length",
    ),
    6,
  );
  checkTrue(
    step,
    "空记录显示「还没有练习记录」",
    body.includes("还没有练习记录"),
  );
}

async function runSumPractice(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const ids = expectedIds(URL_SUM, bank);
  const step = makeStep(URL_SUM, "练习模式：正确 / 再看一遍 / 跳过 + 汇总");
  steps.push(step);
  check(step, "纯函数选题数量", ids.length, 3);

  await navigate(cdp, base, URL_SUM);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  checkIncludes(
    step,
    "开始门网页标准",
    await evaluate<string>(cdp, "window.__ss.body()"),
    "优秀（网页）",
  );
  checkTrue(step, "点击开始", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));
  check(step, "首题与纯函数一致", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[0]);

  const q0 = questionOf(bank, ids[0] ?? "");
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(numericAnswerText(q0))})`);
  checkTrue(step, "提交正确", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "正确反馈", await waitForFeedback(cdp, "correct"));
  const correctText = await evaluate<string>(cdp, "window.__ss.feedbackText()");
  checkIncludes(step, "反馈正确", correctText, "正确");
  checkIncludes(step, "参考答案", correctText, "参考答案");
  checkIncludes(step, "方法提示", correctText, "方法提示");
  checkIncludes(step, "答对也显示说明", correctText, "说明");
  checkIncludes(step, "参考答案值", correctText, expectedSuansuanAnswerText(q0));

  checkTrue(step, "下一题", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 2 题答题", await waitForAnswering(cdp));
  check(step, "第 2 题 id", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[1]);

  const q1 = questionOf(bank, ids[1] ?? "");
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(wrongAnswerText(q1))})`);
  checkTrue(step, "提交错误", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "错误反馈", await waitForFeedback(cdp, "wrong"));
  const wrongText = await evaluate<string>(cdp, "window.__ss.feedbackText()");
  checkIncludes(step, "再看一遍", wrongText, "再看一遍");
  checkIncludes(step, "错误也显示参考答案", wrongText, "参考答案");
  checkIncludes(step, "错误也显示方法提示", wrongText, "方法提示");
  checkIncludes(
    step,
    "错误显示参考答案值",
    wrongText,
    expectedSuansuanAnswerText(q1),
  );

  checkTrue(step, "下一题（第 3 题）", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 3 题答题", await waitForAnswering(cdp));
  check(step, "第 3 题 id", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[2]);
  checkTrue(step, "跳过", await evaluate<boolean>(cdp, "window.__ss.skip()"));
  checkTrue(step, "跳过反馈", await waitForFeedback(cdp, "skipped"));
  checkIncludes(
    step,
    "跳过显示未作答",
    await evaluate<string>(cdp, "window.__ss.feedbackText()"),
    "未作答",
  );

  checkTrue(step, "查看汇总", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "汇总出现", await waitForSummary(cdp));
  const summary = await evaluate<string>(cdp, "window.__ss.summaryText()");
  checkIncludes(step, "正确/已作答 n", summary, "1 / 2，n=2");
  checkIncludes(step, "未作答单列", summary, "共 3 题；跳过不计作答");
  checkIncludes(step, "错题清单含未作答", summary, "错题清单（2 题，含未作答）");
  checkIncludes(step, "题量不匹配不评级", summary, "题量不匹配 · 不评级");
  checkTrue(step, "3 题组不伪造评级", !summary.includes("达到优秀") && !summary.includes("达到及格"));

  const storage = await storageOf(cdp);
  const session = storage.sessions[0];
  check(step, "session 数量", storage.sessions.length, 1);
  check(step, "session.mode", session?.mode, "type");
  check(step, "session.practiceMode", session?.practiceMode, "practice");
  check(step, "session.type", session?.type, "sum");
  check(step, "session.itemCount", session?.itemCount, 3);
  check(step, "session.answeredCount", session?.answeredCount, 2);
  check(step, "session.correctCount", session?.correctCount, 1);
  check(step, "session.skippedCount", session?.skippedCount, 1);
  check(step, "perType.sum.count", session?.perType.sum.count, 3);
  check(step, "perType.sum.answered", session?.perType.sum.answered, 2);
  check(step, "perType.sum.correct", session?.perType.sum.correct, 1);
  check(step, "perSection.basic.count", session?.perSection.basic.count, 3);
  check(step, "perSection.basic.answered", session?.perSection.basic.answered, 2);
  check(
    step,
    "perSection.basic.activeMs === session.activeMs",
    Math.abs(
      (session?.perSection.basic.activeMs ?? 0) - (session?.activeMs ?? -1),
    ) <= 2,
    true,
  );
  check(step, "q0 attempt 1 条", storage.attempts[ids[0] ?? ""]?.length, 1);
  check(step, "q1 attempt 1 条", storage.attempts[ids[1] ?? ""]?.length, 1);
  check(step, "q2 跳过不写 attempt", storage.attempts[ids[2] ?? ""] ?? null, null);
  check(step, "lastConfig 为本次单题型", storage.lastConfig?.mode, "type");
  check(step, "lastConfig.seed", storage.lastConfig?.seed, "final");
}

async function runMultiplyTolerance(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const ids = expectedIds(URL_MULTIPLY, bank);
  const step = makeStep(
    URL_MULTIPLY,
    "乘法 ±1% 容差：近似判对 / 超界判错 / 汇总允许范围",
  );
  steps.push(step);

  await navigate(cdp, base, URL_MULTIPLY);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  checkTrue(step, "点击开始", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));
  check(step, "首题与纯函数一致", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[0]);

  const q0 = questionOf(bank, ids[0] ?? "");
  if (q0.type !== "multiply") {
    throw new Error(`期望乘法题，实际是 ${q0.type}`);
  }
  const tolerance = Math.max(0.05, Math.abs(q0.exact) * 0.01);
  const nearValue = q0.exact + tolerance * 0.5;
  const near =
    Math.abs(Number(nearValue.toFixed(1)) - q0.exact) <= tolerance
      ? nearValue.toFixed(1)
      : String(nearValue);
  checkTrue(
    step,
    "近似值在 ±1% 内",
    Math.abs(Number(near) - q0.exact) <= tolerance,
  );
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(near)})`);
  checkTrue(step, "近似值提交", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "近似值判对", await waitForFeedback(cdp, "correct"));
  const nearText = await evaluate<string>(cdp, "window.__ss.feedbackText()");
  checkIncludes(step, "反馈含容差", nearText, "在容差内");
  checkIncludes(step, "反馈含允许区间", nearText, "允许");

  checkTrue(step, "下一题", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 2 题答题", await waitForAnswering(cdp));
  const q1 = questionOf(bank, ids[1] ?? "");
  if (q1.type !== "multiply") {
    throw new Error(`期望乘法题，实际是 ${q1.type}`);
  }
  const farTolerance = Math.max(0.05, Math.abs(q1.exact) * 0.01);
  const far = (q1.exact + farTolerance * 3).toFixed(1);
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(far)})`);
  checkTrue(step, "超界值提交", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "超界值判错", await waitForFeedback(cdp, "wrong"));
  const farText = await evaluate<string>(cdp, "window.__ss.feedbackText()");
  checkIncludes(step, "错误反馈含允许区间", farText, "允许");
  checkIncludes(step, "错误反馈含偏差", farText, "偏差");

  checkTrue(step, "查看汇总", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "汇总出现", await waitForSummary(cdp));
  const summary = await evaluate<string>(cdp, "window.__ss.summaryText()");
  checkIncludes(step, "汇总正确率", summary, "1 / 2，n=2");
  checkIncludes(step, "汇总显示允许范围", summary, "允许范围");
}

async function runWrongReplay(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
  sumIds: readonly string[],
): Promise<void> {
  const step = makeStep(URL_SUM, "重练本组错题/未作答：实际 ids + review 不覆盖 lastConfig");
  steps.push(step);

  const before = await storageOf(cdp);
  checkTrue(
    step,
    "点「重练本组错题/未作答」",
    await evaluate<boolean>(cdp, "window.__ss.click('重练本组错题/未作答')"),
  );
  checkTrue(
    step,
    "进入 review",
    await waitForCondition(
      cdp,
      `location.pathname === "/suansuan/drill" && new URLSearchParams(location.search).get("mode") === "review"`,
      10_000,
    ),
  );
  await injectHelpers(cdp);
  const idsParam = await evaluate<string | null>(
    cdp,
    `new URLSearchParams(location.search).get("ids")`,
  );
  // 组件把「答错 + 跳过」都带进重练；顺序按本组作答顺序。
  check(step, "重练 ids = 答错 + 跳过", idsParam?.split(",") ?? null, [
    sumIds[1],
    sumIds[2],
  ]);

  checkTrue(step, "review 开始门可用", await waitForGate(cdp));
  checkIncludes(
    step,
    "开始门标注错题重练",
    await evaluate<string>(cdp, "window.__ss.body()"),
    "错题重练",
  );
  checkTrue(step, "开始 review", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "review 答题", await waitForAnswering(cdp));
  check(
    step,
    "review 首题是答错的题",
    await evaluate<string | null>(cdp, "window.__ss.qid()"),
    sumIds[1],
  );
  await sleep(700);
  const after = await storageOf(cdp);
  check(step, "review 不改 lastConfig", after.lastConfig, before.lastConfig);
  check(step, "review 未完成不写 session", after.sessions.length, before.sessions.length);
}

async function runCompareKeyboard(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const ids = expectedIds(URL_COMPARE, bank);
  const step = makeStep(URL_COMPARE, "比较题键盘 < / > + 未完成分节按继续练");
  steps.push(step);

  await navigate(cdp, base, URL_COMPARE);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  checkTrue(step, "点击开始", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));
  check(step, "首题与纯函数一致", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[0]);

  checkTrue(step, "按 < 提交", await evaluate<boolean>(cdp, "window.__ss.key('<')"));
  checkTrue(step, "第 1 题有反馈", await waitForFeedback(cdp));
  await sleep(300);
  let storage = await storageOf(cdp);
  check(
    step,
    "键盘 < 记录为 <",
    storage.attempts[ids[0] ?? ""]?.[0]?.answer,
    { kind: "compare", value: "<" },
  );

  checkTrue(step, "下一题", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 2 题答题", await waitForAnswering(cdp));
  checkTrue(step, "按 > 提交", await evaluate<boolean>(cdp, "window.__ss.key('>')"));
  checkTrue(step, "第 2 题有反馈", await waitForFeedback(cdp));
  await sleep(300);
  storage = await storageOf(cdp);
  check(
    step,
    "键盘 > 记录为 >",
    storage.attempts[ids[1] ?? ""]?.[0]?.answer,
    { kind: "compare", value: ">" },
  );

  checkTrue(step, "下一题（第 3 题）", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 3 题答题", await waitForAnswering(cdp));
  checkTrue(step, "跳过第 3 题", await evaluate<boolean>(cdp, "window.__ss.skip()"));
  checkTrue(step, "跳过反馈", await waitForFeedback(cdp, "skipped"));

  checkTrue(step, "下一题（第 4 题）", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 4 题答题", await waitForAnswering(cdp));
  const q3 = compareOf(bank, ids[3] ?? "");
  checkTrue(
    step,
    "第 4 题点按钮作答",
    await evaluate<boolean>(
      cdp,
      `window.__ss.compare(${JSON.stringify(q3.answer === "<" ? "<" : ">")})`,
    ),
  );
  checkTrue(step, "第 4 题有反馈", await waitForFeedback(cdp));
  checkTrue(step, "查看汇总", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "汇总出现", await waitForSummary(cdp));
  const summary = await evaluate<string>(cdp, "window.__ss.summaryText()");
  checkIncludes(step, "未完成分节按继续练", summary, "继续练");
  checkIncludes(
    step,
    "未完成分节说明",
    summary,
    "未作答 1 题，按未完成分节处理",
  );
  checkTrue(
    step,
    "未完成分节不显示优秀/及格",
    !summary.includes("达到优秀") && !summary.includes("达到及格"),
  );

  const session = (await storageOf(cdp)).sessions[0];
  check(step, "compare 组 itemCount", session?.itemCount, 4);
  check(step, "compare 组 answeredCount", session?.answeredCount, 3);
  check(step, "compare 组 skippedCount", session?.skippedCount, 1);
  check(step, "perSection.compare.count", session?.perSection.compare.count, 4);
  check(step, "perSection.compare.answered", session?.perSection.compare.answered, 3);
}

async function runAssumePair(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const ids = expectedIds(URL_ASSUME, bank);
  const step = makeStep(
    URL_ASSUME,
    "假设分配 A→Enter→X + A、X 分别容差（不要求 A+X=B）",
  );
  steps.push(step);

  await navigate(cdp, base, URL_ASSUME);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  checkTrue(step, "点击开始", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));
  check(step, "首题与纯函数一致", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[0]);

  const q0 = assumeOf(bank, ids[0] ?? "");
  checkIncludes(
    step,
    "假设分配容差提示",
    await evaluate<string>(cdp, "window.__ss.body()"),
    "相差 1% 以内",
  );
  await evaluate(cdp, `window.__ss.setA(${JSON.stringify(String(q0.answerA))})`);
  checkTrue(step, "A 输入后 Enter 跳到 X", await evaluate<boolean>(cdp, "window.__ss.pressEnter(window.__ss.aEl())"));
  await sleep(150);
  const activeId = await evaluate<string | null>(cdp, "window.__ss.activeId()");
  checkTrue(step, "焦点在 X", (activeId ?? "").endsWith("-x"));
  await evaluate(cdp, `window.__ss.setX(${JSON.stringify(String(q0.answerX))})`);
  checkTrue(step, "X 输入后 Enter 提交", await evaluate<boolean>(cdp, "window.__ss.pressEnter(window.__ss.xEl())"));
  checkTrue(step, "A、X 分别判对", await waitForFeedback(cdp, "correct"));
  checkIncludes(
    step,
    "假设分配参考答案",
    await evaluate<string>(cdp, "window.__ss.feedbackText()"),
    expectedSuansuanAnswerText(q0),
  );

  checkTrue(step, "下一题", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 2 题答题", await waitForAnswering(cdp));
  const q1 = assumeOf(bank, ids[1] ?? "");
  await fillPair(cdp, q1.answerA + 1, q1.answerX + 1, false);
  checkTrue(
    step,
    "A、X 都在容差内（A+X≠B）判对",
    await waitForFeedback(cdp, "correct"),
  );
  checkIncludes(
    step,
    "判对说明含容差",
    await evaluate<string>(cdp, "window.__ss.feedbackText()"),
    "均在容差内",
  );

  checkTrue(step, "下一题（第 3 题）", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 3 题答题", await waitForAnswering(cdp));
  const q2 = assumeOf(bank, ids[2] ?? "");
  const toleranceQ2 = Math.max(1, Math.abs(q2.exactA) * 0.01);
  const farA = q2.answerA + Math.ceil(toleranceQ2) + 1;
  await fillPair(cdp, farA, q2.answerX, false);
  checkTrue(step, "A 超出容差判错", await waitForFeedback(cdp, "wrong"));
  const wrongText = await evaluate<string>(cdp, "window.__ss.feedbackText()");
  checkIncludes(step, "错误说明含超出", wrongText, "超出");
  const lowerA = Math.ceil(q2.exactA - toleranceQ2 - 1e-9);
  const upperA = Math.floor(q2.exactA + toleranceQ2 + 1e-9);
  checkIncludes(step, "错误说明含 A 区间", wrongText, `${lowerA}–${upperA}`);
  checkIncludes(step, "错误说明含 X 在容差内", wrongText, "X 在容差内");

  checkTrue(step, "查看汇总", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "汇总出现", await waitForSummary(cdp));
  const assumeSummary = await evaluate<string>(cdp, "window.__ss.summaryText()");
  checkIncludes(step, "假设分配组正确率", assumeSummary, "2 / 3，n=3");
  checkIncludes(step, "汇总显示允许范围", assumeSummary, "允许范围");

  const storage = await storageOf(cdp);
  check(step, "q2 attempt 判错", storage.attempts[ids[2] ?? ""]?.[0]?.correct, false);
  const session = storage.sessions[0];
  check(step, "assume 组 itemCount", session?.itemCount, 3);
  check(step, "assume 组 answered", session?.answeredCount, 3);
  check(step, "assume 组 correct", session?.correctCount, 2);
  check(step, "perType.assume.count", session?.perType.assume.count, 3);
  check(step, "perSection.assume.count", session?.perSection.assume.count, 3);
}

async function runTimedAndPause(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const ids = expectedIds(URL_TIMED, bank);
  const step = makeStep(URL_TIMED, "计时模式不显示对错 + 暂停遮题/冻结/恢复");
  steps.push(step);

  await navigate(cdp, base, URL_TIMED);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  checkTrue(step, "点击开始", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));
  check(step, "首题与纯函数一致", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[0]);

  // 暂停：遮住题目、计时冻结；恢复后仍停在第 1 题
  checkTrue(step, "点击暂停", await evaluate<boolean>(cdp, "window.__ss.pause()"));
  checkTrue(
    step,
    "进入暂停态",
    await waitForCondition(cdp, `window.__ss.phase() === "paused"`, 5_000),
  );
  const pauseText = await evaluate<string>(cdp, "window.__ss.pauseDialog()");
  checkIncludes(step, "暂停文案", pauseText, "已暂停");
  check(
    step,
    "暂停时题目被遮住",
    await evaluate<number>(cdp, "document.querySelectorAll('[data-suansuan-question]').length"),
    0,
  );
  checkTrue(
    step,
    "暂停态有 dialog",
    await evaluate<boolean>(
      cdp,
      `(() => { var el = document.querySelector('[data-suansuan-phase="paused"]'); return el !== null && el.tagName === "DIALOG" && el.open === true; })()`,
    ),
  );
  await sleep(1200);
  check(
    step,
    "暂停后仍保持暂停",
    await evaluate<string | null>(cdp, "window.__ss.phase()"),
    "paused",
  );
  checkTrue(step, "继续", await evaluate<boolean>(cdp, "window.__ss.resume()"));
  checkTrue(step, "恢复答题", await waitForAnswering(cdp));
  check(step, "恢复后仍是第 1 题", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[0]);

  const q0 = questionOf(bank, ids[0] ?? "");
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(numericAnswerText(q0))})`);
  checkTrue(step, "计时模式提交", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "计时模式自动到第 2 题", await waitForAnswering(cdp));
  check(step, "第 2 题 id", await evaluate<string | null>(cdp, "window.__ss.qid()"), ids[1]);
  check(
    step,
    "计时模式不显示对错",
    await evaluate<number>(cdp, "document.querySelectorAll('[data-suansuan-feedback]').length"),
    0,
  );

  const q1 = questionOf(bank, ids[1] ?? "");
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(wrongAnswerText(q1))})`);
  checkTrue(step, "第 2 题提交", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "计时组完成", await waitForSummary(cdp));
  checkIncludes(
    step,
    "计时组汇总才显示正确率",
    await evaluate<string>(cdp, "window.__ss.summaryText()"),
    "1 / 2，n=2",
  );
  const session = (await storageOf(cdp)).sessions[0];
  check(step, "timed 组 practiceMode", session?.practiceMode, "timed");
  check(step, "timed 组 itemCount", session?.itemCount, 2);
  check(step, "timed 组 answered", session?.answeredCount, 2);
  check(step, "timed 组 correct", session?.correctCount, 1);
}

async function runMissingAnswerGate(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  const step = makeStep(URL_62_13, "62期作业十三：答案 PDF 缺失说明");
  steps.push(step);

  await navigate(cdp, base, URL_62_13);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  const body = await evaluate<string>(cdp, "window.__ss.body()");
  checkIncludes(step, "开始门说明", body, "答案 PDF 缺失，47 题答案由公式计算");
  checkIncludes(step, "题量 47", body, "47 题");
  check(
    step,
    "未开始不写 session",
    (await storageOf(cdp)).sessions.length,
    5,
  );
}

async function runStorageFailure(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const ids = expectedIds(URL_FAIL, bank);
  const step = makeStep(URL_FAIL, "localStorage 抛错：失败可见 + 复制备份 + 重试");
  steps.push(step);

  await navigate(cdp, base, URL_FAIL);
  await injectHelpers(cdp);
  checkTrue(step, "开始门可用", await waitForGate(cdp));
  const before = await storageOf(cdp);
  const beforeAttempts = before.attempts[ids[0] ?? ""]?.length ?? 0;

  checkTrue(step, "注入写失败", await evaluate<boolean>(cdp, "window.__ss.failStorage()"));
  checkTrue(step, "开始（已注入失败）", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));
  const q0 = questionOf(bank, ids[0] ?? "");
  await evaluate(cdp, `window.__ss.setAnswer(${JSON.stringify(numericAnswerText(q0))})`);
  checkTrue(step, "提交", await evaluate<boolean>(cdp, "window.__ss.submit()"));
  checkTrue(step, "内存态仍给出反馈", await waitForFeedback(cdp, "correct"));
  await sleep(900);

  check(
    step,
    "保存状态为 error",
    await evaluate<string | null>(cdp, "window.__ss.saveState()"),
    "error",
  );
  checkIncludes(
    step,
    "错误可见",
    await evaluate<string>(cdp, "window.__ss.storageErrorText()"),
    "保存失败",
  );
  checkTrue(
    step,
    "提供复制备份",
    await evaluate<boolean>(
      cdp,
      `window.__ss.btn("复制备份") !== null`,
    ),
  );
  checkTrue(
    step,
    "保存徽标不显示已保存",
    !(await evaluate<string>(cdp, "window.__ss.saveText()")).includes("已保存"),
  );
  check(
    step,
    "写失败不落盘 attempt",
    (await storageOf(cdp)).attempts[ids[0] ?? ""]?.length ?? 0,
    beforeAttempts,
  );

  checkTrue(step, "点复制备份", await evaluate<boolean>(cdp, "window.__ss.click('复制备份')"));
  const copyStatus = await evaluate<string>(
    cdp,
    `(() => { var matches = Array.prototype.slice.call(document.querySelectorAll('[role="status"]')); return matches.length === 0 ? "" : matches.map(function (el) { return (el.textContent || "").trim(); }).join("|"); })()`,
  );
  checkTrue(
    step,
    "复制备份有结果反馈",
    copyStatus.includes("已复制到剪贴板") || copyStatus.includes("复制失败"),
  );

  checkTrue(step, "恢复 localStorage", await evaluate<boolean>(cdp, "window.__ss.restoreStorage()"));
  checkTrue(step, "点重试保存", await evaluate<boolean>(cdp, "window.__ss.click('重试保存')"));
  await sleep(700);
  check(
    step,
    "重试后保存成功",
    await evaluate<string | null>(cdp, "window.__ss.saveState()"),
    "saved",
  );
  check(
    step,
    "重试后 attempt 落盘",
    (await storageOf(cdp)).attempts[ids[0] ?? ""]?.length ?? 0,
    beforeAttempts + 1,
  );

  checkTrue(step, "查看汇总", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "汇总出现", await waitForSummary(cdp));
  check(
    step,
    "失败组仍写入 session",
    (await storageOf(cdp)).sessions[0]?.itemCount,
    1,
  );
}

async function runScratchPad(
  cdp: Cdp,
  base: string,
  steps: Step[],
  out: string,
): Promise<void> {
  const step = makeStep(
    URL_SCRATCH,
    "题目内手写草稿：开关/笔迹/撤销/暂停保留/换题清空",
  );
  steps.push(step);

  await navigate(cdp, base, URL_SCRATCH);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await injectHelpers(cdp);
  await sleep(300);

  checkTrue(step, "开始门可用", await waitForGate(cdp));
  checkTrue(step, "点击开始", await evaluate<boolean>(cdp, "window.__ss.start()"));
  checkTrue(step, "进入答题", await waitForAnswering(cdp));

  check(
    step,
    "默认不展开",
    await evaluate<boolean>(cdp, "window.__ss.scratchOpen()"),
    false,
  );
  checkTrue(
    step,
    "展开草稿",
    await evaluate<boolean>(cdp, "window.__ss.scratchToggle()"),
  );
  await sleep(120);
  check(
    step,
    "草稿面板出现",
    await evaluate<boolean>(cdp, "window.__ss.scratchOpen()"),
    true,
  );
  check(step, "初始 0 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 0);
  checkTrue(
    step,
    "书写层挡住触摸滚动",
    await evaluate<boolean>(cdp, "window.__ss.scratchTouchBlocked()"),
  );
  check(
    step,
    "默认画笔",
    await evaluate<string | null>(cdp, "window.__ss.scratchTool()"),
    "brush",
  );
  check(
    step,
    "书写层禁用触屏滚动",
    await evaluate<string>(cdp, "window.__ss.scratchTouchAction()"),
    "none",
  );
  check(
    step,
    "书写层在题干卡片内",
    await evaluate<boolean>(cdp, "window.__ss.scratchOnCard()"),
    true,
  );
  check(
    step,
    "书写层位于答案输入框上方",
    await evaluate<boolean>(cdp, "window.__ss.scratchAboveInput()"),
    true,
  );

  checkTrue(
    step,
    "画一笔",
    await evaluate<boolean>(
      cdp,
      "window.__ss.scratchDraw([[30,40],[70,50],[110,80],[150,70]])",
    ),
  );
  await sleep(120);
  check(step, "落笔 1 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 1);
  checkTrue(
    step,
    "撤销",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('撤销')"),
  );
  await sleep(80);
  check(step, "撤销后 0 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 0);
  checkTrue(
    step,
    "重做",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('重做')"),
  );
  await sleep(80);
  check(step, "重做后 1 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 1);

  checkTrue(
    step,
    "Cmd+Z 撤销",
    await evaluate<boolean>(cdp, "window.__ss.scratchUndoKey(false)"),
  );
  await sleep(80);
  check(
    step,
    "快捷键撤销后 0 笔",
    await evaluate<number>(cdp, "window.__ss.scratchCount()"),
    0,
  );
  checkTrue(
    step,
    "Shift+Cmd+Z 重做",
    await evaluate<boolean>(cdp, "window.__ss.scratchUndoKey(true)"),
  );
  await sleep(80);
  check(
    step,
    "快捷键重做后 1 笔",
    await evaluate<number>(cdp, "window.__ss.scratchCount()"),
    1,
  );

  checkTrue(
    step,
    "清空",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('清空')"),
  );
  await sleep(80);
  check(step, "清空后 0 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 0);

  checkTrue(
    step,
    "掌先落屏后落笔",
    await evaluate<boolean>(
      cdp,
      "window.__ss.scratchPalmThenPen([[20,30],[45,45],[70,55]], [[200,80],[240,100],[280,120]])",
    ),
  );
  await sleep(120);
  check(
    step,
    "掌迹被丢弃，只留笔迹 1 笔",
    await evaluate<number>(cdp, "window.__ss.scratchCount()"),
    1,
  );
  checkTrue(
    step,
    "清空掌/笔场景",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('清空')"),
  );
  await sleep(80);

  checkTrue(
    step,
    "笔书写期间插入掌/指",
    await evaluate<boolean>(
      cdp,
      "window.__ss.scratchPenThenTouch([[60,50],[100,70],[140,90]], [[200,140],[230,150]])",
    ),
  );
  await sleep(120);
  check(
    step,
    "掌/指未污染笔迹，仍为 1 笔",
    await evaluate<number>(cdp, "window.__ss.scratchCount()"),
    1,
  );
  checkTrue(
    step,
    "清空掌/指场景",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('清空')"),
  );
  await sleep(80);

  await evaluate(
    cdp,
    "window.__ss.scratchDraw([[40,60],[90,80],[140,100]])",
  );
  await sleep(120);
  check(step, "暂停前 1 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 1);
  checkTrue(step, "暂停", await evaluate<boolean>(cdp, "window.__ss.pause()"));
  checkTrue(
    step,
    "进入暂停",
    await waitForCondition(cdp, `window.__ss.phase() === "paused"`, 5_000),
  );
  check(
    step,
    "暂停时草稿面板卸载",
    await evaluate<boolean>(cdp, "window.__ss.scratchOpen()"),
    false,
  );
  checkTrue(step, "继续", await evaluate<boolean>(cdp, "window.__ss.resume()"));
  checkTrue(step, "恢复答题", await waitForAnswering(cdp));
  check(
    step,
    "恢复后仍展开",
    await evaluate<boolean>(cdp, "window.__ss.scratchOpen()"),
    true,
  );
  check(step, "恢复后 1 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 1);

  await evaluate(
    cdp,
    `document.querySelector('[data-suansuan-scratch]')?.scrollIntoView({ block: "end" })`,
  );
  await sleep(250);
  const shot = await cdp.send<{ data: string }>("Page.captureScreenshot", {
    format: "png",
  });
  const evidenceDir = path.dirname(out);
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(
    path.join(evidenceDir, "scratch-open.png"),
    Buffer.from(shot.data, "base64"),
  );

  checkTrue(step, "跳过", await evaluate<boolean>(cdp, "window.__ss.skip()"));
  checkTrue(step, "跳过反馈", await waitForFeedback(cdp, "skipped"));
  checkTrue(step, "下一题", await evaluate<boolean>(cdp, "window.__ss.next()"));
  checkTrue(step, "第 2 题答题", await waitForAnswering(cdp));
  check(step, "换题后 0 笔", await evaluate<number>(cdp, "window.__ss.scratchCount()"), 0);
  check(
    step,
    "换题后仍展开",
    await evaluate<boolean>(cdp, "window.__ss.scratchOpen()"),
    true,
  );

  checkTrue(
    step,
    "切橡皮",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('橡皮')"),
  );
  check(
    step,
    "橡皮生效",
    await evaluate<string | null>(cdp, "window.__ss.scratchTool()"),
    "eraser",
  );
  checkTrue(
    step,
    "切手形",
    await evaluate<boolean>(cdp, "window.__ss.scratchClick('手形')"),
  );
  check(
    step,
    "手形生效",
    await evaluate<string | null>(cdp, "window.__ss.scratchTool()"),
    "hand",
  );

  for (const width of [390, 768, 1440]) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(220);
    check(
      step,
      `${width}px 草稿展开无横向溢出`,
      await evaluate<boolean>(
        cdp,
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
      true,
    );
  }

  checkTrue(
    step,
    "收起草稿",
    await evaluate<boolean>(cdp, "window.__ss.scratchToggle()"),
  );
  await sleep(80);
  check(
    step,
    "收起后面板消失",
    await evaluate<boolean>(cdp, "window.__ss.scratchOpen()"),
    false,
  );

  await cdp.send("Emulation.clearDeviceMetricsOverride");
}

async function runHomeStats(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
): Promise<void> {
  const step = makeStep("/suansuan", "刷新首页：KPI 与 localStorage 统计一致 + 计数/lastConfig");
  steps.push(step);

  await navigate(cdp, base, "/suansuan");
  await injectHelpers(cdp);
  checkTrue(step, "首页 ready", await waitForHome(cdp));
  await sleep(500);

  const storage = await storageOf(cdp);
  const stats = buildSuansuanStats(storage, { questionIds: bank.questionIds }, Date.now());
  const sums = await sessionSums(storage);

  check(step, "session 数量", sums.sessions, 6);
  check(step, "attempt 总数 = 各组 answered 之和", sums.attempts, sums.answered);
  check(step, "answered 总数", sums.answered, 13);
  checkTrue(step, "perType 计数自洽", sums.perTypeOk);
  checkTrue(step, "perSection 计数与用时自洽", sums.perSectionOk);

  const todayText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-suansuan-kpi="today"]').innerText`,
  );
  const accuracyText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-suansuan-kpi="accuracy"]').innerText`,
  );
  const wrongText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-suansuan-kpi="wrong"]').innerText`,
  );
  const streakText = await evaluate<string>(
    cdp,
    `document.querySelector('[data-suansuan-kpi="streak"]').innerText`,
  );
  const norm = (value: string): string => value.replace(/\s+/g, " ").trim();

  checkIncludes(step, "今日已练", norm(todayText), `今日已练 ${stats.todayCount} 次`);
  checkIncludes(
    step,
    "累计正确率",
    norm(accuracyText),
    stats.accuracy === null ? "累计正确率 —" : `累计正确率 ${(stats.accuracy * 100).toFixed(1)}`,
  );
  checkIncludes(step, "正确率 n", norm(accuracyText), `n=${stats.totalAttempts}`);
  checkIncludes(step, "待重练", norm(wrongText), `待重练 ${stats.wrongCount} 题`);
  checkIncludes(step, "连续天数", norm(streakText), `连续天数 ${stats.streakDays} 天`);

  check(
    step,
    "下一步 kind",
    await evaluate<string | null>(
      cdp,
      "document.querySelector('[data-next-action-kind]')?.getAttribute('data-next-action-kind') ?? null",
    ),
    stats.nextAction.kind,
  );
  check(
    step,
    "lastConfig 只由单题型/整套写",
    storage.lastConfig?.mode,
    "type",
  );
  check(step, "lastConfig 是最后一组单题型", storage.lastConfig?.seed, "fail");
  checkTrue(
    step,
    "lastConfig 不是 review",
    storage.lastConfig?.mode !== "review",
  );
  check(
    step,
    "最近 5 组按新→旧",
    storage.sessions.map((session) => session.type),
    ["sum", "sum", "multiply", "assume", "compare", "sum"],
  );
}

async function runBoundary(
  cdp: Cdp,
  base: string,
  steps: Step[],
  bank: BankContext,
  network: NetworkEntry[],
  consoleErrors: string[],
): Promise<void> {
  const step = makeStep(
    "global",
    "运行时边界：0 外部 / 写路径仅限 /api/learning / 0 console error",
  );
  steps.push(step);

  const origin = new URL(base).origin;
  const external = network.filter((entry) => !entry.url.startsWith(origin));
  const isLearningApi = (url: string): boolean => {
    try {
      const parsed = new URL(url);
      return parsed.origin === origin && parsed.pathname === "/api/learning";
    } catch {
      return false;
    }
  };
  const nonGetOutsideLearning = network.filter(
    (entry) => entry.method !== "GET" && !isLearningApi(entry.url),
  );
  const apiOutsideLearning = network.filter(
    (entry) => entry.url.includes("/api/") && !isLearningApi(entry.url),
  );

  check(step, "外部请求", external.map((entry) => entry.url), []);
  check(
    step,
    "非 GET 请求仅限 /api/learning（不触碰其他写接口）",
    nonGetOutsideLearning.map((entry) => `${entry.method} ${entry.url}`),
    [],
  );
  check(
    step,
    "API 请求仅限 /api/learning（不触碰 /api/sync 或 /api/shenlun）",
    apiOutsideLearning.map((entry) => entry.url),
    [],
  );
  check(step, "console error", consoleErrors, []);
  checkTrue(step, "记录到同源请求", network.length > 0);

  // 首页计数与题库纯函数一致（防止硬编码断言）
  const storage = await storageOf(cdp);
  const stats = buildSuansuanStats(storage, { questionIds: bank.questionIds }, Date.now());
  check(step, "统计样本 n", stats.totalAttempts, 13);
}

async function cleanup(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const step = makeStep("global", "清理测试作答");
  steps.push(step);
  await navigate(cdp, base, "/suansuan");
  await injectHelpers(cdp);
  checkTrue(
    step,
    "localStorage 已清空",
    await evaluate<boolean>(cdp, "window.__ss.removeStorage()"),
  );
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  assertIsolatedLearningDbPath("e2e-suansuan.ts");
  const chromeBin = resolveChromeBinary();

  const read = readSuansuanBank();
  if (read.bank === null) {
    throw new Error(`题库读取失败：${read.error ?? "bank.json 不存在"}（先跑 npm run suansuan:build）`);
  }
  const bank: BankContext = {
    questions: new Map(read.bank.questions.map((question) => [question.id, question])),
    questionIds: read.bank.questions.map((question) => question.id),
  };

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-suansuan-${process.pid}`,
  );
  rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  mkdirSync(userDataDir, { recursive: true });

  const chrome = spawn(
    chromeBin,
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
  const consoleErrors: string[] = [];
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
    cdp.on("Runtime.consoleAPICalled", (params) => {
      const entry = params as {
        type?: string;
        args?: Array<{ value?: unknown; description?: string }>;
      };
      if (entry.type !== "error") return;
      const text = (entry.args ?? [])
        .map((arg) =>
          typeof arg.value === "string"
            ? arg.value
            : arg.description ?? JSON.stringify(arg.value ?? null),
        )
        .join(" ");
      consoleErrors.push(text.slice(0, 500));
    });
    cdp.on("Runtime.exceptionThrown", (params) => {
      const entry = params as {
        exceptionDetails?: { text?: string; exception?: { description?: string } };
      };
      consoleErrors.push(
        (
          entry.exceptionDetails?.exception?.description ??
          entry.exceptionDetails?.text ??
          "unknown exception"
        ).slice(0, 500),
      );
    });

    await runHomeEntry(cdp, args.base, steps);
    await runSumPractice(cdp, args.base, steps, bank);
    const sumIds = expectedIds(URL_SUM, bank);
    await runWrongReplay(cdp, args.base, steps, bank, sumIds);
    await runCompareKeyboard(cdp, args.base, steps, bank);
    await runAssumePair(cdp, args.base, steps, bank);
    await runMultiplyTolerance(cdp, args.base, steps, bank);
    await runTimedAndPause(cdp, args.base, steps, bank);
    await runMissingAnswerGate(cdp, args.base, steps);
    await runStorageFailure(cdp, args.base, steps, bank);
    await runHomeStats(cdp, args.base, steps, bank);
    await runScratchPad(cdp, args.base, steps, args.out);
    await runBoundary(cdp, args.base, steps, bank, network, consoleErrors);
    await cleanup(cdp, args.base, steps);

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      profile: "temporary",
      module: "suansuan",
      bankHash: read.manifest?.bankHash ?? null,
      network: {
        total: network.length,
        external: network.filter((entry) => !entry.url.startsWith(new URL(args.base).origin))
          .length,
        nonGet: network.filter((entry) => entry.method !== "GET").length,
        api: network.filter((entry) => entry.url.includes("/api/")).length,
      },
      console: { errors: consoleErrors.length, messages: consoleErrors },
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
