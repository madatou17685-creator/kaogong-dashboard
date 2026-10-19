import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 代码根目录（dashboard/）。
 * 本文件位于 dashboard/packages/fenbi/src/config.ts → 向上三级即 dashboard/。
 */
export const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

/** 解析相对路径：优先当作 dashboard/ 下的相对路径，绝对路径原样返回 */
export function resolveFromRoot(p: string): string {
  return path.isAbsolute(p) ? p : path.join(PROJECT_ROOT, p);
}

/** 粉笔各服务域名 */
export const HOSTS = {
  tiku: "https://tiku.fenbi.com",
  login: "https://login.fenbi.com",
  ke: "https://ke.fenbi.com",
} as const;

/** 粉笔 Web 端公共查询参数 */
export const COMMON_PARAMS: Record<string, string> = {
  app: "web",
  kav: "131",
  av: "134",
  hav: "128",
  version: "3.0.0.0",
  gav: "2",
  apcId: "0",
  deviceId: process.env.FENBI_DEVICE_ID ?? "v1_3895gfdhbp86o_ffbe",
};

export const USER_AGENT =
  process.env.FENBI_USER_AGENT ??
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

/** 登录态错误：需要用户更新 cookie */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * 从文本中解析 cookie 字符串。
 * 支持几种常见粘贴格式：
 *  1. 纯 cookie："a=b; c=d"
 *  2. 带前缀："Cookie: a=b; c=d"
 *  3. DevTools「Copy as cURL」整段（自动截取 -b / --cookie / cookie: 头）
 *  4. DevTools「Copy as fetch」整段
 */
function parseCookie(raw: string): string {
  // 先剔除注释行（# 开头），避免示例/说明文字干扰
  let s = raw
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .join(" ");

  // curl 的 -b '...' / --cookie '...'
  const flag = /(?:--cookie|-b)[=\s]+(['"])([^'"]+)\1/i.exec(s);
  if (flag) return (flag[2] ?? "").replace(/\s+/g, " ").trim();

  // 请求头 / fetch 调用中的 cookie: ...（取到引号、反斜杠或换行为止）
  const idx = s.toLowerCase().indexOf("cookie:");
  if (idx !== -1) {
    s = s.slice(idx + "cookie:".length);
    const cut = s.search(/['"\\\r\n]/);
    if (cut !== -1) s = s.slice(0, cut);
  }

  return s.replace(/\s+/g, " ").trim();
}

/**
 * 读取登录 cookie。
 * 优先级：FENBI_COOKIE 环境变量 → FENBI_COOKIE_FILE 指向的文件 → dashboard/.secrets/cookie.txt
 * 每次调用时读取，更新 cookie 后无需重启服务。
 */
export function loadCookie(): string {
  const fromEnv = process.env.FENBI_COOKIE;
  if (fromEnv && fromEnv.trim()) {
    const parsed = parseCookie(fromEnv);
    if (parsed) return parsed;
  }

  const file = process.env.FENBI_COOKIE_FILE
    ? resolveFromRoot(process.env.FENBI_COOKIE_FILE)
    : path.join(PROJECT_ROOT, ".secrets", "cookie.txt");

  if (!existsSync(file)) {
    throw new AuthError(
      `未找到 cookie 文件：${file}。请把粉笔 Cookie 保存到该文件（chmod 600）。`,
    );
  }

  const raw = readFileSync(file, "utf8");
  const cookie = parseCookie(raw);
  if (!cookie) {
    throw new AuthError(`cookie 文件内容为空或无法解析：${file}。`);
  }
  return cookie;
}
