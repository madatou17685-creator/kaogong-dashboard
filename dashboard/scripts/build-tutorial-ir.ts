#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  listXingceCourseKeys,
  writeCourseIRToDisk,
} from "@kg/tutorial/ir";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keys = listXingceCourseKeys();

console.log(`编译行测 Lesson IR（${keys.length} 门课）：${keys.join(", ")}`);

for (const key of keys) {
  const manifest = writeCourseIRToDisk(key, ROOT);
  if (!manifest) {
    console.warn(`- ${key}: 未找到源文件，跳过`);
    continue;
  }
  const t = manifest.totals;
  console.log(
    `- ${key}: ${t.lessons} 节 · 教学块 ${t.teachBlocks} · 题池 ${t.practiceQuestions}（真题 ${t.realExamQuestions} / 讲义 ${t.handoutDrillQuestions} / 管综5选 ${t.gmatExtQuestions}）· 删自引对照 ${t.removedSourceCompare} · 删stepDrill ${t.removedStepDrill} · 删重复结构/估算 ${t.removedDuplicateArgStructure}+${t.removedDuplicateCalcInput} · 新估算入池 ${t.convertedCalcInput} · 恢复选项诊断 ${t.restoredOptionNotes} · 抽离原稿 ${t.sourcePages} · 拆分长页 ${t.splitPagesCount}`,
  );
}
