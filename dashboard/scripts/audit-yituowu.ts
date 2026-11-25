#!/usr/bin/env node
/**
 * yituowu（一拖五·国考突破）深度审计脚本：
 * 1. 校验 26 讲 / 216 题结构、零「共同题干同上」孤题、≥40 套材料组连续且 IR 不拆组；
 * 2. 校验零来源方法剧透、零草稿自问残留、零教程视觉 token 违规；
 * 3. 对第 7 章 12 道数独/拉丁方阵题运行回溯求解器，校验答案与全部干扰项数学一致性；
 * 4. 对 2.4「2021 国考 8 房间」运行全排列求解器，校验 32 组解及 5 问结论。
 *
 * 用法：node --experimental-strip-types scripts/audit-yituowu.ts
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LessonIR, PracticeQuestionIR } from "../packages/tutorial/src/ir/types.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES_DIR = path.join(ROOT, "content", "yituowu", "pages");
const IR_DIR = path.join(ROOT, "content", ".ir", "yituowu", "lessons");

interface RawBlockLike {
  id?: string;
  type?: string;
  source?: string;
  stem?: unknown;
  materialGroup?: {
    id: string;
    questionIndex: number;
    totalInGroup: number;
    stem: unknown;
  };
  sudokuSpec?: {
    size: 4 | 5 | 6;
    symbols: string[];
    cells: string[][];
    diagonals?: boolean;
    regions?: number[][];
  };
  options?: Array<{ key: string; text: string }>;
  answer?: string;
}

function assert(cond: boolean, message: string, failures: string[]): void {
  if (!cond) failures.push(message);
}

function collectText(node: unknown, out: string[]): void {
  if (typeof node === "string") {
    out.push(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectText(item, out);
    return;
  }
  if (typeof node === "object" && node !== null) {
    for (const val of Object.values(node)) collectText(val, out);
  }
}

function solveSudoku(spec: NonNullable<RawBlockLike["sudokuSpec"]>): string[][][] {
  const { size, symbols, cells, diagonals, regions } = spec;
  const grid: string[][] = cells.map((row) =>
    row.map((v) => {
      const t = v.trim();
      if (!t || ["①", "②", "③", "④", "⑤"].includes(t)) return "";
      return t;
    }),
  );

  const solutions: string[][][] = [];

  function ok(r: number, c: number, val: string): boolean {
    for (let k = 0; k < size; k += 1) {
      if (grid[r]?.[k] === val || grid[k]?.[c] === val) return false;
    }
    if (diagonals) {
      if (r === c) {
        for (let k = 0; k < size; k += 1) {
          if (grid[k]?.[k] === val) return false;
        }
      }
      if (r + c === size - 1) {
        for (let k = 0; k < size; k += 1) {
          if (grid[k]?.[size - 1 - k] === val) return false;
        }
      }
    }
    if (regions) {
      const rid = regions[r]?.[c];
      for (let i = 0; i < size; i += 1) {
        for (let j = 0; j < size; j += 1) {
          if (regions[i]?.[j] === rid && grid[i]?.[j] === val) return false;
        }
      }
    }
    return true;
  }

  function bt(): void {
    let bestR = -1;
    let bestC = -1;
    let bestCount = 999;

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (grid[r]?.[c] !== "") continue;
        let count = 0;
        for (const s of symbols) {
          if (ok(r, c, s)) count += 1;
        }
        if (count < bestCount) {
          bestCount = count;
          bestR = r;
          bestC = c;
        }
      }
    }

    if (bestR === -1) {
      solutions.push(grid.map((row) => [...row]));
      return;
    }

    for (const s of symbols) {
      if (ok(bestR, bestC, s)) {
        grid[bestR]![bestC] = s;
        bt();
        grid[bestR]![bestC] = "";
      }
    }
  }

  bt();
  return solutions;
}

function verifyVisualTokens(failures: string[]): number {
  const rules: Array<{ label: string; pattern: RegExp }> = [
    { label: "bg-[#hex]", pattern: /\bbg-\[#[0-9a-fA-F]{3,8}\]/g },
    { label: "bg-white", pattern: /\bbg-white\b(?!\/)/g },
    { label: "shadow-lg", pattern: /\bshadow-lg\b/g },
    { label: "rounded-xl", pattern: /\brounded-xl\b/g },
    { label: "rounded-[8px]", pattern: /rounded-\[8px\]/g },
  ];
  const dirs = [
    path.join(ROOT, "apps/web/src/components/tutorial"),
    path.join(ROOT, "apps/web/src/app/(dashboard)/tutorials"),
  ];
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const entry of readdirSync(d)) {
      const full = path.join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(tsx|ts|css)$/u.test(entry)) files.push(full);
    }
  };
  for (const d of dirs) walk(d);

  for (const file of files) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, idx) => {
      if (line.includes("token-allow:")) return;
      for (const rule of rules) {
        rule.pattern.lastIndex = 0;
        if (rule.pattern.test(line)) {
          failures.push(
            `Visual token violation ${path.relative(ROOT, file)}:${idx + 1} (${rule.label})`,
          );
        }
      }
    });
  }
  return files.length;
}

function verifyEightRoomPermutations(failures: string[]): number {
  const people = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛"];
  const perms: string[][] = [];
  const used = new Array<boolean>(8).fill(false);
  const cur: string[] = [];

  function dfs(): void {
    if (cur.length === 8) {
      const pos = new Map<string, number>();
      cur.forEach((p, idx) => pos.set(p, idx + 1));
      const c1 = Math.abs(pos.get("甲")! - pos.get("丙")!) === 4;
      const c2 = Math.abs(pos.get("乙")! - pos.get("己")!) === 3;
      const c3 = pos.get("庚")! - pos.get("丁")! === 3;
      const c4 = Math.abs(pos.get("辛")! - pos.get("戊")!) === 2;
      if (c1 && c2 && c3 && c4) perms.push([...cur]);
      return;
    }
    for (let i = 0; i < 8; i += 1) {
      if (used[i]) continue;
      used[i] = true;
      cur.push(people[i]!);
      dfs();
      cur.pop();
      used[i] = false;
    }
  }
  dfs();

  assert(perms.length === 32, `8 房间合法排列数期望 32，实际 ${perms.length}`, failures);

  // 问 1：丁不能在第 3 间
  assert(
    perms.every((p) => p[2] !== "丁"),
    "8 房间【问 1】：存在丁在第 3 间的反例",
    failures,
  );
  for (const idx of [0, 1, 3]) {
    assert(
      perms.some((p) => p[idx] === "丁"),
      `8 房间【问 1】：第 ${idx + 1} 间未找到丁的构型`,
      failures,
    );
  }

  // 问 2：乙在丁前 ⇒ 第 5 间只能是 丁 或 庚
  const q2Perms = perms.filter((p) => p.indexOf("乙") < p.indexOf("丁"));
  const pos5Set = new Set(q2Perms.map((p) => p[4]));
  assert(
    pos5Set.size === 2 && pos5Set.has("丁") && pos5Set.has("庚"),
    `8 房间【问 2】第 5 间候选期望 {丁,庚}，实际 ${[...pos5Set].join(",")}`,
    failures,
  );

  // 问 3：甲 < 辛 < 戊 ⇒ 甲 === 第 3 间
  const q3Perms = perms.filter(
    (p) => p.indexOf("甲") < p.indexOf("辛") && p.indexOf("辛") < p.indexOf("戊"),
  );
  assert(
    q3Perms.length > 0 && q3Perms.every((p) => p[2] === "甲"),
    "8 房间【问 3】甲 < 辛 < 戊未唯一定死 甲=3",
    failures,
  );

  // 问 4：己=5 ⇒ 庚不可能=3
  const q4Perms = perms.filter((p) => p[4] === "己");
  assert(
    q4Perms.length > 0 && q4Perms.every((p) => p[2] !== "庚"),
    "8 房间【问 4】己=5 时出现 庚=3",
    failures,
  );

  // 问 5：丁和戊间隔极值 max=6, min=0
  const gaps = perms.map((p) => Math.abs(p.indexOf("丁") - p.indexOf("戊")) - 1);
  assert(
    Math.max(...gaps) === 6 && Math.min(...gaps) === 0,
    `8 房间【问 5】丁戊间隔期望 0..6，实际 ${Math.min(...gaps)}..${Math.max(...gaps)}`,
    failures,
  );

  return perms.length;
}

function main(): void {
  const failures: string[] = [];

  const pageFiles = readdirSync(PAGES_DIR).filter((f) => f.endsWith(".json")).sort();
  assert(pageFiles.length === 26, `pages count expected 26, got ${pageFiles.length}`, failures);

  const sourceSpoilerRe =
    /(?:·\s*(?:代入排除|队列|分组|混合|优先|套路|全管|跨度|绑定|对称|双层|分类|组空间|伴随|票数|直接|秒杀|二选一|至多至少|矛盾))|队列练习|分组练习|队列\+分组练习/u;
  const draftLeakRe =
    /\?\s*(?:不|换|等下|对)|？\s*(?:不|换|等下|对|需核|或每次)|（纠错核验）|温馨提示：个别手写|原题本打印|题本第\s*\d+\s*问原印刷|已丙/u;

  let questionCount = 0;
  const sets = new Map<string, { indices: number[]; total: number; stem: string }>();
  const sudokuQuestions: Array<{ id: string; block: RawBlockLike }> = [];

  for (const file of pageFiles) {
    const page = JSON.parse(readFileSync(path.join(PAGES_DIR, file), "utf8")) as {
      blocks?: RawBlockLike[];
    };
    const texts: string[] = [];
    collectText(page, texts);
    for (const t of texts) {
      if (t.includes("共同题干同上")) {
        failures.push(`${file} still contains 共同题干同上`);
      }
      if (draftLeakRe.test(t)) {
        failures.push(`${file} draft leak matched: ${t.slice(0, 60)}`);
      }
    }

    for (const b of page.blocks ?? []) {
      if (b.type !== "example-reveal") continue;
      questionCount += 1;
      if (b.source && sourceSpoilerRe.test(b.source)) {
        failures.push(`${file}#${b.id} source spoiler: ${b.source}`);
      }
      if (b.materialGroup) {
        const stemStr =
          typeof b.materialGroup.stem === "string"
            ? b.materialGroup.stem
            : JSON.stringify(b.materialGroup.stem);
        const rec = sets.get(b.materialGroup.id);
        if (!rec) {
          sets.set(b.materialGroup.id, {
            indices: [b.materialGroup.questionIndex],
            total: b.materialGroup.totalInGroup,
            stem: stemStr,
          });
        } else {
          rec.indices.push(b.materialGroup.questionIndex);
          assert(
            rec.stem === stemStr,
            `materialGroup ${b.materialGroup.id} stem mismatch`,
            failures,
          );
          assert(
            rec.total === b.materialGroup.totalInGroup,
            `materialGroup ${b.materialGroup.id} totalInGroup mismatch`,
            failures,
          );
        }
      }
      if (b.sudokuSpec) {
        sudokuQuestions.push({ id: b.id ?? "unknown", block: b });
      }
    }
  }

  assert(questionCount === 216, `expected 216 questions, got ${questionCount}`, failures);
  assert(sets.size >= 40, `expected >= 40 material sets, got ${sets.size}`, failures);

  for (const [sid, rec] of sets.entries()) {
    const sorted = [...rec.indices].sort((a, b) => a - b);
    const expected = Array.from({ length: rec.total }, (_, i) => i + 1);
    assert(
      JSON.stringify(sorted) === JSON.stringify(expected),
      `materialGroup ${sid} indices [${sorted.join(",")}] != [${expected.join(",")}]`,
      failures,
    );
  }

  // IR 整组不拆 + Phase 3 教研密度（26 节均含 triggerCard signals+redLines / teachBlocks≥4 / mind-map≥16 / checklist=26 / cta-panel≥26）
  const irFiles = readdirSync(IR_DIR).filter((f) => f.endsWith(".json")).sort();
  assert(irFiles.length === 26, `IR lessons expected 26, got ${irFiles.length}`, failures);
  let mindMapCount = 0;
  let checklistCount = 0;
  let ctaCount = 0;
  for (const file of irFiles) {
    const lesson = JSON.parse(readFileSync(path.join(IR_DIR, file), "utf8")) as LessonIR;
    assert(
      lesson.teachBlocks.length >= 4,
      `${lesson.lessonId} teachBlocks=${lesson.teachBlocks.length} < 4`,
      failures,
    );
    const sigCnt = lesson.triggerCard?.signals?.length ?? 0;
    const redCnt = lesson.triggerCard?.redLines?.length ?? 0;
    assert(
      sigCnt >= 2 && redCnt >= 1,
      `${lesson.lessonId} triggerCard signals=${sigCnt}, redLines=${redCnt}`,
      failures,
    );
    for (const b of lesson.teachBlocks) {
      if (b.type === "diagram" && b.diagramKind === "mind-map") mindMapCount += 1;
      if (b.type === "callout" && b.tone === "checklist") checklistCount += 1;
      if (b.type === "interactive-drill" && b.drillKind === "cta-panel") ctaCount += 1;
    }
    const qMap = new Map<string, PracticeQuestionIR>(
      lesson.practiceQuestions.map((q) => [q.id, q]),
    );
    const setGroupIds = new Map<string, Set<string>>();
    for (const g of lesson.practiceGroups) {
      for (const qid of g.questionIds) {
        const mg = qMap.get(qid)?.materialGroup;
        if (!mg) continue;
        const s = setGroupIds.get(mg.id) ?? new Set<string>();
        s.add(g.id);
        setGroupIds.set(mg.id, s);
      }
    }
    for (const [sid, gids] of setGroupIds.entries()) {
      assert(
        gids.size === 1,
        `IR split detected in ${lesson.lessonId}: set ${sid} spans groups ${[...gids].join(",")}`,
        failures,
      );
    }
  }
  assert(mindMapCount >= 16, `expected >=16 mind-maps, got ${mindMapCount}`, failures);
  assert(checklistCount === 26, `expected 26 checklists, got ${checklistCount}`, failures);
  assert(ctaCount >= 26, `expected >=26 cta-panels, got ${ctaCount}`, failures);

  // 数独回溯求解器验算全部 12 题
  assert(sudokuQuestions.length === 12, `expected 12 sudokuSpecs, got ${sudokuQuestions.length}`, failures);
  const markerOrder = ["①", "②", "③", "④", "⑤"];
  for (const { id, block } of sudokuQuestions) {
    const spec = block.sudokuSpec!;
    const sols = solveSudoku(spec);
    assert(sols.length >= 1, `Sudoku ${id} has 0 solutions`, failures);

    const targets: Array<{ marker: string; r: number; c: number }> = [];
    for (let r = 0; r < spec.size; r += 1) {
      for (let c = 0; c < spec.size; c += 1) {
        const val = spec.cells[r]?.[c]?.trim() ?? "";
        if (markerOrder.includes(val)) {
          targets.push({ marker: val, r, c });
        }
      }
    }
    targets.sort(
      (a, b) => markerOrder.indexOf(a.marker) - markerOrder.indexOf(b.marker),
    );

    if (targets.length > 0 && block.options && block.answer) {
      const matchingByOption = new Map<string, number>();
      for (const opt of block.options) {
        const parts = opt.text.split("、").map((s) => s.trim());
        if (parts.length !== targets.length) {
          failures.push(`Sudoku ${id} opt ${opt.key} length mismatch`);
          continue;
        }
        const matchCount = sols.filter((sol) =>
          targets.every((t, idx) => sol[t.r]?.[t.c] === parts[idx]),
        ).length;
        matchingByOption.set(opt.key, matchCount);
      }
      assert(
        (matchingByOption.get(block.answer) ?? 0) >= 1,
        `Sudoku ${id} declared answer ${block.answer} failed solver check`,
        failures,
      );
      for (const [key, cnt] of matchingByOption.entries()) {
        if (key !== block.answer && cnt > 0) {
          failures.push(
            `Sudoku ${id} distractor option ${key} unexpectedly matched ${cnt} solution(s)`,
          );
        }
      }
    } else if (id === "ytw-c7-p1-q01") {
      assert(sols.length === 1, `ytw-c7-p1-q01 expected unique sol, got ${sols.length}`, failures);
      assert(sols[0]?.[1]?.[0] !== "4月", "ytw-c7-p1-q01 王在上海应非 4 月", failures);
    } else if (id === "ytw-c7-p1-q06") {
      assert(sols.length === 1, `ytw-c7-p1-q06 expected unique sol, got ${sols.length}`, failures);
      // 乙第 4 个地点 === 戊第 1 个地点 (浦江=col 4)
      assert(
        sols[0]?.[1]?.[4] === "4" && sols[0]?.[4]?.[4] === "1",
        "ytw-c7-p1-q06 乙与戊在浦江轮次不吻合",
        failures,
      );
    }
  }

  const eightRoomCount = verifyEightRoomPermutations(failures);
  const scannedTokenFiles = verifyVisualTokens(failures);

  if (failures.length > 0) {
    console.error(`[audit-yituowu] FAILED (${failures.length} issues):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }

  console.log(
    `[audit-yituowu] PASS: pages=26, questions=${questionCount}, materialSets=${sets.size}, mindMaps=${mindMapCount}, checklists=${checklistCount}, ctas=${ctaCount}, sudokuSolved=${sudokuQuestions.length}/12, eightRoomPerms=${eightRoomCount}, visualTokenFiles=${scannedTokenFiles} (0 hits)`,
  );
}

main();
