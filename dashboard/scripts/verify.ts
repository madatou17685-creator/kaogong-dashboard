#!/usr/bin/env node
/**
 * 数据基线校验（任务书 §10）— 编排器
 *
 * 运行：
 *   npm run verify                       全部 436 条（frozen 5 + live 431）
 *   npm run verify -- --mode=frozen      只跑 FRZ-01..05（/tmp 合成库）
 *   npm run verify -- --mode=live        只跑生产库/实时接口
 *   npm run verify -- --only=RPT         只跑报告组
 *   npm run verify -- --only=RPT-03      只跑单条
 *   npm run verify -- --only=!RTY        排除重试组（117 条）
 *   npm run verify -- --only=RPT,!RPT-03 报告组但排除 03
 *   npm run verify -- --allow-skip=TUT   显式放行内容组 skipped（默认不放行）
 *   npm run verify -- --json             机器可读（需加 --silent，见下）
 *
 * 原则：live 断言只锁结构/一致性/范围；精确公式与口径由 frozen fixture 锁。
 *
 * 分组：
 *   FRZ 5 / RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / COL 12 / RTY 5 / M2 38 / M4 12 / M5 4 / WEB 19 / UI 7 / TUT 22 / YAN 24 / XSL 26 / LUN 25 / TX 33 / SL 27 / SLM 30 / SLN 18 / SLH 5 / SBL 11 / SLX 11 / SLE 7 / SET 9 / SLT 6 / SLA 4 / SLQ 5 / M15 5 / SS 14 / ZLX 7 = 449
 */
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openFileTestDb } from "../packages/db/src/testing.ts";
import type { Check, CheckGroup, CheckMode, CheckResult } from "./checks/types.ts";
import { reportGroup } from "./checks/report.ts";
import { historyGroup } from "./checks/history.ts";
import { sessionGroup } from "./checks/session.ts";
import { answersGroup } from "./checks/answers.ts";
import { snapshotGroup } from "./checks/snapshot.ts";
import { errorsGroup } from "./checks/errors.ts";
import { invariantsGroup } from "./checks/invariants.ts";
import { collectorGroup } from "./checks/collector.ts";
import { frozenGroup } from "./checks/frozen.ts";
import { retryGroup } from "./checks/retry.ts";
import { metricsGroup } from "./checks/metrics.ts";
import { m4Group } from "./checks/m4.ts";
import { m5Group } from "./checks/m5.ts";
import { webGroup } from "./checks/web.ts";
import { uiGroup } from "./checks/ui.ts";
import { shenlunGroup } from "./checks/shenlun.ts";
import { shenlunHubGroup } from "./checks/shenlun-hub.ts";
import { shenlunBankGroup } from "./checks/shenlun-bank.ts";
import { shenlunExperienceGroup } from "./checks/shenlun-experience.ts";
import { shenlunMethodGroup } from "./checks/shenlun-method.ts";
import { shenlunEssayGroup } from "./checks/shenlun-essay.ts";
import { shenlunEssayTrainGroup } from "./checks/shenlun-essay-train.ts";
import { shenlunTemplateGroup } from "./checks/shenlun-template.ts";
import { shenlunAnnotationGroup } from "./checks/shenlun-annotation.ts";
import { shenlunEvidenceGroup } from "./checks/shenlun-evidence.ts";
import { suansuanGroup } from "./checks/suansuan.ts";
import {
  dingyiGroup,
  irGroup,
} from "./checks/tutorial-ir.ts";
import { tutorialWorkbenchGroup } from "./checks/tutorial-workbench.ts";
import { tutorialPracticeGroup } from "./checks/tutorial-practice.ts";
import {
  lunzhengGroup,
  m15Group,
  shenlunFangfaGroup,
  shuliangGroup,
  tutorialGroup,
  tuxingGroup,
  xingshiGroup,
  yanyuGroup,
  ziliaofenxiEnhancementGroup,
} from "./checks/tutorial.ts";

// ---------------------------------------------------------------------------
// 参数解析
// ---------------------------------------------------------------------------

interface Args {
  only?: string;
  json: boolean;
  /** M39.1：默认 all；frozen 只跑 fixture 断言，live 只跑生产不变量 */
  mode: "all" | "frozen" | "live";
  /** M39.3：显式允许跳过的组前缀（默认空 = skipped 不算通过） */
  allowSkip: Set<string>;
}

