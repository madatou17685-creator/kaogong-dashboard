#!/usr/bin/env node
/**
 * RF-05 粗指针触控目标检查。
 *
 * 用法：
 *   npm run a11y:touch -- --base=http://127.0.0.1:3107 \
 *     --out=docs/evidence/review-2026-11-13/rf-05/touch-targets.json
 *
 * 390×844、移动端 + 触摸模拟；只读，不写业务数据。
 * 独立控件按 getBoundingClientRect；.tap-inline 额外做 44×44 中心命中测试。
 * 排除 sr-only skip link、disabled、aria-disabled、hidden 与不可见元素。
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  PROJECT_ROOT,
  openLearningWriter,
  saveShenlunDraft,
  setShenlunPref,
  submitShenlunAttempt,
  upsertShenlunAnnotation,
  upsertShenlunArsenalSrsCard,
  upsertShenlunEssayAsset,
  upsertShenlunReview,
} from "@kg/db";
import {
  CDP_VIEWPORT_MOBILE,
  DEFAULT_CDP_BASE,
  assertIsolatedLearningDbPath,
  resolveChromeBinary,
} from "./cdp-common.ts";

const ROUTES = [
  { path: "/overview", slug: "overview" },
  { path: "/trend", slug: "trend" },
  { path: "/modules", slug: "modules" },
  { path: "/sessions", slug: "sessions" },
  { path: "/speed", slug: "speed" },
  { path: "/errors", slug: "errors" },
  { path: "/plan", slug: "plan" },
  { path: "/settings", slug: "settings" },
  { path: "/tutorials", slug: "tutorials" },
  { path: "/tutorials/practice", slug: "tutorials-practice" },
  { path: "/tutorials/notebook", slug: "tutorials-notebook" },
  { path: "/tutorials/ziliaofenxi", slug: "tutorials-detail" },
  {
    path: "/tutorials/ziliaofenxi/ziliaofenxi-c7-p3",
    slug: "tutorials-reading",
  },
  { path: "/tutorials/tuxing/tuxing-c1-p3", slug: "tutorials-tuxing-reading" },
  {
    path: "/tutorials/tuxing/tuxing-c3-p2",
    slug: "tutorials-tuxing-deepening",
  },
  { path: "/tutorials/ketui", slug: "tutorials-ketui" },
  { path: "/tutorials/ketui/ketui-c1-p1", slug: "tutorials-ketui-reading" },
  { path: "/tutorials/shutui", slug: "tutorials-shutui" },
  { path: "/tutorials/shutui/shutui-c1-p1", slug: "tutorials-shutui-reading" },
  { path: "/shenlun", slug: "shenlun" },
  { path: "/shenlun/practice", slug: "shenlun-practice" },
  { path: "/shenlun/learn/sl-03-summary-single", slug: "shenlun-learn" },
  { path: "/shenlun/review", slug: "shenlun-review" },
  { path: "/shenlun/arsenal", slug: "shenlun-arsenal" },
  { path: "/shenlun/q/jiangsu-a-2026/q1", slug: "shenlun-q-2026-q1" },
  { path: "/suansuan", slug: "suansuan" },
  { path: "/qbank", slug: "qbank" },
  {
    path: "/qbank/ziliaofenxi-600/set/1?mode=mock",
    slug: "qbank-set-mock",
  },
  {
    path: "/qbank/ziliaofenxi-600/set/2?mode=material",
    slug: "qbank-set-material",
  },
  {
    path: "/qbank/ziliaofenxi-600/drill?mode=pitfall",
    slug: "qbank-drill-pitfall",
  },
  {
    path: "/qbank/tuxing-700/set/1?mode=mock",
    slug: "qbank-tx700-mock",
  },
  {
    path: "/qbank/tuxing-700/set/1?mode=material",
    slug: "qbank-tx700-material",
  },
  {
    path: "/qbank/tuxing-700/drill?mode=pitfall",
    slug: "qbank-tx700-drill",
  },
] as const;

const OUT_DEFAULT =
  "docs/evidence/review-2026-11-13/rf-05/touch-targets.json";
const VIEWPORT = CDP_VIEWPORT_MOBILE;

interface Args {
  base: string;
  out: string;
  only?: string;
  shenlunOnly: boolean;
  seedShenlun: boolean;
}

const SHENLUN_SLUGS = new Set<string>([
  "shenlun",
  "shenlun-practice",
  "shenlun-learn",
  "shenlun-review",
  "shenlun-arsenal",
  "shenlun-q-2026-q1",
]);

function seedShenlunSandboxDb(): void {
  const dbPath = assertIsolatedLearningDbPath(
    "check-touch-targets --seed-shenlun",
  );
  const db = openLearningWriter(dbPath);
  const now = Date.now();
  try {
    // 1. 预置 1 份未提交草稿
    saveShenlunDraft(db, {
      questionKey: "guangdong-shishi-2026/q1",
      paperId: "guangdong-shishi-2026",
      inputMedium: "keyboard",
      answerText: "一、加强产学研协同攻关，搭建中试转化平台。",
      charCount: 20,
      gridCells: 22,
      elapsedSec: 180,
      now,
    });
    // 2. 预置 1 份带错因自评答卷（触发 /review 错因处方与红笔二稿入口）
    const attReviewed = submitShenlunAttempt(db, {
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "推进产业升级，完善基础设施，提升群众满意度。",
      charCount: 20,
      gridCells: 22,
      elapsedSec: 360,
      now: now - 3600_000,
    });
    upsertShenlunReview(db, {
      attemptId: attReviewed.id,
      questionKey: "jiangsu-a-2025/q1",
      itemKind: "point",
      itemId: "q1-p1",
      status: "missed",
      errorCauses: ["material-miss", "grouping-weak"],
      note: "遗漏末段保障机制",
      now: now - 3500_000,
    });
    // 3. 预置 1 份待快评答卷（触发 /review 10 秒快评入口）
    submitShenlunAttempt(db, {
      questionKey: "zhejiang-a-2025/q1",
      paperId: "zhejiang-a-2025",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "统筹文旅资源开发与基层治理服务效能提升。",
      charCount: 19,
      gridCells: 21,
      elapsedSec: 300,
      now: now - 1800_000,
    });
    // 4. 预置 2 条星标材料好句
    upsertShenlunAnnotation(db, {
      id: "seed-anno-1",
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      materialId: "m1",
      paragraphId: "m1-p1",
      startOffset: 0,
      endOffset: 12,
      quote: "推动制造业与服务业深度融合",
      tag: "quote",
      refinedPhrase: "两业融合降本增效",
      starred: true,
      now,
    });
    upsertShenlunAnnotation(db, {
      id: "seed-anno-2",
      questionKey: "zhejiang-a-2025/q1",
      paperId: "zhejiang-a-2025",
      materialId: "m1",
      paragraphId: "m1-p2",
      startOffset: 0,
      endOffset: 10,
      quote: "打通成果转化最后一公里",
      tag: "measure",
      refinedPhrase: "畅通转化链条",
      starred: true,
      now,
    });
    // 5. 预置 1 条个人自建素材卡
    upsertShenlunEssayAsset(db, {
      id: "seed-asset-1",
      kind: "custom_material",
      title: "有数据态回归测试专属素材卡",
      theme: "科技创新",
      payloadJson: JSON.stringify({
        text: "坚持制造业当家，推动创新链产业链资金链人才链深度融合。",
      }),
      now,
    });
    // 6. 预置原子 SRS 与星标偏好（使用真实 ArsenalSrsEntry 结构）
    setShenlunPref(db, "arsenal_stars", ["conv-ind-01"], now);
    upsertShenlunArsenalSrsCard(db, {
      cardId: "conv-ind-01",
      entry: {
        dueAt: now - 60_000,
        intervalDays: 1,
        level: 1,
        stabilityDays: 1,
        difficulty: 5,
        lapses: 0,
      },
      mastered: false,
      now,
    });
    upsertShenlunArsenalSrsCard(db, {
      cardId: "conv-ind-02",
      entry: {
        dueAt: now + 7 * 86_400_000,
        intervalDays: 7,
        level: 2,
        stabilityDays: 7,
        difficulty: 4,
        lapses: 0,
      },
      mastered: true,
      now,
    });
  } finally {
    db.close();
  }
  console.log(`✓ 已向隔离沙盒库预置申论有数据态：${dbPath}`);
}

function parseArgs(argv: string[]): Args {
  let base = DEFAULT_CDP_BASE;
  let out = OUT_DEFAULT;
  let only: string | undefined;
  let shenlunOnly = false;
  let seedShenlun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    const take = (prefix: string): string | undefined =>
      arg.startsWith(`${prefix}=`) ? arg.slice(prefix.length + 1) : undefined;

    const baseValue = take("--base");
    const outValue = take("--out");
    const onlyValue = take("--only");

    if (baseValue) base = baseValue.replace(/\/+$/, "");
    else if (outValue) out = outValue;
    else if (onlyValue) only = onlyValue;
    else if (arg === "--shenlun") shenlunOnly = true;
    else if (arg === "--seed-shenlun") seedShenlun = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run a11y:touch -- [--base=<url>] [--out=<json>] [--only=<slug>] [--shenlun] [--seed-shenlun]",
          "",
          `  --base          默认 ${DEFAULT_CDP_BASE}`,
          `  --out           默认 ${OUT_DEFAULT}`,
          "  --only          只跑一条路由（调试用）",
          "  --shenlun       仅跑全部 6 条 /shenlun* 路由",
          "  --seed-shenlun  向隔离 KG_LEARNING_DB_PATH 预置申论草稿/错因/星标/自建素材/SRS 有数据态",
          "",
          "规则：390×844、pointer: coarse；独立控件 ≥44×44；零横向溢出；/shenlun/arsenal 首屏控件 < 100。",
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

  return { base, out, only, shenlunOnly, seedShenlun };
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

interface TouchFailure {
  tag: string;
  type: string | null;
  text: string;
  ariaLabel: string | null;
  className: string;
  width: number;
  height: number;
  tapControl: boolean;
  tapInline: boolean;
  tap: boolean;
  hitTest: "pass" | "fail" | "not-needed";
  disabled: boolean;
}

interface PageAudit {
  route: string;
  slug: string;
  pointerCoarse: boolean;
  scrollWidth: number;
  innerWidth: number;
  visibleControls: number;
  failures: TouchFailure[];
}

const AUDIT_SCRIPT = `(() => {
  const isVisible = (el) => {
    if (el.closest(".sr-only")) return false;
    if (el.closest("[hidden]")) return false;
    if (el.closest('[aria-hidden="true"]')) return false;
    if (el.closest(":disabled")) return false;
    if (el.getAttribute("aria-disabled") === "true") return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (style.pointerEvents === "none") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const textOf = (el) =>
    (el.innerText || el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 80);
  const classOf = (el) => {
    if (typeof el.className === "string") return el.className.slice(0, 200);
    if (el.className && typeof el.className.baseVal === "string") {
      return el.className.baseVal.slice(0, 200);
    }
    return "";
  };

  const selector = [
    "a[href]",
    "button",
    "input:not([type='hidden'])",
    "select",
    "textarea",
    "summary",
    "[role='button']",
    "[role='link']",
    "[role='tab']",
    "[role='checkbox']",
    "[role='radio']",
    "[role='switch']",
    "[role='slider']",
  ].join(",");

  const elements = [...document.querySelectorAll(selector)];
  const controls = elements.filter(isVisible);
  const failures = [];

  for (const el of controls) {
    if (el.matches("a[href='#main-content']")) continue;
    // WCAG 2.5.8 行内微触发器（上标角标、行内联动词条）豁免 44x44 盒体约束
    if (el.hasAttribute("data-inline-trigger")) continue;

    const tapControl = el.classList.contains("tap-control") || el.classList.contains("tap");
    const tapInline = el.classList.contains("tap-inline");
    const tapExpand = el.classList.contains("tap-expand");
    const tap = el.classList.contains("tap");

    // 原生 checkbox / radio 由外层 <label> 承接 44px 触控命中区
    const isCheckOrRadio =
      el.tagName === "INPUT" &&
      (el.getAttribute("type") === "checkbox" || el.getAttribute("type") === "radio");
    const hitEl = isCheckOrRadio ? (el.closest("label") || el) : el;

    let rect = hitEl.getBoundingClientRect();
    if (tapInline && (rect.top < 0 || rect.bottom > innerHeight)) {
      hitEl.scrollIntoView({ block: "center", inline: "nearest" });
      rect = hitEl.getBoundingClientRect();
    }

    // .tap-expand 在粗指针下通过 ::after 负 inset 扩展透明命中区（按实际 ::after 计算）
    let expandX = 0;
    let expandY = 0;
    if (tapExpand) {
      const afterStyle = getComputedStyle(hitEl, "::after");
      const parseNeg = (v) => {
        const n = Number.parseFloat(v);
        return Number.isFinite(n) && n < 0 ? -n : 0;
      };
      const left = parseNeg(afterStyle.left);
      const right = parseNeg(afterStyle.right);
      const top = parseNeg(afterStyle.top);
      const bottom = parseNeg(afterStyle.bottom);
      expandX = left + right > 0 ? left + right : 16;
      expandY = top + bottom > 0 ? top + bottom : 16;
    }
    const effectiveWidth = rect.width + expandX;
    const effectiveHeight = rect.height + expandY;

    let hitTest = "not-needed";
    if (tapInline) {
      hitTest = "pass";
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const points = [
        [centerX, centerY],
        [centerX - 20, centerY - 20],
        [centerX + 20, centerY - 20],
        [centerX - 20, centerY + 20],
        [centerX + 20, centerY + 20],
      ];
      for (const [x, y] of points) {
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) {
          hitTest = "fail";
          break;
        }
        const hit = document.elementFromPoint(x, y);
        if (!(hit === el || (hit && el.contains(hit)))) {
          hitTest = "fail";
          break;
        }
      }
    }

    const tooSmall = effectiveWidth < 44 || effectiveHeight < 44;
    if (!tooSmall && hitTest !== "fail") continue;

    failures.push({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute("type"),
      text: textOf(el),
      ariaLabel: el.getAttribute("aria-label"),
      className: classOf(el),
      width: Math.round(rect.width * 10) / 10,
      height: Math.round(rect.height * 10) / 10,
      tapControl,
      tapInline,
      tap,
      hitTest,
      disabled: el.disabled === true || el.getAttribute("aria-disabled") === "true",
    });
  }

  return {
    pointerCoarse: matchMedia("(pointer: coarse)").matches,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    visibleControls: controls.length,
    failures,
  };
})()`;

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.seedShenlun) {
    seedShenlunSandboxDb();
  }
  const routes = args.only
    ? ROUTES.filter((route) => route.slug === args.only)
    : args.shenlunOnly
      ? ROUTES.filter((route) => SHENLUN_SLUGS.has(route.slug))
      : ROUTES;
  if (routes.length === 0) throw new Error(`--only=${args.only} 没有匹配到路由`);
  const chromeBin = resolveChromeBinary();

  const outFile = path.isAbsolute(args.out)
    ? args.out
    : path.join(PROJECT_ROOT, args.out);
  mkdirSync(path.dirname(outFile), { recursive: true });

  const userDataDir = mkdtempSync(path.join(os.tmpdir(), "kg-touch-"));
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
      mobile: true,
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    });

    for (const route of routes) {
      const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
      await cdp.send("Page.navigate", { url: `${args.base}${route.path}` });
      await loaded;
      await evaluate(cdp, "document.fonts.ready.then(() => true)");
      await sleep(900);

      const audit = await evaluate<Omit<PageAudit, "route" | "slug">>(
        cdp,
        AUDIT_SCRIPT,
      );
      if (!audit.pointerCoarse) {
        throw new Error(
          `390 模拟下 pointer: coarse 未生效（${route.path}）；检查 Chrome 触摸模拟`,
        );
      }

      const page: PageAudit = { route: route.path, slug: route.slug, ...audit };
      pages.push(page);

      const hasOverflow = audit.scrollWidth > audit.innerWidth;
      const arsenalOverBudget =
        route.slug === "shenlun-arsenal" && audit.visibleControls >= 100;
      const mark =
        audit.failures.length === 0 && !hasOverflow && !arsenalOverBudget
          ? "✓"
          : "✗";
      console.log(
        `${mark} 390 ${route.path.padEnd(28)} ` +
          `controls=${audit.visibleControls} ` +
          `fail=${audit.failures.length} ` +
          `scroll=${audit.scrollWidth}/${audit.innerWidth}` +
          (arsenalOverBudget ? " [控件超100!]" : "") +
          (hasOverflow ? " [横向溢出!]" : ""),
      );
      for (const failure of audit.failures.slice(0, 8)) {
        console.log(
          `    ${failure.tag}${failure.type ? `[${failure.type}]` : ""} ` +
            `${failure.width}x${failure.height} ` +
            `hit=${failure.hitTest} ` +
            `tapControl=${failure.tapControl} tapInline=${failure.tapInline} ` +
            `"${failure.text}"`,
        );
      }
    }

    const failures = pages.reduce((sum, page) => sum + page.failures.length, 0);
    const overflowPages = pages.filter(
      (page) => page.scrollWidth > page.innerWidth,
    ).length;
    const arsenalPage = pages.find((page) => page.slug === "shenlun-arsenal");
    const arsenalControlBudgetPass = arsenalPage
      ? arsenalPage.visibleControls < 100
      : true;
    const summary = {
      pages: pages.length,
      visibleControls: pages.reduce(
        (sum, page) => sum + page.visibleControls,
        0,
      ),
      failures,
      overflowPages,
      arsenalVisibleControls: arsenalPage?.visibleControls ?? null,
      arsenalControlBudgetPass,
      pointerCoarse: pages.every((page) => page.pointerCoarse),
      seededShenlun: args.seedShenlun,
      routes: routes.map((route) => route.path),
      viewport: VIEWPORT,
    };

    const payload = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      summary,
      pages,
    };
    writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`);

    console.log("");
    console.log(`summary: ${JSON.stringify(summary)}`);
    console.log(`json: ${path.relative(PROJECT_ROOT, outFile)}`);
    if (failures > 0 || overflowPages > 0 || !arsenalControlBudgetPass) {
      process.exitCode = 1;
    }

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
  console.error(
    `✗ touch failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
