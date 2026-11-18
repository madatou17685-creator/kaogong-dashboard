#!/usr/bin/env node
/**
 * M14.5 图形推理教程 E2E（CDP，不引依赖）。
 *
 * 用法：
 *   npm run e2e:tuxing -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m14.5/e2e.json
 *
 * 覆盖：
 *  - c1-p3（4 题图片选项）：答错→提交→错误反馈、解析 5 段、解析图出现、
 *    单题重做；再答对一题验证正确反馈；
 *  - c2-p5（文字选项）：选中→提交→解析；
 *  - c3-p2（12 题）：全部提交后 page-level redo 清空 answers、
 *    aria-pressed 0、解析收起；
 *  - c2-p4 第161题：答案 A、red-pen+logic 解析、解析图；
 *  - c6-p2 q08（inventory p084-q01）：无题干图、4 张选项图正常；
 *  - 题干图放大 → Esc 关闭；
 *  - c1-p3 / c3-p2 在 390/768/1440 无横向溢出；
 *  - localStorage key = kg:tutorial:v1:tuxing；
 *  - 所有图片 naturalWidth>0，网络 0 个 4xx/5xx。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

interface QuestionState {
  title: string;
  correct: boolean;
  wrong: boolean;
  answerLine: string | null;
  paragraphs: number | null;
  analysisImages: number;
  selected: string[];
  hasSubmit: boolean;
  expanded: string | null;
  optionImages: number;
  stemZoomButtons: number;
}

interface PageMeasurement {
  innerWidth: number;
  documentScrollWidth: number;
  bodyScrollWidth: number;
  pass: boolean;
}

interface AnnotationStrokeState {
  points: Array<[number, number]>;
  pressures?: number[];
  version?: number;
  simulated?: boolean;
  width: number;
}

interface AnnotationState {
  strokes: AnnotationStrokeState[];
  aspect?: number;
}

interface ToolbarButtonState {
  label: string | null;
  width: number;
  height: number;
}

interface ToolbarRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  innerWidth: number;
  innerHeight: number;
}

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PROGRESS_KEY = "kg:tutorial:v1:tuxing";
const ANNOTATION_BLOCK_ID = "tuxing-c1-p3-q01";
const ANNOTATION_BLOCK_ID_2 = "tuxing-c1-p3-q02";
const VIEWPORT = { width: 1280, height: 900, dpr: 1 };
const OVERFLOW_VIEWPORTS = [
  { width: 390, height: 844, dpr: 2 },
  { width: 768, height: 1024, dpr: 1 },
  { width: 1440, height: 900, dpr: 1 },
];

const PATHS = {
  c1p3: "/tutorials/tuxing/tuxing-c1-p3",
  c2p4: "/tutorials/tuxing/tuxing-c2-p4",
  c2p5: "/tutorials/tuxing/tuxing-c2-p5",
  c3p2: "/tutorials/tuxing/tuxing-c3-p2",
  c6p2: "/tutorials/tuxing/tuxing-c6-p2",
  c7p1: "/tutorials/tuxing/tuxing-c7-p1",
} as const;

/** c3-p2 的 12 题答案，用于 page-level redo 前把答案写满。 */
const C3P2_ANSWERS = ["C", "C", "C", "D", "A", "C", "C", "A", "C", "B", "D", "D"];

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = "docs/evidence/m14.5/e2e.json";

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
      console.log("用法：npm run e2e:tuxing -- [--base=<url>] [--out=<json>]");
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

async function waitForCondition(
  cdp: Cdp,
  expression: string,
  timeoutMs = 5_000,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evaluate<boolean>(cdp, expression)) return true;
    await sleep(100);
  }
  return false;
}

