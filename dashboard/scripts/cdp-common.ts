/**
 * CDP 脚手架共享配置与工具（P1-21 / P1-23 / P2-15）：
 *   - 统一默认目标地址（http://127.0.0.1:3108）
 *   - 跨平台 Chrome / Chromium 探测（macOS / Linux / Windows + CHROME_BIN 覆盖）
 *   - 统一视口尺寸预设与上限
 *   - 写操作 E2E 的隔离学习库路径强校验（禁止污染真实 data/learning.db）
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";

export const DEFAULT_CDP_BASE = "http://127.0.0.1:3108";

/** 截图/巡检视口上限（放宽原 1536 上限以覆盖 1920 宽屏与长页） */
export const MAX_CDP_VIEWPORT_WIDTH = 1920;
export const MAX_CDP_VIEWPORT_HEIGHT = 16384;

export interface CdpViewport {
  width: number;
  height: number;
  dpr: number;
}

export const CDP_VIEWPORT_MOBILE: CdpViewport = {
  width: 390,
  height: 844,
  dpr: 2,
};

export const CDP_VIEWPORT_TABLET: CdpViewport = {
  width: 768,
  height: 1024,
  dpr: 1,
};

export const CDP_VIEWPORT_DESKTOP: CdpViewport = {
  width: 1440,
  height: 900,
  dpr: 1,
};

const MAC_CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
];

const LINUX_CANDIDATES = [
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
];

const LINUX_COMMANDS = [
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
];

const WIN_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

function which(cmd: string): string | null {
  try {
    const out = execFileSync("which", [cmd], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out && existsSync(out) ? out : null;
  } catch {
    return null;
  }
}

/**
 * 跨平台探测可用 Chrome/Chromium 可执行文件路径。
 * 优先使用 CHROME_BIN 环境变量；未找到时抛出可读错误。
 */
export function resolveChromeBinary(): string {
  const envBin = process.env.CHROME_BIN?.trim();
  if (envBin) {
    if (existsSync(envBin)) return envBin;
    throw new Error(`CHROME_BIN 指向的路径不存在：${envBin}`);
  }

  const platform = process.platform;
  const candidates =
    platform === "darwin"
      ? MAC_CANDIDATES
      : platform === "win32"
        ? WIN_CANDIDATES
        : LINUX_CANDIDATES;

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  if (platform === "linux" || platform === "darwin") {
    for (const cmd of LINUX_COMMANDS) {
      const found = which(cmd);
      if (found) return found;
    }
  }

  throw new Error(
    `未找到可用的 Chrome / Chromium 可执行文件（platform=${platform}），请通过 CHROME_BIN 环境变量指定路径。`,
  );
}

/**
 * 强制校验隔离 KG_LEARNING_DB_PATH，防止 E2E 脚本污染真实 dashboard/data/learning.db。
 */
export function assertIsolatedLearningDbPath(scriptName: string): string {
  const raw = process.env.KG_LEARNING_DB_PATH?.trim();
  if (!raw) {
    throw new Error(
      `${scriptName} 必须显式设置隔离 KG_LEARNING_DB_PATH（例如 KG_LEARNING_DB_PATH=/tmp/kaogong-e2e-learning.db），禁止在未隔离状态下执行写测试。`,
    );
  }
  const resolved = path.resolve(raw);
  const realDataDir = path.resolve(PROJECT_ROOT, "data");
  if (
    resolved === realDataDir ||
    resolved.startsWith(`${realDataDir}${path.sep}`)
  ) {
    throw new Error(
      `${scriptName} 拒绝使用真实数据目录下的 KG_LEARNING_DB_PATH（${resolved}）；请指向 /tmp/ 等临时目录。`,
    );
  }
  return resolved;
}
