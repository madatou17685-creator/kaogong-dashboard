#!/usr/bin/env node
/**
 * T5.4 首屏性能基线。
 *
 * 用法：
 *   npm run perf -- --base=http://127.0.0.1:3108 --label=baseline
 *   npm run perf -- --base=http://127.0.0.1:3108 --label=final
 *
 * 只读：curl 取 TTFB，Chrome CDP 取 LCP / Script chunk；不写业务表。
 * 输出：docs/evidence/m5/t54/perf.json
 */
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import { DEFAULT_CDP_BASE, resolveChromeBinary } from "./cdp-common.ts";

interface Args {
  base: string;
  label: string;
  runs: number;
  /** M39.3：默认开启预算门禁；--no-gate 只采样不阻断 */
  gate: boolean;
}

interface LcpSample {
  ms: number;
  tag: string | null;
  text: string | null;
  size: number | null;
}

interface ScriptInfo {
  url: string;
  bytes: number;
  initiator: string | null;
}

const OUT_DIR = path.join(PROJECT_ROOT, "docs/evidence/m5/t54");

/** M39.3 首屏预算（常量，不引外部配置）。 */
const PERF_BUDGET = {
  ttfbMs: 800,
  lcpMs: 3000,
  readerScriptBytes: 900 * 1024,
} as const;

/** 阅读器预算用的代表页（prose 页，M38.1 起按块懒加载）。 */
const READER_PATH = "/tutorials/ziliaofenxi/ziliaofenxi-c1-p3";

function parseArgs(argv: string[]): Args {
  let base = DEFAULT_CDP_BASE;
  let label = "baseline";
  let runs = 5;
  let gate = true;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg.startsWith("--base=")) base = arg.slice("--base=".length);
    else if (arg === "--base") {
      const value = argv[i + 1];
      if (!value) throw new Error("--base 需要 URL");
      base = value;
      i += 1;
    } else if (arg.startsWith("--label=")) label = arg.slice("--label=".length);
    else if (arg === "--label") {
      const value = argv[i + 1];
      if (!value) throw new Error("--label 需要值");
      label = value;
      i += 1;
    } else if (arg.startsWith("--runs=")) runs = Number(arg.slice("--runs=".length));
    else if (arg === "--gate") gate = true;
    else if (arg === "--no-gate") gate = false;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        `用法：npm run perf -- --base=${DEFAULT_CDP_BASE} --label=baseline [--runs=5] [--gate|--no-gate]`,
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  if (!Number.isInteger(runs) || runs < 1) throw new Error("--runs 必须是正整数");
  return { base: base.replace(/\/+$/, ""), label, runs, gate };
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

function measureTtfb(url: string): { runs: number[]; medianMs: number | null } {
  const one = (): number => {
    const raw = execFileSync(
      "curl",
      ["-sS", "-o", "/dev/null", "-w", "%{time_starttransfer}", url],
      { encoding: "utf8" },
    );
    return Number(raw.trim()) * 1000;
  };

  one();
  one();
  const runs = Array.from({ length: 5 }, () => one());
  return { runs, medianMs: median(runs) };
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
        if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
        else pending.resolve(message.result);
        return;
      }
      if (message.method) {
        for (const handler of this.listeners.get(message.method) ?? []) {
          handler(message.params);
        }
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
    const set = this.listeners.get(method) ?? new Set();
    set.add(handler);
    this.listeners.set(method, set);
    return () => set.delete(handler);
  }
}

async function evaluate<T>(cdp: Cdp, expression: string): Promise<T> {
  const result = await cdp.send<{
    result?: { value?: T };
    exceptionDetails?: unknown;
  }>("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result?.value as T;
}

async function waitLoad(cdp: Cdp): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (await evaluate<string>(cdp, "document.readyState") === "complete") return;
    await sleep(100);
  }
  throw new Error("页面加载超时");
}

async function waitForText(
  cdp: Cdp,
  text: string,
  timeoutMs: number,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await evaluate<boolean>(
      cdp,
      `document.body?.innerText?.includes(${JSON.stringify(text)}) ?? false`,
    );
    if (ok) return true;
    await sleep(100);
  }
  return false;
}

async function waitForNetworkIdle(
  network: NetworkCollector,
  quietMs: number,
  timeoutMs: number,
): Promise<boolean> {
  const start = Date.now();
  let quietSince: number | null = null;
  while (Date.now() - start < timeoutMs) {
    if (network.pending() === 0) {
      quietSince ??= Date.now();
      if (Date.now() - quietSince >= quietMs) return true;
    } else {
      quietSince = null;
    }
    await sleep(100);
  }
  return false;
}