async function clickSelector(
  cdp: Cdp,
  selector: string,
  index = 0,
): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const nodes = document.querySelectorAll(${JSON.stringify(selector)});
      const node = nodes[${index}];
      if (!(node instanceof HTMLElement)) return false;
      node.click();
      return true;
    })()`,
  );
}

async function clickText(cdp: Cdp, text: string): Promise<boolean> {
  return evaluate<boolean>(
    cdp,
    `(() => {
      const target = [...document.querySelectorAll("button, a")].find(
        (node) => (node.textContent || "").trim() === ${JSON.stringify(text)}
      );
      if (!(target instanceof HTMLElement)) return false;
      target.click();
      return true;
    })()`,
  );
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

const PAGE_HELPERS = String.raw`
window.__kgE2E = {
  key: "kg:tutorial:v1:tuxing",
  read: function () {
    try { return JSON.parse(localStorage.getItem(this.key) || "{}"); }
    catch (error) { return {}; }
  },
  answers: function () { return this.read().answers || {}; },
  answerKeys: function () { return Object.keys(this.answers()).sort(); },
  questions: function () {
    return Array.prototype.slice.call(
      document.querySelectorAll('[data-block-type="example-reveal"]'),
    );
  },
  btn: function (root, label) {
    if (!root) return null;
    return Array.prototype.slice.call(root.querySelectorAll("button")).find(function (b) {
      return (b.textContent || "").trim() === label;
    }) || null;
  },
  chooseOption: function (index, key) {
    var card = this.questions()[index];
    if (!card) return false;
    var button = card.querySelector('[aria-label="选择选项 ' + key + '"]');
    if (!button) return false;
    button.click();
    return true;
  },
  submitQuestion: function (index) {
    var button = this.btn(this.questions()[index], "提交答案");
    if (!button) return false;
    button.click();
    return true;
  },
  openQuestionMenu: async function (index) {
    var card = this.questions()[index];
    var trigger = card ? card.querySelector('[data-question-menu-trigger]') : null;
    if (!trigger) return false;
    trigger.click();
    await new Promise(function (resolve) { setTimeout(resolve, 120); });
    return true;
  },
  redoQuestion: async function (index) {
    var card = this.questions()[index];
    var button = this.btn(card, "重做");
    if (!button) {
      await this.openQuestionMenu(index);
      button = this.btn(card, "重做");
    }
    if (!button) return false;
    button.click();
    return true;
  },
  analysisBox: function (card) {
    if (!card) return null;
    var label = Array.prototype.slice.call(card.querySelectorAll("p")).find(function (p) {
      return (p.textContent || "").trim() === "解析";
    });
    return label ? label.parentElement : null;
  },
  questionState: function (index) {
    var card = this.questions()[index];
    if (!card) return null;
    var text = card.innerText || "";
    var toggle = card.querySelector("button[data-analysis-toggle]");
    var analysis = this.analysisBox(card);
    var paragraphs = analysis
      ? Array.prototype.slice.call(analysis.children).filter(function (el) {
          return el.tagName === "P" && (el.textContent || "").trim() !== "解析";
        }).length
      : null;
    return {
      title: (card.querySelector("[data-question-title]") || {}).textContent || "",
      correct: text.indexOf("回答正确") >= 0,
      wrong: text.indexOf("回答错误") >= 0,
      answerLine: (text.match(/正确答案 [A-E]/) || [])[0] || null,
      paragraphs: paragraphs,
      analysisImages: analysis ? analysis.querySelectorAll("img").length : 0,
      selected: Array.prototype.slice.call(
        card.querySelectorAll('[aria-label^="选择选项 "][aria-pressed="true"]'),
      ).map(function (b) { return b.getAttribute("aria-label"); }),
      hasSubmit: Boolean(this.btn(card, "提交答案")),
      expanded: toggle ? toggle.getAttribute("aria-expanded") : null,
      optionImages: card.querySelectorAll('[data-option-image] img').length,
      stemZoomButtons: card.querySelectorAll('button[aria-label^="放大查看："]').length,
    };
  },
  pressedCount: function () {
    return document.querySelectorAll('[data-block-type="example-reveal"] [aria-pressed="true"]').length;
  },
  openAnalysisCount: function () {
    return this.questions().filter(function (card) {
      var toggle = card.querySelector("button[data-analysis-toggle]");
      return toggle && toggle.getAttribute("aria-expanded") === "true";
    }).length;
  },
  pageRedo: async function () {
    var toolbar = document.querySelector("[data-reader-toolbar]");
    var button = this.btn(toolbar, "重做本页题目");
    if (!button) {
      // M35.2 起重做收进「更多」面板；先打开面板再点。
      var more = toolbar ? toolbar.querySelector("[data-more-trigger]") : null;
      if (!more) return false;
      more.click();
      await new Promise(function (resolve) { setTimeout(resolve, 180); });
      // M35 起「重做」在 portal 面板里，面板挂在 body，不在 toolbar 内。
      button = this.btn(document, "重做本页题目");
    }
    if (!button) return false;
    button.click();
    await new Promise(function (resolve) { setTimeout(resolve, 50); });
    var dialog = document.querySelector('[role="alertdialog"]');
    var confirm = dialog
      ? Array.prototype.slice.call(dialog.querySelectorAll("button")).find(function (item) {
          return (item.textContent || "").trim() === "确认重做";
        })
      : null;
    if (confirm) confirm.click();
    return true;
  },
  openStemZoom: function (index) {
    var card = this.questions()[index];
    if (!card) return false;
    var button = card.querySelector('button[aria-label^="放大查看："]');
    if (!button) return false;
    button.click();
    return true;
  },
  dialog: function () {
    var el = document.querySelector('[role="dialog"][aria-modal="true"]');
    return el
      ? { open: true, label: el.getAttribute("aria-label") }
      : { open: false, label: null };
  },
  imageAudit: function () {
    var images = Array.prototype.slice.call(document.querySelectorAll("img"));
    var broken = images.filter(function (img) {
      return !img.complete || img.naturalWidth <= 0;
    }).map(function (img) { return img.getAttribute("src"); });
    return { total: images.length, broken: broken };
  },
  loadAllImages: async function () {
    var imgs = Array.prototype.slice.call(document.querySelectorAll("img"));
    imgs.forEach(function (img) { img.loading = "eager"; });
    var step = Math.max(240, Math.floor(window.innerHeight * 0.8));
    var height = document.documentElement.scrollHeight;
    for (var y = 0; y < height; y += step) {
      window.scrollTo(0, y);
      await new Promise(function (resolve) { setTimeout(resolve, 80); });
      height = document.documentElement.scrollHeight;
      imgs = Array.prototype.slice.call(document.querySelectorAll("img"));
      imgs.forEach(function (img) { img.loading = "eager"; });
    }
    window.scrollTo(0, height);
    await new Promise(function (resolve) { setTimeout(resolve, 200); });
    var start = Date.now();
    while (Date.now() - start < 8000) {
      var all = Array.prototype.slice.call(document.querySelectorAll("img"));
      var pending = all.filter(function (img) { return !img.complete; });
      if (pending.length === 0) break;
      await Promise.all(
        pending.map(function (img) {
          return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
        }),
      );
      await new Promise(function (resolve) { setTimeout(resolve, 150); });
    }
    window.scrollTo(0, 0);
    await new Promise(function (resolve) { setTimeout(resolve, 150); });
    return true;
  },
  overflow: function () {
    return {
      innerWidth: window.innerWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      pass:
        document.documentElement.scrollWidth <= window.innerWidth &&
        document.body.scrollWidth <= window.innerWidth,
    };
  },
  progressKeyExists: function () {
    return localStorage.getItem(this.key) !== null;
  },
  annotations: function () {
    return this.read().annotations || {};
  },
  annotationOf: function (blockId) {
    return this.annotations()[blockId] || null;
  },
  annotationStrokes: function (blockId) {
    var annotation = this.annotationOf(blockId);
    return annotation && Array.isArray(annotation.strokes) ? annotation.strokes : [];
  },
  annotationEditing: function () {
    return document.querySelector('[data-annotation-editing="true"]') !== null;
  },
  annotationToolbar: function () {
    return document.querySelector('[role="toolbar"][aria-label="批注工具"]');
  },
  enterAnnotation: async function (index) {
    var card = this.questions()[index];
    var button = card ? card.querySelector("[data-question-annotate]") : null;
    if (!button) return false;
    button.click();
    return true;
  },
  annotationQuickEntry: function (index) {
    var card = this.questions()[index];
    var header = card ? card.querySelector("header") : null;
    return {
      inHeader: header ? header.querySelectorAll("[data-question-annotate]").length : 0,
      inCard: card ? card.querySelectorAll('[aria-label="批注本题"]').length : 0,
    };
  },
  annotationQuickPressed: function (index) {
    var card = this.questions()[index];
    var button = card ? card.querySelector("[data-question-annotate]") : null;
    return button ? button.getAttribute("aria-pressed") : null;
  },
  clickToolbar: function (label) {
    var bar = this.annotationToolbar();
    if (!bar) return false;
    var button = bar.querySelector('[aria-label="' + label + '"]');
    if (!button) return false;
    button.click();
    return true;
  },
  toolbarButtonState: function (label) {
    var bar = this.annotationToolbar();
    if (!bar) return null;
    var button = bar.querySelector('[aria-label="' + label + '"]');
    if (!button) return null;
    return {
      pressed: button.getAttribute('aria-pressed'),
      disabled: button.disabled === true,
    };
  },
  toolbarRect: function () {
    var bar = this.annotationToolbar();
    if (!bar) return null;
    var r = bar.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    };
  },
  toolbarButtons: function () {
    var bar = this.annotationToolbar();
    if (!bar) return [];
    return Array.prototype.slice.call(bar.querySelectorAll('button'))
      .filter(function (button) {
        // 笔触设置是 M20.8 的额外控件，不占 7 个核心批注动作。
        return button.getAttribute('aria-label') !== '笔触设置';
      })
      .map(function (button) {
      var r = button.getBoundingClientRect();
      return {
        label: button.getAttribute('aria-label'),
        width: r.width,
        height: r.height,
      };
    });
  },
  toolbarFixedCheck: function () {
    var bar = this.annotationToolbar();
    if (!bar) return null;
    var before = bar.getBoundingClientRect().top;
    window.scrollBy(0, 220);
    var after = bar.getBoundingClientRect().top;
    window.scrollBy(0, -220);
    return { before: before, after: after, delta: Math.abs(after - before) };
  },
  inputLayer: function () {
    return document.querySelector('[data-annotation-editing="true"]');
  },
  inputRect: function () {
    var layer = this.inputLayer();
    if (!layer) return null;
    var r = layer.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  },
  inputPointerEvents: function () {
    var layer = this.inputLayer();
    return layer ? getComputedStyle(layer).pointerEvents : null;
  },
  inkCanvas: function () {
    return document.querySelector('[data-ink-canvas="annotation"]');
  },
  inkCount: function () {
    var canvas = this.inkCanvas();
    if (!canvas) return 0;
    var raw = canvas.getAttribute('data-ink-count');
    return raw === null ? 0 : parseInt(raw, 10);
  },
  /**
   * 笔迹数据指纹。canvas 版没有 <path d>，用「笔数 + 点数 + 坐标和」
   * 判断重排/旋转/切编辑态有没有改动笔迹。
   */
  inkD: function () {
    var canvas = this.inkCanvas();
    return canvas ? canvas.getAttribute('data-ink-signature') : null;
  },
  /** 画布上非透明像素数（每 4px 采样一次，够用且便宜） */
  inkPixels: function () {
    var canvas = this.inkCanvas();
    if (!canvas) return 0;
    var ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    var data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    var count = 0;
    for (var i = 3; i < data.length; i += 16) {
      if (data[i] > 0) count += 1;
    }
    return count;
  },
  scrollToCard: function (index) {
    var card = this.questions()[index];
    if (!card) return false;
    var top = card.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, top - 120));
    return true;
  },
  annotationStartPoint: function () {
    var layer = this.inputLayer();
    if (!layer) return null;
    var r = layer.getBoundingClientRect();
    var visibleTop = Math.max(r.top, 0);
    var visibleBottom = Math.min(r.top + r.height, window.innerHeight);
    var x = Math.round(r.left + Math.min(120, r.width * 0.25));
    var y = Math.round(
      visibleTop + Math.min(180, Math.max(120, (visibleBottom - visibleTop) * 0.3)),
    );
    var hit = document.elementFromPoint(x, y);
    return {
      x: x,
      y: y,
      hitTag: hit ? hit.tagName : null,
      hitAnnotation: hit ? hit.hasAttribute('data-annotation-editing') : false,
      visibleHeight: visibleBottom - visibleTop,
    };
  },
  dispatchTouchStroke: function (pointerId) {
    var layer = this.inputLayer();
    if (!layer) return false;
    var r = layer.getBoundingClientRect();
    var x = r.left + Math.min(240, r.width * 0.75);
    var y = r.top + Math.min(260, r.height * 0.75);
    var base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: pointerId,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      buttons: 1,
      pressure: 0.5,
    };
    layer.dispatchEvent(new PointerEvent('pointerdown', Object.assign({}, base, { clientX: x, clientY: y })));
    layer.dispatchEvent(new PointerEvent('pointermove', Object.assign({}, base, { clientX: x + 40, clientY: y + 20 })));
    layer.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, base, { buttons: 0, clientX: x + 40, clientY: y + 20 })));
    return true;
  },
  writeLegacyAnnotation: function (blockId) {
    var data = this.read();
    data.annotations = {};
    data.annotations[blockId] = {
      strokes: [
        {
          points: [
            [0.5, 0.5],
            [0.6, 0.6],
          ],
          color: '#2DD4BF',
          width: 0.004,
        },
      ],
      updatedAt: Date.now(),
    };
    localStorage.setItem(this.key, JSON.stringify(data));
    return true;
  },
  expandAnalysis: function (index) {
    var card = this.questions()[index];
    var toggle = card ? card.querySelector('button[data-analysis-toggle]') : null;
    if (!toggle) return false;
    toggle.click();
    return true;
  },
};
true;
`;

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
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await waitForCondition(
    cdp,
    "document.querySelector('[data-reader-toolbar]') !== null",
    10_000,
  );
  await waitForCondition(
    cdp,
    "document.querySelectorAll('[data-block-type=\"example-reveal\"]').length > 0",
    10_000,
  );
  await sleep(600);
}

async function reload(cdp: Cdp): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.reload", { ignoreCache: false });
  await loaded;
  await evaluate(cdp, "document.fonts.ready.then(() => true)");
  await waitForCondition(
    cdp,
    "document.querySelector('[data-reader-toolbar]') !== null",
    10_000,
  );
  await sleep(700);
}

async function clearProgress(cdp: Cdp): Promise<void> {
  await evaluate(
    cdp,
    `(() => { try { localStorage.removeItem(${JSON.stringify(PROGRESS_KEY)}); sessionStorage.removeItem("kg:annotation:pen-seen"); } catch {} return true; })()`,
  );
  await reload(cdp);
}

async function assertImagesHealthy(cdp: Cdp, step: Step, label: string): Promise<void> {
  await evaluate(cdp, "window.__kgE2E.loadAllImages()");
  const audit = await evaluate<{ total: number; broken: string[] }>(
    cdp,
    "window.__kgE2E.imageAudit()",
  );
  check(step, `${label} 图片总数 > 0`, audit.total > 0, true);
  check(step, `${label} broken 图片`, audit.broken, []);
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
  await sleep(350);
}

async function runImagePage(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c1p3);
  await clearProgress(cdp);

  const page = "tuxing-c1-p3";
  const count = await evaluate<number>(cdp, "window.__kgE2E.questions().length");
  const shape = makeStep(page, "shape");
  check(shape, "题目数", count, 4);
  await assertImagesHealthy(cdp, shape, "初始");
  steps.push(shape);

  // 答错 → 提交 → 错误反馈 / 解析 5 段 / 解析图
  const wrong = makeStep(page, "wrong-answer-analysis-supplement");
  const chosen = await evaluate<boolean>(
    cdp,
    `window.__kgE2E.chooseOption(0, "A")`,
  );
  checkTrue(wrong, "q01 选择错误项 A（答案 C）", chosen);
  const submitted = await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(0)");
  checkTrue(wrong, "q01 提交", submitted);
  await sleep(350);
  const wrongState = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  check(wrong, "判错", wrongState?.wrong ?? null, true);
  check(wrong, "正确反馈文案", wrongState?.answerLine ?? null, "正确答案 C");
  check(wrong, "解析段数", wrongState?.paragraphs ?? null, 5);
  check(wrong, "解析图数量", wrongState?.analysisImages ?? null, 1);
  check(wrong, "解析自动展开", wrongState?.expanded ?? null, "true");
  check(wrong, "选项图 4 张", wrongState?.optionImages ?? null, 4);
  check(wrong, "题干+解析图可放大", wrongState?.stemZoomButtons ?? null, 2);
  await assertImagesHealthy(cdp, wrong, "答错后");
  checkTrue(
    wrong,
    "localStorage key 写入",
    await evaluate<boolean>(cdp, "window.__kgE2E.progressKeyExists()"),
  );
  check(
    wrong,
    "answers 键",
    await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()"),
    ["tuxing-c1-p3-q01"],
  );
  steps.push(wrong);

  // 单题重做
  const redo = makeStep(page, "single-question-redo");
  const redone = await evaluate<boolean>(cdp, "window.__kgE2E.redoQuestion(0)");
  checkTrue(redo, "q01 重做", redone);
  await sleep(300);
  const redoneState = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  check(redo, "重做后无选中", redoneState?.selected ?? null, []);
  check(redo, "重做后解析收起", redoneState?.expanded ?? null, "false");
  checkTrue(redo, "重做后提交按钮恢复", redoneState?.hasSubmit === true);
  check(
    redo,
    "重做后答案清空",
    await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()"),
    [],
  );
  steps.push(redo);

  // 答对反馈
  const correct = makeStep(page, "correct-answer-feedback");
  const picked = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(1, "A")`);
  checkTrue(correct, "q02 选择 A", picked);
  await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(1)");
  await sleep(300);
  const correctState = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(1)",
  );
  check(correct, "判对", correctState?.correct ?? null, true);
  check(correct, "正确反馈文案", correctState?.answerLine ?? null, "正确答案 A");
  check(correct, "解析段数", correctState?.paragraphs ?? null, 5);
  steps.push(correct);

  // 题干图放大 → Esc
  const zoom = makeStep(page, "stem-zoom-escape");
  const opened = await evaluate<boolean>(cdp, "window.__kgE2E.openStemZoom(0)");
  checkTrue(zoom, "打开题干放大", opened);
  await sleep(300);
  const dialog = await evaluate<{ open: boolean; label: string | null }>(
    cdp,
    "window.__kgE2E.dialog()",
  );
  check(zoom, "dialog 打开", dialog.open, true);
  checkTrue(zoom, "dialog 有图片 aria-label", (dialog.label ?? "").includes("题干图"));
  for (const type of ["rawKeyDown", "keyUp"]) {
    await cdp.send("Input.dispatchKeyEvent", {
      type,
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
      nativeVirtualKeyCode: 27,
    });
  }
  await sleep(300);
  check(
    zoom,
    "Esc 关闭 dialog",
    await evaluate<{ open: boolean }>(cdp, "window.__kgE2E.dialog()"),
    { open: false, label: null },
  );
  steps.push(zoom);
}

