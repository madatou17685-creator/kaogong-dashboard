#!/usr/bin/env node
/**
 * 图形推理 · 前四讲对齐上岸啦（M65.1）
 *
 * 用法：
 *   node --experimental-strip-types scripts/import-tuxing-shanganla.ts --dry-run
 *   node --experimental-strip-types scripts/import-tuxing-shanganla.ts --all
 *   node --experimental-strip-types scripts/import-tuxing-shanganla.ts --all --force
 *
 * 规则：
 *   - token 只从 dashboard/.secrets/shanganla-auth.json 读取，绝不打印
 *   - 串行请求，间隔 1000ms；429/5xx 退避 3 次；401/403 立即停止
 *   - 先校验 21 页 / 72 题的答案与本地旧题一一对应，任何不一致都不写文件
 *   - 图片按 sha256 去重，落 content/tuxing/assets/{sha256}.{ext}
 *   - 只改本地 id / 图片路径 / 题目 title 与 source；正文、块顺序、解析、补充图逐字保留
 *
 * 输出：
 *   content/tuxing/src/tuxing-c1-p0.json … tuxing-c4-p5.json（21 页）
 *   content/tuxing/import/shanganla-2027/{pages/*.json,outline.json,mapping.json,summary.json}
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

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

const API_ORIGIN = "https://client-api.shanganla.vip";
const TUTORIAL_KEY = "xingwen/tuxingtuili2027";
const TUTORIAL_SOURCE = "https://learn.shanganla.vip";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const CONTENT_ROOT = path.join(DASHBOARD_ROOT, "content", "tuxing");
const SRC_DIR = path.join(CONTENT_ROOT, "src");
const ASSETS_DIR = path.join(CONTENT_ROOT, "assets");
const IMPORT_DIR = path.join(CONTENT_ROOT, "import", "shanganla-2027");
const IMPORT_PAGES_DIR = path.join(IMPORT_DIR, "pages");
const IMAGE_CACHE_PATH = path.join(IMPORT_DIR, "image-cache.json");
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

/** 上岸啦页面 id → 本地页面 id；c1 的 p6/p7 按本地 1.6/1.7 对调 */
const PAGE_PAIRS: ReadonlyArray<{ source: string; local: string }> = [
  { source: "tuxingtuili2027-c1-p0", local: "tuxing-c1-p0" },
  { source: "tuxingtuili2027-c1-p1", local: "tuxing-c1-p1" },
  { source: "tuxingtuili2027-c1-p2", local: "tuxing-c1-p2" },
  { source: "tuxingtuili2027-c1-p3", local: "tuxing-c1-p3" },
  { source: "tuxingtuili2027-c1-p4", local: "tuxing-c1-p4" },
  { source: "tuxingtuili2027-c1-p5", local: "tuxing-c1-p5" },
  { source: "tuxingtuili2027-c1-p7", local: "tuxing-c1-p6" },
  { source: "tuxingtuili2027-c1-p6", local: "tuxing-c1-p7" },
  { source: "tuxingtuili2027-c2-p1", local: "tuxing-c2-p1" },
  { source: "tuxingtuili2027-c2-p2", local: "tuxing-c2-p2" },
  { source: "tuxingtuili2027-c2-p3", local: "tuxing-c2-p3" },
  { source: "tuxingtuili2027-c2-p4", local: "tuxing-c2-p4" },
  { source: "tuxingtuili2027-c2-p5", local: "tuxing-c2-p5" },
  { source: "tuxingtuili2027-c3-p1", local: "tuxing-c3-p1" },
  { source: "tuxingtuili2027-c3-p2", local: "tuxing-c3-p2" },
  { source: "tuxingtuili2027-c3-p3", local: "tuxing-c3-p3" },
  { source: "tuxingtuili2027-c4-p1", local: "tuxing-c4-p1" },
  { source: "tuxingtuili2027-c4-p2", local: "tuxing-c4-p2" },
  { source: "tuxingtuili2027-c4-p3", local: "tuxing-c4-p3" },
  { source: "tuxingtuili2027-c4-p4", local: "tuxing-c4-p4" },
  { source: "tuxingtuili2027-c4-p5", local: "tuxing-c4-p5" },
];

const SOURCE_TO_LOCAL_PAGE = new Map(
  PAGE_PAIRS.map((pair) => [pair.source, pair.local]),
);

// ---------------------------------------------------------------------------
// 类型与参数
// ---------------------------------------------------------------------------

type JsonRecord = Record<string, unknown>;

interface Credentials {
  accessToken: string;
  expires: number;
}

interface Args {
  all: boolean;
  force: boolean;
  dryRun: boolean;
}

interface ApiEnvelope<T> {
  code: number;
  data: T;
  message?: string;
}

