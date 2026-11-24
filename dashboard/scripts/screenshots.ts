#!/usr/bin/env node
/**
 * T5.3 三档响应式截图。
 *
 * 用法：
 *   npm run screenshots -- --base=http://127.0.0.1:3108
 *
 * 不引依赖：Node 24 全局 WebSocket + Chrome CDP。
 * 输出：
 *   docs/evidence/m5/t53/{390,768,1440}/{slug}.webp
 *   docs/evidence/m5/t53/responsive.json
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
import { buildShenlunPages, isBlockOfType, parseShenlunPaper } from "@kg/tutorial";
import { createDefaultProfile, layoutBlock } from "@kg/tutorial/shenlun-layout";

interface ShenlunPointReview {
  status: "covered" | "partial" | "missed";
  cause: string | null;
  note: string;
  updatedAt: number;
}

interface ShenlunAttempt {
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
  reviews: Record<string, ShenlunPointReview>;
  reviewCompletedAt: number | null;
}

interface ShenlunProgressV1 {
  schemaVersion: 1;
  drafts: Record<string, unknown>;
  attempts: Record<string, ShenlunAttempt[]>;
}

function shenlunQuestionKey(paperId: string, questionId: string): string {
  return `${paperId}/${questionId}`;
}

interface Args {
  base: string;
  only?: string;
  out?: string;
  viewports?: number[];
  collapse?: string;
}

interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

interface RouteDef {
  path: string;
  slug: string;
  /** 截图证据用：仅对临时 profile 注入申论作答种子（结束随 profile 删除） */
  seed?: "shenlun";
}

interface Offender {
  tag: string;
  id: string;
  className: string;
  text: string;
  left: number;
  right: number;
  width: number;
}

interface ScrollContainer {
  tag: string;
  id: string;
  className: string;
  text: string;
  scrollWidth: number;
  clientWidth: number;
  overflowX: string;
}

interface TableMetric {
  text: string;
  scrollWidth: number;
  clientWidth: number;
  width: number;
}

interface Measurement {
  scrollWidth: number;
  bodyScrollWidth: number;
  innerWidth: number;
  pass: boolean;
  offenders: Offender[];
  scrollContainers: ScrollContainer[];
  tables: TableMetric[];
  sidebar: { count: number; visible: number; width: number } | null;
  menuButton: { visible: boolean; width: number } | null;
  heatmap: { width: number; scrollWidth: number; clientWidth: number } | null;
  breakpoints: { md: boolean; lg: boolean; xl: boolean };
  bodyErrorText: string | null;
  badTokens: string[];
  /** 阅读器路由必须同时满足：有 .reader-grid 且有 <article> */
  readerGrid: boolean;
  articlePresent: boolean;
  reader: {
    columns: string;
    articleWidth: number;
    outline: {
      clientHeight: number;
      scrollHeight: number;
      scrollTop: number;
      overflowY: string;
      activeVisible: boolean;
    } | null;
    railVisible: boolean;
  } | null;
}

interface ResultRow extends Measurement {
  route: string;
  slug: string;
  width: number;
  dpr: number;
  screenshot: string;
  fullHeight: number;
  drawer?: Measurement | null;
}

const VIEWPORTS: Viewport[] = [
  { width: 390, height: 844, dpr: 2 },
  { width: 768, height: 1024, dpr: 1 },
  { width: 1440, height: 900, dpr: 1 },
];

/** 断点回归用的可选宽度；默认仍然只跑 390/768/1440。 */
const OPTIONAL_VIEWPORTS: Viewport[] = [
  { width: 1024, height: 900, dpr: 1 },
  { width: 1280, height: 900, dpr: 1 },
  { width: 1536, height: 900, dpr: 1 },
];

const ALL_VIEWPORTS = [...VIEWPORTS, ...OPTIONAL_VIEWPORTS];

/**
 * 教程/方法论阅读页：必须有 .reader-grid 与 <article>。
 * 用路径判断，不依赖页面是否恰好渲染出 reader 对象（那会把「缺 article」
 * 和「不是阅读页」混为一谈）。
 */
function isReaderRoute(routePath: string): boolean {
  const clean = routePath.split("?")[0] ?? routePath;
  const parts = clean.split("/").filter(Boolean);
  if (parts[0] === "tutorials" && parts.length >= 3 && parts[1] !== "review") {
    return true;
  }
  if (parts[0] === "shenlun" && parts[1] === "method" && parts.length >= 3) {
    return true;
  }
  return false;
}