async function drawPenStroke(
  cdp: Cdp,
  start: { x: number; y: number },
  forces: number[],
): Promise<void> {
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: start.x,
    y: start.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
    pointerType: "pen",
    force: 0.2,
  });
  for (let index = 0; index < forces.length; index += 1) {
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: start.x + (index + 1) * 14,
      y: start.y + (index + 1) * 9 + Math.round(Math.sin(index) * 5),
      button: "left",
      buttons: 1,
      pointerType: "pen",
      force: forces[index],
    });
    await sleep(20);
  }
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: start.x + forces.length * 14,
    y: start.y + forces.length * 9,
    button: "left",
    buttons: 0,
    clickCount: 1,
    pointerType: "pen",
    force: 0.1,
  });
  await sleep(450);
}

async function runAnnotation(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  await setViewport(cdp, 820, 1180, 2);
  await navigate(cdp, base, PATHS.c1p3);
  await clearProgress(cdp);

  const page = "tuxing-c1-p3";
  const blockIdLiteral = JSON.stringify(ANNOTATION_BLOCK_ID);
  const readAnnotationOf = (
    blockId: string,
  ): Promise<AnnotationState | null> =>
    evaluate<AnnotationState | null>(
      cdp,
      `window.__kgE2E.annotationOf(${JSON.stringify(blockId)})`,
    );
  const readStrokesOf = async (
    blockId: string,
  ): Promise<AnnotationStrokeState[]> =>
    (await readAnnotationOf(blockId))?.strokes ?? [];
  const readAnnotation = (): Promise<AnnotationState | null> =>
    readAnnotationOf(ANNOTATION_BLOCK_ID);
  const readStrokes = async (): Promise<AnnotationStrokeState[]> =>
    readStrokesOf(ANNOTATION_BLOCK_ID);

  const draw = makeStep(page, "annotation-draw-pen");
  check(draw, "初始 strokes", (await readStrokes()).length, 0);
  const quickEntry = await evaluate<{ inHeader: number; inCard: number } | null>(
    cdp,
    "window.__kgE2E.annotationQuickEntry(0)",
  );
  check(draw, "批注快捷入口在题卡头部", quickEntry?.inHeader ?? 0, 1);
  check(draw, "题卡内唯一批注入口", quickEntry?.inCard ?? 0, 1);
  checkTrue(
    draw,
    "进入批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(0)"),
  );
  await sleep(450);
  check(
    draw,
    "头部批注按钮 aria-pressed",
    await evaluate<string | null>(cdp, "window.__kgE2E.annotationQuickPressed(0)"),
    "true",
  );
  checkTrue(
    draw,
    "data-annotation-editing",
    await evaluate<boolean>(cdp, "window.__kgE2E.annotationEditing()"),
  );
  checkTrue(
    draw,
    "工具栏存在",
    await evaluate<boolean>(cdp, "window.__kgE2E.annotationToolbar() !== null"),
  );
  checkTrue(
    draw,
    "滚动到题卡",
    await evaluate<boolean>(cdp, "window.__kgE2E.scrollToCard(0)"),
  );
  await sleep(450);

  const start = await evaluate<{
    x: number;
    y: number;
    hitTag: string | null;
    hitAnnotation: boolean;
    visibleHeight: number;
  } | null>(cdp, "window.__kgE2E.annotationStartPoint()");
  checkTrue(draw, "输入层可见高度 >= 120", (start?.visibleHeight ?? 0) >= 120);
  checkTrue(
    draw,
    `起点命中输入层（${start?.hitTag ?? "null"}）`,
    start?.hitAnnotation === true,
  );
  if (!start || !start.hitAnnotation) {
    steps.push(draw);
    await setViewport(cdp, VIEWPORT.width, VIEWPORT.height, VIEWPORT.dpr);
    return;
  }

  await drawPenStroke(cdp, start, [
    0.3, 0.4, 0.5, 0.55, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9,
  ]);
  await sleep(450);

  const annotation = await readAnnotation();
  const stroke = annotation?.strokes[0];
  const pressures = stroke?.pressures ?? [];
  const spread =
    pressures.length > 0 ? Math.max(...pressures) - Math.min(...pressures) : 0;
  check(draw, "strokes 长度", annotation?.strokes.length ?? null, 1);
  checkTrue(draw, "points >= 2", (stroke?.points.length ?? 0) >= 2);
  check(
    draw,
    "pressures 与 points 等长",
    stroke?.pressures?.length ?? null,
    stroke?.points.length ?? -1,
  );
  checkTrue(draw, `压感极差 ${spread.toFixed(3)} >= 0.2`, spread >= 0.2);
  check(draw, "version", stroke?.version ?? null, 2);
  check(draw, "simulated", stroke?.simulated ?? null, false);
  checkTrue(draw, "aspect > 0", (annotation?.aspect ?? 0) > 0);
  // M21 起线宽 = 墨点直径 / 书写面宽度，不再是固定的 0.004
  checkTrue(
    draw,
    "width 落在 (0, 0.02)",
    (stroke?.width ?? 0) > 0 && (stroke?.width ?? 1) < 0.02,
  );
  checkTrue(
    draw,
    "已保存笔数 >= 1",
    (await evaluate<number>(cdp, "window.__kgE2E.inkCount()")) >= 1,
  );
  const pathData = await evaluate<string | null>(
    cdp,
    "window.__kgE2E.inkD(0)",
  );
  checkTrue(draw, "笔迹指纹非空", Boolean(pathData));
  // 渲染器换成 canvas 后，判据从「path 里有 Q 曲线」改为「画布上真的有墨」
  checkTrue(
    draw,
    "画布上有墨迹像素",
    (await evaluate<number>(cdp, "window.__kgE2E.inkPixels()")) > 0,
  );

  const toolbarRect = await evaluate<ToolbarRect | null>(
    cdp,
    "window.__kgE2E.toolbarRect()",
  );
  checkTrue(
    draw,
    "工具栏 rect.bottom <= innerHeight + 1",
    (toolbarRect?.bottom ?? Number.POSITIVE_INFINITY) <=
      (toolbarRect?.innerHeight ?? 0) + 1,
  );
  checkTrue(
    draw,
    "工具栏 rect.top >= 0",
    (toolbarRect?.top ?? -1) >= 0,
  );
  checkTrue(
    draw,
    "工具栏固定（滚动 220px 后 top 不变）",
    ((await evaluate<{ delta: number } | null>(
      cdp,
      "window.__kgE2E.toolbarFixedCheck()",
    ))?.delta ?? Number.POSITIVE_INFINITY) <= 1.5,
  );

  const buttons = await evaluate<ToolbarButtonState[]>(
    cdp,
    "window.__kgE2E.toolbarButtons()",
  );
  check(draw, "工具栏按钮数量", buttons.length, 7);
  check(
    draw,
    "工具栏按钮顺序",
    buttons.map((button) => button.label),
    ["画笔", "橡皮", "手形", "撤销", "重做", "清空", "退出批注"],
  );
  checkTrue(
    draw,
    "工具栏按钮均 >= 43.5px",
    buttons.every((button) => Math.min(button.width, button.height) >= 43.5),
  );
  check(
    draw,
    "画笔 aria-pressed",
    await evaluate<string | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("画笔")?.pressed ?? null',
    ),
    "true",
  );
  check(
    draw,
    "橡皮 aria-pressed",
    await evaluate<string | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("橡皮")?.pressed ?? null',
    ),
    "false",
  );
  check(
    draw,
    "手形 aria-pressed",
    await evaluate<string | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("手形")?.pressed ?? null',
    ),
    "false",
  );
  check(
    draw,
    "撤销初始可用（可撤销刚画的笔）",
    await evaluate<boolean | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("撤销")?.disabled ?? null',
    ),
    false,
  );
  check(
    draw,
    "重做初始 disabled",
    await evaluate<boolean | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("重做")?.disabled ?? null',
    ),
    true,
  );
  steps.push(draw);

  const undoRedo = makeStep(page, "annotation-undo-redo-clear");
  checkTrue(
    undoRedo,
    "点击撤销",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("撤销")'),
  );
  await sleep(350);
  check(undoRedo, "撤销后 strokes", (await readStrokes()).length, 0);
  check(
    undoRedo,
    "撤销后 path",
    await evaluate<number>(cdp, "window.__kgE2E.inkCount()"),
    0,
  );
  check(
    undoRedo,
    "撤销后撤销禁用",
    await evaluate<boolean | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("撤销")?.disabled ?? null',
    ),
    true,
  );
  check(
    undoRedo,
    "撤销后重做可用",
    await evaluate<boolean | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("重做")?.disabled ?? null',
    ),
    false,
  );
  checkTrue(
    undoRedo,
    "点击重做",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("重做")'),
  );
  await sleep(350);
  check(undoRedo, "重做后 strokes", (await readStrokes()).length, 1);
  check(
    undoRedo,
    "重做后 path",
    await evaluate<number>(cdp, "window.__kgE2E.inkCount()"),
    1,
  );
  checkTrue(
    undoRedo,
    "点击清空",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("清空")'),
  );
  await sleep(350);
  check(undoRedo, "清空后 strokes", (await readStrokes()).length, 0);
  checkTrue(
    undoRedo,
    "清空可撤销（点击撤销）",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("撤销")'),
  );
  await sleep(350);
  check(undoRedo, "撤销清空后 strokes", (await readStrokes()).length, 1);
  check(
    undoRedo,
    "撤销清空后 path",
    await evaluate<number>(cdp, "window.__kgE2E.inkCount()"),
    1,
  );
  steps.push(undoRedo);

  const palm = makeStep(page, "annotation-palm-rejection");
  const beforePalm = (await readStrokes()).length;
  checkTrue(
    palm,
    "派发 touch pointerdown",
    await evaluate<boolean>(cdp, "window.__kgE2E.dispatchTouchStroke(21)"),
  );
  await sleep(350);
  check(palm, "touch 后 strokes 不变", (await readStrokes()).length, beforePalm);
  check(
    palm,
    "touch 后 path 不变",
    await evaluate<number>(cdp, "window.__kgE2E.inkCount()"),
    beforePalm,
  );
  steps.push(palm);

  const hand = makeStep(page, "annotation-hand-mode");
  checkTrue(
    hand,
    "点击手形",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("手形")'),
  );
  await sleep(250);
  check(
    hand,
    "手形时输入层 pointer-events",
    await evaluate<string | null>(
      cdp,
      "window.__kgE2E.inputPointerEvents()",
    ),
    "none",
  );
  check(
    hand,
    "手形 aria-pressed",
    await evaluate<string | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("手形")?.pressed ?? null',
    ),
    "true",
  );
  checkTrue(
    hand,
    "点击画笔",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("画笔")'),
  );
  await sleep(250);
  check(
    hand,
    "画笔时输入层 pointer-events",
    await evaluate<string | null>(
      cdp,
      "window.__kgE2E.inputPointerEvents()",
    ),
    "auto",
  );
  check(
    hand,
    "画笔 aria-pressed",
    await evaluate<string | null>(
      cdp,
      'window.__kgE2E.toolbarButtonState("画笔")?.pressed ?? null',
    ),
    "true",
  );
  steps.push(hand);

  const crossCard = makeStep(page, "annotation-pen-mode-cross-card");
  check(crossCard, "q1 当前 strokes", (await readStrokes()).length, 1);
  check(
    crossCard,
    "sessionStorage pen-seen",
    await evaluate<string | null>(
      cdp,
      'sessionStorage.getItem("kg:annotation:pen-seen")',
    ),
    "1",
  );
  checkTrue(
    crossCard,
    "退出 q1 批注",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("退出批注")'),
  );
  await sleep(300);
  checkTrue(
    crossCard,
    "进入 q2 批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(1)"),
  );
  await sleep(450);
  checkTrue(
    crossCard,
    "滚动到 q2",
    await evaluate<boolean>(cdp, "window.__kgE2E.scrollToCard(1)"),
  );
  await sleep(450);
  checkTrue(
    crossCard,
    "q2 派发 touch",
    await evaluate<boolean>(cdp, "window.__kgE2E.dispatchTouchStroke(22)"),
  );
  await sleep(350);
  check(
    crossCard,
    "q2 touch 后 strokes",
    (await readStrokesOf(ANNOTATION_BLOCK_ID_2)).length,
    0,
  );
  check(crossCard, "q1 仍为 1 笔", (await readStrokes()).length, 1);

  const q2Start = await evaluate<{
    x: number;
    y: number;
    hitTag: string | null;
    hitAnnotation: boolean;
    visibleHeight: number;
  } | null>(cdp, "window.__kgE2E.annotationStartPoint()");
  checkTrue(
    crossCard,
    `q2 起点命中输入层（${q2Start?.hitTag ?? "null"}）`,
    q2Start?.hitAnnotation === true,
  );
  if (q2Start && q2Start.hitAnnotation) {
    await drawPenStroke(cdp, q2Start, [0.3, 0.5, 0.7, 0.9]);
  }
  check(
    crossCard,
    "q2 笔写后 strokes",
    (await readStrokesOf(ANNOTATION_BLOCK_ID_2)).length,
    1,
  );
  check(
    crossCard,
    "q1 仍为 1 笔（未受影响）",
    (await readStrokes()).length,
    1,
  );

  // 还原 fixture：清空 q2，回到 q1，后续 refresh/迁移用例不变
  checkTrue(
    crossCard,
    "清空 q2（还原 fixture）",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("清空")'),
  );
  await sleep(350);
  check(
    crossCard,
    "q2 清空后 strokes",
    (await readStrokesOf(ANNOTATION_BLOCK_ID_2)).length,
    0,
  );
  checkTrue(
    crossCard,
    "退出 q2 批注",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("退出批注")'),
  );
  await sleep(300);
  checkTrue(
    crossCard,
    "回到 q1 批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(0)"),
  );
  await sleep(450);
  checkTrue(
    crossCard,
    "回到 q1 滚动",
    await evaluate<boolean>(cdp, "window.__kgE2E.scrollToCard(0)"),
  );
  await sleep(450);
  steps.push(crossCard);

  const refresh = makeStep(page, "annotation-refresh-persistence");
  await reload(cdp);
  check(
    refresh,
    "刷新后 path 数量",
    await evaluate<number>(cdp, "window.__kgE2E.inkCount()"),
    1,
  );
  check(
    refresh,
    "刷新后不在批注模式",
    await evaluate<boolean>(cdp, "window.__kgE2E.annotationEditing()"),
    false,
  );
  checkTrue(
    refresh,
    "刷新后重新进入批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(0)"),
  );
  await sleep(450);
  check(
    refresh,
    "重新进入后 path 仍在",
    await evaluate<number>(cdp, "window.__kgE2E.inkCount()"),
    1,
  );
  checkTrue(
    refresh,
    "退出批注（刷新后）",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("退出批注")'),
  );
  await sleep(300);
  steps.push(refresh);

  const legacy = makeStep(page, "annotation-legacy-v1");
  checkTrue(
    legacy,
    "写入 v1 批注",
    await evaluate<boolean>(
      cdp,
      `window.__kgE2E.writeLegacyAnnotation(${blockIdLiteral})`,
    ),
  );
  await reload(cdp);
  checkTrue(
    legacy,
    "v1 刷新后 path >= 1",
    (await evaluate<number>(cdp, "window.__kgE2E.inkCount()")) >= 1,
  );
  check(
    legacy,
    "v1 原始 version 缺省",
    (await readStrokes())[0]?.version ?? null,
    null,
  );
  checkTrue(
    legacy,
    "v1 进入批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(0)"),
  );
  await sleep(450);
  checkTrue(
    legacy,
    "v1 滚动到题卡",
    await evaluate<boolean>(cdp, "window.__kgE2E.scrollToCard(0)"),
  );
  await sleep(350);
  const legacyStart = await evaluate<{
    x: number;
    y: number;
    hitTag: string | null;
    hitAnnotation: boolean;
    visibleHeight: number;
  } | null>(cdp, "window.__kgE2E.annotationStartPoint()");
  checkTrue(
    legacy,
    `v1 起点命中输入层（${legacyStart?.hitTag ?? "null"}）`,
    legacyStart?.hitAnnotation === true,
  );
  if (legacyStart && legacyStart.hitAnnotation) {
    await drawPenStroke(cdp, legacyStart, [
      0.35, 0.45, 0.55, 0.65, 0.75, 0.85,
    ]);
  }
  const legacyAfter = await readAnnotation();
  check(legacy, "旧数据 + 新笔 = 2 笔", legacyAfter?.strokes.length ?? null, 2);
  check(
    legacy,
    "旧数据首次保存 version 2",
    legacyAfter?.strokes[0]?.version ?? null,
    2,
  );
  check(
    legacy,
    "旧数据 simulated=true",
    legacyAfter?.strokes[0]?.simulated ?? null,
    true,
  );
  checkTrue(legacy, "旧数据 aspect > 0", (legacyAfter?.aspect ?? 0) > 0);
  checkTrue(
    legacy,
    "退出批注（旧数据后）",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("退出批注")'),
  );
  await sleep(350);
  steps.push(legacy);

  const expand = makeStep(page, "annotation-expand-analysis");
  const beforeExpandD = await evaluate<string | null>(
    cdp,
    "window.__kgE2E.inkD(0)",
  );
  checkTrue(
    expand,
    "展开解析",
    await evaluate<boolean>(cdp, "window.__kgE2E.expandAnalysis(0)"),
  );
  await sleep(550);
  const afterExpandD = await evaluate<string | null>(
    cdp,
    "window.__kgE2E.inkD(0)",
  );
  check(expand, "展开后笔迹指纹不变", afterExpandD, beforeExpandD);
  checkTrue(expand, "笔迹指纹非空", Boolean(afterExpandD));
  checkTrue(
    expand,
    "展开后重新进入批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(0)"),
  );
  await sleep(450);
  check(
    expand,
    "批注态笔迹指纹不变",
    await evaluate<string | null>(cdp, "window.__kgE2E.inkD(0)"),
    beforeExpandD,
  );
  checkTrue(
    expand,
    "退出批注（展开后）",
    await evaluate<boolean>(cdp, 'window.__kgE2E.clickToolbar("退出批注")'),
  );
  await sleep(300);
  steps.push(expand);

  const rotate = makeStep(page, "annotation-rotate");
  await setViewport(cdp, 1180, 820, 2);
  await sleep(600);
  check(
    rotate,
    "旋转后笔迹指纹不变",
    await evaluate<string | null>(cdp, "window.__kgE2E.inkD(0)"),
    beforeExpandD,
  );
  const rotateOverflow = await evaluate<PageMeasurement>(
    cdp,
    "window.__kgE2E.overflow()",
  );
  check(rotate, "1180×820 无横向溢出", rotateOverflow.pass, true);
  await setViewport(cdp, 820, 1180, 2);
  await sleep(400);
  steps.push(rotate);

  const small = makeStep(page, "annotation-toolbar-390");
  await setViewport(cdp, 390, 844, 2);
  await sleep(500);
  checkTrue(
    small,
    "390 进入批注",
    await evaluate<boolean>(cdp, "window.__kgE2E.enterAnnotation(0)"),
  );
  await sleep(450);
  const smallOverflow = await evaluate<PageMeasurement>(
    cdp,
    "window.__kgE2E.overflow()",
  );
  check(small, "390 scrollWidth === innerWidth", smallOverflow.pass, true);
  const smallRect = await evaluate<ToolbarRect | null>(
    cdp,
    "window.__kgE2E.toolbarRect()",
  );
  checkTrue(
    small,
    "390 工具栏在视口内",
    Boolean(smallRect) &&
      (smallRect?.top ?? -1) >= 0 &&
      (smallRect?.bottom ?? Number.POSITIVE_INFINITY) <=
        (smallRect?.innerHeight ?? 0) + 1,
  );
  checkTrue(
    small,
    "390 工具栏不横向越界",
    Boolean(smallRect) &&
      (smallRect?.left ?? -1) >= -1 &&
      (smallRect?.right ?? Number.POSITIVE_INFINITY) <=
        (smallRect?.innerWidth ?? 0) + 1,
  );
  const smallButtons = await evaluate<ToolbarButtonState[]>(
    cdp,
    "window.__kgE2E.toolbarButtons()",
  );
  checkTrue(
    small,
    "390 工具栏按钮均 >= 43.5px",
    smallButtons.length === 7 &&
      smallButtons.every(
        (button) => Math.min(button.width, button.height) >= 43.5,
      ),
  );
  steps.push(small);

  const large = makeStep(page, "annotation-toolbar-820");
  await setViewport(cdp, 820, 1180, 2);
  await sleep(500);
  const largeOverflow = await evaluate<PageMeasurement>(
    cdp,
    "window.__kgE2E.overflow()",
  );
  check(large, "820 scrollWidth === innerWidth", largeOverflow.pass, true);
  const largeRect = await evaluate<ToolbarRect | null>(
    cdp,
    "window.__kgE2E.toolbarRect()",
  );
  checkTrue(
    large,
    "820 工具栏在视口内",
    Boolean(largeRect) &&
      (largeRect?.top ?? -1) >= 0 &&
      (largeRect?.bottom ?? Number.POSITIVE_INFINITY) <=
        (largeRect?.innerHeight ?? 0) + 1,
  );
  const largeButtons = await evaluate<ToolbarButtonState[]>(
    cdp,
    "window.__kgE2E.toolbarButtons()",
  );
  checkTrue(
    large,
    "820 工具栏按钮均 >= 43.5px",
    largeButtons.length === 7 &&
      largeButtons.every(
        (button) => Math.min(button.width, button.height) >= 43.5,
      ),
  );
  steps.push(large);

  await setViewport(cdp, VIEWPORT.width, VIEWPORT.height, VIEWPORT.dpr);
}

