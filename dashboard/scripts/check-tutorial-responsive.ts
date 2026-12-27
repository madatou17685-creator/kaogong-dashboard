#!/usr/bin/env node
/**
 * 教程阅读页横向溢出检查（M14.4）
 *
 * 用法：
 *   npm run check:tutorial-responsive -- --tutorial tuxing --pages all
 *   npm run check:tutorial-responsive -- --pages tuxing-c1-p0,tuxing-c6-p7 --viewports 390,768,1440
 *
 * 复用 Node 24 全局 WebSocket + Chrome CDP，不引依赖。
 * 判定：documentElement.scrollWidth === window.innerWidth，且无越界元素。
 * 输出：--out 指定的 JSON（默认 docs/evidence/m14.4/responsive.json）。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_CDP_BASE, resolveChromeBinary } from "./cdp-common.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

interface Args {
  base: string;
  tutorial: string;
  pages: string[] | "all";
  /** 绝对站内路由；用于 hub 这类不属于教程阅读器的页面 */
  paths: string[] | null;
  viewports: number[];
  out: string;
}

interface Viewport {
  width: number;
  height: number;
  dpr: number;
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

interface PageMeasurement {
  page: string;
  width: number;
  innerWidth: number;
  scrollWidth: number;
  bodyScrollWidth: number;
  pass: boolean;
  offenders: Offender[];
  imageCount: number;
  brokenImages: number;
  hasArticle: boolean;
  errorText: string | null;
}

const VIEWPORTS: Record<number, Viewport> = {
  390: { width: 390, height: 844, dpr: 2 },
  768: { width: 768, height: 1024, dpr: 1 },
  1024: { width: 1024, height: 768, dpr: 1 },
  1280: { width: 1280, height: 900, dpr: 1 },
  1440: { width: 1440, height: 900, dpr: 1 },
  1536: { width: 1536, height: 900, dpr: 1 },
  1920: { width: 1920, height: 1080, dpr: 1 },
};

function parseArgs(argv: string[]): Args {
  const args: Args = {
    base: DEFAULT_CDP_BASE,
    tutorial: "tuxing",
    pages: "all",
    paths: null,
    viewports: [390, 768, 1440],
    out: path.join(ROOT, "docs/evidence/m19/responsive.json"),
  };
  const paths: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    const next = (): string => {
      const value = argv[i + 1];
      if (!value) throw new Error(`${arg} 需要一个值`);
      i += 1;
      return value;
    };
    if (arg === "--base") args.base = next().replace(/\/+$/u, "");
    else if (arg.startsWith("--base=")) {
      args.base = arg.slice("--base=".length).replace(/\/+$/u, "");
    } else if (arg === "--tutorial") args.tutorial = next();
    else if (arg === "--pages") {
      const value = next();
      args.pages = value === "all" ? "all" : value.split(",").map((v) => v.trim());
    } else if (arg === "--qbank") {
      paths.push(
        "/qbank",
        "/qbank/ziliaofenxi-600/set/1?mode=mock",
        "/qbank/ziliaofenxi-600/set/2?mode=material",
        "/qbank/ziliaofenxi-600/drill?mode=pitfall",
        "/qbank/tuxing-700/set/1?mode=mock",
        "/qbank/tuxing-700/set/1?mode=material",
        "/qbank/tuxing-700/drill?mode=pitfall",
      );
    } else if (arg === "--path") {
      paths.push(...next().split(",").map((value) => value.trim()).filter(Boolean));
    } else if (arg.startsWith("--path=")) {
      paths.push(
        ...arg
          .slice("--path=".length)
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      );
    } else if (arg === "--viewports") {
      args.viewports = next().split(",").map((value) => Number(value.trim()));
    } else if (arg === "--out") {
      const value = next();
      args.out = path.isAbsolute(value) ? value : path.join(ROOT, value);
    } else if (arg.startsWith("--out=")) {
      const value = arg.slice("--out=".length);
      args.out = path.isAbsolute(value) ? value : path.join(ROOT, value);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法：npm run check:tutorial-responsive -- [--tutorial tuxing|all（7 个行测）] [--pages all|id,id] [--qbank] [--path /shenlun] [--viewports 390,768,1440] [--out path] [--base url]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (paths.length > 0) args.paths = paths;
  for (const width of args.viewports) {
    if (!VIEWPORTS[width]) {
      throw new Error(`不支持的宽度：${width}（可选 390/768/1024/1440）`);
    }
  }
  return args;
}

/** `--tutorial all` 覆盖全部 7 门行测教程；申论走 /shenlun 自己的检查。 */
const ALL_TUTORIAL_KEYS = [
  "ziliaofenxi",
  "yanyu",
  "panduan",
  "tuxing",
  "shuliang",
  "ketui",
  "shutui",
] as const;

function outlinePageIds(tutorial: string): string[] {
  const file = path.join(ROOT, "content", tutorial, "outline.json");
  const outline = JSON.parse(readFileSync(file, "utf8")) as {
    toc?: Array<{ id?: string; pageId?: string; children?: unknown[] }>;
  };
  const ids: string[] = [];
  const walk = (nodes: Array<{ id?: string; pageId?: string; children?: unknown[] }>): void => {
    for (const node of nodes) {
      // 只认 pageId：顶层章节点也有 id，但没有 pageId，不能当页面测。
      const id = node.pageId;
      // 兼容 `c1-p0` / `tuxing-c1-p3`、资料分析单页章 `ziliaofenxi-c2`、
      // 申论方法论的 `slm-01`，以及 M19 真题卷辅助页 `m2-p1` / `r2-p1`。
      if (
        id &&
        /^(?:(?:[a-z]+-)?c\d+(?:-p\d+)?|c\d+-p\d+|m2-p\d+|r2-p\d+|slm-\d{2})$/u.test(
          id,
        )
      ) {
        ids.push(id);
      }
      if (Array.isArray(node.children)) {
        walk(node.children as Array<{ id?: string; pageId?: string; children?: unknown[] }>);
      }
    }
  };
  walk(outline.toc ?? []);
  return ids;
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

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data) as {
        id?: number;
        result?: unknown;
        error?: unknown;
      };
      if (typeof message.id !== "number") return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
      else pending.resolve(message.result);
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

async function waitForChrome(userDataDir: string): Promise<string> {
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  for (let i = 0; i < 150; i += 1) {
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, "utf8").trim().split("\n");
      const port = Number(lines[0]);
      const wsPath = lines[1];
      if (Number.isInteger(port) && port > 0 && wsPath) {
        return `ws://127.0.0.1:${port}${wsPath}`;
      }
    }
    await sleep(100);
  }
  throw new Error("Chrome 没有写出 DevToolsActivePort");
}