function parseAllowSkip(raw: string | undefined): Set<string> {
  if (raw === undefined) throw new Error("--allow-skip 需要一个值（如 TUT,YAN）");
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

function parseArgs(argv: string[]): Args {
  const args: Args = { json: false, mode: "all", allowSkip: new Set() };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") args.json = true;
    else if (a?.startsWith("--only=")) args.only = a.slice("--only=".length);
    else if (a === "--only") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--only 需要一个值（如 RPT 或 RPT-03）");
      args.only = v;
      i += 1;
    } else if (a?.startsWith("--mode=")) {
      const v = a.slice("--mode=".length);
      if (v !== "all" && v !== "frozen" && v !== "live") {
        throw new Error(`--mode 只支持 all | frozen | live，收到：${v}`);
      }
      args.mode = v;
    } else if (a === "--mode") {
      const v = argv[i + 1];
      if (v !== "all" && v !== "frozen" && v !== "live") {
        throw new Error(`--mode 只支持 all | frozen | live，收到：${String(v)}`);
      }
      args.mode = v;
      i += 1;
    } else if (a?.startsWith("--allow-skip=")) {
      args.allowSkip = parseAllowSkip(a.slice("--allow-skip=".length));
    } else if (a === "--allow-skip") {
      args.allowSkip = parseAllowSkip(argv[i + 1]);
      i += 1;
    } else if (a === "--help" || a === "-h") {
      console.log(
        [
          "用法：npm run verify [-- --mode=<all|frozen|live>] [--only=<pattern>] [--allow-skip=<组前缀>] [--json]",
          "",
          "  --mode=all           先跑 frozen fixture，再跑 live（默认）",
          "  --mode=frozen        只跑 FRZ-01..05（/tmp 合成库，不碰生产库）",
          "  --mode=live          只跑生产库/实时接口不变量（不跑 FRZ）",
          "  --only=RPT           只跑报告组（9 条）",
          "  --only=RPT-03        只跑单条",
          "  --only=!RTY          排除重试组（RTY 5 条）",
          "  --only=RPT,SES       跑两组",
          "  --only=RPT,!RPT-03   报告组但排除 03（8 条）",
          "  --only=FRZ           只跑 frozen fixture 组（5 条）",
          "  --only=SLH           只跑申论学习中心组（5 条）",
          "  --only=SBL           只跑申论题库组（11 条）",
          "  --only=SLX           只跑申论体验组（11 条）",
          "  --only=SLA           只跑申论给定资料批注组（4 条）",
          "  --only=COL           只跑采集载荷完整性闸门组（12 条）",
          "  --only=UI            只跑前端不变量组（7 条）",
          "  --only=SS            只跑速算练习题库组（14 条）",
          "  --allow-skip=TUT,YAN 显式放行内容组的 skipped；默认 skipped 不算通过",
          "  --json               机器可读输出（用 npm run --silent，否则 npm banner 污染）",
          "",
          "规则：排除优先于包含；支持组前缀与精确 id 两级匹配。",
          "",
          "分组：FRZ 5 / RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / COL 12 / RTY 5 / M2 38 / M4 12 / M5 4 / WEB 19 / UI 7 / TUT 22 / YAN 24 / XSL 25 / LUN 24 / TX 33 / SL 27 / SLM 30 / SLN 18 / SLH 5 / SBL 11 / SLX 11 / SLE 7 / SET 9 / SLT 6 / SLA 4 / SLQ 5 / M15 5 / SS 14 = 440",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${a}`);
    }
  }
  return args;
}

// ---------------------------------------------------------------------------
// 过滤：排除优先于包含；支持「前缀」与「精确 id」两级匹配
// ---------------------------------------------------------------------------

function matchId(id: string, pattern: string): boolean {
  return id === pattern || id.startsWith(`${pattern}-`);
}

function filterGroups(groups: readonly CheckGroup[], only?: string): CheckGroup[] {
  if (!only) return [...groups];

  const parts = only
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const excludes = parts.filter((p) => p.startsWith("!")).map((p) => p.slice(1));
  const includes = parts.filter((p) => !p.startsWith("!"));

  const isExcluded = (id: string) => excludes.some((e) => matchId(id, e));
  const isIncluded = (id: string) => includes.length === 0 || includes.some((i) => matchId(id, i));

  return groups
    .map((g) => ({
      ...g,
      checks: g.checks.filter((c) => isIncluded(c.id) && !isExcluded(c.id)),
    }))
    .filter((g) => g.checks.length > 0);
}

/** M39.1：按 mode 过滤；live 是默认，未标 mode 的断言都算 live。 */
function filterGroupsByMode(
  groups: readonly CheckGroup[],
  mode: Args["mode"],
): CheckGroup[] {
  if (mode === "all") return [...groups];
  return groups
    .map((g) => ({
      ...g,
      checks: g.checks.filter((c) => (c.mode ?? "live") === mode),
    }))
    .filter((g) => g.checks.length > 0);
}

// ---------------------------------------------------------------------------
// 执行
// ---------------------------------------------------------------------------

interface ExecutedCheck {
  id: string;
  name: string;
  ok: boolean;
  skipped: boolean;
  mode: CheckMode;
  detail: string;
  repro?: string;
  group: string;
}

async function runCheck(group: CheckGroup, check: Check): Promise<ExecutedCheck> {
  const mode: CheckMode = check.mode ?? "live";
  let r: CheckResult;
  try {
    r = await check.run();
  } catch (e) {
    r = {
      ok: false,
      detail: e instanceof Error ? e.message : String(e),
      repro: `npm run verify -- --mode=${mode} --only=${check.id}`,
    };
  }
  return {
    id: check.id,
    name: check.name,
    ok: r.ok,
    skipped: r.skipped === true,
    mode,
    detail: r.detail,
    ...(r.ok ? {} : r.repro ? { repro: r.repro } : {}),
    group: group.prefix,
  };
}

interface ModeStats {
  passed: number;
  failed: number;
  skipped: number;
  total: number;
}

function statsOf(list: readonly ExecutedCheck[]): ModeStats {
  return {
    passed: list.filter((c) => c.ok && !c.skipped).length,
    failed: list.filter((c) => !c.ok && !c.skipped).length,
    skipped: list.filter((c) => c.skipped).length,
    total: list.length,
  };
}

const FROZEN_SEED = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "frozen-seed.sql",
);

function frozenDbPath(): string {
  return path.join("/tmp", `kg-verify-frozen-${process.pid}.db`);
}

function cleanupFileDb(file: string): void {
  for (const suffix of ["", "-wal", "-shm"]) {
    rmSync(`${file}${suffix}`, { force: true });
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const allGroups: readonly CheckGroup[] = [
    frozenGroup,
    reportGroup,
    historyGroup,
    sessionGroup,
    answersGroup,
    snapshotGroup,
    errorsGroup,
    invariantsGroup,
    collectorGroup,
    retryGroup,
    metricsGroup,
    m4Group,
    m5Group,
    webGroup,
    uiGroup,
    tutorialGroup,
    yanyuGroup,
    xingshiGroup,
    lunzhengGroup,
    tuxingGroup,
    shuliangGroup,
    dingyiGroup,
    irGroup,
    tutorialWorkbenchGroup,
    tutorialPracticeGroup,
    shenlunFangfaGroup,
    shenlunGroup,
    shenlunHubGroup,
    shenlunBankGroup,
    shenlunExperienceGroup,
    shenlunMethodGroup,
    shenlunEssayGroup,
    shenlunEssayTrainGroup,
    shenlunTemplateGroup,
    shenlunAnnotationGroup,
    shenlunEvidenceGroup,
    m15Group,
    suansuanGroup,
    ziliaofenxiEnhancementGroup,
  ];

  // 先按 mode 过滤，再按 --only 过滤（任务书 §4.1）。
  const groups = filterGroups(filterGroupsByMode(allGroups, args.mode), args.only);
  if (groups.length === 0) {
    const msg =
      `--mode=${args.mode}` +
      (args.only ? ` --only=${args.only}` : "") +
      " 没有匹配到任何断言";
    if (args.json) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: msg, summary: null, checks: [] })}\n`);
    } else {
      console.error(`✗ ${msg}`);
    }
    process.exitCode = 1;
    return;
  }

  const scheduled = groups.flatMap((group) =>
    group.checks.map((check) => ({ group, check })),
  );
  const frozenScheduled = scheduled.filter(
    (s) => (s.check.mode ?? "live") === "frozen",
  );
  const liveScheduled = scheduled.filter(
    (s) => (s.check.mode ?? "live") !== "frozen",
  );

  const executed: ExecutedCheck[] = [];

  // M39.1：frozen 用 /tmp 文件库 + 真实 migrations + seed，不碰生产库。
  if (frozenScheduled.length > 0) {
    const file = frozenDbPath();
    const savedDbPath = process.env.DB_PATH;
    let setupError: string | null = null;
    try {
      cleanupFileDb(file);
      const db = openFileTestDb(file);
      try {
        db.exec(readFileSync(FROZEN_SEED, "utf8"));
      } finally {
        db.close();
      }
      process.env.DB_PATH = file;
    } catch (e) {
      setupError = e instanceof Error ? e.message : String(e);
    }

    if (setupError !== null) {
      for (const s of frozenScheduled) {
        executed.push({
          id: s.check.id,
          name: s.check.name,
          ok: false,
          skipped: false,
          mode: "frozen",
          detail: `fixture 创建失败：${setupError}`,
          repro: `npm run verify -- --mode=frozen --only=${s.check.id}`,
          group: s.group.prefix,
        });
      }
    } else {
      for (const s of frozenScheduled) {
        executed.push(await runCheck(s.group, s.check));
      }
    }

    if (savedDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = savedDbPath;
    cleanupFileDb(file);
  }

  // frozen 失败不阻止 live 运行（任务书 §4.1）。
  for (const s of liveScheduled) {
    executed.push(await runCheck(s.group, s.check));
  }

  const frozenStats = statsOf(executed.filter((c) => c.mode === "frozen"));
  const liveStats = statsOf(executed.filter((c) => c.mode === "live"));
  const skipped = executed.filter((c) => c.skipped).length;
  const passed = executed.filter((c) => c.ok && !c.skipped).length;
  const failed = executed.filter((c) => !c.ok && !c.skipped).length;
  const total = executed.length;
  const unallowedSkipped = executed.filter(
    (c) => c.skipped && !args.allowSkip.has(c.group),
  ).length;
  // M39.3：skipped 默认不算通过；只有显式 --allow-skip=<组> 才放行。
  const ok = failed === 0 && unallowedSkipped === 0;

  const groupSummary = groups.map((g) => {
    const list = executed.filter((c) => c.group === g.prefix);
    const groupSkipped = list.filter((c) => c.skipped).length;
    return {
      prefix: g.prefix,
      label: g.label,
      passed: list.filter((c) => c.ok && !c.skipped).length,
      failed: list.filter((c) => !c.ok && !c.skipped).length,
      skipped: groupSkipped,
      total: list.length,
    };
  });

  if (args.json) {
    // stdout 只有这一行
    process.stdout.write(
      `${JSON.stringify({
        ok,
        summary: {
          passed,
          skipped,
          failed,
          total,
          unallowedSkipped,
          allowSkip: [...args.allowSkip],
          frozen: frozenStats,
          live: liveStats,
          groups: groupSummary,
        },
        checks: executed.map((c) => ({
          id: c.id,
          name: c.name,
          ok: c.ok,
          skipped: c.skipped,
          mode: c.mode,
          detail: c.detail,
          ...(c.repro ? { repro: c.repro } : {}),
        })),
      })}\n`,
    );
    if (!ok) process.exitCode = 1;
    return;
  }

  // 人类可读输出
  const width = Math.max(...executed.map((c) => c.name.length), 10);
  console.log("");
  console.log("─".repeat(72));
  for (const c of executed) {
    const mark = c.skipped ? "○" : c.ok ? "✓" : "✗";
    const mode = c.mode === "frozen" ? "F" : "L";
    console.log(`${mark} [${mode}] ${c.id} ${c.name.padEnd(width)}  ${c.detail}`);
    if (!c.ok && !c.skipped && c.repro) {
      console.log(`     复现：${c.repro}`);
    }
  }
  console.log("─".repeat(72));

  // 分组统计
  console.log("分组统计：");
  for (const g of groupSummary) {
    const skipAllowed = g.skipped === 0 || args.allowSkip.has(g.prefix);
    const mark = g.failed === 0 && skipAllowed ? "✓" : "✗";
    const counts =
      `${g.passed}/${g.total}` +
      (g.skipped > 0
        ? ` / ${g.skipped} skipped${args.allowSkip.has(g.prefix) ? "（已放行）" : "（未放行）"}`
        : "");
    console.log(`  ${mark} ${g.prefix.padEnd(4)} ${g.label.padEnd(22)} ${counts}`);
  }
  console.log("─".repeat(72));
  const fmt = (label: string, s: ModeStats): string =>
    `${label} ${s.passed}/${s.total}` +
    (s.failed > 0 ? `（${s.failed} failed）` : "");
  console.log(fmt("frozen", frozenStats));
  console.log(fmt("live  ", liveStats));
  if (skipped > 0) {
    console.log(
      `skipped ${skipped}` +
        (unallowedSkipped > 0
          ? `（未放行 ${unallowedSkipped} → 失败）`
          : "（已放行）"),
    );
  }
  console.log(`${passed}/${total} passed${ok ? " 🎉" : ""}`);
  console.log("");
  if (!ok) process.exitCode = 1;
}

try {
  await main();
} catch (e) {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
