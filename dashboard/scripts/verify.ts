#!/usr/bin/env node
/**
 * 数据基线校验（任务书 §10）— 编排器
 *
 * 运行：
 *   npm run verify                       全部 340 条（含 8 教程各自的内容检查）
 *   npm run verify -- --only=RPT         只跑报告组
 *   npm run verify -- --only=RPT-03      只跑单条
 *   npm run verify -- --only=!RTY        排除重试组（117 条）
 *   npm run verify -- --only=RPT,!RPT-03 报告组但排除 03
 *   npm run verify -- --json             机器可读（需加 --silent，见下）
 *
 * 原则：所有断言来自任务书 §1 的实测值。数字对不上时**先诊断，不改断言**。
 *
 * 分组（对齐原有 check 函数，只搬家不改逻辑）：
 *   RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / COL 6 / RTY 5 / M2 38 / M4 11 / M5 4 / WEB 13 / TUT 17 / YAN 17 / XSL 20 / LUN 19 / TX 22 / SL 22 / SLM 25 / SLN 18 / SLH 5 / SBL 11 / SLX 11 / SLE 7 / SET 9 / SLT 6 / SLA 4 / M15 5 / SS 14 = 361
 */
import type { Check, CheckGroup, CheckResult } from "./checks/types.ts";
import { reportGroup } from "./checks/report.ts";
import { historyGroup } from "./checks/history.ts";
import { sessionGroup } from "./checks/session.ts";
import { answersGroup } from "./checks/answers.ts";
import { snapshotGroup } from "./checks/snapshot.ts";
import { errorsGroup } from "./checks/errors.ts";
import { invariantsGroup } from "./checks/invariants.ts";
import { collectorGroup } from "./checks/collector.ts";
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
import { shenlunEssayGroup } from "./checks/shenlun-essay.ts";
import { shenlunEssayTrainGroup } from "./checks/shenlun-essay-train.ts";
import { shenlunTemplateGroup } from "./checks/shenlun-template.ts";
import { shenlunAnnotationGroup } from "./checks/shenlun-annotation.ts";
import { shenlunEvidenceGroup } from "./checks/shenlun-evidence.ts";
import { suansuanGroup } from "./checks/suansuan.ts";
import {
  lunzhengGroup,
  m15Group,
  shenlunFangfaGroup,
  shuliangGroup,
  tutorialGroup,
  tuxingGroup,
  xingshiGroup,
  yanyuGroup,
} from "./checks/tutorial.ts";

// ---------------------------------------------------------------------------
// 参数解析
// ---------------------------------------------------------------------------

