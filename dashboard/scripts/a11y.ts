#!/usr/bin/env node
/**
 * T5.6 无障碍手工审计（CDP，不依赖 axe-core）。
 *
 * 用法：
 *   npm run a11y -- --base=http://127.0.0.1:3108 \
 *     --out=docs/evidence/m5/t56/a11y-before.json
 *
 * 审计 9 页 × 深浅两套主题：
 *  - 正文最小对比度与失败元素（有效背景做 alpha 混合）
 *  - Tab 顺序（body 起 20 次）
 *  - role=img 数量与缺 aria-label 数量
 *  - table 数量、缺 caption / th[scope] 数量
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

const ROUTES = [
  { path: "/overview", slug: "overview" },
  { path: "/trend", slug: "trend" },
  { path: "/modules", slug: "modules" },
  { path: "/sessions", slug: "sessions" },
  { path: "/sessions/3900638915", slug: "session-3900638915" },
  { path: "/speed", slug: "speed" },
  { path: "/errors", slug: "errors" },
  { path: "/plan", slug: "plan" },
  { path: "/settings", slug: "settings" },
  { path: "/tutorials", slug: "tutorials" },
  { path: "/tutorials/review", slug: "tutorials-review" },
  { path: "/tutorials/ziliaofenxi", slug: "tutorials-ziliaofenxi-detail" },
  { path: "/tutorials/yanyu", slug: "tutorials-yanyu-detail" },
  { path: "/tutorials/xingshi", slug: "tutorials-xingshi-detail" },
  { path: "/tutorials/lunzheng", slug: "tutorials-lunzheng-detail" },
  { path: "/tutorials/tuxing", slug: "tutorials-tuxing-detail" },
  { path: "/tutorials/shuliang", slug: "tutorials-shuliang-detail" },
  { path: "/tutorials/shuliang/drills", slug: "tutorials-shuliang-drills" },
  { path: "/tutorials/shenlun", slug: "tutorials-shenlun" },
  { path: "/tutorials/shenlun-hub", slug: "tutorials-shenlun-hub" },
  { path: "/shenlun", slug: "shenlun" },
  { path: "/shenlun/bank", slug: "shenlun-bank" },
  { path: "/shenlun/q/jiangsu-a-2024/q3", slug: "shenlun-q-2024-q3" },
  { path: "/shenlun/q/jiangsu-a-2025/q4", slug: "shenlun-q-2025-q4" },
  { path: "/shenlun/papers", slug: "shenlun-papers" },
  { path: "/shenlun/papers/jiangsu-a-2025", slug: "shenlun-paper-2025" },
  { path: "/shenlun/method", slug: "shenlun-method" },
  { path: "/shenlun/method/slm-01", slug: "shenlun-method-slm-01" },
  { path: "/shenlun/method/slm-06", slug: "shenlun-method-slm-06" },
  { path: "/shenlun/method/slm-13", slug: "shenlun-method-slm-13" },
  { path: "/shenlun/method/slm-14", slug: "shenlun-method-slm-14" },
  { path: "/shenlun/essay", slug: "shenlun-essay" },
  {
    path: "/shenlun/essay/train?question=jiangsu-a-2025/q4",
    slug: "shenlun-essay-train",
  },
  { path: "/shenlun?province=zhejiang-a", slug: "shenlun-zhejiang" },
  {
    path: "/shenlun/essay?province=zhejiang-a",
    slug: "shenlun-essay-zhejiang",
  },
  {
    path: "/shenlun/essay/train?province=zhejiang-a&question=zhejiang-a-2026/q3",
    slug: "shenlun-essay-train-zhejiang",
  },
  {
    path: "/shenlun/template?province=zhejiang-a&question=zhejiang-a-2026/q3",
    slug: "shenlun-template-zhejiang",
  },
  { path: "/shenlun/sentences", slug: "shenlun-sentences" },
  { path: "/shenlun/template", slug: "shenlun-template" },
  { path: "/suansuan", slug: "suansuan" },
  {
    path: "/suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=a11y",
    slug: "suansuan-drill",
  },
  { path: "/tutorials/shenlun/c0-p0", slug: "tutorials-shenlun-c0-p0" },
  { path: "/tutorials/shenlun/c1-p5", slug: "tutorials-shenlun-c1-p5" },
  { path: "/tutorials/shenlun/c2-p4", slug: "tutorials-shenlun-c2-p4" },
  { path: "/tutorials/shenlun/c3-p0", slug: "tutorials-shenlun-c3-p0" },
  { path: "/tutorials/shenlun/m2-p1", slug: "tutorials-shenlun-m2-p1" },
  { path: "/tutorials/shenlun/m2-p2", slug: "tutorials-shenlun-m2-p2" },
  { path: "/tutorials/shenlun/r2-p1", slug: "tutorials-shenlun-r2-p1" },
  { path: "/tutorials/shenlun-fangfa", slug: "tutorials-shenlun-fangfa" },
  {
    path: "/tutorials/shenlun-fangfa/slm-01",
    slug: "tutorials-shenlun-fangfa-slm-01",
  },
  {
    path: "/tutorials/shenlun-fangfa/slm-10",
    slug: "tutorials-shenlun-fangfa-slm-10",
  },
  {
    path: "/tutorials/shenlun-fangfa/slm-16",
    slug: "tutorials-shenlun-fangfa-slm-16",
  },
  {
    path: "/tutorials/shenlun-fangfa/slm-17",
    slug: "tutorials-shenlun-fangfa-slm-17",
  },
  { path: "/tutorials/tuxing/tuxing-c1-p3", slug: "tutorials-tuxing-c1-p3" },
  { path: "/tutorials/tuxing/tuxing-c3-p2", slug: "tutorials-tuxing-c3-p2" },
  { path: "/tutorials/tuxing/tuxing-c6-p7", slug: "tutorials-tuxing-c6-p7" },
  { path: "/tutorials/shuliang/shuliang-c1-p0", slug: "tutorials-shuliang-c1-p0" },
  { path: "/tutorials/shuliang/shuliang-c4-p3", slug: "tutorials-shuliang-c4-p3" },
  { path: "/tutorials/shuliang/shuliang-c5-p3", slug: "tutorials-shuliang-c5-p3" },
  { path: "/tutorials/shuliang/shuliang-c7-p1", slug: "tutorials-shuliang-c7-p1" },
  { path: "/tutorials/shuliang/shuliang-c8-p1", slug: "tutorials-shuliang-c8-p1" },
  { path: "/tutorials/shuliang/shuliang-c8-p3", slug: "tutorials-shuliang-c8-p3" },
  { path: "/tutorials/shuliang/shuliang-c9-p2", slug: "tutorials-shuliang-c9-p2" },
  { path: "/tutorials/shuliang/shuliang-c10-p2", slug: "tutorials-shuliang-c10-p2" },
  { path: "/tutorials/shuliang/shuliang-c11-p1", slug: "tutorials-shuliang-c11-p1" },
  { path: "/tutorials/shuliang/shuliang-c11-p2", slug: "tutorials-shuliang-c11-p2" },
  { path: "/tutorials/shuliang/shuliang-c13-p2", slug: "tutorials-shuliang-c13-p2" },
  { path: "/tutorials/shuliang/shuliang-c13-p3", slug: "tutorials-shuliang-c13-p3" },
  { path: "/tutorials/lunzheng/lunzheng-c0-p1", slug: "tutorials-lunzheng-c0-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c2-p1", slug: "tutorials-lunzheng-c2-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c2-p6", slug: "tutorials-lunzheng-c2-p6" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p1", slug: "tutorials-lunzheng-c3-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p5", slug: "tutorials-lunzheng-c3-p5" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p8", slug: "tutorials-lunzheng-c3-p8" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p9", slug: "tutorials-lunzheng-c3-p9" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p12", slug: "tutorials-lunzheng-c3-p12" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p19", slug: "tutorials-lunzheng-c3-p19" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p21", slug: "tutorials-lunzheng-c3-p21" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p25", slug: "tutorials-lunzheng-c3-p25" },
  { path: "/tutorials/lunzheng/lunzheng-c4-p1", slug: "tutorials-lunzheng-c4-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c4-p5", slug: "tutorials-lunzheng-c4-p5" },
  { path: "/tutorials/lunzheng/lunzheng-c5-p1", slug: "tutorials-lunzheng-c5-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c5-p10", slug: "tutorials-lunzheng-c5-p10" },
  { path: "/tutorials/lunzheng/lunzheng-c6-p1", slug: "tutorials-lunzheng-c6-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c7-p5", slug: "tutorials-lunzheng-c7-p5" },
  { path: "/tutorials/lunzheng/lunzheng-c8-p1", slug: "tutorials-lunzheng-c8-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c0-p1", slug: "tutorials-lunzheng-c0-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c9-p3", slug: "tutorials-lunzheng-c9-p3" },
  { path: "/tutorials/lunzheng/lunzheng-c10-p1", slug: "tutorials-lunzheng-c10-p1" },
  { path: "/tutorials/xingshi/xingshi-c5-p3", slug: "tutorials-xingshi-c5-p3" },
  { path: "/tutorials/xingshi/xingshi-c6-p2", slug: "tutorials-xingshi-c6-p2" },
  { path: "/tutorials/xingshi/xingshi-c8-p3", slug: "tutorials-xingshi-c8-p3" },
  { path: "/tutorials/yanyu/yanyu-c1-p1", slug: "tutorials-yanyu-c1-p1" },
  { path: "/tutorials/yanyu/yanyu-c3-p2", slug: "tutorials-yanyu-c3-p2" },
  { path: "/tutorials/yanyu/yanyu-c4-p2", slug: "tutorials-yanyu-c4-p2" },
  { path: "/tutorials/yanyu/yanyu-c5-p2", slug: "tutorials-yanyu-c5-p2" },
  { path: "/tutorials/yanyu/yanyu-c10-p2", slug: "tutorials-yanyu-c10-p2" },
  { path: "/tutorials/yanyu/yanyu-c12-p2", slug: "tutorials-yanyu-c12-p2" },
  { path: "/tutorials/xingshi/xingshi-c2-p1", slug: "tutorials-xingshi-c2-p1" },
  { path: "/tutorials/xingshi/xingshi-c2-p2", slug: "tutorials-xingshi-c2-p2" },
  { path: "/tutorials/xingshi/xingshi-c2-p6", slug: "tutorials-xingshi-c2-p6" },
  { path: "/tutorials/xingshi/xingshi-c3-p2", slug: "tutorials-xingshi-c3-p2" },
  { path: "/tutorials/xingshi/xingshi-c3-p3", slug: "tutorials-xingshi-c3-p3" },
  { path: "/tutorials/xingshi/xingshi-c3-p4", slug: "tutorials-xingshi-c3-p4" },
  { path: "/tutorials/xingshi/xingshi-c4-p1", slug: "tutorials-xingshi-c4-p1" },
  { path: "/tutorials/xingshi/xingshi-c6-p3", slug: "tutorials-xingshi-c6-p3" },
  { path: "/tutorials/xingshi/xingshi-c7-p1", slug: "tutorials-xingshi-c7-p1" },
  { path: "/tutorials/xingshi/xingshi-c8-p1", slug: "tutorials-xingshi-c8-p1" },
] as const;

const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT_DEFAULT = "docs/evidence/m5/t56/a11y-before.json";
const VIEWPORT = { width: 1440, height: 900, dpr: 1 };
const TAB_COUNT = 20;

interface Args {
  base: string;
  out: string;
  before?: string;
  only?: string;
}

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let out = OUT_DEFAULT;
  let before: string | undefined;
  let only: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    const take = (prefix: string): string | undefined =>
      arg.startsWith(`${prefix}=`) ? arg.slice(prefix.length + 1) : undefined;

    const baseValue = take("--base");
    const outValue = take("--out");
    const beforeValue = take("--before");
    const onlyValue = take("--only");

    if (baseValue) base = baseValue.replace(/\/+$/, "");
    else if (outValue) out = outValue;
    else if (beforeValue) before = beforeValue;
    else if (onlyValue) only = onlyValue;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run a11y -- [--base=<url>] [--out=<json>] [--before=<json>] [--only=<slug>]",
          "",
          `  --base    默认 http://127.0.0.1:3108`,
          `  --out     默认 ${OUT_DEFAULT}`,
          "  --before  可选，给 after JSON 附 before/after 对比",
          "  --only    只跑一条路由（调试用）",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  if (!base.startsWith("http://") && !base.startsWith("https://")) {
    throw new Error(`--base 不是合法 URL：${base}`);
  }

  return { base, out, before, only };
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

  send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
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

interface ContrastFailure {
  tag: string;
  className: string;
  text: string;
  foreground: string;
  background: string;
  ratio: number;
  fontSize: number;
  fontWeight: number;
  large: boolean;
  threshold: number;
  /** 是否位于 role="img" 容器内 */
  roleImg: boolean;
}

