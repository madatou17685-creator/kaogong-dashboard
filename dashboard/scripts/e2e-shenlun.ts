#!/usr/bin/env node
/**
 * Batch 3 申论工坊核心回归 E2E（CDP，零新增依赖，强制隔离临时学习库）。
 *
 * 用法：
 *   KG_LEARNING_DB_PATH=/tmp/kg-e2e-shenlun.db npm run e2e:shenlun -- \
 *     --base=http://127.0.0.1:3199 --out=/tmp/e2e-shenlun.json
 *
 * 覆盖：
 *  1. 整卷模考 Q1 写入 60 字保存 → 切 Q2 → 回 Q1 原样回显（URL 保留 mode=exam&session=）
 *  2. 纸笔手写模式打印空白格纸按钮可见
 *  3. 第 12 讲大作文 0 关键词跑题禁解锁、放弃盲测勾满 5 项仍禁过关
 *  4. 1,000+ 字大作文连续输入响应流畅度（验证拆分后计时隔离与 useDeferredValue 无回归）
 *  5. /shenlun/arsenal 首屏控件 < 100、分页加载更多、公文 5 档动态加载、闪卡原子 upsertArsenalSrsCard
 *  6. /shenlun/learn/sl-03-summary-single 示范剧场步骤 1→4 切换与 0 console error
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { openLearningWriter } from "@kg/db";
import {
  CDP_VIEWPORT_DESKTOP,
  assertIsolatedLearningDbPath,
  resolveChromeBinary,
} from "./cdp-common.ts";

interface Args {
  base: string;
  out: string;
}

interface StepResult {
  name: string;
  pass: boolean;
  detail: string;
}

function parseArgs(argv: string[]): Args {
  let base = "http://127.0.0.1:3199";
  let out = "/tmp/e2e-shenlun.json";
  for (const arg of argv) {
    if (arg.startsWith("--base=")) base = arg.slice(7).replace(/\/+$/u, "");
    else if (arg.startsWith("--out=")) out = arg.slice(6);
  }
  return { base, out };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

class Cdp {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  private listeners = new Map<string, Set<(p: unknown) => void>>();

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
        const set = this.listeners.get(msg.method);
        if (set) for (const fn of set) fn(msg.params);
      }
    });
  }

  send<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method: string, fn: (p: unknown) => void): () => void {
    const set = this.listeners.get(method) ?? new Set();
    set.add(fn);
    this.listeners.set(method, set);
    return () => set.delete(fn);
  }
}

async function waitForChrome(userDataDir: string): Promise<number> {
  const portFile = path.join(userDataDir, "DevToolsActivePort");
  for (let i = 0; i < 150; i += 1) {
    if (existsSync(portFile)) {
      const port = Number(readFileSync(portFile, "utf8").trim().split("\n")[0]);
      if (Number.isInteger(port) && port > 0) return port;
    }
    await sleep(100);
  }
  throw new Error("Chrome 未写出 DevToolsActivePort");
}

async function evalJs<T>(cdp: Cdp, expression: string): Promise<T> {
  const res = await cdp.send<{
    result?: { value?: T };
    exceptionDetails?: unknown;
  }>("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`JS 执行异常：${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value as T;
}

async function navigate(cdp: Cdp, url: string): Promise<void> {
  await cdp.send("Page.navigate", { url });
  for (let i = 0; i < 150; i += 1) {
    const ready = await evalJs<string>(cdp, "document.readyState").catch(() => "loading");
    if (ready === "complete") break;
    await sleep(100);
  }
  await sleep(1000);
}

async function waitForSelector(cdp: Cdp, selector: string, timeoutMs = 12_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const exists = await evalJs<boolean>(
      cdp,
      `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
    );
    if (exists) return;
    await sleep(150);
  }
  throw new Error(`等待选择器超时：${selector}`);
}

async function setTextareaValue(cdp: Cdp, selector: string, value: string): Promise<void> {
  await evalJs(
    cdp,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error("missing textarea: " + ${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      el.focus();
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    })()`,
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const dbPath = assertIsolatedLearningDbPath("e2e-shenlun");
  // 确保学习库存在且迁移至最新 schema（不触碰真实库）
  const initDb = openLearningWriter(dbPath);
  initDb.close();

  const chromeBin = resolveChromeBinary();
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), "kg-e2e-sl-"));
  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  const consoleErrors: string[] = [];
  const pageExceptions: string[] = [];
  const steps: StepResult[] = [];
  const arsenalSrsActions: string[] = [];
  let ws: WebSocket | null = null;

  try {
    const port = await waitForChrome(userDataDir);
    const target = (await fetch(
      `http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`,
      { method: "PUT" },
    ).then((r) => r.json())) as { webSocketDebuggerUrl: string; id: string };

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws!.addEventListener("open", () => resolve(), { once: true });
      ws!.addEventListener("error", () => reject(new Error("CDP 连接失败")), { once: true });
    });
    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: CDP_VIEWPORT_DESKTOP.width,
      height: CDP_VIEWPORT_DESKTOP.height,
      deviceScaleFactor: CDP_VIEWPORT_DESKTOP.dpr,
      mobile: false,
    });

    cdp.on("Runtime.consoleAPICalled", (p) => {
      const evt = p as { type?: string; args?: Array<{ value?: unknown; description?: string }> };
      if (evt.type === "error") {
        const msg = (evt.args ?? []).map((a) => String(a.value ?? a.description ?? "")).join(" ");
        consoleErrors.push(msg);
      }
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      const evt = p as { exceptionDetails?: { text?: string } };
      pageExceptions.push(evt.exceptionDetails?.text ?? JSON.stringify(p));
    });
    cdp.on("Network.requestWillBeSent", (p) => {
      const evt = p as { request?: { url?: string; postData?: string } };
      const url = evt.request?.url ?? "";
      const body = evt.request?.postData ?? "";
      if (url.includes("/api/shenlun") && body.includes("upsertArsenalSrsCard")) {
        arsenalSrsActions.push(body);
      }
    });

    // 1. 整卷模考 Q1 保存 → 切 Q2 → 回 Q1 回显
    const startRes = await fetch(`${args.base}/api/shenlun`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: args.base },
      body: JSON.stringify({
        action: "startPaperSession",
        paperId: "jiangsu-a-2025",
        province: "jiangsu-a",
        examMode: true,
        durationLimitSec: 9000,
      }),
    });
    if (!startRes.ok) throw new Error(`启动模考失败 HTTP ${startRes.status}`);
    const { session } = (await startRes.json()) as { session: { id: string } };
    const q1Text =
      "一、优化产业布局，推动传统制造业向数字化绿色化转型升级；二、完善人才引育机制，打造高水平科创平台，持续提升公共服务效能。";
    await navigate(
      cdp,
      `${args.base}/shenlun/q/jiangsu-a-2025/q1?mode=exam&session=${encodeURIComponent(session.id)}`,
    );
    await waitForSelector(cdp, "[data-shenlun-editor] textarea");
    await setTextareaValue(cdp, "[data-shenlun-editor] textarea", q1Text);
    await sleep(300);
    await evalJs(
      cdp,
      `(() => {
        const btns = [...document.querySelectorAll("button")];
        const saveBtn = btns.find((b) => b.textContent && b.textContent.includes("保存本题答卷"));
        if (!saveBtn) throw new Error("未找到保存本题答卷按钮");
        saveBtn.click();
      })()`,
    );
    await sleep(1200);
    // 切 Q2
    await evalJs(
      cdp,
      `(() => {
        const links = [...document.querySelectorAll("[data-shenlun-exam-card] a")];
        const q2 = links.find((a) => a.textContent && a.textContent.includes("Q2"));
        if (!q2) throw new Error("未找到 Q2 答题卡链接");
        q2.click();
      })()`,
    );
    await sleep(1800);
    const q2Url = await evalJs<string>(cdp, "location.href");
    // 切回 Q1
    await evalJs(
      cdp,
      `(() => {
        const links = [...document.querySelectorAll("[data-shenlun-exam-card] a")];
        const q1 = links.find((a) => a.textContent && a.textContent.includes("Q1"));
        if (!q1) throw new Error("未找到 Q1 答题卡链接");
        q1.click();
      })()`,
    );
    await sleep(1800);
    await waitForSelector(cdp, "[data-shenlun-editor] textarea");
    const backState = await evalJs<{ url: string; value: string }>(
      cdp,
      `({ url: location.href, value: document.querySelector("[data-shenlun-editor] textarea")?.value ?? "" })`,
    );
    const examOk =
      q2Url.includes("mode=exam") &&
      q2Url.includes(`session=${session.id}`) &&
      backState.url.includes("mode=exam") &&
      backState.url.includes(`session=${session.id}`) &&
      backState.value === q1Text;
    steps.push({
      name: "整卷模考 Q1→Q2→Q1 回显与 URL 透传",
      pass: examOk,
      detail: examOk
        ? `Q1 原样回显 ${backState.value.length} 字，URL 保留 mode=exam&session=`
        : JSON.stringify({ q2Url, backUrl: backState.url, len: backState.value.length }),
    });
    // 放弃测试会话清理状态
    await fetch(`${args.base}/api/shenlun`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: args.base },
      body: JSON.stringify({
        action: "finishPaperSession",
        sessionId: session.id,
        outcome: "abandon",
      }),
    });

    // 2. 纸笔手写模式打印空白格纸按钮可见
    await navigate(cdp, `${args.base}/shenlun/q/guangdong-shishi-2026/q1`);
    await waitForSelector(cdp, "[data-shenlun-paper-medium-btn]");
    await evalJs(
      cdp,
      `document.querySelector("[data-shenlun-paper-medium-btn]").click()`,
    );
    await sleep(400);
    const printBtnInfo = await evalJs<{ visible: boolean; text: string }>(
      cdp,
      `(() => {
        const el = document.querySelector("[data-shenlun-print-grid-btn]");
        if (!el) return { visible: false, text: "" };
        const r = el.getBoundingClientRect();
        return { visible: r.width > 0 && r.height > 0, text: (el.textContent || "").trim() };
      })()`,
    );
    steps.push({
      name: "纸笔手写模式打印空白格纸按钮可见",
      pass: printBtnInfo.visible && printBtnInfo.text.includes("打印空白格纸"),
      detail: JSON.stringify(printBtnInfo),
    });

    // 3. 第 12 讲大作文 0 关键词跑题禁过关
    await navigate(
      cdp,
      `${args.base}/shenlun/learn/sl-12-essay-thesis-subpoints?tab=practice`,
    );
    await waitForSelector(cdp, "[data-guided-practice-v5]");
    // 切至第 2 步写稿
    await evalJs(
      cdp,
      `(() => {
        const tabs = [...document.querySelectorAll("[role='tab']")];
        const step2 = tabs.find((t) => t.textContent && t.textContent.includes("写稿与三层反馈"));
        if (!step2) throw new Error("未找到第 2 步 tab");
        step2.click();
      })()`,
    );
    await waitForSelector(cdp, "[data-shenlun-editor] textarea");
    const offTopicEssay =
      "农村生活垃圾分类是改善人居环境的重要抓手。近年来各地推广分类垃圾桶、建立保洁员日常巡查队伍、开展村民宣传动员，有效减少了白色污染和露天焚烧，村容村貌显著改善。同时通过定期评选卫生示范户激发群众参与热情，让绿色低碳生活理念深入千家万户，为乡村生态宜居奠定坚实基础。";
    await setTextareaValue(cdp, "[data-shenlun-editor] textarea", offTopicEssay);
    await sleep(300);
    await evalJs(
      cdp,
      `(() => {
        const btn = [...document.querySelectorAll("button")].find((b) =>
          b.textContent && b.textContent.includes("提交成稿"),
        );
        if (!btn) throw new Error("未找到提交成稿按钮");
        btn.click();
      })()`,
    );
    await waitForSelector(cdp, "[data-guided-first-attempt-blocked]");
    await evalJs(
      cdp,
      `document.querySelector("[data-abandon-blind-reveal-btn]").click()`,
    );
    await waitForSelector(cdp, "[data-guided-pass-gate]");
    // 勾选全部自查项后确认过关按钮仍为 disabled
    await evalJs(
      cdp,
      `document.querySelectorAll("[data-guided-feedback-layers] input[type='checkbox']").forEach((el) => {
        if (!el.closest("[data-guided-pass-gate]") && !el.checked) el.click();
      })`,
    );
    await sleep(300);
    const passBtnDisabled = await evalJs<boolean>(
      cdp,
      `Boolean(document.querySelector("[data-confirm-guided-pass-btn]")?.disabled)`,
    );
    steps.push({
      name: "第 12 讲大作文 0 关键词跑题禁解锁与禁过关",
      pass: passBtnDisabled,
      detail: `首答已拦截，放弃盲测并勾满自查后 confirmBtn.disabled=${passBtnDisabled}`,
    });

    // 4. 1,000+ 字大作文连续输入流畅度
    await navigate(cdp, `${args.base}/shenlun/q/guangdong-shishi-2026/q3`);
    await waitForSelector(cdp, "[data-shenlun-editor] textarea");
    const longEssay =
      "以科技自立自强筑牢高质量发展根基。高质量发展不是抽象口号，而是落实在产业链每一处关键节点的跃升之中。" +
      "当前新一轮科技革命和产业变革深入演进，唯有把核心技术牢牢掌握在自己手中，打通基础研究到成果转化的堵点，才能在激烈竞争中赢得主动。".repeat(
        17,
      );
    await setTextareaValue(cdp, "[data-shenlun-editor] textarea", longEssay);
    await sleep(500);
    const typingPerf = await evalJs<{ len: number; avgMs: number; maxMs: number }>(
      cdp,
      `(() => {
        const el = document.querySelector("[data-shenlun-editor] textarea");
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
        const times = [];
        let val = el.value;
        for (let i = 0; i < 15; i += 1) {
          val += "实";
          const t0 = performance.now();
          setter.call(el, val);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          times.push(performance.now() - t0);
        }
        const sum = times.reduce((a, b) => a + b, 0);
        return {
          len: val.length,
          avgMs: Math.round((sum / times.length) * 100) / 100,
          maxMs: Math.round(Math.max(...times) * 100) / 100,
        };
      })()`,
    );
    steps.push({
      name: "1,000+ 字大作文连续输入响应流畅度",
      pass: typingPerf.len >= 1000 && typingPerf.avgMs < 50,
      detail: `len=${typingPerf.len}字, avg=${typingPerf.avgMs}ms/字, max=${typingPerf.maxMs}ms`,
    });

    // 5. /shenlun/arsenal 瘦身、分页、动态公文图鉴、原子 SRS
    await navigate(cdp, `${args.base}/shenlun/arsenal`);
    await waitForSelector(cdp, "[data-arsenal-built-in-grid]");
    const arsenalStats = await evalJs<{ cards: number; controls: number }>(
      cdp,
      `(() => {
        const cards = document.querySelectorAll("[data-arsenal-card]").length;
        const sel = "a[href],button,input:not([type='hidden']),select,textarea,summary,[role='button'],[role='tab']";
        const controls = [...document.querySelectorAll(sel)].filter((el) => {
          if (el.closest(".sr-only,[hidden],[aria-hidden='true']")) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }).length;
        return { cards, controls };
      })()`,
    );
    await evalJs(cdp, `document.querySelector("[data-arsenal-load-more]").click()`);
    await sleep(300);
    const afterLoadMoreCards = await evalJs<number>(
      cdp,
      `document.querySelectorAll("[data-arsenal-card]").length`,
    );
    // 切换公文 5 档格纸验证 dynamic import
    await evalJs(
      cdp,
      `(() => {
        const btn = [...document.querySelectorAll("button")].find((b) =>
          b.textContent && b.textContent.includes("公文 5 档格纸"),
        );
        if (!btn) throw new Error("未找到公文 5 档格纸按钮");
        btn.click();
      })()`,
    );
    await sleep(1200);
    const gongwenLoaded = await evalJs<boolean>(
      cdp,
      `document.body.innerText.includes("标题") && document.body.innerText.includes("落款")`,
    );
    // 切高 ROI 默写并评分一次
    await evalJs(
      cdp,
      `(() => {
        const btn = [...document.querySelectorAll("button")].find((b) =>
          b.textContent && b.textContent.includes("高 ROI 默写"),
        );
        if (!btn) throw new Error("未找到高 ROI 默写按钮");
        btn.click();
      })()`,
    );
    await waitForSelector(cdp, "[data-arsenal-flip-btn]");
    await evalJs(cdp, `document.querySelector("[data-arsenal-flip-btn]").click()`);
    await waitForSelector(cdp, "[data-arsenal-rate-btn='good']");
    await evalJs(cdp, `document.querySelector("[data-arsenal-rate-btn='good']").click()`);
    await sleep(600);
    const arsenalPass =
      arsenalStats.cards === 16 &&
      arsenalStats.controls < 100 &&
      afterLoadMoreCards > arsenalStats.cards &&
      gongwenLoaded &&
      arsenalSrsActions.length >= 1;
    steps.push({
      name: "/shenlun/arsenal 分页瘦身 + 动态格纸 + 原子 SRS",
      pass: arsenalPass,
      detail: `initialCards=${arsenalStats.cards}, initialControls=${arsenalStats.controls}, afterLoadMore=${afterLoadMoreCards}, gongwenLoaded=${gongwenLoaded}, atomicSrsCalls=${arsenalSrsActions.length}`,
    });

    // 6. /shenlun/learn/sl-03-summary-single 示范剧场步骤 1→4
    await navigate(cdp, `${args.base}/shenlun/learn/sl-03-summary-single`);
    await waitForSelector(cdp, "[data-worked-theater]");
    let theaterStepsOk = true;
    for (const label of ["② 读材留点砍噪", "③ 加工与红笔升格", "④ 25格成品溯源"]) {
      await evalJs(
        cdp,
        `(() => {
          const btn = [...document.querySelectorAll("[data-worked-theater] [role='tab']")].find((b) =>
            b.textContent && b.textContent.includes(${JSON.stringify(label)}),
          );
          if (!btn) throw new Error("未找到剧场步骤 tab: " + ${JSON.stringify(label)});
          btn.click();
        })()`,
      );
      await sleep(250);
    }
    theaterStepsOk = await evalJs<boolean>(
      cdp,
      `document.body.innerText.includes("采分点反向溯源")`,
    );
    steps.push({
      name: "/shenlun/learn/sl-03 示范剧场步骤 1→4",
      pass: theaterStepsOk,
      detail: `steps1to4=${theaterStepsOk}`,
    });

    // 控制台 0 报错核验
    const zeroErrors = consoleErrors.length === 0 && pageExceptions.length === 0;
    steps.push({
      name: "全程控制台 0 报错 & 0 未捕获异常",
      pass: zeroErrors,
      detail: zeroErrors
        ? "consoleErrors=0, pageExceptions=0"
        : JSON.stringify({ consoleErrors, pageExceptions }),
    });

    mkdirSync(path.dirname(args.out), { recursive: true });
    writeFileSync(
      args.out,
      `${JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          base: args.base,
          steps,
          consoleErrors,
          pageExceptions,
        },
        null,
        2,
      )}\n`,
    );

    for (const s of steps) {
      console.log(`${s.pass ? "✓" : "✗"} ${s.name} — ${s.detail}`);
    }
    if (steps.some((s) => !s.pass)) {
      process.exitCode = 1;
    }

    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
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
  console.error(`✗ e2e-shenlun failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
