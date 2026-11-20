#!/usr/bin/env node
/**
 * 申论小题方法模型 · 覆盖审计（M65）
 *
 * 读取 content/shenlun/method-models 与 content/shenlun/bank，
 * 逐模型输出每点候选/桶/锚点覆盖，以及 hard/soft 问题。
 *
 * 用法：
 *   npm run shenlun:method:audit
 *   npm run shenlun:method:audit -- --strict
 *   npm run shenlun:method:audit -- --json
 */
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import { readShenlunBankQuestion } from "@kg/tutorial/shenlun-bank-io";
import {
  auditShenlunMethodModel,
  type ShenlunMethodModelAudit,
} from "@kg/tutorial/shenlun-method-model-audit";

interface Args {
  strict: boolean;
  json: boolean;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { strict: false, json: false };
  for (const arg of argv) {
    if (arg === "--strict") args.strict = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "用法：npm run shenlun:method:audit [-- --strict] [-- --json]",
          "",
          "  --strict  有 hard 问题即非零退出",
          "  --json    输出机器可读 JSON",
          "  --help    显示本帮助",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return args;
}

function pad(value: string | number, width: number): string {
  const text = String(value);
  return text.length >= width ? text : `${text}${" ".repeat(width - text.length)}`;
}

function printAudit(audit: ShenlunMethodModelAudit): void {
  console.log(
    [
      "\n" + audit.questionKey,
      `${audit.questionType} · 点 ${audit.points} · 候选 ${audit.candidates} · 陷阱 ${audit.traps} · 锚点 ${audit.anchors} · 参考 ${audit.references}`,
    ].join("\n"),
  );
  console.log(
    `  ${pad("point", 10)}${pad("候选", 6)}${pad("桶", 4)}${pad("锚点", 6)}每参考锚点`,
  );
  for (const point of audit.pointCoverage) {
    const byReference = Object.entries(point.anchorsByReference)
      .map(([referenceId, count]) => `${referenceId}:${count}`)
      .join(" ");
    console.log(
      `  ${pad(`${point.pointId}${point.formatPoint ? "·格式" : ""}`, 10)}${pad(point.positiveCandidates, 6)}${pad(point.buckets, 4)}${pad(point.totalAnchors, 6)}${byReference}`,
    );
  }
  if (audit.issues.length > 0) {
    for (const issue of audit.issues) {
      const label = issue.severity === "hard" ? "✗ hard" : "△ soft";
      console.log(`  ${label} ${issue.code}：${issue.message}`);
    }
  } else {
    console.log("  ✓ 没有 hard/soft 问题");
  }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const manifest = readShenlunMethodModelManifest();
  if (!manifest.data) {
    throw new Error(manifest.error ?? "方法模型 manifest 不可用");
  }

  const audits: ShenlunMethodModelAudit[] = [];
  const errors: string[] = [];
  for (const entry of manifest.data.models) {
    const model = readShenlunMethodModel(entry.paperId, entry.questionId);
    if (!model.data) {
      errors.push(`${entry.questionKey}: ${model.error}`);
      continue;
    }
    const question = readShenlunBankQuestion(entry.paperId, entry.questionId);
    if (!question.data) {
      errors.push(`${entry.questionKey}: ${question.error}`);
      continue;
    }
    audits.push(auditShenlunMethodModel(model.data.model, question.data));
  }

  if (args.json) {
    console.log(
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          models: audits,
          errors,
          hardIssueCount: audits.reduce(
            (sum, audit) => sum + audit.hardIssueCount,
            0,
          ),
          softIssueCount: audits.reduce(
            (sum, audit) => sum + audit.softIssueCount,
            0,
          ),
        },
        null,
        2,
      ),
    );
  } else {
    for (const audit of audits) printAudit(audit);
  }

  const hard = audits.reduce((sum, audit) => sum + audit.hardIssueCount, 0);
  const soft = audits.reduce((sum, audit) => sum + audit.softIssueCount, 0);
  if (!args.json) {
    console.log(
      `\n汇总：${audits.length} 个模型 · hard ${hard} · soft ${soft}${
        errors.length > 0 ? ` · 读取失败 ${errors.length}` : ""
      }`,
    );
    for (const error of errors) console.error(`  ✗ ${error}`);
  }
  if (errors.length > 0 || (args.strict && hard > 0)) {
    process.exitCode = 1;
  }
}

main();