async function waitForChrome(userDataDir: string): Promise<number> {
  const file = path.join(userDataDir, "DevToolsActivePort");
  for (let i = 0; i < 150; i += 1) {
    if (existsSync(file)) {
      const port = Number(readFileSync(file, "utf8").trim().split("\n")[0]);
      if (port > 0) return port;
    }
    await sleep(100);
  }
  throw new Error("Chrome 没有写出 DevToolsActivePort");
}

const LCP_SCRIPT = `
window.__kgLcp = null;
try { localStorage.setItem("kg-theme", "dark"); } catch {}
new PerformanceObserver((list) => {
  const entries = list.getEntries();
  const entry = entries[entries.length - 1];
  if (!entry) return;
  window.__kgLcp = {
    ms: entry.startTime,
    tag: entry.element?.tagName?.toLowerCase() ?? null,
    text: (entry.element?.textContent ?? "").trim().replace(/\\s+/g, " ").slice(0, 40) || null,
    size: entry.size ?? null,
  };
}).observe({ type: "largest-contentful-paint", buffered: true });
`;

async function readLcp(cdp: Cdp): Promise<LcpSample | null> {
  return evaluate<LcpSample | null>(cdp, "window.__kgLcp ?? null");
}

async function navigate(cdp: Cdp, url: string): Promise<void> {
  await cdp.send("Page.navigate", { url });
  await waitLoad(cdp);
}

async function reload(cdp: Cdp): Promise<void> {
  await cdp.send("Page.reload", { ignoreCache: false });
  await waitLoad(cdp);
}

interface NetworkCollector {
  reset: () => void;
  scripts: () => ScriptInfo[];
  pending: () => number;
}

function collectNetwork(cdp: Cdp): NetworkCollector {
  let requests = new Map<string, { url: string; type: string; initiator: string | null }>();
  let encoded = new Map<string, number>();
  let pendingCount = 0;

  cdp.on("Network.requestWillBeSent", (params) => {
    const p = params as {
      requestId: string;
      type: string;
      request: { url: string };
      initiator?: { type?: string };
    };
    requests.set(p.requestId, {
      url: p.request.url,
      type: p.type,
      initiator: p.initiator?.type ?? null,
    });
    pendingCount += 1;
  });
  cdp.on("Network.loadingFinished", (params) => {
    const p = params as { requestId: string; encodedDataLength: number };
    encoded.set(p.requestId, p.encodedDataLength);
    pendingCount = Math.max(0, pendingCount - 1);
  });
  cdp.on("Network.loadingFailed", () => {
    pendingCount = Math.max(0, pendingCount - 1);
  });

  return {
    reset: () => {
      requests = new Map();
      encoded = new Map();
      pendingCount = 0;
    },
    scripts: () =>
      [...requests.entries()]
        .filter(([, request]) => request.type === "Script")
        .map(([id, request]) => ({
          url: request.url,
          bytes: encoded.get(id) ?? 0,
          initiator: request.initiator,
        }))
        .sort((a, b) => b.bytes - a.bytes),
    pending: () => pendingCount,
  };
}

function rechartsChunks(scripts: ScriptInfo[]): ScriptInfo[] {
  const chunksDir = path.join(PROJECT_ROOT, "apps/web/.next/static/chunks");
  return scripts.filter((script) => {
    const name = path.basename(new URL(script.url).pathname);
    const file = path.join(chunksDir, name);
    if (!existsSync(file)) return false;
    return readFileSync(file, "utf8").includes("recharts");
  });
}