async function openTarget(wsUrl: string): Promise<string> {
  const { port } = new URL(wsUrl);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`);
  const targets = (await list.json()) as Array<{ type?: string; id?: string }>;
  const page = targets.find((target) => target.type === "page" && target.id);
  if (!page?.id) throw new Error("没有可用的 page target");
  return `ws://127.0.0.1:${port}/devtools/page/${page.id}`;
}

const MEASURE = `(() => {
  const doc = document.documentElement;
  const innerWidth = window.innerWidth;
  const inScrollContainer = (el) => {
    const container = el.closest(".overflow-x-auto, [data-scroll-container]");
    return container !== null && container !== el ? container : null;
  };
  const inClippedMafsSvg = (el) => {
    if (!(el instanceof SVGElement)) return false;
    const host = el.closest(".kg-mafs-host, .MafsView");
    if (!host) return false;
    const hStyle = getComputedStyle(host);
    if (hStyle.overflow !== "hidden" && hStyle.overflowX !== "hidden" && hStyle.overflow !== "clip" && hStyle.overflowX !== "clip") {
      return false;
    }
    const hr = host.getBoundingClientRect();
    return hr.left >= -1 && hr.right <= innerWidth + 1;
  };
  const textOf = (el) => (el.textContent ?? "").trim().replace(/\\s+/g, " ").slice(0, 60);
  const classOf = (el) =>
    typeof el.className === "string" ? el.className.slice(0, 180) : "";
  const offenders = [];
  for (const el of document.querySelectorAll("body *")) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    if (el.closest('[aria-hidden="true"]') !== null) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if (rect.right <= innerWidth + 1 && rect.left >= -1) continue;
    if (inScrollContainer(el) !== null) continue;
    if (inClippedMafsSvg(el)) continue;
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
  const images = [...document.querySelectorAll("article img, main img")];
  const broken = images.filter((img) => img.complete && img.naturalWidth === 0);
  const bodyText = document.body?.innerText ?? "";
  // M35.4：不再用正文里的裸“404”（资料分析数据会误伤），改用标题/错误页专属文案。
  const title = document.title ?? "";
  const strongError =
    /Application error|Internal Server Error|This page could not be found/i.test(
      bodyText,
    );
  const titleError =
    /(^|[\s:：-])(404|not found|application error|internal server error)([\s:：-]|$)/i.test(
      title,
    );
  return {
    innerWidth,
    scrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body?.scrollWidth ?? 0,
    offenders: offenders.slice(0, 30),
    imageCount: images.length,
    brokenImages: broken.length,
    hasArticle: document.querySelector("article, main") !== null,
    errorText:
      strongError || titleError
        ? (title + " " + bodyText.slice(0, 160)).trim()
        : null,
  };
})()`;