async function runTextOptionsPage(
  cdp: Cdp,
  base: string,
  steps: Step[],
): Promise<void> {
  await navigate(cdp, base, PATHS.c2p5);
  await clearProgress(cdp);

  const page = "tuxing-c2-p5";
  const step = makeStep(page, "text-options-submit-analysis");
  const state0 = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(2)",
  );
  check(step, "q03 文字选项 0 张图", state0?.optionImages ?? null, 0);
  const picked = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(2, "A")`);
  checkTrue(step, "q03 选择 A", picked);
  const submitted = await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(2)");
  checkTrue(step, "q03 提交", submitted);
  await sleep(350);
  const state = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(2)",
  );
  check(step, "判对", state?.correct ?? null, true);
  check(step, "正确反馈文案", state?.answerLine ?? null, "正确答案 A");
  check(step, "解析展开", state?.expanded ?? null, "true");
  check(step, "解析段数", state?.paragraphs ?? null, 5);
  await assertImagesHealthy(cdp, step, "文字选项页");
  steps.push(step);
}

async function runLongPage(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c3p2);
  await clearProgress(cdp);

  const page = "tuxing-c3-p2";
  const submit = makeStep(page, "submit-all-12");
  const count = await evaluate<number>(cdp, "window.__kgE2E.questions().length");
  check(submit, "题目数", count, 12);
  for (let index = 0; index < C3P2_ANSWERS.length; index += 1) {
    const key = C3P2_ANSWERS[index]!;
    const picked = await evaluate<boolean>(
      cdp,
      `window.__kgE2E.chooseOption(${index}, ${JSON.stringify(key)})`,
    );
    checkTrue(submit, `q${index + 1} 选择 ${key}`, picked);
    const submitted = await evaluate<boolean>(
      cdp,
      `window.__kgE2E.submitQuestion(${index})`,
    );
    checkTrue(submit, `q${index + 1} 提交`, submitted);
    await sleep(80);
  }
  await sleep(300);
  const keys = await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()");
  check(submit, "12 题答案全部写入", keys.length, 12);
  check(
    submit,
    "提交后无未提交题",
    await evaluate<number>(cdp, "window.__kgE2E.questions().length"),
    12,
  );
  await assertImagesHealthy(cdp, submit, "长页");
  steps.push(submit);

  const redo = makeStep(page, "page-level-redo");
  const clicked = await evaluate<boolean>(cdp, "window.__kgE2E.pageRedo()");
  checkTrue(redo, "点击重做本页题目", clicked);
  const cleared = await waitForCondition(
    cdp,
    "window.__kgE2E.answerKeys().length === 0",
    5_000,
  );
  checkTrue(redo, "localStorage answers 清空", cleared);
  check(
    redo,
    "answers 键",
    await evaluate<string[]>(cdp, "window.__kgE2E.answerKeys()"),
    [],
  );
  check(
    redo,
    "aria-pressed=true 数量",
    await evaluate<number>(cdp, "window.__kgE2E.pressedCount()"),
    0,
  );
  check(
    redo,
    "展开中的解析数量",
    await evaluate<number>(cdp, "window.__kgE2E.openAnalysisCount()"),
    0,
  );
  for (let index = 0; index < 12; index += 1) {
    const state = await evaluate<QuestionState | null>(
      cdp,
      `window.__kgE2E.questionState(${index})`,
    );
    check(redo, `q${index + 1} 无选中项`, state?.selected ?? null, []);
    check(redo, `q${index + 1} 解析收起`, state?.expanded ?? null, "false");
    checkTrue(redo, `q${index + 1} 提交按钮恢复`, state?.hasSubmit === true);
  }
  steps.push(redo);
}

async function runLastQuestion(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c2p4);
  await clearProgress(cdp);

  const page = "tuxing-c2-p4";
  const step = makeStep(page, "question-161-red-pen-supplement");
  const initial = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  checkTrue(step, "标题含第161题", (initial?.title ?? "").includes("第161题"));
  const picked = await evaluate<boolean>(cdp, `window.__kgE2E.chooseOption(0, "A")`);
  checkTrue(step, "选择 A", picked);
  await evaluate<boolean>(cdp, "window.__kgE2E.submitQuestion(0)");
  await sleep(350);
  const state = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(0)",
  );
  check(step, "判对（答案 A）", state?.correct ?? null, true);
  check(step, "正确答案 A", state?.answerLine ?? null, "正确答案 A");
  check(step, "解析段数", state?.paragraphs ?? null, 5);
  check(step, "解析图 1 张", state?.analysisImages ?? null, 1);
  await assertImagesHealthy(cdp, step, "第161题");
  steps.push(step);
}

async function runNoStemQuestion(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  await navigate(cdp, base, PATHS.c6p2);
  await clearProgress(cdp);

  const page = "tuxing-c6-p2";
  const step = makeStep(page, "no-stem-q08-option-images");
  const state = await evaluate<QuestionState | null>(
    cdp,
    "window.__kgE2E.questionState(7)",
  );
  check(step, "无题干放大按钮", state?.stemZoomButtons ?? null, 0);
  check(step, "4 张选项图", state?.optionImages ?? null, 4);
  checkTrue(step, "标题含印84", (state?.title ?? "").includes("印84"));
  await assertImagesHealthy(cdp, step, "无题干题");
  steps.push(step);
}

async function runDeepening(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const page = "tuxing-c3-p2";
  await navigate(cdp, base, PATHS.c3p2);
  await clearProgress(cdp);

  const source = makeStep(page, "source-compare");
  check(
    source,
    "来源对照块数",
    await evaluate<number>(
      cdp,
      `document.querySelectorAll('[data-source-compare]').length`,
    ),
    1,
  );
  checkTrue(
    source,
    "讲义 + 笔记 + 本站",
    await waitForCondition(
      cdp,
      `(() => {
        const text = document.querySelector('[data-source-compare]')?.textContent || "";
        return text.includes("刘义恒讲义") && text.includes("刘义恒笔记") && text.includes("本站怎么讲");
      })()`,
    ),
  );
  steps.push(source);

  const drill = makeStep(page, "step-drill");
  checkTrue(
    drill,
    "分步推演块出现",
    await waitForCondition(
      cdp,
      `document.querySelector('[aria-label="跟做：对称性先识别再细化"]') !== null`,
    ),
  );
  checkTrue(
    drill,
    "4 步",
    await waitForCondition(
      cdp,
      `(document.querySelector('[aria-label="跟做：对称性先识别再细化"]')?.textContent || "").includes("4 步")`,
    ),
  );
  await clickSelector(
    cdp,
    '[aria-label="跟做：对称性先识别再细化"] [data-step-option="A"]',
    0,
  );
  await clickSelector(
    cdp,
    '[aria-label="跟做：对称性先识别再细化"] [data-step-confirm]',
    0,
  );
  checkTrue(
    drill,
    "第一步反馈",
    await waitForCondition(
      cdp,
      `(() => {
        const text = document.querySelector('[aria-label="跟做：对称性先识别再细化"]')?.textContent || "";
        return text.includes("回答正确") || text.includes("回答错误");
      })()`,
    ),
  );
  await clickSelector(
    cdp,
    '[aria-label="跟做：对称性先识别再细化"] [data-step-next]',
    0,
  );
  checkTrue(
    drill,
    "进入第 2 步",
    await waitForCondition(
      cdp,
      `(document.querySelector('[aria-label="跟做：对称性先识别再细化"]')?.textContent || "").includes("第 2/4 步")`,
    ),
  );
  steps.push(drill);

  const notes = makeStep(page, "option-notes");
  await evaluate(cdp, `window.__kgE2E.chooseOption(0, "C")`);
  await evaluate(cdp, `window.__kgE2E.submitQuestion(0)`);
  await sleep(350);
  check(
    notes,
    "4 条选项 note",
    await evaluate<number>(
      cdp,
      `document.querySelectorAll('[data-option-note]').length`,
    ),
    4,
  );
  checkTrue(
    notes,
    "正确项 note",
    await waitForCondition(
      cdp,
      `(() => {
        const nodes = [...document.querySelectorAll('[data-option-note]')];
        return nodes.some((node) => (node.textContent || "").includes("正确"));
      })()`,
    ),
  );
  steps.push(notes);

  const sheet = makeStep(page, "cheatsheet");
  checkTrue(sheet, "打开速查", await clickText(cdp, "速查"));
  checkTrue(
    sheet,
    "速查含 3+3 与易错",
    await waitForCondition(
      cdp,
      `(() => {
        const drawer = document.querySelector('[data-cheatsheet]');
        if (!drawer) return false;
        const text = drawer.textContent || "";
        return text.includes("3+3 判定树") && text.includes("高频易错");
      })()`,
    ),
  );
  steps.push(sheet);

  const tree = makeStep("tuxing-c7-p1", "tree-drill");
  await navigate(cdp, base, PATHS.c7p1);
  checkTrue(
    tree,
    "6 步判定树",
    await waitForCondition(
      cdp,
      `(document.querySelector('[aria-label="跟做：走一遍 3+3 判定树"]')?.textContent || "").includes("6 步")`,
    ),
  );
  steps.push(tree);
}

async function runOverflow(cdp: Cdp, base: string, steps: Step[]): Promise<void> {
  const pages = [
    { id: "tuxing-c1-p3", path: PATHS.c1p3 },
    { id: "tuxing-c3-p2", path: PATHS.c3p2 },
  ];
  for (const page of pages) {
    await navigate(cdp, base, page.path);
    for (const viewport of OVERFLOW_VIEWPORTS) {
      const step = makeStep(page.id, `overflow-${viewport.width}`);
      await setViewport(cdp, viewport.width, viewport.height, viewport.dpr);
      const measurement = await evaluate<PageMeasurement>(
        cdp,
        "window.__kgE2E.overflow()",
      );
      check(step, `${viewport.width} 无横向溢出`, measurement.pass, true);
      check(
        step,
        `${viewport.width} scrollWidth`,
        measurement.documentScrollWidth <= measurement.innerWidth,
        true,
      );
      steps.push(step);
    }
  }
  await setViewport(cdp, VIEWPORT.width, VIEWPORT.height, VIEWPORT.dpr);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-e2e-tuxing-${process.pid}`,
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

  const steps: Step[] = [];
  const badResponses: Array<{ url: string; status: number }> = [];
  const failedRequests: Array<{ url: string; error: string }> = [];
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
    cdp.on("Network.responseReceived", (params) => {
      const event = params as {
        type?: string;
        response?: { url?: string; status?: number };
      };
      const status = event.response?.status ?? 0;
      const type = event.type ?? "";
      if (status >= 400 && (type === "Image" || type === "Document" || type === "Script")) {
        badResponses.push({
          url: event.response?.url ?? "",
          status,
        });
      }
    });
    cdp.on("Network.loadingFailed", (params) => {
      const event = params as { errorText?: string; requestId?: string };
      if (event.errorText === "net::ERR_ABORTED") return;
      failedRequests.push({ url: event.requestId ?? "", error: event.errorText ?? "" });
    });
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.dpr,
      mobile: false,
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: PAGE_HELPERS,
    });

    await runImagePage(cdp, args.base, steps);
    await runAnnotation(cdp, args.base, steps);
    await runTextOptionsPage(cdp, args.base, steps);
    await runLongPage(cdp, args.base, steps);
    await runLastQuestion(cdp, args.base, steps);
    await runNoStemQuestion(cdp, args.base, steps);
    await runDeepening(cdp, args.base, steps);
    await runOverflow(cdp, args.base, steps);

    const network = makeStep("global", "network-4xx-5xx");
    check(network, "4xx/5xx 响应", badResponses, []);
    check(network, "loadingFailed", failedRequests, []);
    steps.push(network);

    const assertions = steps.flatMap((step) => step.assertions);
    const failed = assertions.filter((assertion) => !assertion.pass);
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      tool: "Chrome CDP（Node 24 WebSocket，不引依赖）",
      viewport: VIEWPORT,
      localStorageKey: PROGRESS_KEY,
      summary: {
        steps: steps.length,
        assertions: assertions.length,
        passed: assertions.length - failed.length,
        failed: failed.length,
        ok: failed.length === 0 && steps.every((step) => step.pass),
      },
      steps,
    };

    mkdirSync(path.dirname(args.out), { recursive: true });
    writeFileSync(args.out, `${JSON.stringify(payload, null, 2)}\n`);

    for (const step of steps) {
      const mark = step.pass ? "✓" : "✗";
      console.log(
        `${mark} ${step.page.padEnd(16)} ${step.step.padEnd(42)} ` +
          `${step.assertions.filter((item) => item.pass).length}/${step.assertions.length}`,
      );
    }
    console.log("");
    console.log(
      `e2e: ${payload.summary.passed}/${payload.summary.assertions} assertions, ` +
        `${steps.filter((step) => step.pass).length}/${steps.length} steps`,
    );
    console.log(`json: ${path.relative(PROJECT_ROOT, args.out)}`);
    if (!payload.summary.ok) process.exitCode = 1;

    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(
      () => undefined,
    );
  } finally {
    ws?.close();
    chrome.kill("SIGKILL");
    await sleep(200);
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