interface Args {
  only?: string;
  json: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") args.json = true;
    else if (a?.startsWith("--only=")) args.only = a.slice("--only=".length);
    else if (a === "--only") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--only 需要一个值（如 RPT 或 RPT-03）");
      args.only = v;
      i += 1;
    } else if (a === "--help" || a === "-h") {
      console.log(
        [
          "用法：npm run verify [-- --only=<pattern>] [--json]",
          "",
          "  --only=RPT           只跑报告组（9 条）",
          "  --only=RPT-03        只跑单条",
          "  --only=!RTY          排除重试组（RTY 5 条）",
          "  --only=RPT,SES       跑两组",
          "  --only=RPT,!RPT-03   报告组但排除 03（8 条）",
          "  --only=SLH           只跑申论学习中心组（5 条）",
          "  --only=SBL           只跑申论题库组（11 条）",
          "  --only=SLX           只跑申论体验组（11 条）",
          "  --only=SLA           只跑申论给定资料批注组（4 条）",
          "  --only=COL           只跑采集载荷完整性闸门组（6 条）",
          "  --only=UI            只跑前端不变量组（7 条）",
          "  --only=SS            只跑速算练习题库组（14 条）",
          "  --json               机器可读输出（用 npm run --silent，否则 npm banner 污染）",
          "",
          "规则：排除优先于包含；支持组前缀与精确 id 两级匹配。",
          "",
          "分组：RPT 9 / HIS 8 / SES 11 / ANS 12 / SNP 9 / ERR 4 / INV 5 / COL 6 / RTY 5 / M2 38 / M4 11 / M5 4 / WEB 13 / TUT 17 / YAN 17 / XSL 20 / LUN 19 / TX 22 / SL 22 / SLM 25 / SLN 18 / SLH 5 / SBL 11 / SLX 11 / SLE 7 / SET 9 / SLT 6 / SLA 4 / M15 5 / SS 14 = 361",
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

// ---------------------------------------------------------------------------
// 执行
// ---------------------------------------------------------------------------

interface ExecutedCheck {
  id: string;
  name: string;
  ok: boolean;
  skipped: boolean;
  detail: string;
  repro?: string;
  group: string;
}

async function runCheck(group: CheckGroup, check: Check): Promise<ExecutedCheck> {
  let r: CheckResult;
  try {
    r = await check.run();
  } catch (e) {
    r = {
      ok: false,
      detail: e instanceof Error ? e.message : String(e),
      repro: `npm run verify -- --only=${check.id}`,
    };
  }
  return {
    id: check.id,
    name: check.name,
    ok: r.ok,
    skipped: r.skipped === true,
    detail: r.detail,
    ...(r.ok ? {} : r.repro ? { repro: r.repro } : {}),
    group: group.prefix,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const allGroups: readonly CheckGroup[] = [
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
    shenlunFangfaGroup,
    shenlunGroup,
    shenlunHubGroup,
    shenlunBankGroup,
    shenlunExperienceGroup,
    shenlunEssayGroup,
    shenlunEssayTrainGroup,
    shenlunTemplateGroup,
    shenlunAnnotationGroup,
    shenlunEvidenceGroup,
    m15Group,
    suansuanGroup,
  ];

  const groups = filterGroups(allGroups, args.only);
  if (groups.length === 0) {
    const msg = `--only=${args.only ?? ""} 没有匹配到任何断言`;
    if (args.json) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: msg, summary: null, checks: [] })}\n`);
    } else {
      console.error(`✗ ${msg}`);
    }
    process.exitCode = 1;
    return;
  }

  const executed: ExecutedCheck[] = [];
  for (const g of groups) {
    for (const c of g.checks) {
      executed.push(await runCheck(g, c));
    }
  }

  const skipped = executed.filter((c) => c.skipped).length;
  const passed = executed.filter((c) => c.ok && !c.skipped).length;
  const failed = executed.filter((c) => !c.ok && !c.skipped).length;
  const total = executed.length;
  const ok = failed === 0;

  const groupSummary = groups.map((g) => {
    const list = executed.filter((c) => c.group === g.prefix);
    const groupSkipped = list.filter((c) => c.skipped).length;
    return {
      prefix: g.prefix,
      label: g.label,
      passed: list.filter((c) => c.ok && !c.skipped).length,
      skipped: groupSkipped,
      total: list.length,
    };
  });

  if (args.json) {
    // stdout 只有这一行
    process.stdout.write(
      `${JSON.stringify({
        ok,
        summary: { passed, skipped, total, groups: groupSummary },
        checks: executed.map((c) => ({
          id: c.id,
          name: c.name,
          ok: c.ok,
          skipped: c.skipped,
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
    console.log(`${mark} ${c.id} ${c.name.padEnd(width)}  ${c.detail}`);
    if (!c.ok && !c.skipped && c.repro) {
      console.log(`     复现：${c.repro}`);
    }
  }
  console.log("─".repeat(72));

  // 分组统计
  console.log("分组统计：");
  for (const g of groupSummary) {
    const mark = g.passed + g.skipped === g.total ? "✓" : "✗";
    const counts =
      g.skipped > 0
        ? `${g.passed} passed / ${g.skipped} skipped`
        : `${g.passed}/${g.total}`;
    console.log(`  ${mark} ${g.prefix.padEnd(4)} ${g.label.padEnd(22)} ${counts}`);
  }
  console.log("─".repeat(72));
  console.log(
    skipped > 0
      ? `${passed} passed / ${skipped} skipped (${total} total)${ok ? " 🎉" : ""}`
      : `${passed}/${total} passed${ok ? " 🎉" : ""}`,
  );
  console.log("");
  if (!ok) process.exitCode = 1;
}

try {
  await main();
} catch (e) {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