const ROUTES: RouteDef[] = [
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
  {
    path: "/tutorials",
    slug: "tutorials-shenlun-home",
    seed: "shenlun",
  },
  { path: "/tutorials/review", slug: "tutorials-review" },
  { path: "/tutorials/ziliaofenxi", slug: "tutorials-ziliaofenxi-detail" },
  { path: "/tutorials/yanyu", slug: "tutorials-yanyu-detail" },
  { path: "/tutorials/xingshi", slug: "tutorials-xingshi-detail" },
  { path: "/tutorials/lunzheng", slug: "tutorials-lunzheng-detail" },
  { path: "/tutorials/tuxing", slug: "tutorials-tuxing-detail" },
  { path: "/tutorials/shuliang", slug: "tutorials-shuliang-detail" },
  { path: "/tutorials/shenlun", slug: "tutorials-shenlun" },
  { path: "/shenlun", slug: "shenlun" },
  { path: "/shenlun/review", slug: "shenlun-review" },
  { path: "/shenlun?province=zhejiang-a", slug: "shenlun-zhejiang" },
  { path: "/shenlun/bank", slug: "shenlun-bank" },
  { path: "/shenlun/q/jiangsu-a-2024/q3", slug: "shenlun-q-2024-q3" },
  { path: "/shenlun/q/jiangsu-a-2025/q4", slug: "shenlun-q-2025-q4" },
  { path: "/shenlun/papers", slug: "shenlun-papers" },
  { path: "/shenlun/papers/jiangsu-a-2025", slug: "shenlun-paper-2025" },
  { path: "/shenlun/method", slug: "shenlun-method" },
  { path: "/shenlun/method/slm-01", slug: "shenlun-method-slm-01" },
  { path: "/shenlun/essay", slug: "shenlun-essay" },
  {
    path: "/shenlun/essay/train?question=jiangsu-a-2025/q4",
    slug: "shenlun-essay-train",
  },
  { path: "/shenlun/sentences", slug: "shenlun-sentences" },
  { path: "/shenlun/template", slug: "shenlun-template" },
  { path: "/suansuan", slug: "suansuan" },
  {
    path: "/suansuan/drill?mode=type&type=sum&count=3&practice=practice&seed=screenshot",
    slug: "suansuan-drill",
  },
  { path: "/tutorials/shenlun/c0-p0", slug: "tutorials-shenlun-c0-p0" },
  { path: "/tutorials/shenlun/c1-p5", slug: "tutorials-shenlun-c1-p5" },
  { path: "/tutorials/shenlun/m2-p1", slug: "tutorials-shenlun-m2-p1" },
  { path: "/tutorials/shenlun/r2-p1", slug: "tutorials-shenlun-r2-p1" },
  {
    path: "/tutorials/shenlun/c2-p4",
    slug: "tutorials-shenlun-c2-p4",
    seed: "shenlun",
  },
  {
    path: "/tutorials/shenlun/c3-p0",
    slug: "tutorials-shenlun-c3-p0",
    seed: "shenlun",
  },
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
  { path: "/tutorials/shuliang/shuliang-c8-p1", slug: "tutorials-shuliang-c8-p1" },
  { path: "/tutorials/shuliang/shuliang-c11-p2", slug: "tutorials-shuliang-c11-p2" },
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
  { path: "/tutorials/lunzheng/lunzheng-c3-p22", slug: "tutorials-lunzheng-c3-p22" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p25", slug: "tutorials-lunzheng-c3-p25" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p29", slug: "tutorials-lunzheng-c3-p29" },
  { path: "/tutorials/lunzheng/lunzheng-c3-p34", slug: "tutorials-lunzheng-c3-p34" },
  { path: "/tutorials/lunzheng/lunzheng-c4-p1", slug: "tutorials-lunzheng-c4-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c4-p3", slug: "tutorials-lunzheng-c4-p3" },
  { path: "/tutorials/lunzheng/lunzheng-c4-p5", slug: "tutorials-lunzheng-c4-p5" },
  { path: "/tutorials/lunzheng/lunzheng-c5-p1", slug: "tutorials-lunzheng-c5-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c5-p4", slug: "tutorials-lunzheng-c5-p4" },
  { path: "/tutorials/lunzheng/lunzheng-c5-p7", slug: "tutorials-lunzheng-c5-p7" },
  { path: "/tutorials/lunzheng/lunzheng-c5-p10", slug: "tutorials-lunzheng-c5-p10" },
  { path: "/tutorials/lunzheng/lunzheng-c6-p1", slug: "tutorials-lunzheng-c6-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c6-p3", slug: "tutorials-lunzheng-c6-p3" },
  { path: "/tutorials/lunzheng/lunzheng-c7-p1", slug: "tutorials-lunzheng-c7-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c7-p5", slug: "tutorials-lunzheng-c7-p5" },
  { path: "/tutorials/lunzheng/lunzheng-c8-p1", slug: "tutorials-lunzheng-c8-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c8-p3", slug: "tutorials-lunzheng-c8-p3" },
  { path: "/tutorials/lunzheng/lunzheng-c9-p1", slug: "tutorials-lunzheng-c9-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c9-p3", slug: "tutorials-lunzheng-c9-p3" },
  { path: "/tutorials/lunzheng/lunzheng-c0-p1", slug: "tutorials-lunzheng-c0-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c1-p2", slug: "tutorials-lunzheng-c1-p2" },
  { path: "/tutorials/lunzheng/lunzheng-c10-p1", slug: "tutorials-lunzheng-c10-p1" },
  { path: "/tutorials/lunzheng/lunzheng-c10-p4", slug: "tutorials-lunzheng-c10-p4" },
  { path: "/tutorials/xingshi/xingshi-c5-p1", slug: "tutorials-xingshi-c5-p1" },
  { path: "/tutorials/xingshi/xingshi-c5-p3", slug: "tutorials-xingshi-c5-p3" },
  { path: "/tutorials/xingshi/xingshi-c6-p1", slug: "tutorials-xingshi-c6-p1" },
  { path: "/tutorials/xingshi/xingshi-c6-p6", slug: "tutorials-xingshi-c6-p6" },
  { path: "/tutorials/xingshi/xingshi-c7-p3", slug: "tutorials-xingshi-c7-p3" },
  { path: "/tutorials/xingshi/xingshi-c8-p3", slug: "tutorials-xingshi-c8-p3" },
  { path: "/tutorials/xingshi/xingshi-c2-p1", slug: "tutorials-xingshi-c2-p1" },
  { path: "/tutorials/xingshi/xingshi-c2-p2", slug: "tutorials-xingshi-c2-p2" },
  { path: "/tutorials/xingshi/xingshi-c2-p3", slug: "tutorials-xingshi-c2-p3" },
  { path: "/tutorials/xingshi/xingshi-c2-p6", slug: "tutorials-xingshi-c2-p6" },
  { path: "/tutorials/xingshi/xingshi-c3-p2", slug: "tutorials-xingshi-c3-p2" },
  { path: "/tutorials/xingshi/xingshi-c3-p3", slug: "tutorials-xingshi-c3-p3" },
  { path: "/tutorials/xingshi/xingshi-c3-p4", slug: "tutorials-xingshi-c3-p4" },
  { path: "/tutorials/xingshi/xingshi-c4-p1", slug: "tutorials-xingshi-c4-p1" },
  { path: "/tutorials/xingshi/xingshi-c6-p3", slug: "tutorials-xingshi-c6-p3" },
  { path: "/tutorials/xingshi/xingshi-c7-p1", slug: "tutorials-xingshi-c7-p1" },
  { path: "/tutorials/xingshi/xingshi-c8-p1", slug: "tutorials-xingshi-c8-p1" },
  { path: "/tutorials/ziliaofenxi/ziliaofenxi-c1-p1", slug: "tutorials-c1-p1" },
  { path: "/tutorials/ziliaofenxi/ziliaofenxi-c1-p3", slug: "tutorials-c1-p3" },
  { path: "/tutorials/ziliaofenxi/ziliaofenxi-c17", slug: "tutorials-c17" },
  { path: "/tutorials/ziliaofenxi/ziliaofenxi-c9", slug: "tutorials-c9" },
  { path: "/tutorials/yanyu/yanyu-c1-p1", slug: "tutorials-yanyu-c1-p1" },
  { path: "/tutorials/yanyu/yanyu-c1-p2", slug: "tutorials-yanyu-c1-p2" },
  { path: "/tutorials/yanyu/yanyu-c1-p3", slug: "tutorials-yanyu-c1-p3" },
  { path: "/tutorials/yanyu/yanyu-c2-p1", slug: "tutorials-yanyu-c2-p1" },
  { path: "/tutorials/yanyu/yanyu-c2-p2", slug: "tutorials-yanyu-c2-p2" },
  { path: "/tutorials/yanyu/yanyu-c2-p3", slug: "tutorials-yanyu-c2-p3" },
  { path: "/tutorials/yanyu/yanyu-c3-p1", slug: "tutorials-yanyu-c3-p1" },
  { path: "/tutorials/yanyu/yanyu-c3-p2", slug: "tutorials-yanyu-c3-p2" },
  { path: "/tutorials/yanyu/yanyu-c4-p1", slug: "tutorials-yanyu-c4-p1" },
  { path: "/tutorials/yanyu/yanyu-c4-p2", slug: "tutorials-yanyu-c4-p2" },
  { path: "/tutorials/yanyu/yanyu-c5-p1", slug: "tutorials-yanyu-c5-p1" },
  { path: "/tutorials/yanyu/yanyu-c5-p2", slug: "tutorials-yanyu-c5-p2" },
  { path: "/tutorials/yanyu/yanyu-c5-p3", slug: "tutorials-yanyu-c5-p3" },
  { path: "/tutorials/yanyu/yanyu-c6-p1", slug: "tutorials-yanyu-c6-p1" },
  { path: "/tutorials/yanyu/yanyu-c6-p2", slug: "tutorials-yanyu-c6-p2" },
  { path: "/tutorials/yanyu/yanyu-c6-p3", slug: "tutorials-yanyu-c6-p3" },
  { path: "/tutorials/yanyu/yanyu-c7-p1", slug: "tutorials-yanyu-c7-p1" },
  { path: "/tutorials/yanyu/yanyu-c7-p2", slug: "tutorials-yanyu-c7-p2" },
  { path: "/tutorials/yanyu/yanyu-c7-p3", slug: "tutorials-yanyu-c7-p3" },
  { path: "/tutorials/yanyu/yanyu-c8-p1", slug: "tutorials-yanyu-c8-p1" },
  { path: "/tutorials/yanyu/yanyu-c8-p2", slug: "tutorials-yanyu-c8-p2" },
  { path: "/tutorials/yanyu/yanyu-c9-p1", slug: "tutorials-yanyu-c9-p1" },
  { path: "/tutorials/yanyu/yanyu-c9-p2", slug: "tutorials-yanyu-c9-p2" },
  { path: "/tutorials/yanyu/yanyu-c10-p1", slug: "tutorials-yanyu-c10-p1" },
  { path: "/tutorials/yanyu/yanyu-c10-p2", slug: "tutorials-yanyu-c10-p2" },
  { path: "/tutorials/yanyu/yanyu-c11-p1", slug: "tutorials-yanyu-c11-p1" },
  { path: "/tutorials/yanyu/yanyu-c11-p2", slug: "tutorials-yanyu-c11-p2" },
  { path: "/tutorials/yanyu/yanyu-c12-p1", slug: "tutorials-yanyu-c12-p1" },
  { path: "/tutorials/yanyu/yanyu-c12-p2", slug: "tutorials-yanyu-c12-p2" },
];