interface TableInfo {
  caption: string;
  thCount: number;
  missingScope: number;
}

interface PageAudit {
  route: string;
  slug: string;
  theme: Theme;
  contrast: {
    minNormal: number | null;
    minLarge: number | null;
    failures: ContrastFailure[];
    largeFailures: ContrastFailure[];
    /** role="img" 容器内的可见文本数（图表补盲） */
    roleImgTexts: number;
    /** 上述文本中未达阈值的数量 */
    roleImgFailures: number;
  };
  tabOrder: Array<{
    index: number;
    tag: string;
    text: string;
    ariaLabel: string | null;
    href: string | null;
  }>;
  images: { total: number; missingLabel: number };
  tables: {
    total: number;
    missingCaption: number;
    missingScope: number;
    details: TableInfo[];
  };
  /** 同一文档内重复的 id（M12.4 验收项） */
  duplicateIds: Array<{ id: string; count: number }>;
  /** 可见交互控件中拿不到可访问名称的元素（M12.4 验收项） */
  namelessControls: Array<{
    tag: string;
    className: string;
    text: string;
    ariaLabel: string | null;
  }>;
}

const AUDIT_SCRIPT = `(() => {
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext("2d", { willReadFrequently: true });

  const parseColor = (value) => {
    colorCtx.clearRect(0, 0, 1, 1);
    colorCtx.fillStyle = "rgba(0,0,0,0)";
    colorCtx.fillStyle = value;
    colorCtx.fillRect(0, 0, 1, 1);
    const data = colorCtx.getImageData(0, 0, 1, 1).data;
    return { r: data[0], g: data[1], b: data[2], a: data[3] / 255 };
  };

  const blend = (top, bottom) => {
    const alpha = top.a + bottom.a * (1 - top.a);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / alpha,
      g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / alpha,
      b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / alpha,
      a: alpha,
    };
  };

  const channel = (value) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const luminance = (color) =>
    0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
  const contrast = (a, b) => {
    const la = luminance(a);
    const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const rgb = (color) =>
    "rgb(" + Math.round(color.r) + ", " + Math.round(color.g) + ", " + Math.round(color.b) + ")";

  const backgroundOf = (el) => {
    const layers = [];
    let node = el;
    while (node) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg.a > 0) layers.push(bg);
      node = node.parentElement;
    }
    let out = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i -= 1) out = blend(layers[i], out);
    return out;
  };

  const isVisible = (el) => {
    if (el.closest('[aria-hidden="true"]')) return false;
    if (el.closest("[inert]")) return false;
    if (el.closest(".sr-only")) return false;
    if (el.closest("svg")) return false;
    if (el.closest(":disabled")) return false;
    if (el.closest('[aria-disabled="true"]')) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return true;
  };

  const textOf = (el) => (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 80);
  const classOf = (el) => {
    if (typeof el.className === "string") return el.className.slice(0, 180);
    if (el.className && typeof el.className.baseVal === "string") {
      return el.className.baseVal.slice(0, 180);
    }
    return "";
  };

  const measured = new Map();
  const add = (el, text) => {
    if (!isVisible(el)) return;
    const style = getComputedStyle(el);
    const rawFg = parseColor(style.color);
    const bg = backgroundOf(el);
    const fg = blend(rawFg, bg);
    const ratio = contrast(fg, bg);
    const fontSize = Number.parseFloat(style.fontSize) || 16;
    const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
    const large = fontSize >= 18 || (fontSize >= 14 && fontWeight >= 700);
    const previous = measured.get(el);
    if (previous && previous.ratio <= ratio) return;
    measured.set(el, {
      tag: el.tagName.toLowerCase(),
      className: classOf(el),
      text,
      foreground: rgb(fg),
      background: rgb(bg),
      ratio: Math.round(ratio * 100) / 100,
      fontSize: Math.round(fontSize * 10) / 10,
      fontWeight,
      large,
      threshold: large ? 3 : 4.5,
      roleImg: Boolean(el.closest('[role="img"]')),
    });
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(parent.tagName)) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const el = node.parentElement;
    if (!el) continue;
    add(el, node.nodeValue.trim().replace(/\\s+/g, " ").slice(0, 80));
  }

  for (const el of document.querySelectorAll('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="file"]), textarea, select')) {
    const value = el.value || el.getAttribute("placeholder") || "";
    if (value.trim()) add(el, value.trim().slice(0, 80));
  }

  const entries = [...measured.values()];
  const failures = entries
    .filter((entry) => !entry.large && entry.ratio < 4.5)
    .sort((a, b) => a.ratio - b.ratio);
  const largeFailures = entries
    .filter((entry) => entry.large && entry.ratio < 3)
    .sort((a, b) => a.ratio - b.ratio);
  const normalEntries = entries.filter((entry) => !entry.large);
  const largeEntries = entries.filter((entry) => entry.large);
  const roleImgEntries = entries.filter((entry) => entry.roleImg);

  const images = [...document.querySelectorAll('[role="img"]')];
  const imagesMissing = images.filter(
    (el) =>
      !(el.getAttribute("aria-label") || "").trim() &&
      !(el.getAttribute("aria-labelledby") || "").trim(),
  );

  const tables = [...document.querySelectorAll("table")].filter(
    (table) =>
      table.getClientRects().length > 0 && !table.closest("[hidden]"),
  );
  const tableDetails = tables.map((table) => ({
    caption: (table.querySelector(":scope > caption")?.textContent || "").trim().slice(0, 100),
    thCount: table.querySelectorAll("th").length,
    missingScope: [...table.querySelectorAll("th")].filter(
      (th) => !(th.getAttribute("scope") || "").trim(),
    ).length,
  }));

  const idCounts = new Map();
  for (const el of document.querySelectorAll("[id]")) {
    if (!el.id) continue;
    idCounts.set(el.id, (idCounts.get(el.id) || 0) + 1);
  }
  const duplicateIds = [...idCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([id, count]) => ({ id, count }));

  const accessibleName = (el) => {
    const ariaLabel = (el.getAttribute("aria-label") || "").trim();
    if (ariaLabel) return ariaLabel;
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy
        .split(/\\s+/)
        .map((id) => document.getElementById(id)?.textContent || "")
        .join(" ")
        .trim();
      if (text) return text;
    }
    const text = (el.innerText || el.textContent || "").trim();
    if (text) return text;
    if (el.labels && el.labels.length > 0) {
      const labelText = [...el.labels]
        .map((label) => label.innerText || label.textContent || "")
        .join(" ")
        .trim();
      if (labelText) return labelText;
    }
    const title = (el.getAttribute("title") || "").trim();
    if (title) return title;
    if (el.tagName === "INPUT") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (type === "submit" || type === "button" || type === "reset") {
        const value = (el.getAttribute("value") || "").trim();
        if (value) return value;
      }
      const placeholder = (el.getAttribute("placeholder") || "").trim();
      if (placeholder) return placeholder;
    }
    if (el.tagName === "IMG") return (el.getAttribute("alt") || "").trim();
    return "";
  };
  const controls = [
    ...document.querySelectorAll(
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]',
    ),
  ];
  const namelessControls = controls
    .filter((el) => isVisible(el) && accessibleName(el) === "")
    .slice(0, 50)
    .map((el) => ({
      tag: el.tagName.toLowerCase(),
      className: classOf(el),
      text: (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 60),
      ariaLabel: el.getAttribute("aria-label"),
    }));

  return {
    contrast: {
      minNormal: normalEntries.length
        ? Math.min(...normalEntries.map((entry) => entry.ratio))
        : null,
      minLarge: largeEntries.length
        ? Math.min(...largeEntries.map((entry) => entry.ratio))
        : null,
      failures: failures.slice(0, 60),
      largeFailures: largeFailures.slice(0, 60),
      roleImgTexts: roleImgEntries.length,
      roleImgFailures: roleImgEntries.filter(
        (entry) => entry.ratio < entry.threshold,
      ).length,
    },
    images: { total: images.length, missingLabel: imagesMissing.length },
    tables: {
      total: tables.length,
      missingCaption: tableDetails.filter((row) => !row.caption).length,
      missingScope: tableDetails.reduce((sum, row) => sum + row.missingScope, 0),
      details: tableDetails,
    },
    duplicateIds,
    namelessControls,
  };
})()`;