async function loadAndSettle(cdp: Cdp, url: string): Promise<void> {
  await cdp.send("Page.navigate", { url });
  for (let i = 0; i < 200; i += 1) {
    const ready = await evaluate<string>(cdp, "document.readyState").catch(() => "loading");
    if (ready === "complete") break;
    await sleep(100);
  }
  // PPR / loading 骨架之后，正文容器可能晚于 load 事件；等内容挂载再测。
  for (let i = 0; i < 100; i += 1) {
    const hasArticle = await evaluate<boolean>(
      cdp,
      'document.querySelector("article, main") !== null',
    ).catch(() => false);
    if (hasArticle) break;
    await sleep(100);
  }
  // 滚动一遍触发 lazy 图片，再回到顶部，等待所有图片 decode 完成或超时。
  await evaluate(
    cdp,
    `(async () => {
      const step = Math.max(400, window.innerHeight - 120);
      for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 20));
      }
      window.scrollTo(0, 0);
      await Promise.all(
        [...document.querySelectorAll("article img, main img")].map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((r) => {
                img.addEventListener("load", r, { once: true });
                img.addEventListener("error", r, { once: true });
                setTimeout(r, 3000);
              }),
        ),
      );
      await new Promise((r) => setTimeout(r, 80));
    })()`,
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const tutorialKeys =
    args.tutorial === "all" ? [...ALL_TUTORIAL_KEYS] : [args.tutorial];
  const targets = args.paths
    ? args.paths.map((path) => ({ tutorial: "custom", page: path }))
    : tutorialKeys.flatMap((tutorial) => {
        const pages =
          args.pages === "all" ? outlinePageIds(tutorial) : args.pages;
        return pages.map((page) => ({ tutorial, page }));
      });
  if (targets.length === 0) throw new Error("没有可检查的页面");

  const chromeBin = resolveChromeBinary();
  const userDataDir = path.join(os.tmpdir(), `kg-responsive-${process.pid}`);
  rmSync(userDataDir, { recursive: true, force: true });
  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      `--user-data-dir=${userDataDir}`,
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  const rows: PageMeasurement[] = [];
  try {
    const browserWs = await waitForChrome(userDataDir);
    const targetWs = await openTarget(browserWs);
    const ws = new WebSocket(targetWs);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("CDP 连接失败")), { once: true });
    });
    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");

    for (const width of args.viewports) {
      const viewport = VIEWPORTS[width]!;
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: viewport.dpr,
        mobile: viewport.width < 600,
      });
      for (const target of targets) {
        const { page } = target;
        const url = args.paths
          ? `${args.base}${page.startsWith("/") ? page : `/${page}`}`
          : `${args.base}/tutorials/${target.tutorial}/${page}`;
        await loadAndSettle(cdp, url);
        const measured = await evaluate<{
          innerWidth: number;
          scrollWidth: number;
          bodyScrollWidth: number;
          offenders: Offender[];
          imageCount: number;
          brokenImages: number;
          hasArticle: boolean;
          errorText: string | null;
        }>(cdp, MEASURE);
        const requiresArticle = args.paths === null;
        const pass =
          measured.errorText === null &&
          (!requiresArticle || measured.hasArticle) &&
          measured.brokenImages === 0 &&
          measured.offenders.length === 0 &&
          measured.scrollWidth <= measured.innerWidth;
        rows.push({ page, width, ...measured, pass });
        const status = pass ? "✓" : "✗";
        const detail = pass
          ? ""
          : ` scroll=${measured.scrollWidth}/${measured.innerWidth} offenders=${measured.offenders.length} broken=${measured.brokenImages} article=${measured.hasArticle} error=${measured.errorText ?? "-"}`;
        console.log(
          `${status} ${String(width).padStart(4)} ${
            args.paths ? "" : `${target.tutorial}/`
          }${page}${detail}`,
        );
      }
    }

    ws.close();
  } finally {
    chrome.kill("SIGTERM");
    await sleep(200);
    rmSync(userDataDir, { recursive: true, force: true });
  }

  mkdirSync(path.dirname(args.out), { recursive: true });
  const failed = rows.filter((row) => !row.pass);
  writeFileSync(
    args.out,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        base: args.base,
        tutorial: args.paths ? "custom" : args.tutorial,
        viewports: args.viewports,
        pages: targets.length,
        total: rows.length,
        failed: failed.length,
        rows,
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `\n${rows.length - failed.length}/${rows.length} 通过；证据：${path.relative(ROOT, args.out)}`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