const OUT_DIR = path.join(PROJECT_ROOT, "docs/evidence/m19/screenshots");
const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3108";
  let only: string | undefined;
  let out: string | undefined;
  let viewports: number[] | undefined;
  let collapse: string | undefined;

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
    } else if (arg.startsWith("--only=")) {
      only = arg.slice("--only=".length);
    } else if (arg === "--only") {
      const value = argv[i + 1];
      if (!value) throw new Error("--only 需要一个或多个 slug");
      only = value;
      i += 1;
    } else if (arg.startsWith("--out=")) {
      out = arg.slice("--out=".length);
    } else if (arg === "--out") {
      const value = argv[i + 1];
      if (!value) throw new Error("--out 需要一个目录");
      out = value;
      i += 1;
    } else if (arg.startsWith("--viewports=")) {
      viewports = arg
        .slice("--viewports=".length)
        .split(",")
        .map((value) => Number(value.trim()));
    } else if (arg.startsWith("--collapse=")) {
      collapse = arg.slice("--collapse=".length);
    } else if (arg === "--collapse") {
      const value = argv[i + 1];
      if (!value) throw new Error("--collapse 需要 sidebar,outline 之一或两者");
      collapse = value;
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run screenshots -- --base=http://127.0.0.1:3108",
          "",
          "  --base=<url>        目标站点，默认 http://127.0.0.1:3108",
          "  --only=<slug,...>   只跑指定路由（逗号分隔，调试/回归用）",
          "  --out=<dir>         输出目录（相对 dashboard/ 或绝对路径）",
          "  --viewports=390,1440  只跑指定宽度（默认 390,768,1440）",
          "  --collapse=sidebar,outline  预置折叠状态（验证用）",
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

  if (viewports?.some((width) => !ALL_VIEWPORTS.some((v) => v.width === width))) {
    throw new Error(
      `--viewports 只支持 ${ALL_VIEWPORTS.map((v) => v.width).join(",")}`,
    );
  }

  return { base, only, out, viewports, collapse };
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
        if (handlers) {
          for (const handler of handlers) handler(message.params);
        }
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

async function setViewport(
  cdp: Cdp,
  viewport: Viewport,
  height = viewport.height,
): Promise<void> {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height,
    deviceScaleFactor: viewport.dpr,
    mobile: viewport.width < 600,
  });
}