interface ImportedPage {
  id: string;
  title?: string;
  subtitle?: string | null;
  intro?: unknown;
  sectionNav?: unknown;
  blocks: JsonRecord[];
  [key: string]: unknown;
}

interface QuestionBinding {
  sourceBlockId: string;
  localBlockId: string;
  sourceBlock: JsonRecord;
  localBlock: JsonRecord;
  title: string;
  source: string;
  /** 生效答案：解析里明确写出的答案优先于 answer 字段 */
  answer: string;
  sourceAnswer: string;
  localAnswer: string;
}

interface AnswerOverride {
  pageId: string;
  sourceBlockId: string;
  localBlockId: string;
  sourceAnswer: string;
  localAnswer: string;
  effectiveAnswer: string;
  reason: string;
}

interface PagePlan {
  pair: { source: string; local: string };
  sourcePage: ImportedPage;
  localPage: JsonRecord;
  bindings: QuestionBinding[];
  /** c2-p4 的第161题：上岸啦没有，保留并插到最后一道导入题之后 */
  extraQuestion: JsonRecord | null;
}

class AuthError extends Error {}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(message: string): void {
  console.log(message);
}

function parseArgs(argv: string[]): Args {
  const args: Args = { all: false, force: false, dryRun: false };
  for (const arg of argv) {
    if (arg === "--all") args.all = true;
    else if (arg === "--force") args.force = true;
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--help" || arg === "-h") {
      log(
        [
          "用法：node --experimental-strip-types scripts/import-tuxing-shanganla.ts [--all] [--dry-run] [--force]",
          "  --all       导入 21 页",
          "  --dry-run   只抓 outline/pages 并校验，不下载图片、不写文件",
          "  --force     允许在没有备份的情况下覆盖（默认要求 backups/tuxing-m65-* 存在）",
        ].join("\n"),
      );
      process.exit(0);
    } else throw new Error(`未知参数：${arg}`);
  }
  if (!args.all) {
    throw new Error("必须指定 --all（本脚本只做前四讲全量导入）");
  }
  return args;
}

// ---------------------------------------------------------------------------
// 凭据 / 限速 / 请求
// ---------------------------------------------------------------------------

function loadCredentials(): Credentials {
  if (!existsSync(SECRET_PATH)) {
    throw new Error(
      "缺少 dashboard/.secrets/shanganla-auth.json；请重新登录 learn.shanganla.vip 后写入 accessToken 与 expires。",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(SECRET_PATH, "utf8"));
  } catch {
    throw new Error("凭据文件不是合法 JSON：dashboard/.secrets/shanganla-auth.json");
  }
  if (!isRecord(parsed)) {
    throw new Error("凭据文件结构错误：需要 { accessToken, expires }");
  }
  const accessToken = parsed.accessToken;
  const expires = parsed.expires;
  if (typeof accessToken !== "string" || accessToken.trim().length === 0) {
    throw new Error("凭据文件缺少非空 accessToken");
  }
  if (typeof expires !== "number" || !Number.isFinite(expires)) {
    throw new Error("凭据文件缺少有效的 expires 时间戳");
  }
  if (expires <= Date.now()) {
    throw new Error(
      `凭据已过期（${new Date(expires).toISOString()}）；请重新登录并更新 .secrets/shanganla-auth.json。`,
    );
  }
  return { accessToken, expires };
}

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

function outlineUrl(): string {
  return `${API_ORIGIN}/api/tutorials/${TUTORIAL_KEY}/outline`;
}

function pageUrl(pageId: string): string {
  return `${API_ORIGIN}/api/tutorials/${TUTORIAL_KEY}/pages/${encodeURIComponent(pageId)}`;
}

// ---------------------------------------------------------------------------
// 本地文件
// ---------------------------------------------------------------------------

function readJsonFile(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function writeJsonFile(filePath: string, value: unknown): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function ensureBackup(): boolean {
  const backupsRoot = path.join(DASHBOARD_ROOT, "backups");
  if (!existsSync(backupsRoot)) return false;
  return readdirSync(backupsRoot).some((name) => name.startsWith("tuxing-m65-"));
}

function readLocalPage(localPageId: string): JsonRecord {
  const file = path.join(SRC_DIR, `${localPageId}.json`);
  if (!existsSync(file)) {
    throw new Error(`缺少本地作者稿：${file}`);
  }
  const parsed = readJsonFile(file);
  if (!isRecord(parsed)) throw new Error(`作者稿不是对象：${file}`);
  return parsed;
}

/** 历史答案覆盖：重跑导入时不能因为本地已被覆盖而丢失记录 */
function readExistingOverrides(): AnswerOverride[] {
  const file = path.join(IMPORT_DIR, "answer-overrides.json");
  if (!existsSync(file)) return [];
  const parsed = readJsonFile(file);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item): item is AnswerOverride => {
    if (!isRecord(item)) return false;
    return (
      typeof item.pageId === "string" &&
      typeof item.sourceBlockId === "string" &&
      typeof item.localBlockId === "string" &&
      typeof item.sourceAnswer === "string" &&
      typeof item.localAnswer === "string" &&
      typeof item.effectiveAnswer === "string" &&
      typeof item.reason === "string"
    );
  });
}

