#!/usr/bin/env node
/**
 * 构建 ZCode Site 只读快照 stage（部署用，不影响本地运行）
 *
 * 运行：
 *   KG_STANDALONE=1 npm run build -w @kg/web   # 先产出 standalone
 *   npm run site:build
 *
 * 做的事：
 *  1. 用 scripts/backup.ts 的 VACUUM INTO 生成一致性数据库快照
 *  2. 只复制 Web 运行时会读的 content 文件（页面 JSON + 图片），跳过 PDF/OCR/源码
 *  3. 图片转 WebP（默认宽 1300 / 质量 76），JSON 里的 .png/.jpg 引用同步改成 .webp
 *  4. 组装 .zcode-site/stage：standalone + static + content + DB + start.sh
 *  5. 清理 source map、macOS 二进制、sharp（若不需要），并做体积/引用/文件数断言
 *
 * 图片参数可用环境变量覆盖：
 *   SITE_IMAGE_WIDTH=1150 SITE_IMAGE_QUALITY=70 SITE_ASSET_BUDGET_MB=90 npm run site:build
 */
import {
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { TUTORIAL_REGISTRY } from "@kg/tutorial";
import { renderSiteStartSh } from "./lib/site-start-sh.ts";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const SITE_DIR = path.join(DASHBOARD_ROOT, ".zcode-site");
const STAGE = path.join(SITE_DIR, "stage");
const STANDALONE_BUILD = path.join(DASHBOARD_ROOT, "apps/web/.next-standalone");
const STANDALONE_ROOT = path.join(STANDALONE_BUILD, "standalone");
const STATIC_DIR = path.join(STANDALONE_BUILD, "static");
const CONTENT_ROOT = path.join(DASHBOARD_ROOT, "content");
const BACKUP_DIR = path.join(DASHBOARD_ROOT, "backups");

const IMAGE_WIDTH = Number(process.env.SITE_IMAGE_WIDTH ?? 1300);
const IMAGE_QUALITY = Number(process.env.SITE_IMAGE_QUALITY ?? 76);
const ASSET_BUDGET_BYTES =
  Number(process.env.SITE_ASSET_BUDGET_MB ?? 105) * 1024 * 1024;
const STAGE_BUDGET_BYTES = 200 * 1024 * 1024;
const FILE_LIMIT = 19_000;
const FILE_BYTES_LIMIT = 25 * 1024 * 1024;
const CONVERT_CONCURRENCY = 8;

/** JSON 里的资源引用：assets/<64hex>.<ext> */
const ASSET_REF_RE = /assets\/([a-f0-9]{64}\.[a-z0-9]+)/gi;

function fail(message: string): never {
  console.error(`\n[site:build] 失败：${message}`);
  process.exit(1);
}

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const info = lstatSync(full);
    if (info.isDirectory()) out.push(...walkFiles(full));
    else if (info.isFile()) out.push(full);
  }
  return out;
}

async function mapLimit<T>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (true) {
        const index = next++;
        if (index >= items.length) return;
        await fn(items[index]!, index);
      }
    },
  );
  await Promise.all(workers);
}

/** 把 JSON 里的图片引用改成 .webp，并收集本模块引用到的资源名 */
function rewriteRefs(raw: string, refs: Set<string>): string {
  return raw.replace(ASSET_REF_RE, (match: string, full: string) => {
    refs.add(full);
    if (/\.(png|jpe?g)$/i.test(full)) {
      return `assets/${full.slice(0, full.lastIndexOf("."))}.webp`;
    }
    return match;
  });
}