const MEASURE_SCRIPT = `(() => {
  const doc = document.documentElement;
  const body = document.body;
  const innerWidth = window.innerWidth;
  const scrollSelector = ".overflow-x-auto, [data-scroll-container]";
  const inScrollContainer = (el) => {
    const container = el.closest(scrollSelector);
    return container !== null && container !== el ? container : null;
  };

  const textOf = (el) => (el.textContent ?? "").trim().replace(/\\s+/g, " ").slice(0, 40);
  const classOf = (el) => {
    if (typeof el.className === "string") return el.className.slice(0, 200);
    if (el.className && typeof el.className.baseVal === "string") return el.className.baseVal.slice(0, 200);
    return "";
  };

  const offenders = [];
  for (const el of document.querySelectorAll("body *")) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    // 关闭状态的抽屉 / 装饰图标会带 aria-hidden；它们不在可访问树里，
    // 也不参与页面滚动，不能算布局溢出。
    if (el.closest('[aria-hidden="true"]') !== null) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if (rect.right <= innerWidth + 1 && rect.left >= -1) continue;
    if (inScrollContainer(el) !== null) continue;
    offenders.push({
      tag: el.tagName.toLowerCase(),
      id: el.id ?? "",
      className: classOf(el),
      text: textOf(el),
      left: Math.round(rect.left * 10) / 10,
      right: Math.round(rect.right * 10) / 10,
      width: Math.round(rect.width * 10) / 10,
    });
  }

  const scrollContainers = [...document.querySelectorAll(scrollSelector)].map((el) => ({
    tag: el.tagName.toLowerCase(),
    id: el.id ?? "",
    className: classOf(el),
    text: textOf(el),
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
    overflowX: getComputedStyle(el).overflowX,
  }));

  const tables = [...document.querySelectorAll("table")].map((el) => {
    const rect = el.getBoundingClientRect();
    return {
      text: textOf(el),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      width: Math.round(rect.width * 10) / 10,
    };
  });

  const aside = [...document.querySelectorAll("aside")]
    .filter((el) => el.getAttribute("aria-hidden") !== "true" && el.id !== "keypoint-drawer")
    .map((el) => {
      const rect = el.getBoundingClientRect();
      return { display: getComputedStyle(el).display, width: Math.round(rect.width * 10) / 10 };
    });
  const visibleAside = aside.filter((row) => row.display !== "none" && row.width > 0);

  const menu = document.querySelector('[aria-label="打开导航"]');
  const menuRect = menu?.getBoundingClientRect();
  const heatmap = document.querySelector('[role="img"][aria-label^="学习热力图"]');
  const heatmapRect = heatmap?.getBoundingClientRect();
  const bodyText = body?.innerText ?? "";
  const errorText = /Application error|Internal Server Error/.test(bodyText)
    ? bodyText.slice(0, 200)
    : null;
  const badTokens = ["NaN", "Infinity", "undefined"].filter((token) =>
    bodyText.includes(token),
  );

  const readerGrid = document.querySelector(".reader-grid");
  const readerArticle = readerGrid?.querySelector("article");
  const readerAsides = readerGrid
    ? [...readerGrid.querySelectorAll(":scope > aside")]
    : [];
  const outlineCard = readerAsides[0]?.querySelector(":scope > div") ?? null;
  const railAside = readerAsides.at(-1) ?? null;

  return {
    scrollWidth: doc.scrollWidth,
    bodyScrollWidth: body?.scrollWidth ?? 0,
    innerWidth,
    pass: doc.scrollWidth === innerWidth,
    offenders: offenders.slice(0, 50),
    scrollContainers,
    tables,
    sidebar: aside.length === 0 ? null : {
      count: aside.length,
      visible: visibleAside.length,
      width: visibleAside[0]?.width ?? 0,
    },
    menuButton: menu ? {
      visible: menuRect ? menuRect.width > 0 && menuRect.height > 0 : false,
      width: menuRect ? Math.round(menuRect.width * 10) / 10 : 0,
    } : null,
    heatmap: heatmapRect ? {
      width: Math.round(heatmapRect.width * 10) / 10,
      scrollWidth: heatmap?.scrollWidth ?? 0,
      clientWidth: heatmap?.clientWidth ?? 0,
    } : null,
    breakpoints: {
      md: matchMedia("(min-width: 768px)").matches,
      lg: matchMedia("(min-width: 1024px)").matches,
      xl: matchMedia("(min-width: 1280px)").matches,
    },
    bodyErrorText: errorText,
    badTokens,
    readerGrid: Boolean(readerGrid),
    articlePresent: Boolean(readerArticle),
    reader: readerGrid && readerArticle ? {
      columns: getComputedStyle(readerGrid).gridTemplateColumns,
      articleWidth: Math.round(readerArticle.getBoundingClientRect().width * 10) / 10,
      outline: outlineCard ? (() => {
        const cardRect = outlineCard.getBoundingClientRect();
        const activeLink = outlineCard.querySelector('[aria-current="page"]');
        const activeRect = activeLink?.getBoundingClientRect();
        return {
          clientHeight: outlineCard.clientHeight,
          scrollHeight: outlineCard.scrollHeight,
          scrollTop: Math.round(outlineCard.scrollTop),
          overflowY: getComputedStyle(outlineCard).overflowY,
          activeVisible: Boolean(
            activeRect &&
              activeRect.top >= cardRect.top &&
              activeRect.bottom <= cardRect.bottom,
          ),
        };
      })() : null,
      railVisible: railAside
        ? getComputedStyle(railAside).display !== "none" &&
          railAside.getBoundingClientRect().width > 0
        : false,
    } : null,
  };
})()`;