function questionBlocks(page: JsonRecord): JsonRecord[] {
  const blocks = page.blocks;
  if (!Array.isArray(blocks)) return [];
  return blocks.filter(
    (block): block is JsonRecord =>
      isRecord(block) && block.type === "example-reveal",
  );
}

// ---------------------------------------------------------------------------
// 标题 / 来源
// ---------------------------------------------------------------------------

const LOCAL_TITLE_RE =
  /^(例\d+|第\d+题)\s+(.+?)\s*·\s*讲义印(\d+)\/笔记\s*P(\d+)$/u;

interface LocalTitleParts {
  label: string;
  method: string;
  printedPage: string;
  notePage: string;
}

function parseLocalTitle(title: unknown): LocalTitleParts | null {
  if (typeof title !== "string") return null;
  const match = LOCAL_TITLE_RE.exec(title.trim());
  if (!match) return null;
  return {
    label: match[1] ?? "",
    method: match[2] ?? "",
    printedPage: match[3] ?? "",
    notePage: match[4] ?? "",
  };
}

function stripExamplePrefix(title: string): string {
  return title.replace(/^(例题\d+|例\d+|第\d+题)\s*/u, "").trim();
}

function normalizeYear(inner: string): string {
  return inner.replace(/^(\d{2})(?=\D|$)/u, (year) => {
    const value = Number(year);
    return value >= 20 && value <= 99 ? `20${year}` : year;
  });
}

