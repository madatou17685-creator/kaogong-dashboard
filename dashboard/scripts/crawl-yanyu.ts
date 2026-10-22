/**
 * 全量链接/锚点 crawl（T10.5 收尾）
 *
 *   npm run crawl:tutorial -- --base=http://127.0.0.1:3110
 *
 * 检查 29 个 yanyu 页面 + /tutorials：
 *  - 所有站内 href 200
 *  - 所有 #tutorial-block-* 锚点存在
 *  - 搜索「主题词」前 20 条结果无死链
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baseArg = process.argv.find((arg) => arg.startsWith("--base="));
const base = (baseArg?.slice("--base=".length) ?? "http://127.0.0.1:3108").replace(/\/+$/, "");

const manifest = JSON.parse(
  readFileSync(path.join(ROOT, "content", "yanyu", "manifest.json"), "utf8"),
) as { pages: string[] };
const pages = ["/tutorials", ...manifest.pages.map((pageId) => `/tutorials/yanyu/${pageId}`)];

interface PageResult {
  url: string;
  status: number;
  links: number;
  anchors: number;
  failures: string[];
}

const failures: string[] = [];
const results: PageResult[] = [];
const cache = new Map<string, string>();

async function get(url: string): Promise<{ status: number; text: string }> {
  if (cache.has(url)) return { status: 200, text: cache.get(url) ?? "" };
  const response = await fetch(url, { redirect: "follow" });
  const text = await response.text();
  if (response.status === 200) cache.set(url, text);
  return { status: response.status, text };
}

for (const route of pages) {
  const url = `${base}${route}`;
  const page = await get(url);
  const pageFailures: string[] = [];
  if (page.status !== 200) pageFailures.push(`page ${page.status}`);

  const hrefs = [...page.text.matchAll(/href="([^"]+)"/g)].map((match) => match[1] ?? "");
  const internal = [...new Set(hrefs)].filter(
    (href) =>
      (href.startsWith("/") && !href.startsWith("/api/") && !href.startsWith("/_next/")) ||
      href.startsWith("#"),
  );
  let linkCount = 0;
  let anchorCount = 0;

  for (const href of internal) {
    linkCount += 1;
    const [pathPart, hash] = href.split("#");
    const targetPage =
      pathPart === "" || pathPart === route ? page : await get(`${base}${pathPart}`);
    if (targetPage.status !== 200) {
      pageFailures.push(`${href} → ${targetPage.status}`);
      continue;
    }
    if (hash && hash.startsWith("tutorial-block-")) {
      anchorCount += 1;
      if (!targetPage.text.includes(`id="${hash}"`)) {
        pageFailures.push(`${href} → missing #${hash}`);
      }
    }
  }

  results.push({ url: route, status: page.status, links: linkCount, anchors: anchorCount, failures: pageFailures });
  failures.push(...pageFailures.map((failure) => `${route}: ${failure}`));
}

// 搜索前 20 条
const searchResponse = await fetch(
  `${base}/api/tutorials/search?key=yanyu&q=${encodeURIComponent("主题词")}`,
);
const search = (await searchResponse.json()) as {
  results: Array<{ pageId: string; blockId: string; source: string }>;
};
const searchResults = search.results.slice(0, 20);
for (const result of searchResults) {
  const url = `${base}/tutorials/yanyu/${result.pageId}#tutorial-block-${result.blockId}`;
  const page = await get(`${base}/tutorials/yanyu/${result.pageId}`);
  if (page.status !== 200 || !page.text.includes(`id="tutorial-block-${result.blockId}"`)) {
    failures.push(`search: ${url} → dead link/anchor`);
  }
}

const output = {
  generatedAt: new Date().toISOString(),
  base,
  pagesChecked: results.length,
  linksChecked: results.reduce((sum, page) => sum + page.links, 0),
  anchorsChecked: results.reduce((sum, page) => sum + page.anchors, 0),
  searchResultsChecked: searchResults.length,
  failures,
  results,
};

const outDir = path.join(ROOT, "docs", "evidence", "t10");
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "link-crawl.json"), `${JSON.stringify(output, null, 2)}\n`, "utf8");
const md = [
  "# 教程链接 / 锚点 crawl（T10.5）",
  "",
  `> ${output.generatedAt} ｜ base ${base}`,
  "",
  `- 页面：${output.pagesChecked}`,
  `- 站内链接：${output.linksChecked}`,
  `- 锚点：${output.anchorsChecked}`,
  `- 搜索前 20 条：${output.searchResultsChecked}`,
  `- 失败：${output.failures.length}`,
  "",
  "| 页面 | status | links | anchors | failures |",
  "|---|---:|---:|---:|---|",
  ...results.map(
    (page) =>
      `| ${page.url} | ${page.status} | ${page.links} | ${page.anchors} | ${page.failures.length} |`,
  ),
  "",
  ...(failures.length > 0 ? ["## 失败明细", "", ...failures.map((failure) => `- ${failure}`)] : ["无死链、无缺失锚点。"]),
  "",
].join("\n");
writeFileSync(path.join(outDir, "link-crawl.md"), md, "utf8");

console.log(
  `pages=${output.pagesChecked} links=${output.linksChecked} anchors=${output.anchorsChecked} search=${output.searchResultsChecked} failures=${output.failures.length}`,
);
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
}
