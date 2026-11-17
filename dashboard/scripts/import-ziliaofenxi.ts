#!/usr/bin/env node
/**
 * 资料分析（小P）抓取器 —— T9.1
 *
 * 用法：
 *   npm run tutorial:import -- --page ziliaofenxi-c1-p3
 *   npm run tutorial:import -- --all
 *   npm run tutorial:import -- --page ziliaofenxi-c1-p3 --force
 *   npm run tutorial:import -- --all --dry-run
 *
 * 规则（任务书 §3）：
 *   - Bearer 认证，token 只从 .secrets/shanganla-auth.json 读取，绝不打印
 *   - 串行请求，间隔 1000ms
 *   - 429 / 5xx：指数退避 3 次（1s / 2s / 4s）
 *   - 401 / 403：立即停止，不重试、不绕过
 *   - 图片按 sha256 去重，页面 JSON 中所有 src 重写为 assets/{sha256}.{ext}
 *   - 404 图片记入 manifest.missingAssets，不阻断整批
 *
 * 输出（content/ziliaofenxi/，整体 gitignored）：
 *   outline.json / pages/{pageId}.json / assets/{sha256}.{ext} / manifest.json
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  RawPage,
  TutorialCounts,
} from "../packages/tutorial/src/raw-types.ts";
import {
  aggregateTutorialCounts,
  collectPageStats,
} from "../packages/tutorial/src/stats.ts";
import { applyContentPatches } from "./apply-content-patches.ts";
import { applyTutorialEnhancements } from "./apply-tutorial-enhancements.ts";

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

const API_ORIGIN = "https://client-api.shanganla.vip";
const TUTORIAL_KEY = "xingli/ziliaofenxi";
const TUTORIAL_SOURCE = "https://learn.shanganla.vip";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const CONTENT_ROOT = path.join(DASHBOARD_ROOT, "content", "ziliaofenxi");
const PAGES_DIR = path.join(CONTENT_ROOT, "pages");
const ASSETS_DIR = path.join(CONTENT_ROOT, "assets");
const OUTLINE_PATH = path.join(CONTENT_ROOT, "outline.json");
const MANIFEST_PATH = path.join(CONTENT_ROOT, "manifest.json");
const SECRET_PATH = path.join(
  DASHBOARD_ROOT,
  ".secrets",
  "shanganla-auth.json",
);

const REQUEST_GAP_MS = 1_000;
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000] as const;
const TIMEOUT_MS = 20_000;
const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".webp",
  ".avif",
]);

// ---------------------------------------------------------------------------
// 极简类型：只声明本脚本读到的字段；页面内容仍以原始 JSON 为准
// ---------------------------------------------------------------------------

interface Credentials {
  accessToken: string;
  expires: number;
}

interface OutlinePage {
  id: string;
  nodeId: string;
  title: string;
  accessLevel: string;
  accessible: boolean;
}

interface Outline {
  tutorial: { title: string; subtitle?: string | null; tutorialKey: string };
  defaultPageId: string;
  toc: unknown[];
  pages: OutlinePage[];
}

interface ApiEnvelope<T> {
  code: number;
  data: T;
  message?: string;
  success?: boolean;
}

interface PageEnvelope {
  page: RawPageLike;
}

interface RawPageLike {
  id: string;
  title: string;
  [key: string]: unknown;
}

interface MissingAsset {
  pageId: string;
  src: string;
  reason: string;
}

interface Manifest {
  source: string;
  tutorialKey: string;
  fetchedAt: string;
  outlinePageCount: number;
  importedPageCount: number;
  pages: string[];
  counts: TutorialCounts;
  missingAssets: MissingAsset[];
  hashes: { outline: string; pages: string; assets: string };
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

class AuthError extends Error {}

function sha256(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(message: string): void {
  console.log(message);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ---------------------------------------------------------------------------
// 参数
// ---------------------------------------------------------------------------

interface Args {
  pages: string[];
  all: boolean;
  force: boolean;
  dryRun: boolean;
  noPatch: boolean;
}

const HELP = [
  "用法：npm run tutorial:import -- [--page <id>]... [--all] [--force] [--dry-run] [--no-patch]",
  "",
  "  --page <id>   抓取单页，可重复",
  "  --all         抓取 outline 中全部可访问页面",
  "  --force       已存在的页面 / 资源也重新抓取",
  "  --dry-run     只打印计划，不发任何请求",
  "  --no-patch    不应用 content-patches（仅调试；正常导入必须打补丁）",
  "",
  "凭据：dashboard/.secrets/shanganla-auth.json（accessToken + expires）",
  "输出：dashboard/content/ziliaofenxi/（已 gitignore）",
].join("\n");

function parseArgs(argv: string[]): Args {
  const args: Args = {
    pages: [],
    all: false,
    force: false,
    dryRun: false,
    noPatch: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg === "--page") {
      const value = argv[i + 1];
      if (!value) throw new Error("--page 需要一个页面 id");
      args.pages.push(value);
      i += 1;
    } else if (arg.startsWith("--page=")) {
      args.pages.push(arg.slice("--page=".length));
    } else if (arg === "--all") {
      args.all = true;
    } else if (arg === "--force") {
      args.force = true;
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--no-patch") {
      args.noPatch = true;
    } else if (arg === "--help" || arg === "-h") {
      log(HELP);
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  if (args.all && args.pages.length > 0) {
    throw new Error("--all 与 --page 不能同时使用");
  }
  if (!args.all && args.pages.length === 0) {
    throw new Error(`必须指定 --page 或 --all\n\n${HELP}`);
  }
  return args;
}

// ---------------------------------------------------------------------------
// 凭据：只读取，绝不打印
// ---------------------------------------------------------------------------

function loadCredentials(): Credentials {
  if (!existsSync(SECRET_PATH)) {
    throw new Error(
      [
        "缺少凭据文件：dashboard/.secrets/shanganla-auth.json",
        "请重新登录 https://learn.shanganla.vip，把 learning_auth.accessToken 与 expires 写入该文件，然后 chmod 600。",
        "（脚本不会、也不应该从别处猜 token。）",
      ].join("\n"),
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(SECRET_PATH, "utf8"));
  } catch {
    throw new Error(
      "凭据文件不是合法 JSON：dashboard/.secrets/shanganla-auth.json",
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("凭据文件结构错误：需要 { accessToken, expires }");
  }

  const record = parsed as Record<string, unknown>;
  const accessToken = record.accessToken;
  const expires = record.expires;

  if (typeof accessToken !== "string" || accessToken.trim().length === 0) {
    throw new Error("凭据文件缺少非空 accessToken");
  }
  if (typeof expires !== "number" || !Number.isFinite(expires)) {
    throw new Error("凭据文件缺少有效的 expires 时间戳");
  }
  if (expires <= Date.now()) {
    throw new Error(
      `凭据已过期（expires=${new Date(expires).toISOString()}）。请重新登录 learn.shanganla.vip 并更新 .secrets/shanganla-auth.json。`,
    );
  }

  return { accessToken, expires };
}

// ---------------------------------------------------------------------------
// 限速 + 重试
// ---------------------------------------------------------------------------

let lastRequestAt = 0;

async function throttle(): Promise<void> {
  const wait = lastRequestAt + REQUEST_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

interface FetchOptions {
  allow404?: boolean;
}

async function fetchWithRetry(
  url: string,
  credentials: Credentials,
  options: FetchOptions = {},
): Promise<Response> {
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    await throttle();

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          Accept: "application/json, image/*, */*",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length) {
        const reason = error instanceof Error ? error.message : "network error";
        throw new Error(`网络请求失败：${url}（${reason}）`);
      }
      const delay = RETRY_DELAYS_MS[attempt] ?? 4_000;
      log(`  ! 网络异常，${delay}ms 后重试（${attempt + 1}/3）`);
      await sleep(delay);
      continue;
    }

    if (response.status === 401 || response.status === 403) {
      throw new AuthError(
        `认证失败（HTTP ${response.status}）：token 无效或已过期，请重新登录后更新 .secrets/shanganla-auth.json。`,
      );
    }

    if (response.ok) return response;
    if (options.allow404 && response.status === 404) return response;

    if (
      (response.status === 429 || response.status >= 500) &&
      attempt < RETRY_DELAYS_MS.length
    ) {
      const delay = RETRY_DELAYS_MS[attempt] ?? 4_000;
      log(`  ! HTTP ${response.status}，${delay}ms 后重试（${attempt + 1}/3）`);
      await sleep(delay);
      continue;
    }

    throw new Error(`请求失败：HTTP ${response.status} ${url}`);
  }

  throw new Error(`请求失败（重试耗尽）：${url}`);
}