function normalizeSource(
  rawSource: unknown,
  fallbackSource: unknown,
): string | null {
  const candidates = [rawSource, fallbackSource].filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  for (const candidate of candidates) {
    const bracket = /【([^】]+)】/u.exec(candidate);
    if (bracket && bracket[1]) {
      return `【${normalizeYear(bracket[1].trim())}】`;
    }
    const plain = candidate.replace(/^例题?\d*\s*/u, "").trim();
    if (plain.length > 0) {
      return `【${normalizeYear(plain)}】`;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 校验：21 页 / 72 题与本地旧题一一对应
// ---------------------------------------------------------------------------

interface ValidationResult {
  plans: PagePlan[];
  questionCount: number;
  problems: string[];
  answerOverrides: AnswerOverride[];
}

function analysisText(block: JsonRecord): string {
  const analysis = block.analysis;
  if (!Array.isArray(analysis)) return "";
  const parts: string[] = [];
  for (const paragraph of analysis) {
    if (typeof paragraph === "string") {
      parts.push(paragraph);
      continue;
    }
    if (!Array.isArray(paragraph)) continue;
    for (const token of paragraph) {
      if (isRecord(token) && typeof token.text === "string") {
        parts.push(token.text);
      }
    }
  }
  return parts.join("");
}

/** 解析里明确写出的答案优先于 answer 字段；两处站方笔误靠这个纠正 */
function effectiveAnswer(block: JsonRecord): string | null {
  const text = analysisText(block);
  if (text.length === 0) return null;
  const matches = [
    ...text.matchAll(/选\s*([A-E])\s*[。.]?/gu),
    ...text.matchAll(/答案\s*[：:]?\s*([A-E])\b/gu),
  ];
  const last = matches.at(-1);
  return last?.[1] ?? null;
}

function buildPlans(
  sourcePages: ImportedPage[],
  localPages: Map<string, JsonRecord>,
): ValidationResult {
  const problems: string[] = [];
  const plans: PagePlan[] = [];
  const answerOverrides: AnswerOverride[] = [];
  let questionCount = 0;

  const sourceById = new Map(sourcePages.map((page) => [page.id, page]));
  for (const pair of PAGE_PAIRS) {
    const sourcePage = sourceById.get(pair.source);
    if (!sourcePage) {
      problems.push(`上岸啦缺少页面：${pair.source}`);
      continue;
    }
    const localPage = localPages.get(pair.local);
    if (!localPage) {
      problems.push(`本地缺少页面：${pair.local}`);
      continue;
    }

    const localQuestions = questionBlocks(localPage);
    const extraQuestion =
      pair.local === "tuxing-c2-p4"
        ? localQuestions.find((block) =>
            typeof block.title === "string" && block.title.startsWith("第161题"),
          ) ?? null
        : null;
    const localBindable = localQuestions.filter((block) => block !== extraQuestion);

    const sourceQuestions = questionBlocks(sourcePage);
    if (sourceQuestions.length !== localBindable.length) {
      problems.push(
        `${pair.source} 题数 ${sourceQuestions.length}，本地可映射题数 ${localBindable.length}`,
      );
      continue;
    }

    const bindings: QuestionBinding[] = [];
    for (let index = 0; index < sourceQuestions.length; index += 1) {
      const sourceBlock = sourceQuestions[index];
      const localBlock = localBindable[index];
      if (!sourceBlock || !localBlock) continue;

      const sourceAnswer = String(sourceBlock.answer ?? "");
      const localAnswer = String(localBlock.answer ?? "");
      const stated = effectiveAnswer(sourceBlock);
      const answer = stated ?? sourceAnswer;
      if (!/^[A-E]$/u.test(answer)) {
        problems.push(
          `${pair.source} 第 ${index + 1} 题无法确定答案：字段 ${sourceAnswer || "(空)"} / 解析 ${stated ?? "(无)"}`,
        );
        continue;
      }
      if (answer !== localAnswer) {
        answerOverrides.push({
          pageId: pair.local,
          sourceBlockId: String(sourceBlock.id),
          localBlockId: String(localBlock.id),
          sourceAnswer,
          localAnswer,
          effectiveAnswer: answer,
          reason:
            stated && stated !== sourceAnswer
              ? `answer 字段 ${sourceAnswer || "(空)"} 与解析 ${stated} 不一致；以解析为准`
              : `解析与 answer 字段均为 ${answer}；本地 ${localAnswer} 与之冲突，按上岸啦内容覆盖`,
        });
      }

      const localTitle = parseLocalTitle(localBlock.title);
      if (!localTitle) {
        problems.push(
          `${pair.local} ${String(localBlock.id)} 标题缺少「例N … · 讲义印X/笔记PY」`,
        );
        continue;
      }

      const importedTitle =
        typeof sourceBlock.title === "string"
          ? stripExamplePrefix(sourceBlock.title)
          : "";
      const method = importedTitle.length > 0 ? importedTitle : localTitle.method;
      const source = normalizeSource(sourceBlock.source, localBlock.source);
      if (!source) {
        problems.push(
          `${pair.local} ${String(localBlock.id)} 无法归一化来源（上岸啦/本地都没有【…】）`,
        );
        continue;
      }

      const localBlockId = localBlock.id;
      if (typeof localBlockId !== "string") {
        problems.push(`${pair.local} 第 ${index + 1} 题缺少块 id`);
        continue;
      }

      bindings.push({
        sourceBlockId: String(sourceBlock.id),
        localBlockId,
        sourceBlock,
        localBlock,
        title: `${localTitle.label} ${method} · 讲义印${localTitle.printedPage}/笔记P${localTitle.notePage}`,
        source,
        answer,
        sourceAnswer,
        localAnswer,
      });
    }

    plans.push({ pair, sourcePage, localPage, bindings, extraQuestion });
    questionCount += sourceQuestions.length;
  }

  return { plans, questionCount, problems, answerOverrides };
}

// ---------------------------------------------------------------------------
// 图片：收集 / 下载 / 映射
// ---------------------------------------------------------------------------

const MARKDOWN_IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/gu;

function collectImageUrls(value: unknown, out: Set<string>): void {
  if (typeof value === "string") {
    for (const match of value.matchAll(MARKDOWN_IMAGE_RE)) {
      if (match[2]) out.add(match[2]);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectImageUrls(item, out);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (
      (key === "src" || key.endsWith("Src")) &&
      typeof child === "string" &&
      child.length > 0
    ) {
      out.add(child);
    }
    collectImageUrls(child, out);
  }
}

function extensionFor(url: URL, contentType: string | null): string {
  const ext = path.extname(url.pathname).toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext)) return ext;
  if (contentType?.includes("svg")) return ".svg";
  if (contentType?.includes("jpeg")) return ".jpg";
  if (contentType?.includes("webp")) return ".webp";
  if (contentType?.includes("gif")) return ".gif";
  return ".png";
}

async function downloadImages(
  urls: Set<string>,
  credentials: Credentials,
  force: boolean,
): Promise<Map<string, string>> {
  if (!existsSync(ASSETS_DIR)) mkdirSync(ASSETS_DIR, { recursive: true });
  const cache: Record<string, string> = existsSync(IMAGE_CACHE_PATH)
    ? (JSON.parse(readFileSync(IMAGE_CACHE_PATH, "utf8")) as Record<string, string>)
    : {};
  const mapping = new Map<string, string>();
  let downloaded = 0;
  let reused = 0;
  let index = 0;

  const remember = (key: string, local: string): void => {
    cache[key] = local;
  };

  for (const raw of urls) {
    index += 1;
    if (raw.startsWith("assets/")) {
      mapping.set(raw, raw);
      continue;
    }
    let absolute: URL;
    try {
      absolute = new URL(raw, API_ORIGIN);
    } catch {
      throw new Error(`图片 URL 非法：${raw}`);
    }
    if (absolute.origin !== API_ORIGIN) {
      throw new Error(`站外图片不允许下载：${raw}`);
    }

    const cached = cache[raw] ?? cache[absolute.toString()];
    if (
      !force &&
      typeof cached === "string" &&
      existsSync(path.join(ASSETS_DIR, cached.replace(/^assets\//u, "")))
    ) {
      mapping.set(raw, cached);
      mapping.set(absolute.toString(), cached);
      reused += 1;
      continue;
    }

    const response = await fetchWithRetry(absolute.toString(), credentials, {
      allow404: true,
    });
    if (response.status === 404) {
      throw new Error(`图片 404：${raw}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const hash = sha256(bytes);
    const ext = extensionFor(absolute, response.headers.get("content-type"));
    const fileName = `${hash}${ext}`;
    const target = path.join(ASSETS_DIR, fileName);
    if (force || !existsSync(target)) {
      writeFileSync(target, bytes);
      downloaded += 1;
    } else {
      reused += 1;
    }
    const local = `assets/${fileName}`;
    mapping.set(raw, local);
    mapping.set(absolute.toString(), local);
    remember(raw, local);
    remember(absolute.toString(), local);
    if (index % 25 === 0) {
      mkdirSync(IMPORT_DIR, { recursive: true });
      writeFileSync(IMAGE_CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`);
      log(`  · 图片 ${index}/${urls.size}（新增 ${downloaded} / 复用 ${reused}）`);
    }
  }

  mkdirSync(IMPORT_DIR, { recursive: true });
  writeFileSync(IMAGE_CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`);
  log(`  ✓ 图片完成：${urls.size} 个引用，新增 ${downloaded}，复用 ${reused}`);
  return mapping;
}

function imageValue(
  source: unknown,
  imageMap: Map<string, string>,
): string | null {
  if (typeof source !== "string") return null;
  // 第161题等本地补充块仍引用已有 assets/ 文件，保持原样
  if (source.startsWith("assets/")) return source;
  return imageMap.get(source) ?? imageMap.get(new URL(source, API_ORIGIN).toString()) ?? null;
}

function convertMarkdownString(
  value: string,
  imageMap: Map<string, string>,
  maxWidth: string,
): unknown {
  if (!value.includes("![")) return value;
  const tokens: JsonRecord[] = [];
  let lastIndex = 0;
  for (const match of value.matchAll(MARKDOWN_IMAGE_RE)) {
    const start = match.index ?? 0;
    if (start > lastIndex) tokens.push({ text: value.slice(lastIndex, start) });
    const rawUrl = match[2] ?? "";
    const local = imageValue(rawUrl, imageMap);
    if (!local) throw new Error(`Markdown 图片没有下载映射：${rawUrl}`);
    tokens.push({
      text: "",
      media: {
        src: local,
        alt: match[1] ?? "",
        maxWidth,
      },
    });
    lastIndex = start + match[0].length;
  }
  if (lastIndex < value.length) tokens.push({ text: value.slice(lastIndex) });
  return tokens;
}

function convertValue(
  value: unknown,
  imageMap: Map<string, string>,
  maxWidth = "50%",
): unknown {
  if (typeof value === "string") {
    return convertMarkdownString(value, imageMap, maxWidth);
  }
  if (Array.isArray(value)) {
    return value.map((item) => convertValue(item, imageMap, maxWidth));
  }
  if (!isRecord(value)) return value;
  const nextMaxWidth =
    typeof value.imageMaxWidth === "string" ? value.imageMaxWidth : maxWidth;
  const out: JsonRecord = {};
  for (const [key, child] of Object.entries(value)) {
    if (
      (key === "src" || key.endsWith("Src")) &&
      typeof child === "string"
    ) {
      const local = imageValue(child, imageMap);
      if (!local) throw new Error(`${key} 没有图片映射：${child}`);
      out[key] = local;
      continue;
    }
    out[key] = convertValue(child, imageMap, nextMaxWidth);
  }
  return out;
}

// ---------------------------------------------------------------------------
// id 映射
// ---------------------------------------------------------------------------

function stripPagePrefix(id: string, sourcePageId: string): string {
  if (id.startsWith(`${sourcePageId}-`)) {
    return id.slice(sourcePageId.length + 1);
  }
  if (id === sourcePageId) return "";
  return id.replace(/^tuxingtuili2027-c\d+-p\d+-/u, "");
}

function uniqueId(candidate: string, used: Set<string>): string {
  let id = candidate;
  let suffix = 2;
  while (used.has(id)) {
    id = `${candidate}-${suffix}`;
    suffix += 1;
  }
  used.add(id);
  return id;
}

function collectIds(value: unknown, out: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectIds(item, out);
    return;
  }
  if (!isRecord(value)) return;
  if (typeof value.id === "string") out.push(value.id);
  for (const child of Object.values(value)) collectIds(child, out);
}

function rewriteReferences(
  value: unknown,
  idMap: Map<string, string>,
  pageMap: Map<string, string>,
  localPageId: string,
): void {
  if (Array.isArray(value)) {
    for (const item of value) rewriteReferences(item, idMap, pageMap, localPageId);
    return;
  }
  if (!isRecord(value)) return;

  for (const [key, child] of Object.entries(value)) {
    if (key === "id" && typeof child === "string") {
      const mapped = idMap.get(child);
      if (mapped) value[key] = mapped;
      continue;
    }
    if (key === "targetBlockId" && typeof child === "string") {
      const mapped = idMap.get(child);
      if (mapped) {
        value[key] = mapped;
        continue;
      }
      // transformPage 已把 sectionNav 目标改成当地 id，这里不再二次映射
      if (child.startsWith(`${localPageId}-`)) continue;
      throw new Error(`引用找不到映射：targetBlockId=${child}`);
    }
    if (key === "targetPageId" && typeof child === "string") {
      const mapped = pageMap.get(child);
      if (!mapped) throw new Error(`跳转页面找不到映射：${child}`);
      value[key] = mapped;
      continue;
    }
    rewriteReferences(child, idMap, pageMap, localPageId);
  }
}

// ---------------------------------------------------------------------------
// 页面变换
// ---------------------------------------------------------------------------

/**
 * 全教程 id 映射：cta-panel 会跨页指到别的页面的题块，
 * 因此不能只在单页内建映射。
 */
function buildGlobalIdMap(plans: PagePlan[]): Map<string, string> {
  const globalMap = new Map<string, string>();
  for (const plan of plans) {
    const usedIds = new Set<string>();
    const bindingBySourceId = new Map(
      plan.bindings.map((binding) => [binding.sourceBlockId, binding]),
    );
    const blocks = Array.isArray(plan.sourcePage.blocks)
      ? plan.sourcePage.blocks
      : [];
    for (const sourceBlock of blocks) {
      const sourceId =
        typeof sourceBlock.id === "string" ? sourceBlock.id : "";
      if (!sourceId) continue;
      const binding = bindingBySourceId.get(sourceId);
      const localId = binding
        ? binding.localBlockId
        : uniqueId(
            `${plan.pair.local}-${stripPagePrefix(sourceId, plan.pair.source) || "block"}`,
            usedIds,
          );
      usedIds.add(localId);
      globalMap.set(sourceId, localId);

      const nestedIds: string[] = [];
      collectIds(sourceBlock, nestedIds);
      for (const nestedId of nestedIds) {
        if (nestedId === sourceId) continue;
        if (globalMap.has(nestedId)) continue;
        const suffix = stripPagePrefix(nestedId, plan.pair.source) || "item";
        globalMap.set(
          nestedId,
          uniqueId(`${plan.pair.local}-${suffix}`, usedIds),
        );
      }
    }
  }
  return globalMap;
}

function transformPage(
  plan: PagePlan,
  imageMap: Map<string, string>,
  globalIdMap: Map<string, string>,
): { localPage: JsonRecord; idMap: Map<string, string> } {
  const { pair, sourcePage, localPage, bindings, extraQuestion } = plan;
  const idMap = new Map(globalIdMap);
  const bindingBySourceId = new Map(
    bindings.map((binding) => [binding.sourceBlockId, binding]),
  );

  const blocks = Array.isArray(sourcePage.blocks) ? sourcePage.blocks : [];
  const localBlocks: JsonRecord[] = [];

  for (const sourceBlock of blocks) {
    const sourceId = typeof sourceBlock.id === "string" ? sourceBlock.id : "";
    const binding = bindingBySourceId.get(sourceId);
    const localId =
      idMap.get(sourceId) ??
      binding?.localBlockId ??
      `${pair.local}-block-${localBlocks.length + 1}`;
    idMap.set(sourceId, localId);

    const clone = structuredClone(sourceBlock) as JsonRecord;
    clone.id = localId;

    if (binding) {
      clone.title = binding.title;
      clone.source = binding.source;
      clone.answer = binding.answer;
      clone.answerVerified = true;
      clone.answerSource = "shanganla";
      clone.answerNote = `上岸啦图推命题思维（2027）· ${pair.source} · 页面答案 ${binding.answer}`;
      if (Array.isArray(clone.analysisSupplements)) {
        clone.analysisSupplements = clone.analysisSupplements.map(
          (supplement, supplementIndex) => {
            const item = isRecord(supplement) ? supplement : {};
            return {
              ...item,
              id: `${localId}-s${supplementIndex + 1}`,
            };
          },
        );
      }
    }

    const converted = convertValue(clone, imageMap) as JsonRecord;
    localBlocks.push(converted);
  }

  // 第161题：插到最后一道导入题之后；没有导入题就放在最后
  if (extraQuestion) {
    const extra = structuredClone(extraQuestion) as JsonRecord;
    const extraId = typeof extra.id === "string" ? extra.id : `${pair.local}-q01`;
    extra.id = extraId;
    idMap.set(extraId, extraId);
    const lastQuestionIndex = localBlocks.reduce(
      (last, block, index) => (block.type === "example-reveal" ? index : last),
      -1,
    );
    const insertAt = lastQuestionIndex >= 0 ? lastQuestionIndex + 1 : localBlocks.length;
    const convertedExtra = convertValue(extra, imageMap) as JsonRecord;
    localBlocks.splice(insertAt, 0, convertedExtra);
    const extraNested: string[] = [];
    collectIds(convertedExtra, extraNested);
    for (const nestedId of extraNested) {
      if (nestedId === extraId) continue;
      if (!idMap.has(nestedId)) idMap.set(nestedId, nestedId);
    }
  }

  const result: JsonRecord = {
    id: pair.local,
    nodeId: `tuxing-${pair.local}`,
    title: typeof sourcePage.title === "string" ? sourcePage.title : localPage.title,
    accessLevel: "free",
    accessible: true,
  };
  const subtitle =
    typeof sourcePage.subtitle === "string"
      ? sourcePage.subtitle
      : localPage.subtitle;
  if (typeof subtitle === "string" && subtitle.trim().length > 0) {
    result.subtitle = subtitle;
  }
  if (sourcePage.intro !== undefined) {
    result.intro = convertValue(sourcePage.intro, imageMap);
  }
  if (isRecord(sourcePage.sectionNav)) {
    const nav = structuredClone(sourcePage.sectionNav) as JsonRecord;
    const items = Array.isArray(nav.items) ? nav.items : [];
    const mappedItems: JsonRecord[] = [];
    for (const item of items) {
      if (!isRecord(item)) continue;
      const target = item.targetBlockId;
      const mapped = typeof target === "string" ? idMap.get(target) : undefined;
      if (!mapped) continue;
      mappedItems.push({ ...item, targetBlockId: mapped });
    }
    nav.items = mappedItems;
    result.sectionNav = nav;
  }
  result.blocks = localBlocks;

  // 页面级 actions / targetPageId / targetBlockId
  rewriteReferences(result, idMap, SOURCE_TO_LOCAL_PAGE, pair.local);
  return { localPage: result, idMap };
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const credentials = loadCredentials();
  log(`上岸啦 token 有效至 ${new Date(credentials.expires).toISOString()}`);

  log("① 拉取 outline");
  const outline = await fetchJson<{
    tutorial: JsonRecord;
    pages: Array<{ id: string; title?: string }>;
    toc: unknown;
  }>(outlineUrl(), credentials);
  const outlinePageIds = (outline.pages ?? []).map((page) => page.id);
  log(`  outline ${outlinePageIds.length} 页`);

  log("② 拉取 21 页");
  const sourcePages: ImportedPage[] = [];
  const rawPages: JsonRecord[] = [];
  for (const pair of PAGE_PAIRS) {
    const data = await fetchJson<{ page: ImportedPage }>(
      pageUrl(pair.source),
      credentials,
    );
    sourcePages.push(data.page);
    rawPages.push({ sourceId: pair.source, page: data.page });
    log(`  + ${pair.source} → ${pair.local}`);
  }

  log("③ 校验题数与答案映射");
  const localPages = new Map<string, JsonRecord>();
  for (const pair of PAGE_PAIRS) {
    localPages.set(pair.local, readLocalPage(pair.local));
  }
  const validation = buildPlans(sourcePages, localPages);
  if (validation.problems.length > 0) {
    log("");
    log(`校验失败，未写入任何文件（${validation.problems.length} 处）：`);
    for (const problem of validation.problems) log(`  ✗ ${problem}`);
    process.exitCode = 1;
    return;
  }
  log(
    `  ✓ ${PAGE_PAIRS.length} 页 / ${validation.questionCount} 题，答案与本地旧题对齐`,
  );
  if (validation.answerOverrides.length > 0) {
    log(`  ! 答案覆盖 ${validation.answerOverrides.length} 处（以解析明确写出的答案为准）：`);
    for (const override of validation.answerOverrides) {
      log(
        `    - ${override.pageId} ${override.localBlockId}：本地 ${override.localAnswer} → ${override.effectiveAnswer}（${override.reason}）`,
      );
    }
  }

  const imageUrls = new Set<string>();
  for (const plan of validation.plans) {
    collectImageUrls(plan.sourcePage, imageUrls);
  }
  log(`  · 唯一图片引用 ${imageUrls.size}`);

  if (args.dryRun) {
    const stubImages = {
      get: () => "assets/0000000000000000000000000000000000000000000000000000000000000000.png",
    } as unknown as Map<string, string>;
    const globalIdMap = buildGlobalIdMap(validation.plans);
    for (const plan of validation.plans) {
      transformPage(plan, stubImages, globalIdMap);
    }
    log("  ✓ 变换预演通过（id / 跳转 / 图片引用均可映射）");
    log("");
    log("dry-run：不下载图片、不写文件。");
    for (const plan of validation.plans) {
      log(
        `  ${plan.pair.source} → ${plan.pair.local}：${plan.sourcePage.blocks.length} 块 / ${plan.bindings.length} 题${plan.extraQuestion ? " + 第161题" : ""}`,
      );
    }
    return;
  }

  if (!args.force && !ensureBackup()) {
    throw new Error(
      "没有找到 backups/tuxing-m65-* 备份；请先备份 content/tuxing/src 与 pages，或显式传 --force。",
    );
  }

  log("④ 下载图片（1 req/s）");
  const imageMap = await downloadImages(imageUrls, credentials, args.force);

  log("⑤ 变换并写入 21 页作者稿");
  const overrideMap = new Map<string, AnswerOverride>();
  for (const override of readExistingOverrides()) {
    overrideMap.set(override.localBlockId, override);
  }
  for (const override of validation.answerOverrides) {
    overrideMap.set(override.localBlockId, override);
  }
  const mergedOverrides = [...overrideMap.values()];
  const globalIdMap = buildGlobalIdMap(validation.plans);
  const mappingEntries: JsonRecord[] = [];
  const pageHashes: JsonRecord = {};
  let written = 0;
  for (const plan of validation.plans) {
    const { localPage } = transformPage(plan, imageMap, globalIdMap);
    const target = path.join(SRC_DIR, `${plan.pair.local}.json`);
    writeJsonFile(target, localPage);
    pageHashes[plan.pair.local] = sha256(
      readFileSync(target),
    );
    written += 1;
    for (const binding of plan.bindings) {
      mappingEntries.push({
        sourcePageId: plan.pair.source,
        localPageId: plan.pair.local,
        sourceBlockId: binding.sourceBlockId,
        localBlockId: binding.localBlockId,
        title: binding.title,
        source: binding.source,
        answer: binding.answer,
        sourceAnswer: binding.sourceAnswer,
        localAnswer: binding.localAnswer,
        answerOverridden: binding.answer !== binding.localAnswer,
      });
    }
    if (plan.extraQuestion) {
      mappingEntries.push({
        sourcePageId: plan.pair.source,
        localPageId: plan.pair.local,
        sourceBlockId: null,
        localBlockId: plan.extraQuestion.id,
        title: plan.extraQuestion.title,
        source: plan.extraQuestion.source,
        answer: plan.extraQuestion.answer,
        note: "上岸啦未发布，作为第161题补充保留",
      });
    }
    log(`  ✓ ${plan.pair.local}（${plan.bindings.length} 题）`);
  }

  log("⑥ 写导入快照与映射");
  mkdirSync(IMPORT_PAGES_DIR, { recursive: true });
  writeJsonFile(path.join(IMPORT_DIR, "outline.json"), outline);
  for (const raw of rawPages) {
    const sourceId = String(raw.sourceId);
    writeJsonFile(path.join(IMPORT_PAGES_DIR, `${sourceId}.json`), raw.page);
  }
  writeJsonFile(path.join(IMPORT_DIR, "mapping.json"), {
    tutorialKey: TUTORIAL_KEY,
    source: TUTORIAL_SOURCE,
    pagePairs: PAGE_PAIRS,
    questions: mappingEntries,
  });
  writeJsonFile(
    path.join(IMPORT_DIR, "answer-overrides.json"),
    mergedOverrides,
  );
  writeJsonFile(path.join(IMPORT_DIR, "summary.json"), {
    tutorialKey: TUTORIAL_KEY,
    source: TUTORIAL_SOURCE,
    fetchedAt: new Date().toISOString(),
    authExpires: new Date(credentials.expires).toISOString(),
    pages: PAGE_PAIRS.length,
    questions: validation.questionCount,
    answerOverrides: mergedOverrides.length,
    uniqueImageRefs: imageUrls.size,
    pageHashes,
    note: "仅个人本地学习；不公开、不分发。",
  });

  log("");
  log(
    `完成：${written} 页 / ${validation.questionCount} 题；图片 ${imageUrls.size} 个引用；快照 ${IMPORT_DIR}`,
  );
}

main().catch((error: unknown) => {
  if (error instanceof AuthError) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