const ACTIVE_SCRIPT = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) {
    return { tag: "body", text: "", ariaLabel: null, href: null };
  }
  const text = (el.innerText || el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 80);
  return {
    tag: el.tagName.toLowerCase(),
    text,
    ariaLabel: el.getAttribute("aria-label"),
    href: el.getAttribute("href"),
  };
})()`;

async function pressTab(cdp: Cdp): Promise<void> {
  for (const type of ["rawKeyDown", "keyUp"]) {
    await cdp.send("Input.dispatchKeyEvent", {
      type,
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9,
    });
  }
  await sleep(30);
}

async function auditPage(cdp: Cdp, theme: Theme): Promise<Omit<PageAudit, "route" | "slug" | "theme">> {
  await evaluate(
    cdp,
    `(() => {
      const html = document.documentElement;
      html.classList.toggle("dark", ${theme === "dark"});
      try { localStorage.setItem("kg-theme", ${JSON.stringify(theme)}); } catch {}
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
      return true;
    })()`,
  );
  await sleep(300);

  const base = await evaluate<Omit<PageAudit, "route" | "slug" | "theme">>(
    cdp,
    AUDIT_SCRIPT,
  );

  const tabOrder: PageAudit["tabOrder"] = [];
  for (let index = 1; index <= TAB_COUNT; index += 1) {
    await pressTab(cdp);
    const active = await evaluate<{
      tag: string;
      text: string;
      ariaLabel: string | null;
      href: string | null;
    }>(cdp, ACTIVE_SCRIPT);
    tabOrder.push({ index, ...active });
  }

  return { ...base, tabOrder };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const routes = args.only
    ? ROUTES.filter((route) => route.slug === args.only)
    : ROUTES;
  if (routes.length === 0) throw new Error(`--only=${args.only} 没有匹配到路由`);
  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const outFile = path.isAbsolute(args.out)
    ? args.out
    : path.join(PROJECT_ROOT, args.out);
  mkdirSync(path.dirname(outFile), { recursive: true });

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-t56-chrome-${process.pid}`,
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

  const pages: PageAudit[] = [];
  let ws: WebSocket | null = null;

  try {
    const port = await waitForChrome(userDataDir);
    const target = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then((response) => response.json() as Promise<{ webSocketDebuggerUrl: string; id: string }>);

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
    await cdp.send("Page.bringToFront");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.dpr,
      mobile: false,
    });

    for (const theme of THEMES) {
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [
          {
            name: "prefers-color-scheme",
            value: theme === "dark" ? "dark" : "light",
          },
        ],
      });

      for (const route of routes) {
        const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
        const querySeparator = route.path.includes("?") ? "&" : "?";
        await cdp.send("Page.navigate", {
          url: `${args.base}${route.path}${querySeparator}t56=${theme}`,
        });
        await loaded;
        await evaluate(cdp, "document.fonts.ready.then(() => true)");
        await sleep(900);

        const audit = await auditPage(cdp, theme);
        const page: PageAudit = {
          route: route.path,
          slug: route.slug,
          theme,
          ...audit,
        };
        pages.push(page);

        console.log(
          `${theme.padEnd(5)} ${route.path.padEnd(24)} ` +
            `min=${audit.contrast.minNormal ?? "—"} ` +
            `fail=${audit.contrast.failures.length} ` +
            `img=${audit.images.total}/${audit.images.missingLabel} ` +
            `imgText=${audit.contrast.roleImgTexts}/${audit.contrast.roleImgFailures} ` +
            `table=${audit.tables.total}/${audit.tables.missingCaption}/${audit.tables.missingScope} ` +
            `dupId=${audit.duplicateIds.length} ` +
            `nameless=${audit.namelessControls.length}`,
        );
      }
    }

    const failures = pages.flatMap((page) =>
      page.contrast.failures.map((failure) => ({
        route: page.route,
        theme: page.theme,
        ...failure,
      })),
    );
    const summary = {
      pages: pages.length,
      contrastFailures: failures.length,
      largeContrastFailures: pages.reduce(
        (sum, page) => sum + page.contrast.largeFailures.length,
        0,
      ),
      minNormal:
        pages.length === 0
          ? null
          : Math.min(
              ...pages
                .map((page) => page.contrast.minNormal)
                .filter((value): value is number => value !== null),
            ),
      minLarge:
        pages.length === 0
          ? null
          : Math.min(
              ...pages
                .map((page) => page.contrast.minLarge)
                .filter((value): value is number => value !== null),
            ),
      images: pages.reduce((sum, page) => sum + page.images.total, 0),
      imagesMissingLabel: pages.reduce(
        (sum, page) => sum + page.images.missingLabel,
        0,
      ),
      roleImgTexts: pages.reduce(
        (sum, page) => sum + page.contrast.roleImgTexts,
        0,
      ),
      roleImgContrastFailures: pages.reduce(
        (sum, page) => sum + page.contrast.roleImgFailures,
        0,
      ),
      tables: pages.reduce((sum, page) => sum + page.tables.total, 0),
      tablesMissingCaption: pages.reduce(
        (sum, page) => sum + page.tables.missingCaption,
        0,
      ),
      tablesMissingScope: pages.reduce(
        (sum, page) => sum + page.tables.missingScope,
        0,
      ),
      duplicateIds: pages.reduce(
        (sum, page) => sum + page.duplicateIds.length,
        0,
      ),
      namelessControls: pages.reduce(
        (sum, page) => sum + page.namelessControls.length,
        0,
      ),
    };

    let comparison: unknown = undefined;
    if (args.before) {
      const beforeFile = path.isAbsolute(args.before)
        ? args.before
        : path.join(PROJECT_ROOT, args.before);
      if (existsSync(beforeFile)) {
        const before = JSON.parse(readFileSync(beforeFile, "utf8")) as {
          summary?: unknown;
        };
        comparison = { before: before.summary ?? null, after: summary };
      }
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      viewport: VIEWPORT,
      routes: routes.map((route) => route.path),
      themes: THEMES,
      summary,
      ...(comparison ? { comparison } : {}),
      pages,
    };
    writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`);

    console.log("");
    console.log(`summary: ${JSON.stringify(summary)}`);
    console.log(`json: ${path.relative(PROJECT_ROOT, outFile)}`);
    // M39.3：退出条件覆盖所有真实失败项，不只普通字号对比度。
    // roleImgTexts / roleImgContrastFailures 仍只作信息，不单独 gate。
    const gate = {
      contrastFailures: summary.contrastFailures,
      largeContrastFailures: summary.largeContrastFailures,
      imagesMissingLabel: summary.imagesMissingLabel,
      tablesMissingCaption: summary.tablesMissingCaption,
      tablesMissingScope: summary.tablesMissingScope,
      duplicateIds: summary.duplicateIds,
      namelessControls: summary.namelessControls,
    };
    const gateTotal = Object.values(gate).reduce((sum, n) => sum + n, 0);
    console.log(
      `gate: ${Object.entries(gate)
        .map(([name, n]) => `${name}=${n}`)
        .join(" ")}`,
    );
    if (gateTotal > 0) process.exitCode = 1;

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
  console.error(`✗ a11y failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
