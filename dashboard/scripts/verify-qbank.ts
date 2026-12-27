#!/usr/bin/env node
/**
 * 题库质量与防剧透强门禁校验脚本（npm run qbank:verify）
 */
import { listActiveQbankDefinitions, validateQbankBank } from "@kg/qbank";

function main(): void {
  const defs = listActiveQbankDefinitions();
  let failed = false;

  for (const def of defs) {
    const report = validateQbankBank(def.bankKey);
    const warnings = report.issues.filter((i) => i.level === "warning");
    if (report.ok) {
      console.log(
        `✓ qbank[${def.bankKey}]: ${report.readySets} 套 / ${report.readyMaterials} 篇 / ${report.readyQuestions} 题 / ${report.assetCount} 张图片资产 / 花生批注 ${report.peanutNoteCount}/${report.readyQuestions} 题 / 0 错误${warnings.length > 0 ? ` (${warnings.length} 警告)` : ""}`,
      );
      for (const w of warnings) {
        console.warn(`  [WARN] ${w.code} @ ${w.scope}: ${w.message}`);
      }
    } else {
      failed = true;
      console.error(`✗ qbank[${def.bankKey}] 校验失败:`);
      for (const issue of report.issues) {
        console.error(
          `  [${issue.level.toUpperCase()}] ${issue.code} @ ${issue.scope}: ${issue.message}`,
        );
      }
    }
  }

  if (failed) process.exitCode = 1;
}

main();