async function fetchJson<T>(
  url: string,
  credentials: Credentials,
): Promise<T> {
  const response = await fetchWithRetry(url, credentials);
  const text = await response.text();
  let envelope: ApiEnvelope<T>;
  try {
    envelope = JSON.parse(text) as ApiEnvelope<T>;
  } catch {
    throw new Error(`响应不是合法 JSON：${url}`);
  }
  if (envelope.code !== 200 || !envelope.data) {
    throw new Error(
      `接口返回业务错误（code=${envelope.code}）：${envelope.message ?? "无 message"}`,
    );
  }
  return envelope.data;
}

// ---------------------------------------------------------------------------
// 目录 / 页面
// ---------------------------------------------------------------------------

function outlineUrl(): string {
  return `${API_ORIGIN}/api/tutorials/${TUTORIAL_KEY}/outline`;
}

function pageUrl(pageId: string): string {
  return `${API_ORIGIN}/api/tutorials/${TUTORIAL_KEY}/pages/${encodeURIComponent(pageId)}`;
}

function resolvePageId(pageId: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(pageId)) {
    throw new Error(`页面 id 非法：${pageId}`);
  }
  return pageId;
}

// ---------------------------------------------------------------------------
// 图片：收集 src / 下载 / 重写
// ---------------------------------------------------------------------------