async function measure(cdp: Cdp): Promise<Measurement> {
  return evaluate<Measurement>(cdp, MEASURE_SCRIPT);
}

async function fullPageScreenshot(
  cdp: Cdp,
  viewport: Viewport,
  file: string,
): Promise<number> {
  const metrics = await cdp.send<{
    cssContentSize?: { height: number };
    contentSize: { height: number };
  }>("Page.getLayoutMetrics");
  const contentHeight =
    metrics.cssContentSize?.height ?? metrics.contentSize.height;
  const fullHeight = Math.min(Math.max(Math.ceil(contentHeight), 1), 30_000);

  // Chrome 纹理上限约 16384px：超长页面降低 DPR，保证截图不是 0 字节
  const maxPixels = 16_000;
  const scale = Math.min(
    viewport.dpr,
    Math.max(0.25, maxPixels / fullHeight),
  );

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height: fullHeight,
    deviceScaleFactor: scale,
    mobile: viewport.width < 600,
  });
  await sleep(300);

  const shot = await cdp.send<{ data: string }>("Page.captureScreenshot", {
    format: "webp",
    quality: 80,
    fromSurface: true,
  });
  const bytes = Buffer.from(shot.data, "base64");
  if (bytes.length === 0) {
    throw new Error(`截图为空：${file}（${viewport.width}×${fullHeight}）`);
  }
  writeFileSync(file, bytes);

  await setViewport(cdp, viewport);
  await sleep(200);
  return fullHeight;
}