function listSortedBackups(prefix: "fenbi" | "learning"): string[] {
  if (!existsSync(BACKUP_DIR)) return [];
  const pattern =
    prefix === "fenbi"
      ? /^fenbi-\d{8}-\d{6}\.db$/
      : /^learning-\d{8}-\d{6}\.db$/;
  return readdirSync(BACKUP_DIR)
    .filter((name) => pattern.test(name))
    .map((name) => ({
      name,
      mtime: statSync(path.join(BACKUP_DIR, name)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime)
    .map((item) => path.join(BACKUP_DIR, item.name));
}

function latestBackup(prefix: "fenbi" | "learning" = "fenbi"): string {
  if (!existsSync(BACKUP_DIR)) fail(`备份目录不存在：${BACKUP_DIR}`);
  const first = listSortedBackups(prefix)[0];
  if (!first) fail(`没有找到 ${prefix}-*.db 备份`);
  return first;
}

function latestOptionalBackup(prefix: "learning"): string | null {
  return listSortedBackups(prefix)[0] ?? null;
}

function readMagic(file: string, length: number): Buffer {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(length);
    const read = readSync(fd, buf, 0, length, 0);
    return buf.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

function isMachO(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  const magics = new Set([
    0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xbebafeca,
  ]);
  return magics.has(buf.readUInt32BE(0)) || magics.has(buf.readUInt32LE(0));
}

function elfMachine(buf: Buffer): number | null {
  if (buf.length < 20) return null;
  if (buf[0] !== 0x7f || buf[1] !== 0x45 || buf[2] !== 0x4c || buf[3] !== 0x46) {
    return null;
  }
  // EI_DATA: 1 = little-endian
  return buf[4] === 2 ? buf.readUInt16BE(18) : buf.readUInt16LE(18);
}

interface ModuleStats {
  key: string;
  pages: number;
  converted: number;
  copiedOther: number;
  skipped: number;
  assetBytes: number;
}

async function buildContent(): Promise<ModuleStats[]> {
  console.log("[site:build] 转换教程内容 → WebP …");
  const stats: ModuleStats[] = [];

  for (const definition of TUTORIAL_REGISTRY) {
    const srcDir = path.join(CONTENT_ROOT, definition.contentDirName);
    const destDir = path.join(STAGE, "content", definition.contentDirName);
    if (!existsSync(srcDir)) fail(`内容目录不存在：${srcDir}`);

    mkdirSync(path.join(destDir, "pages"), { recursive: true });

    const refs = new Set<string>();
    for (const name of readdirSync(srcDir)) {
      const src = path.join(srcDir, name);
      if (!lstatSync(src).isFile() || !name.endsWith(".json")) continue;
      const raw = readFileSync(src, "utf8");
      writeFileSync(path.join(destDir, name), rewriteRefs(raw, refs));
    }

    let pages = 0;
    const pagesDir = path.join(srcDir, "pages");
    if (existsSync(pagesDir)) {
      for (const name of readdirSync(pagesDir)) {
        if (!name.endsWith(".json")) continue;
        const src = path.join(pagesDir, name);
        if (!lstatSync(src).isFile()) continue;
        const raw = readFileSync(src, "utf8");
        writeFileSync(path.join(destDir, "pages", name), rewriteRefs(raw, refs));
        pages++;
      }
    }

    // 申论题库（M22）：Web 从 content/shenlun/bank/** 读取，纯 JSON、无图片引用
    const bankSrc = path.join(srcDir, "bank");
    if (existsSync(bankSrc)) {
      cpSync(bankSrc, path.join(destDir, "bank"), { recursive: true });
    }

    // 申论小题方法模型（M63）：Web 从 content/shenlun/method-models/** 读取
    const methodModelsSrc = path.join(srcDir, "method-models");
    if (existsSync(methodModelsSrc)) {
      cpSync(methodModelsSrc, path.join(destDir, "method-models"), {
        recursive: true,
      });
    }

    // 图形推理深化选项解析（IR-08）：避免冷启动编译丢失 644 条逐项解析
    const optionNotesSrc = path.join(srcDir, "deepening", "option-notes.json");
    if (existsSync(optionNotesSrc)) {
      mkdirSync(path.join(destDir, "deepening"), { recursive: true });
      copyFileSync(
        optionNotesSrc,
        path.join(destDir, "deepening", "option-notes.json"),
      );
    }

    const stat: ModuleStats = {
      key: definition.key,
      pages,
      converted: 0,
      copiedOther: 0,
      skipped: 0,
      assetBytes: 0,
    };

    if (refs.size === 0) {
      stats.push(stat);
      continue;
    }

    const assetsSrc = path.join(srcDir, "assets");
    const assetsDest = path.join(destDir, "assets");
    if (!existsSync(assetsSrc)) {
      fail(`模块 ${definition.key} 有 ${refs.size} 个资源引用，但目录不存在：${assetsSrc}`);
    }
    mkdirSync(assetsDest, { recursive: true });

    const raster: { src: string; dest: string; label: string }[] = [];
    for (const refName of refs) {
      const src = path.join(assetsSrc, refName);
      if (!existsSync(src)) {
        fail(
          `引用的资源不存在：content/${definition.contentDirName}/assets/${refName}`,
        );
      }
      if (/\.(png|jpe?g)$/i.test(refName)) {
        raster.push({
          src,
          dest: path.join(assetsDest, refName.replace(/\.[^.]+$/, ".webp")),
          label: `${definition.contentDirName}/${refName}`,
        });
      } else {
        copyFileSync(src, path.join(assetsDest, refName));
        stat.copiedOther++;
      }
    }

    const referenced = new Set([...refs].map((name) => name.toLowerCase()));
    for (const name of readdirSync(assetsSrc)) {
      if (!/\.(png|jpe?g)$/i.test(name)) continue;
      if (!referenced.has(name.toLowerCase())) stat.skipped++;
    }

    let done = 0;
    await mapLimit(raster, CONVERT_CONCURRENCY, async (job) => {
      await sharp(job.src, { failOn: "none" })
        .rotate()
        .resize({ width: IMAGE_WIDTH, withoutEnlargement: true })
        .webp({
          quality: IMAGE_QUALITY,
          effort: 5,
          smartSubsample: true,
        })
        .toFile(job.dest);
      stat.converted++;
      stat.assetBytes += statSync(job.dest).size;
      done++;
      if (done % 200 === 0) {
        console.log(
          `  ${definition.key}: ${done}/${raster.length} 张（${mb(stat.assetBytes)}）`,
        );
      }
    });

    console.log(
      `  ${definition.key}: ${stat.pages} 页，${stat.converted} 张转 WebP（${mb(stat.assetBytes)}），` +
        `其他格式 ${stat.copiedOther}，未引用跳过 ${stat.skipped}`,
    );
    stats.push(stat);
  }

  // 速算题库：只读这两个 JSON
  const suansuanDest = path.join(STAGE, "content", "suansuan");
  mkdirSync(suansuanDest, { recursive: true });
  for (const name of ["bank.json", "manifest.json"]) {
    const src = path.join(CONTENT_ROOT, "suansuan", name);
    if (!existsSync(src)) fail(`速算内容缺失：${src}`);
    copyFileSync(src, path.join(suansuanDest, name));
  }

  // 预编译行测 2.0 Lesson IR（content/.ir/**）：同步复制并改写内嵌图片后缀为 .webp
  const irSrcRoot = path.join(CONTENT_ROOT, ".ir");
  if (existsSync(irSrcRoot)) {
    const irDestRoot = path.join(STAGE, "content", ".ir");
    const irRefs = new Set<string>();
    for (const file of walkFiles(irSrcRoot)) {
      const relPath = path.relative(irSrcRoot, file);
      const destFile = path.join(irDestRoot, relPath);
      mkdirSync(path.dirname(destFile), { recursive: true });
      if (file.endsWith(".json")) {
        const raw = readFileSync(file, "utf8");
        writeFileSync(destFile, rewriteRefs(raw, irRefs));
      } else {
        copyFileSync(file, destFile);
      }
    }
  }

  return stats;
}

function buildStage(): { entryRel: string } {
  console.log("[site:build] 组装 stage …");
  if (!existsSync(path.join(STANDALONE_ROOT, "apps/web/server.js"))) {
    fail(
      "缺少 standalone 构建。先运行：KG_STANDALONE=1 npm run build -w @kg/web",
    );
  }

  rmSync(STAGE, { recursive: true, force: true });
  mkdirSync(STAGE, { recursive: true });
  cpSync(STANDALONE_ROOT, STAGE, { recursive: true, dereference: true });

  const serverDir = path.join(STAGE, "apps/web");
  const distDirName = readdirSync(serverDir).find(
    (name) => name === ".next" || name === ".next-standalone",
  );
  if (!distDirName) fail(`standalone 里找不到 .next 目录：${serverDir}`);

  const staticDest = path.join(serverDir, distDirName, "static");
  rmSync(staticDest, { recursive: true, force: true });
  cpSync(STATIC_DIR, staticDest, { recursive: true });

  const publicDest = path.join(serverDir, "public");
  mkdirSync(publicDest, { recursive: true });
  const publicSrc = path.join(DASHBOARD_ROOT, "apps/web/public");
  if (existsSync(publicSrc)) {
    cpSync(publicSrc, publicDest, { recursive: true });
  }
  writeFileSync(
    path.join(publicDest, "robots.txt"),
    "User-agent: *\nDisallow: /\n",
  );

  // 最小根 package.json：Web 的 getDashboardRoot() 靠 name 找根目录。
  // 不能写 "type": "module"：apps/web/package.json 已声明 module，
  // 根目录若再声明会影响共同目录下的 CommonJS 文件。
  writeFileSync(
    path.join(STAGE, "package.json"),
    `${JSON.stringify({ name: "kaogong-dashboard", private: true }, null, 2)}\n`,
  );

  mkdirSync(path.join(STAGE, "data"), { recursive: true });
  console.log("[site:build] 备份数据库（VACUUM INTO）…");
  execFileSync("npm", ["run", "backup"], {
    cwd: DASHBOARD_ROOT,
    stdio: "inherit",
  });
  const snapshot = latestBackup("fenbi");
  // 包内单文件上限 25MB，fenbi.db 会随采集持续增长；压缩后由 start.sh 解压到可写目录。
  const fenbiBytes = readFileSync(snapshot);
  const fenbiGz = gzipSync(fenbiBytes, { level: 9 });
  const fenbiGzPath = path.join(STAGE, "data/fenbi.db.gz");
  writeFileSync(fenbiGzPath, fenbiGz);
  console.log(
    `  fenbi 数据库快照：${mb(fenbiBytes.length)} → gzip ${mb(fenbiGz.length)}`,
  );
  if (fenbiGz.length > FILE_BYTES_LIMIT) {
    fail(
      `压缩后的 fenbi.db.gz ${mb(fenbiGz.length)} 仍超过单文件 ${mb(FILE_BYTES_LIMIT)}`,
    );
  }

  const learningSnapshot = latestOptionalBackup("learning");
  if (!learningSnapshot) {
    fail(
      "没有找到 learning-*.db 备份。先确认 data/learning.db 存在并运行 npm run backup，" +
        "否则线上学习进度会是空库。",
    );
  }
  copyFileSync(learningSnapshot, path.join(STAGE, "data/learning.db"));
  console.log(`  learning 数据库快照：${mb(statSync(learningSnapshot).size)}`);

  const entryRel = path.relative(STAGE, path.join(serverDir, "server.js"));
  writeFileSync(path.join(STAGE, "start.sh"), renderSiteStartSh(entryRel), {
    mode: 0o755,
  });
  return { entryRel };
}


function cleanupStage(): { removedMaps: number; removedBinaries: number } {
  let removedMaps = 0;
  let removedBinaries = 0;

  for (const file of walkFiles(STAGE)) {
    const name = path.basename(file);
    if (name.endsWith(".map") || name === ".DS_Store" || /^\.env(\.|$)/.test(name)) {
      rmSync(file, { force: true });
      if (name.endsWith(".map")) removedMaps++;
    }
  }

  if (process.env.SITE_KEEP_SHARP !== "1") {
    for (const dir of [
      path.join(STAGE, "node_modules/sharp"),
      path.join(STAGE, "node_modules/@img"),
    ]) {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  for (const file of walkFiles(STAGE)) {
    if (!/\.(node|dylib|so)$/.test(file)) continue;
    const buf = readMagic(file, 24);
    const machine = elfMachine(buf);
    const foreign = isMachO(buf) || (machine !== null && machine !== 0x3e);
    if (foreign) {
      rmSync(file, { force: true });
      removedBinaries++;
    }
  }

  return { removedMaps, removedBinaries };
}

function verifyStage(stats: ModuleStats[]): void {
  console.log("[site:build] 校验引用与体积 …");

  const leftoverRe = /assets\/[a-f0-9]{64}\.(?:png|jpe?g)/i;
  for (const file of walkFiles(path.join(STAGE, "content"))) {
    if (!file.endsWith(".json")) continue;
    const raw = readFileSync(file, "utf8");
    if (leftoverRe.test(raw)) {
      fail(`仍存在未改写的图片引用：${path.relative(STAGE, file)}`);
    }
  }

  // 子目录内容（如申论题库、方法模型、IR 产物）也必须进入 stage
  for (const definition of TUTORIAL_REGISTRY) {
    const srcBank = path.join(CONTENT_ROOT, definition.contentDirName, "bank");
    const destBank = path.join(STAGE, "content", definition.contentDirName, "bank");
    if (existsSync(srcBank) && !existsSync(path.join(destBank, "manifest.json"))) {
      fail(`内容子目录未打包：content/${definition.contentDirName}/bank`);
    }
    const srcModels = path.join(
      CONTENT_ROOT,
      definition.contentDirName,
      "method-models",
      "manifest.json",
    );
    const destModels = path.join(
      STAGE,
      "content",
      definition.contentDirName,
      "method-models",
      "manifest.json",
    );
    if (existsSync(srcModels) && !existsSync(destModels)) {
      fail(`内容子目录未打包：content/${definition.contentDirName}/method-models`);
    }
  }
  if (existsSync(path.join(CONTENT_ROOT, ".ir")) && !existsSync(path.join(STAGE, "content", ".ir"))) {
    fail("内容子目录未打包：content/.ir");
  }

  // 线上学习记录从包内快照 seed，缺库会让用户以为进度被清空
  if (!existsSync(path.join(STAGE, "data/learning.db"))) {
    fail("stage 缺少 data/learning.db（学习进度快照），拒绝生成空库部署包");
  }
  // fenbi.db 以 gzip 打包，避免单文件超过平台 25MB 上限
  const fenbiGz = path.join(STAGE, "data/fenbi.db.gz");
  if (!existsSync(fenbiGz)) {
    fail("stage 缺少 data/fenbi.db.gz");
  }
  if (existsSync(path.join(STAGE, "data/fenbi.db"))) {
    fail("stage 不应包含明文 data/fenbi.db（会触发单文件 25MB 上限）");
  }
  if (statSync(fenbiGz).size > FILE_BYTES_LIMIT) {
    fail(`data/fenbi.db.gz 超过单文件 ${mb(FILE_BYTES_LIMIT)}`);
  }

  const files = walkFiles(STAGE);
  let stageBytes = 0;
  let maxFileBytes = 0;
  let maxFile = "";
  for (const file of files) {
    const size = statSync(file).size;
    stageBytes += size;
    if (size > maxFileBytes) {
      maxFileBytes = size;
      maxFile = file;
    }
  }
  const assetBytes = stats.reduce((sum, stat) => sum + stat.assetBytes, 0);

  console.log(
    `  图片合计：${stats.reduce((sum, s) => sum + s.converted, 0)} 张 / ${mb(assetBytes)}`,
  );
  console.log(
    `  stage：${mb(stageBytes)}，${files.length.toLocaleString("en-US")} 个文件，最大 ${mb(maxFileBytes)}（${path.relative(STAGE, maxFile)}）`,
  );

  if (assetBytes > ASSET_BUDGET_BYTES) {
    fail(
      `图片 ${mb(assetBytes)} 超过预算 ${mb(ASSET_BUDGET_BYTES)}。` +
        " 降低参数重跑：SITE_IMAGE_WIDTH=1150 SITE_IMAGE_QUALITY=70 npm run site:build",
    );
  }
  if (stageBytes > STAGE_BUDGET_BYTES) {
    fail(`stage ${mb(stageBytes)} 超过 ${mb(STAGE_BUDGET_BYTES)}`);
  }
  if (files.length > FILE_LIMIT) {
    fail(`文件数 ${files.length} 超过 ${FILE_LIMIT}`);
  }
  if (maxFileBytes > FILE_BYTES_LIMIT) {
    fail(`单文件 ${mb(maxFileBytes)} 超过 25MB：${maxFile}`);
  }

  console.log("  预算检查：OK");
}

async function main(): Promise<void> {
  console.log(
    `[site:build] 图片参数：width=${IMAGE_WIDTH} quality=${IMAGE_QUALITY}`,
  );
  const server = buildStage();
  const stats = await buildContent();
  const cleanup = cleanupStage();
  if (cleanup.removedMaps > 0 || cleanup.removedBinaries > 0) {
    console.log(
      `[site:build] 清理：${cleanup.removedMaps} 个 .map，${cleanup.removedBinaries} 个非 linux 二进制`,
    );
  }
  verifyStage(stats);

  console.log("\n[site:build] 完成");
  console.log(`  stage: ${STAGE}`);
  console.log(`  入口:  ${server.entryRel}`);
  console.log("  下一步：");
  console.log("    PORT=3200 bash .zcode-site/stage/start.sh");
  console.log("    zcode-site check .zcode-site/stage");
}

await main();