function collectSrcValues(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSrcValues(item, out);
    return;
  }
  if (typeof value !== "object" || value === null) return;

  for (const [key, child] of Object.entries(value)) {
    if (key === "src" && typeof child === "string" && child.length > 0) {
      out.add(child);
    }
    collectSrcValues(child, out);
  }
}

function rewriteSrcValues(
  value: unknown,
  mapping: Map<string, string>,
): void {
  if (Array.isArray(value)) {
    for (const item of value) rewriteSrcValues(item, mapping);
    return;
  }
  if (typeof value !== "object" || value === null) return;

  for (const [key, child] of Object.entries(value)) {
    if (key === "src" && typeof child === "string") {
      const replacement = mapping.get(child);
      if (replacement) {
        (value as Record<string, unknown>)[key] = replacement;
        continue;
      }
    }
    rewriteSrcValues(child, mapping);
  }
}

function extFromSource(src: string): string | null {
  const url = new URL(src, API_ORIGIN);
  const ext = path.extname(url.pathname).toLowerCase();
  return IMAGE_EXTENSIONS.has(ext) ? ext : null;
}

async function importAssets(
  pageId: string,
  page: RawPageLike,
  credentials: Credentials,
  assetCache: Map<string, string>,
  missingAssets: MissingAsset[],
  force: boolean,
): Promise<void> {
  if (!existsSync(ASSETS_DIR)) mkdirSync(ASSETS_DIR, { recursive: true });

  const srcs = new Set<string>();
  collectSrcValues(page, srcs);

  const mapping = new Map<string, string>();

  for (const src of srcs) {
    if (src.startsWith("assets/")) {
      mapping.set(src, src);
      continue;
    }

    const cached = assetCache.get(src);
    if (cached) {
      mapping.set(src, cached);
      continue;
    }

    let absolute: URL;
    try {
      absolute = new URL(src, API_ORIGIN);
    } catch {
      missingAssets.push({ pageId, src, reason: "非法 URL" });
      continue;
    }

    if (absolute.origin !== API_ORIGIN) {
      missingAssets.push({ pageId, src, reason: "站外资源，未下载" });
      log(`  ! 跳过站外资源：${src}`);
      continue;
    }

    const response = await fetchWithRetry(absolute.toString(), credentials, {
      allow404: true,
    });
    if (response.status === 404) {
      missingAssets.push({ pageId, src, reason: "HTTP 404" });
      log(`  ! 图片 404：${src}`);
      continue;
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    const hash = sha256(bytes);
    const ext =
      extFromSource(src) ??
      (response.headers.get("content-type")?.includes("svg")
        ? ".svg"
        : ".png");
    const fileName = `${hash}${ext}`;
    const target = path.join(ASSETS_DIR, fileName);

    if (force || !existsSync(target)) {
      writeFileSync(target, bytes);
      log(`  + assets/${fileName}（${formatBytes(bytes.length)}）`);
    }

    const rewritten = `assets/${fileName}`;
    assetCache.set(src, rewritten);
    mapping.set(src, rewritten);
  }

  rewriteSrcValues(page, mapping);
}

// ---------------------------------------------------------------------------
// 计数：与 packages/tutorial/src/stats.ts 共用，避免两套口径
// ---------------------------------------------------------------------------

function listPageFiles(): string[] {
  if (!existsSync(PAGES_DIR)) return [];
  return readdirSync(PAGES_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

function readPageFile(fileName: string): RawPageLike | null {
  try {
    const parsed = JSON.parse(
      readFileSync(path.join(PAGES_DIR, fileName), "utf8"),
    );
    if (typeof parsed !== "object" || parsed === null) return null;
    return parsed as RawPageLike;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 写文件
// ---------------------------------------------------------------------------

function ensureDirs(): void {
  for (const dir of [CONTENT_ROOT, PAGES_DIR, ASSETS_DIR]) {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  }
}

function writeJson(filePath: string, value: unknown): void {
  writeFileSync(filePath, `${JSON.stringify(value)}\n`);
}

function readOutlineCache(): Outline | null {
  if (!existsSync(OUTLINE_PATH)) return null;
  try {
    return JSON.parse(readFileSync(OUTLINE_PATH, "utf8")) as Outline;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.dryRun) {
    const cached = readOutlineCache();
    const targetIds = args.all
      ? (cached?.pages.map((page) => page.id) ?? [])
      : args.pages.map(resolvePageId);

    log("DRY-RUN：不读取凭据、不发请求");
    log(`内容目录：${CONTENT_ROOT}`);
    if (cached) {
      log(`缓存目录：${cached.pages.length} 页（${cached.tutorial.title}）`);
    } else {
      log("缓存目录：无（首次运行会先抓 outline）");
    }
    log(`计划抓取：${targetIds.length} 页`);
    for (const id of targetIds) {
      const exists = existsSync(path.join(PAGES_DIR, `${id}.json`));
      log(
        `  ${args.force || !exists ? "抓取" : "跳过（已存在）"}  ${id}`,
      );
    }
    return;
  }

  const credentials = loadCredentials();
  ensureDirs();

  log(`凭据 OK（expires=${new Date(credentials.expires).toISOString()}）`);

  // 1) outline
  log(`→ 抓取 outline：${outlineUrl()}`);
  const outline = await fetchJson<Outline>(outlineUrl(), credentials);
  if (!Array.isArray(outline.pages) || outline.pages.length === 0) {
    throw new Error("outline.pages 为空，接口结构可能已变化");
  }
  writeJson(OUTLINE_PATH, outline);
  log(`✓ outline：${outline.pages.length} 页（${outline.tutorial.title}）`);

  const accessible = outline.pages.filter((page) => page.accessible !== false);
  const byId = new Map(accessible.map((page) => [page.id, page]));

  // 2) 目标页
  let targetIds: string[];
  if (args.all) {
    targetIds = accessible.map((page) => page.id);
  } else {
    targetIds = args.pages.map(resolvePageId);
    for (const id of targetIds) {
      if (!byId.has(id)) {
        throw new Error(
          `页面不存在或当前账号不可访问：${id}（可用页 ${accessible.length} 个）`,
        );
      }
    }
  }

  log(`目标：${targetIds.length} 页`);
  const assetCache = new Map<string, string>();
  const missingAssets: MissingAsset[] = [];
  let fetched = 0;
  let skipped = 0;

  // 3) 逐页抓取
  for (const pageId of targetIds) {
    const target = path.join(PAGES_DIR, `${pageId}.json`);
    if (existsSync(target) && !args.force) {
      skipped += 1;
      log(`- ${pageId}：已存在，跳过（--force 可重抓）`);
      continue;
    }

    log(`→ ${pageId}`);
    const data = await fetchJson<PageEnvelope>(pageUrl(pageId), credentials);
    const page = data.page;
    if (!page || page.id !== pageId) {
      throw new Error(
        `页面响应 id 不匹配：期望 ${pageId}，实际 ${String(page?.id)}`,
      );
    }

    await importAssets(
      pageId,
      page,
      credentials,
      assetCache,
      missingAssets,
      args.force,
    );

    const stats = collectPageStats(page as unknown as RawPage);
    writeJson(target, page);
    fetched += 1;
    log(
      `✓ ${pageId}：${stats.blocks} 块 / ${stats.questions} 题 / ${stats.tables} 表 / ${stats.formulas} 公式 / ${stats.imageSrcs.size} 图`,
    );
  }

  // 3.5) 内容补丁：必须在复算 counts / hashes 之前，保证 manifest 反映补丁后的页面
  if (!args.noPatch) {
    log("");
    log("→ 应用内容补丁（content-patches/ziliaofenxi）");
    const patchResult = applyContentPatches({
      key: "ziliaofenxi",
      log,
    });
    log(
      `✓ 补丁：${patchResult.files} 个文件 / ${patchResult.patches} 条；写入 ${patchResult.written ? patchResult.files : 0} 个页面`,
    );

    // 3.6) 内容增强：同样必须在复算 counts / hashes 之前，保证 manifest 反映增强后的页面
    log("");
    log("→ 应用内容增强（content-enhancements/ziliaofenxi）");
    const enhancementResult = applyTutorialEnhancements({
      key: "ziliaofenxi",
      log,
    });
    log(
      `✓ 增强：${enhancementResult.files} 个文件 / ${enhancementResult.pages} 页变更 / ` +
        `${enhancementResult.insertedBlocks} 个插入块 / ${enhancementResult.insertedNavItems} 个导航项`,
    );
  } else {
    log("");
    log("! --no-patch：跳过内容补丁与内容增强（仅调试，页面可能是未修复版本）");
  }

  // 4) manifest：以磁盘上实际存在的页面为准，不写死 42
  const files = listPageFiles();
  const pages: RawPageLike[] = [];
  for (const file of files) {
    const page = readPageFile(file);
    if (page) pages.push(page);
  }

  const counts = aggregateTutorialCounts(pages as unknown as RawPage[]);
  const outlineOrder = new Map(
    outline.pages.map((page, index) => [page.id, index]),
  );
  const importedPageIds = pages
    .map((page) => page.id)
    .sort(
      (a, b) =>
        (outlineOrder.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (outlineOrder.get(b) ?? Number.MAX_SAFE_INTEGER),
    );

  const pagesHash = sha256(
    files
      .map((file) => {
        const raw = readFileSync(path.join(PAGES_DIR, file));
        return `${file}:${sha256(raw)}`;
      })
      .join("\n"),
  );

  const assetFiles = existsSync(ASSETS_DIR)
    ? readdirSync(ASSETS_DIR)
        .filter((name) => !name.startsWith("."))
        .sort()
    : [];
  const assetsHash = sha256(assetFiles.map((name) => sha256(name)).join("\n"));

  const manifest: Manifest = {
    source: TUTORIAL_SOURCE,
    tutorialKey: TUTORIAL_KEY,
    fetchedAt: new Date().toISOString(),
    outlinePageCount: outline.pages.length,
    importedPageCount: pages.length,
    pages: importedPageIds,
    counts,
    missingAssets,
    hashes: {
      outline: sha256(readFileSync(OUTLINE_PATH)),
      pages: pagesHash,
      assets: assetsHash,
    },
  };
  writeJson(MANIFEST_PATH, manifest);

  // 5) 摘要
  log("");
  log(
    `manifest：${path.relative(DASHBOARD_ROOT, MANIFEST_PATH)}（${counts.pages} / ${outline.pages.length} 页）`,
  );
  log(
    `计数：blocks=${counts.blocks} questions=${counts.questions} tables=${counts.tables} formulas=${counts.formulas} fractions=${counts.fractions} hintTerms=${counts.hintTerms} images=${counts.images} material=${counts.materialHighlights} unknown=${counts.unknownBlocks}`,
  );
  log(`本次：抓取 ${fetched} 页 / 跳过 ${skipped} 页 / 缺失资源 ${missingAssets.length} 个`);
  if (missingAssets.length > 0) {
    log("缺失资源：");
    for (const missing of missingAssets) {
      log(`  - ${missing.pageId} ${missing.reason} ${missing.src}`);
    }
  }

  if (pages.length < outline.pages.length) {
    log(
      `提示：当前是部分导入（${pages.length}/${outline.pages.length} 页）。全量请运行 npm run tutorial:import -- --all`,
    );
  }
}

main().catch((error: unknown) => {
  if (error instanceof AuthError) {
    console.error(`\n✗ ${error.message}`);
    process.exit(1);
  }
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\n✗ ${message}`);
  process.exit(1);
});