async function openDrawerAndMeasure(cdp: Cdp): Promise<Measurement | null> {
  const opened = await evaluate<boolean>(
    cdp,
    `(() => {
      const button = document.querySelector('[aria-label="打开导航"]');
      if (!button) return false;
      button.click();
      return true;
    })()`,
  );
  if (!opened) return null;

  await waitForCondition(
    cdp,
    `document.querySelector('[role="dialog"]') !== null || document.querySelector('[aria-label="关闭导航"]') !== null`,
    3_000,
  );
  await sleep(300);
  const drawer = await measure(cdp);

  await evaluate(
    cdp,
    `document.querySelector('[aria-label="关闭导航"]')?.click() ?? true`,
  );
  await sleep(200);
  return drawer;
}

/**
 * 截图证据种子：只在临时 Chrome profile 里写入两条申论作答。
 * 文本是通用测试输入，不是用户真实答案；profile 结束时整个删除。
 */
function buildShenlunSeed(): string | null {
  const paperPath = path.join(
    PROJECT_ROOT,
    "packages/tutorial/src/shenlun-bank/source/paper.json",
  );
  if (!existsSync(paperPath)) return null;
  const parsed = parseShenlunPaper(JSON.parse(readFileSync(paperPath, "utf8")));
  if (!parsed.ok || !parsed.paper) return null;
  const paper = parsed.paper;
  const blocks = buildShenlunPages(paper)
    .flatMap((page) => page.blocks)
    .filter((block) => isBlockOfType(block, "shenlun-practice"));
  const profile = createDefaultProfile();
  const progress: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: {},
    attempts: {},
  };
  const submittedAt = Date.now() - 90 * 60 * 1000;

  const add = (
    block: (typeof blocks)[number],
    answerText: string,
    statuses: ShenlunPointReview["status"][],
  ): void => {
    const capacity = block.wordLimit?.max ?? 0;
    const layout = layoutBlock(
      {
        blockId: block.id,
        blockTitle: block.title,
        text: answerText,
        capacity,
      },
      profile,
    );
    const pointIds = block.rubric.points.map((point) => point.pointId);
    const reviews: Record<string, ShenlunPointReview> = {};
    statuses.forEach((status, index) => {
      const pointId = pointIds[index];
      if (!pointId) return;
      reviews[pointId] = {
        status,
        cause: status === "covered" ? null : "missing-point",
        note: status === "missed" ? "截图种子：该点未展开" : "",
        updatedAt: submittedAt + 60_000,
      };
    });
    const attempt: ShenlunAttempt = {
      attemptId: `${block.questionId}-seed-1`,
      questionKey: shenlunQuestionKey(paper.paperId, block.questionId),
      questionHash: block.questionHash,
      rubricVersion: block.rubric.rubricVersion,
      answerText,
      logicalCharacterCount: layout.logicalCharCount,
      usedCellCount: layout.occupiedCellCount,
      startedAt: submittedAt - 12 * 60 * 1000,
      submittedAt,
      durationSeconds: 12 * 60,
      reviews,
      reviewCompletedAt: statuses.length === pointIds.length ? submittedAt + 60_000 : null,
    };
    progress.attempts[attempt.questionKey] = [attempt];
  };

  const q1 = blocks.find((block) => block.ordinal === 1);
  const q4 = blocks.find((block) => block.ordinal === 4);
  if (q1) {
    add(
      q1,
      "南京以沉浸式展陈让经典走近年轻人；西安用对诗潮玩让诗词走出课本；山西借游戏 IP 打造文旅新赛道；自贡把恐龙超级 IP 延伸到产业链；苏州以互动文创与 VR 升级消费体验。",
      [],
    );
  }
  if (q4) {
    add(
      q4,
      "文化创新是培育新质生产力的重要支点。要以数字技术推动文化产业转型，让传统内容获得新的表达与传播；要以多领域跨界融合拓展经济版图，把文化流量转化为产业增量；还要以政策扶持与服务保障厚植生态土壤，让创意、资本、人才在本地形成可持续的协作网络。",
      ["covered", "partial", "covered", "missed"],
    );
  }
  if (Object.keys(progress.attempts).length === 0) return null;
  return `try { localStorage.setItem("kg:shenlun:v1", ${JSON.stringify(
    JSON.stringify(progress),
  )}); } catch {}`;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const outDir = args.out
    ? path.resolve(PROJECT_ROOT, args.out)
    : OUT_DIR;
  const viewports = args.viewports
    ? ALL_VIEWPORTS.filter((viewport) => args.viewports?.includes(viewport.width))
    : VIEWPORTS;
  const only = args.only?.split(",").map((slug) => slug.trim()).filter(Boolean);
  const collapse = new Set(
    (args.collapse ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  const routes = only
    ? ROUTES.filter((route) => only.includes(route.slug))
    : ROUTES;

  if (routes.length === 0) {
    throw new Error(`--only=${args.only ?? ""} 没有匹配到路由`);
  }

  if (!existsSync(CHROME)) {
    throw new Error(`找不到 Chrome：${CHROME}（可用 CHROME_BIN 覆盖）`);
  }

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-t53-chrome-${process.pid}`,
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

  const results: ResultRow[] = [];
  let cdp: Cdp | null = null;

  try {
    const port = await waitForChrome(userDataDir);
    const target = await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then((response) => response.json() as Promise<{ webSocketDebuggerUrl: string; id: string }>);

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("CDP WebSocket 失败")), {
        once: true,
      });
    });
    cdp = new Cdp(ws);

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "dark" }],
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: [
        `try { localStorage.setItem("kg-theme", "dark"); } catch {}`,
        collapse.has("sidebar")
          ? `try { localStorage.setItem("kg:shell:v1:sidebar", "collapsed"); } catch {}`
          : "",
        collapse.has("outline")
          ? `try { localStorage.setItem("kg:reader:v1:outline", "collapsed"); } catch {}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    for (const viewport of viewports) {
      const dir = path.join(outDir, String(viewport.width));
      mkdirSync(dir, { recursive: true });

      for (const route of routes) {
        await setViewport(cdp, viewport);
        let seedIdentifier: string | null = null;
        if (route.seed === "shenlun") {
          const seedSource = buildShenlunSeed();
          if (seedSource) {
            const injected = await cdp.send<{ identifier: string }>(
              "Page.addScriptToEvaluateOnNewDocument",
              { source: seedSource },
            );
            seedIdentifier = injected.identifier;
          }
        }

        const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
        await cdp.send("Page.navigate", {
          url: `${args.base}${route.path}${route.path.includes("?") ? "&" : "?"}shot=${viewport.width}`,
        });
        await loaded;
        await evaluate(cdp, "document.fonts.ready.then(() => true)");
        await waitForCondition(cdp, "document.querySelector('svg') !== null", 3_000);
        await sleep(800);
        // 分步推演等客户端块在 hydration 前会显示“正在读取本机进度…”；
        // 此时测量会把骨架宽度当成真实溢出，先等它消失再量。
        await waitForCondition(
          cdp,
          '!document.body.innerText.includes("正在读取本机进度")',
          5_000,
        );

        const measurement = await measure(cdp);
        const drawer =
          viewport.width === 390 ? await openDrawerAndMeasure(cdp) : null;
        const file = path.join(dir, `${route.slug}.webp`);
        const fullHeight = await fullPageScreenshot(cdp, viewport, file);

        if (seedIdentifier) {
          await cdp.send("Page.removeScriptToEvaluateOnNewDocument", {
            identifier: seedIdentifier,
          });
          seedIdentifier = null;
        }
        const row: ResultRow = {
          route: route.path,
          slug: route.slug,
          width: viewport.width,
          dpr: viewport.dpr,
          ...measurement,
          screenshot: path.relative(PROJECT_ROOT, file),
          fullHeight,
          ...(drawer !== null ? { drawer } : {}),
        };
        results.push(row);

        const offenderCount = measurement.offenders.length;
        const articleOk =
          !isReaderRoute(route.path) || measurement.articlePresent;
        // M39.3：pass 不再只看横向溢出；错误页文本与阅读器缺 article 都算失败。
        const rowPass =
          measurement.pass &&
          offenderCount === 0 &&
          measurement.badTokens.length === 0 &&
          measurement.bodyErrorText === null &&
          articleOk;
        const mark = rowPass ? "✓" : "✗";
        console.log(
          `${mark} ${String(viewport.width).padStart(4)} ${route.path.padEnd(24)} ` +
            `scroll=${measurement.scrollWidth}/${measurement.innerWidth} ` +
            `offenders=${offenderCount} ` +
            `containers=${measurement.scrollContainers.length}` +
            ` bad=${measurement.badTokens.join("|") || "-"}` +
            ` err=${measurement.bodyErrorText ? "FAIL" : "ok"}` +
            ` article=${articleOk ? "ok" : "FAIL"}` +
            (drawer ? ` drawer=${drawer.pass ? "ok" : "FAIL"}` : ""),
        );
      }
    }

    mkdirSync(outDir, { recursive: true });
    const passed = results.filter(
      (row) =>
        row.pass &&
        row.offenders.length === 0 &&
        row.badTokens.length === 0 &&
        row.bodyErrorText === null &&
        (!isReaderRoute(row.route) || row.articlePresent),
    ).length;
    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      viewports,
      summary: { passed, total: results.length },
      results,
    };
    const jsonFile = path.join(outDir, "responsive.json");
    writeFileSync(jsonFile, `${JSON.stringify(payload, null, 2)}\n`);

    console.log("");
    console.log(`responsive: ${passed}/${results.length} passed`);
    console.log(`json: ${path.relative(PROJECT_ROOT, jsonFile)}`);

    if (passed !== results.length) process.exitCode = 1;

    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(
      () => undefined,
    );
    ws.close();
  } finally {
    if (cdp) {
      // 不等待浏览器优雅退出；临时 profile 下一轮会删除
    }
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