async function measurePage(
  cdp: Cdp,
  url: string,
  runs: number,
): Promise<{
  cold: LcpSample | null;
  warm: {
    runs: LcpSample[];
    medianMs: number | null;
    elementConsistent: boolean;
    coldMatchesWarm: boolean;
    elements: string[];
  };
  scripts: ScriptInfo[];
  totalScriptBytes: number;
  recharts: ScriptInfo[];
}> {
  const network = collectNetwork(cdp);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  network.reset();
  await navigate(cdp, url);
  const coldScripts = network.scripts();
  await waitForText(cdp, "口径", 10_000);
  await waitForNetworkIdle(network, 500, 10_000);
  await sleep(1_000);
  const cold = await readLcp(cdp);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });

  const warm: LcpSample[] = [];
  for (let i = 0; i < runs; i += 1) {
    network.reset();
    await reload(cdp);
    await waitForText(cdp, "口径", 10_000);
    await waitForNetworkIdle(network, 500, 10_000);
    await sleep(1_000);
    const sample = await readLcp(cdp);
    if (sample) warm.push(sample);
  }

  const elementKeys = warm.map((sample) => `${sample.tag}|${sample.text}`);
  const elementConsistent =
    warm.length > 0 && new Set(elementKeys).size === 1;
  const coldMatchesWarm =
    cold !== null &&
    warm.length > 0 &&
    cold.tag === warm[0]?.tag &&
    cold.text === warm[0]?.text;

  return {
    cold,
    warm: {
      runs: warm,
      medianMs: median(warm.map((sample) => sample.ms)),
      elementConsistent,
      coldMatchesWarm,
      elements: elementKeys,
    },
    scripts: coldScripts,
    totalScriptBytes: coldScripts.reduce((sum, script) => sum + script.bytes, 0),
    recharts: rechartsChunks(coldScripts),
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  mkdirSync(OUT_DIR, { recursive: true });

  const ttfbOverview = measureTtfb(`${args.base}/overview`);
  const ttfbTrend = measureTtfb(`${args.base}/trend`);

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-t54-chrome-${process.pid}`,
  );
  rmSync(userDataDir, { recursive: true, force: true });
  mkdirSync(userDataDir, { recursive: true });
  const chromeBin = resolveChromeBinary();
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
    const cdp = new Cdp(ws);

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "dark" }],
    });
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: LCP_SCRIPT,
    });

    const overview = await measurePage(cdp, `${args.base}/overview`, args.runs);
    const trend = await measurePage(cdp, `${args.base}/trend`, args.runs);
    const settings = await measurePage(cdp, `${args.base}/settings`, args.runs);
    const reader = await measurePage(cdp, `${args.base}${READER_PATH}`, args.runs);

    const gateChecks: Array<{
      name: string;
      actual: number | null;
      budget: number;
    }> = [
      {
        name: "ttfb.overview.medianMs",
        actual: ttfbOverview.medianMs,
        budget: PERF_BUDGET.ttfbMs,
      },
      {
        name: "ttfb.trend.medianMs",
        actual: ttfbTrend.medianMs,
        budget: PERF_BUDGET.ttfbMs,
      },
      {
        name: "lcp.overview.coldMs",
        actual: overview.cold?.ms ?? null,
        budget: PERF_BUDGET.lcpMs,
      },
      {
        name: "lcp.trend.coldMs",
        actual: trend.cold?.ms ?? null,
        budget: PERF_BUDGET.lcpMs,
      },
      {
        name: "lcp.reader.coldMs",
        actual: reader.cold?.ms ?? null,
        budget: PERF_BUDGET.lcpMs,
      },
      {
        name: "reader.totalScriptBytes",
        actual: reader.totalScriptBytes,
        budget: PERF_BUDGET.readerScriptBytes,
      },
    ];
    const gateFailed = gateChecks.filter(
      (check) => check.actual === null || check.actual > check.budget,
    );

    const result = {
      generatedAt: new Date().toISOString(),
      base: args.base,
      runs: args.runs,
      ttfb: {
        overview: ttfbOverview,
        trend: ttfbTrend,
      },
      lcp: {
        overview,
        trend,
        settings,
      },
      reader: {
        path: READER_PATH,
        cold: reader.cold,
        warm: reader.warm,
        totalScriptBytes: reader.totalScriptBytes,
        scripts: reader.scripts.map((script) => script.url),
      },
      chartChunks: {
        settingsHasRecharts: settings.recharts.length > 0,
        overviewHasRecharts: overview.recharts.length > 0,
        trendHasRecharts: trend.recharts.length > 0,
        settingsScripts: settings.scripts.map((script) => script.url),
        overviewRecharts: overview.recharts,
        trendRecharts: trend.recharts,
      },
      gate: {
        enabled: args.gate,
        budget: PERF_BUDGET,
        checks: gateChecks.map((check) => ({
          ...check,
          ok: check.actual !== null && check.actual <= check.budget,
        })),
      },
    };

    const file = path.join(OUT_DIR, "perf.json");
    let existing: Record<string, unknown> = {};
    if (existsSync(file)) {
      try {
        existing = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      } catch {
        existing = {};
      }
    }
    existing[args.label] = result;
    writeFileSync(file, `${JSON.stringify(existing, null, 2)}\n`);

    console.log(JSON.stringify(result, null, 2));
    console.log("");
    for (const check of gateChecks) {
      const ok = check.actual !== null && check.actual <= check.budget;
      console.log(
        `${ok ? "✓" : "✗"} ${check.name.padEnd(28)} ` +
          `${check.actual === null ? "-" : check.actual.toFixed(1)} / ${check.budget}`,
      );
    }
    console.log(
      `gate: ${gateChecks.length - gateFailed.length}/${gateChecks.length} passed` +
        (args.gate ? "" : "（--no-gate，仅采样）"),
    );
    if (args.gate && gateFailed.length > 0) process.exitCode = 1;
    console.log(`\nperf.json: ${path.relative(PROJECT_ROOT, file)}`);
    ws.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(
      () => undefined,
    );
  } finally {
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
