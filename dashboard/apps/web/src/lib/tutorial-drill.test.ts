import test from "node:test";
import assert from "node:assert/strict";
import {
  DRILL_ATTEMPT_LIMIT,
  DRILL_RUN_LIMIT,
  emptyDrillProgress,
  mergeDrillProgress,
  parseDrillProgress,
  type DrillAttempt,
  type DrillProgress,
  type DrillRun,
} from "./tutorial-drill.ts";

function attempt(at: number, itemId = "q1"): DrillAttempt {
  return { itemId, kind: "timed", chapter: 2, correct: true, at };
}

function run(id: string, at: number): DrillRun {
  return {
    id,
    kind: "timed",
    chapter: 2,
    size: 10,
    correct: 8,
    durationMs: 60_000,
    at,
  };
}

function progress(attempts: DrillAttempt[], runs: DrillRun[]): DrillProgress {
  return parseDrillProgress(
    JSON.stringify({ schemaVersion: 1, attempts, runs }),
  );
}

test("合并：attempts 按 (itemId, kind, at) 去重且相同取本地", () => {
  const local = progress(
    [{ ...attempt(100), correct: true }],
    [],
  );
  const imported = progress(
    [{ ...attempt(100), correct: false }, attempt(200)],
    [],
  );
  const merged = mergeDrillProgress(local, imported);
  assert.equal(merged.attempts.length, 2);
  // at=100 相同 → 保留本地 correct=true
  assert.equal(merged.attempts[0]?.at, 100);
  assert.equal(merged.attempts[0]?.correct, true);
  // at=200 仅导入侧 → 并入
  assert.equal(merged.attempts[1]?.at, 200);
});

test("合并：attempts 并集按 at 升序，保尾 DRILL_ATTEMPT_LIMIT", () => {
  const local = progress(
    Array.from({ length: 10 }, (_, index) => attempt(index + 1)),
    [],
  );
  const imported = progress(
    Array.from({ length: DRILL_ATTEMPT_LIMIT }, (_, index) =>
      attempt(index + 11, "q2"),
    ),
    [],
  );
  const merged = mergeDrillProgress(local, imported);
  assert.equal(merged.attempts.length, DRILL_ATTEMPT_LIMIT);
  // 尾部窗口：最早的 10 条被截掉，at 从 11 开始
  assert.equal(merged.attempts[0]?.at, 11);
  assert.equal(
    merged.attempts[merged.attempts.length - 1]?.at,
    10 + DRILL_ATTEMPT_LIMIT,
  );
  // 升序
  const ats = merged.attempts.map((item) => item.at);
  assert.deepEqual(ats, [...ats].sort((left, right) => left - right));
});

test("合并：runs 按 id 去重且相同取本地，按 at 升序保尾 DRILL_RUN_LIMIT", () => {
  const local = progress([], [run("r1", 100)]);
  const imported = progress(
    [],
    [
      { ...run("r1", 100), correct: 3 },
      ...Array.from({ length: DRILL_RUN_LIMIT }, (_, index) =>
        run(`import-${index}`, index + 200),
      ),
    ],
  );
  // 同 id 取本地（不截断的小场景单独验证）
  const pair = mergeDrillProgress(
    local,
    progress([], [{ ...run("r1", 100), correct: 3 }]),
  );
  assert.equal(pair.runs.find((item) => item.id === "r1")?.correct, 8);

  // 51 条 → 保尾 50，最老的本地 r1（at=100）被截掉
  const merged = mergeDrillProgress(local, imported);
  assert.equal(merged.runs.length, DRILL_RUN_LIMIT);
  assert.equal(merged.runs.find((item) => item.id === "r1"), undefined);
  assert.equal(merged.runs[0]?.id, "import-0");
});

test("合并：空侧合并保持另一侧不变", () => {
  const local = progress([attempt(1)], [run("r1", 1)]);
  const merged = mergeDrillProgress(local, emptyDrillProgress());
  assert.equal(merged.attempts.length, 1);
  assert.equal(merged.runs.length, 1);
  const mergedEmpty = mergeDrillProgress(emptyDrillProgress(), local);
  assert.equal(mergedEmpty.attempts.length, 1);
  assert.equal(mergedEmpty.runs.length, 1);
});
