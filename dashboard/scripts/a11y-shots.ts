#!/usr/bin/env node
/**
 * T5.6 证据截图 + 交互断言（CDP，无新增依赖）。
 *
 * 用法：
 *   npm run a11y:shots -- --base=http://127.0.0.1:3108
 *
 * 产出：
 *   docs/evidence/m5/t56/1440-skip-link.webp
 *   docs/evidence/m5/t56/1440-focus-ring-light.webp
 *   docs/evidence/m5/t56/1440-focus-ring-dark.webp
 *   docs/evidence/m5/t56/390-mobile-nav.webp
 *   docs/evidence/m5/t56/390-mobile-nav-focus.webp
 *   docs/evidence/m5/t56/interaction.json
 *   docs/evidence/m5/t54/settings-target-{1440,390}.webp（token 重截）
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

const CHROME =
  process.env.CHROME_BIN ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const T56_DIR = path.join(PROJECT_ROOT, "docs/evidence/m5/t56");
const T54_DIR = path.join(PROJECT_ROOT, "docs/evidence/m5/t54");

function parseArgs(argv: string[]): { base: string } {
  let base = "http://127.0.0.1:3108";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg?.startsWith("--base=")) base = arg.slice("--base=".length).replace(/\/+$/, "");
    else if (arg === "--base") {
      const value = argv[i + 1];
      if (!value) throw new Error("--base 需要一个 URL");
      base = value.replace(/\/+$/, "");
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log("用法：npm run a11y:shots -- [--base=<url>]");
      process.exit(0);
    } else if (arg) {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return { base };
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
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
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

async function setViewport(
  cdp: Cdp,
  width: number,
  height: number,
  dpr = 1,
): Promise<void> {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: width < 600,
  });
}

async function navigate(cdp: Cdp, base: string, route: string, theme: "light" | "dark"): Promise<void> {
  const loaded = waitForEvent(cdp, "Page.loadEventFired", 20_000);
  await cdp.send("Page.navigate", { url: `${base}${route}?t56=${theme}` });
  await loaded;
  await evaluate(
    cdp,
    `(() => {
      document.documentElement.classList.toggle("dark", ${theme === "dark"});
      try { localStorage.setItem("kg-theme", ${JSON.stringify(theme)}); } catch {}
      return document.fonts.ready.then(() => true);
    })()`,
  );
  await sleep(800);
}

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
  await sleep(60);
}

async function pressKey(cdp: Cdp, key: string, code: string, keyCode: number): Promise<void> {
  for (const type of ["rawKeyDown", "keyUp"]) {
    await cdp.send("Input.dispatchKeyEvent", {
      type,
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
  }
  await sleep(150);
}

const ACTIVE = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) {
    return { tag: "body", id: null, text: "", ariaLabel: null };
  }
  return {
    tag: el.tagName.toLowerCase(),
    id: el.id || null,
    text: (el.innerText || el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 60),
    ariaLabel: el.getAttribute("aria-label"),
  };
})()`;

const OUTLINE = `(() => {
  const style = getComputedStyle(document.activeElement);
  return {
    style: style.outlineStyle,
    width: style.outlineWidth,
    color: style.outlineColor,
    offset: style.outlineOffset,
  };
})()`;

async function active(cdp: Cdp): Promise<{
  tag: string;
  id: string | null;
  text: string;
  ariaLabel: string | null;
}> {
  return evaluate(cdp, ACTIVE);
}

async function screenshot(
  cdp: Cdp,
  file: string,
  fullPage = false,
  width = 1440,
  height = 900,
  dpr = 1,
): Promise<number> {
  let fullHeight = height;
  if (fullPage) {
    const metrics = await cdp.send<{
      cssContentSize?: { height: number };
      contentSize: { height: number };
    }>("Page.getLayoutMetrics");
    fullHeight = Math.min(
      Math.max(Math.ceil(metrics.cssContentSize?.height ?? metrics.contentSize.height), 1),
      20_000,
    );
    await setViewport(cdp, width, fullHeight, dpr);
    await sleep(300);
  }

  const shot = await cdp.send<{ data: string }>("Page.captureScreenshot", {
    format: "webp",
    quality: 80,
    fromSurface: true,
  });
  writeFileSync(file, Buffer.from(shot.data, "base64"));

  if (fullPage) {
    await setViewport(cdp, width, height, dpr);
    await sleep(200);
  }
  return fullHeight;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(CHROME)) throw new Error(`找不到 Chrome：${CHROME}`);
  mkdirSync(T56_DIR, { recursive: true });
  mkdirSync(T54_DIR, { recursive: true });

  const userDataDir = path.join(
    process.env.TMPDIR ?? "/tmp",
    `kg-t56-shots-${process.pid}`,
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

  const assertions: Array<{ name: string; pass: boolean; detail: unknown }> = [];
  const add = (name: string, pass: boolean, detail: unknown): void => {
    assertions.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(detail)}`);
  };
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
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "dark" }],
    });

    // 1) 1440 skip link：Tab 第一下出现，Enter 进 main
    await setViewport(cdp, 1440, 900);
    await navigate(cdp, args.base, "/overview", "light");
    await evaluate(cdp, "document.activeElement?.blur(); window.scrollTo(0,0); true");
    await pressTab(cdp);
    const skip = await active(cdp);
    add(
      "1440 Tab 第一下 = 跳到主内容",
      skip.tag === "a" && skip.text.includes("跳到主内容"),
      skip,
    );
    await screenshot(cdp, path.join(T56_DIR, "1440-skip-link.webp"));
    await pressKey(cdp, "Enter", "Enter", 13);
    const main = await active(cdp);
    add(
      "Enter 后焦点进入 main#main-content",
      main.tag === "main" && main.id === "main-content",
      main,
    );

    // 2) 1440 深浅焦点环：Tab 第二下落在侧栏「总览」
    for (const theme of ["light", "dark"] as const) {
      await navigate(cdp, args.base, "/overview", theme);
      await evaluate(cdp, "document.activeElement?.blur(); window.scrollTo(0,0); true");
      await pressTab(cdp);
      await pressTab(cdp);
      const focused = await active(cdp);
      add(
        `1440 ${theme} 焦点环落在侧栏链接`,
        focused.tag === "a" && focused.text.includes("总览"),
        focused,
      );
      await screenshot(cdp, path.join(T56_DIR, `1440-focus-ring-${theme}.webp`));

      for (let i = 0; i < 8; i += 1) await pressTab(cdp);
      const themeFocused = await active(cdp);
      const themeOutline = await evaluate<Record<string, string>>(cdp, OUTLINE);
      add(
        `1440 ${theme} ThemeToggle 焦点环`,
        themeFocused.ariaLabel === "切换主题" &&
          themeOutline.style !== "none" &&
          Number.parseFloat(themeOutline.width ?? "0") >= 2,
        { focused: themeFocused, outline: themeOutline },
      );

      await pressTab(cdp);
      const refreshFocused = await active(cdp);
      const refreshOutline = await evaluate<Record<string, string>>(cdp, OUTLINE);
      add(
        `1440 ${theme} RefreshButton 焦点环`,
        refreshFocused.ariaLabel === "立即同步" &&
          refreshOutline.style !== "none" &&
          Number.parseFloat(refreshOutline.width ?? "0") >= 2,
        { focused: refreshFocused, outline: refreshOutline },
      );
    }

    // DataTable 排序链接焦点环
    await navigate(cdp, args.base, "/modules", "light");
    await evaluate(cdp, "document.activeElement?.blur(); window.scrollTo(0,0); true");
    for (let i = 0; i < 12; i += 1) await pressTab(cdp);
    const sortFocused = await active(cdp);
    const sortOutline = await evaluate<Record<string, string>>(cdp, OUTLINE);
    add(
      "1440 light DataTable 排序链接焦点环",
      sortFocused.tag === "a" &&
        sortFocused.text.includes("↕") &&
        sortOutline.style !== "none" &&
        Number.parseFloat(sortOutline.width ?? "0") >= 2,
      { focused: sortFocused, outline: sortOutline },
    );

    // 3) 390 移动抽屉：打开聚焦关闭按钮，Tab 不跑出，Esc 回菜单按钮
    await setViewport(cdp, 390, 844, 2);
    await navigate(cdp, args.base, "/overview", "dark");
    const opened = await evaluate<boolean>(
      cdp,
      `(() => {
        const button = document.querySelector('[aria-label="打开导航"]');
        if (!button) return false;
        button.click();
        return true;
      })()`,
    );
    await sleep(300);
    const closeFocus = await active(cdp);
    add(
      "390 打开抽屉后焦点在关闭按钮",
      opened && closeFocus.ariaLabel === "关闭导航",
      closeFocus,
    );
    const aria = await evaluate<Record<string, unknown>>(
      cdp,
      `(() => {
        const panel = document.getElementById("mobile-nav");
        const button = document.querySelector('[aria-label="打开导航"]');
        return {
          role: panel?.getAttribute("role"),
          modal: panel?.getAttribute("aria-modal"),
          labelledby: panel?.getAttribute("aria-labelledby"),
          expanded: button?.getAttribute("aria-expanded"),
          controls: button?.getAttribute("aria-controls"),
          overlayFocusable: [...document.querySelectorAll('div[aria-hidden="true"]')].some(
            (el) => el.tabIndex >= 0
          ),
        };
      })()`,
    );
    add(
      "390 抽屉 ARIA（dialog/modal/labelledby/expanded/controls）",
      aria.role === "dialog" &&
        aria.modal === "true" &&
        aria.labelledby === "mobile-nav-title" &&
        aria.expanded === "true" &&
        aria.controls === "mobile-nav",
      aria,
    );
    await screenshot(cdp, path.join(T56_DIR, "390-mobile-nav.webp"));
    await pressTab(cdp);
    const drawerFocused = await active(cdp);
    add(
      "390 Tab 后焦点在抽屉内",
      drawerFocused.tag === "a" && (drawerFocused.text.length > 0),
      drawerFocused,
    );
    await screenshot(cdp, path.join(T56_DIR, "390-mobile-nav-focus.webp"));
    let stayed = true;
    for (let i = 0; i < 14; i += 1) {
      await pressTab(cdp);
      const inside = await evaluate<boolean>(
        cdp,
        `document.getElementById("mobile-nav")?.contains(document.activeElement) ?? false`,
      );
      if (!inside) stayed = false;
    }
    add("390 连续 Tab 14 次不跑出抽屉", stayed, { stayed });
    await pressKey(cdp, "Escape", "Escape", 27);
    const restored = await active(cdp);
    add(
      "390 Esc 后焦点回菜单按钮",
      restored.ariaLabel === "打开导航",
      restored,
    );
    const closed = await evaluate<boolean>(
      cdp,
      `document.getElementById("mobile-nav") === null`,
    );
    add("390 Esc 后抽屉关闭", closed, { closed });

    // 4) 考点抽屉复验（不重写，只验证）
    await setViewport(cdp, 1440, 900);
    await navigate(cdp, args.base, "/modules", "dark");
    const triggerText = await evaluate<string | null>(
      cdp,
      `(() => {
        const trigger = document.querySelector('[aria-haspopup="dialog"]');
        if (!trigger) return null;
        trigger.focus();
        trigger.click();
        return (trigger.getAttribute("aria-label") || trigger.textContent || "").trim();
      })()`,
    );
    await sleep(350);
    const kpClose = await active(cdp);
    add(
      "考点抽屉打开后焦点在关闭按钮",
      kpClose.ariaLabel === "关闭考点详情",
      kpClose,
    );
    let kpStayed = true;
    for (let i = 0; i < 18; i += 1) {
      await pressTab(cdp);
      const inside = await evaluate<boolean>(
        cdp,
        `document.getElementById("keypoint-drawer")?.contains(document.activeElement) ?? false`,
      );
      if (!inside) kpStayed = false;
    }
    add("考点抽屉 Tab 18 次不跑出", kpStayed, { kpStayed });
    await pressKey(cdp, "Escape", "Escape", 27);
    const kpRestored = await active(cdp);
    add(
      "考点抽屉 Esc 后焦点回触发按钮",
      kpRestored.tag === "button" && (kpRestored.ariaLabel || "").includes("查看考点详情"),
      { restored: kpRestored, triggerText },
    );

    // 5) t54 settings 两张全页截图（token 重截）
    await setViewport(cdp, 1440, 900);
    await navigate(cdp, args.base, "/settings", "dark");
    const h1440 = await screenshot(
      cdp,
      path.join(T54_DIR, "settings-target-1440.webp"),
      true,
      1440,
      900,
      1,
    );
    const m1440 = await evaluate<Record<string, number>>(
      cdp,
      `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })`,
    );
    add("t54 1440 scrollWidth===innerWidth", m1440.scrollWidth === m1440.innerWidth, {
      ...m1440,
      fullHeight: h1440,
    });

    await setViewport(cdp, 390, 844, 2);
    await navigate(cdp, args.base, "/settings", "dark");
    const h390 = await screenshot(
      cdp,
      path.join(T54_DIR, "settings-target-390.webp"),
      true,
      390,
      844,
      2,
    );
    const m390 = await evaluate<Record<string, number>>(
      cdp,
      `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })`,
    );
    add("t54 390 scrollWidth===innerWidth", m390.scrollWidth === m390.innerWidth, {
      ...m390,
      fullHeight: h390,
    });

    const passed = assertions.filter((item) => item.pass).length;
    writeFileSync(
      path.join(T56_DIR, "interaction.json"),
      `${JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          base: args.base,
          summary: { passed, total: assertions.length },
          assertions,
        },
        null,
        2,
      )}\n`,
    );
    console.log(`interaction: ${passed}/${assertions.length} passed`);
    if (passed !== assertions.length) process.exitCode = 1;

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
  console.error(`✗ a11y-shots failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
