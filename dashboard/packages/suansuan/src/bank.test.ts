import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  SUANS_DASHBOARD_ROOT,
  computeBankHash,
  readSuansuanBank,
  validateSuansuanBank,
} from "./bank.ts";
import { SUANSUAN_FIXTURE_QUESTIONS } from "./test-fixtures.ts";

test("SUANS_DASHBOARD_ROOT 由 import.meta.url 向上三级得到 dashboard/", () => {
  assert.equal(path.basename(SUANS_DASHBOARD_ROOT), "dashboard");
  assert.ok(
    existsSync(path.join(SUANS_DASHBOARD_ROOT, "packages", "suansuan", "package.json")),
  );
  assert.ok(existsSync(path.join(SUANS_DASHBOARD_ROOT, "package.json")));
});

test("readSuansuanBank() 默认在 dashboard/content/suansuan 下找题库", () => {
  const result = readSuansuanBank();
  assert.equal(
    result.bankPath,
    path.join(SUANS_DASHBOARD_ROOT, "content", "suansuan", "bank.json"),
  );
  assert.equal(
    result.manifestPath,
    path.join(SUANS_DASHBOARD_ROOT, "content", "suansuan", "manifest.json"),
  );
  if (existsSync(result.bankPath)) {
    assert.equal(result.error, null);
    assert.notEqual(result.bank, null);
    assert.equal(result.bank?.questions.length, 1316);
    assert.notEqual(result.manifest, null);
  } else {
    assert.equal(result.bank, null);
    assert.match(result.error ?? "", /题库尚未生成/);
    assert.match(result.error ?? "", /suansuan:build/);
  }
});

test("root 参数覆盖默认值，缺失时返回可执行的构建提示", () => {
  const root = path.join("/tmp", "kg-suansuan-missing-root");
  const result = readSuansuanBank(root);
  assert.equal(
    result.bankPath,
    path.join(root, "content", "suansuan", "bank.json"),
  );
  assert.equal(result.bank, null);
  assert.match(result.error ?? "", /题库尚未生成/);
  assert.match(result.error ?? "", /suansuan:build/);
});

test("validateSuansuanBank 拒绝坏 schema", () => {
  assert.throws(
    () =>
      validateSuansuanBank({
        schemaVersion: 2,
        source: { label: "x", generatedAt: "2026-11-02T00:00:00.000Z", files: [] },
        questions: [],
      }),
    /schemaVersion/,
  );
});

test("readSuansuanBank 命中 mtimeMs+size 缓存并在变更后失效重算", () => {
  const root = mkdtempSync(path.join(tmpdir(), "kg-suansuan-cache-"));
  const dir = path.join(root, "content", "suansuan");
  mkdirSync(dir, { recursive: true });

  const baseSum = SUANSUAN_FIXTURE_QUESTIONS.find((q) => q.type === "sum");
  assert.ok(baseSum && baseSum.type === "sum");

  const makeBank = (delta: number) => {
    const operands: [number, number, number, number] = [
      baseSum.operands[0] + delta,
      baseSum.operands[1],
      baseSum.operands[2],
      baseSum.operands[3],
    ];
    const total = operands[0] + operands[1] + operands[2] + operands[3];
    return {
      schemaVersion: 1 as const,
      source: {
        label: "test",
        generatedAt: "2026-11-26T00:00:00.000Z",
        files: [],
      },
      questions: [
        {
          ...baseSum,
          operands,
          answer: total,
          exact: total,
        },
      ],
    };
  };

  const makeManifest = (bankHash: string, pad = "") => ({
    schemaVersion: 1 as const,
    generatedAt: "2026-11-26T00:00:00.000Z",
    bankHash,
    counts: {
      questions: 1,
      responses: 1,
      keyed: 1,
      computedOnly: 0,
      byCohort: {
        "61": { questions: 1, responses: 1, keyed: 1 },
        "62": { questions: 0, responses: 0, keyed: 0 },
      },
      byType: { sum: 1, subtract: 0, multiply: 0, divide: 0, compare: 0, assume: 0 },
      byAssignment: [{ cohort: 61 as const, assignment: 1, questions: 1, responses: 1, keyed: 1 }],
    },
    keyParity: { matched: 1, missing: 0, unexplained: 0, excluded: [] },
    source: { root: `/tmp/test${pad}`, files: [] },
  });

  try {
    const b1 = makeBank(0);
    const m1 = makeManifest(computeBankHash(b1.questions));
    writeFileSync(path.join(dir, "bank.json"), JSON.stringify(b1), "utf8");
    writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(m1), "utf8");

    const r1 = readSuansuanBank(root);
    const r2 = readSuansuanBank(root);
    assert.equal(r1.error, null);
    assert.equal(r1, r2);
    const q1 = r1.bank?.questions[0];
    assert.ok(q1 && q1.type === "sum");
    assert.equal(q1.answer, b1.questions[0]?.answer);

    // 修改 bank 与 manifest 后必须失效并重算
    const b2 = makeBank(100);
    const m2 = makeManifest(computeBankHash(b2.questions), "-updated");
    writeFileSync(path.join(dir, "bank.json"), JSON.stringify(b2), "utf8");
    writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(m2), "utf8");

    const r3 = readSuansuanBank(root);
    assert.equal(r3.error, null);
    assert.notEqual(r3, r1);
    const q3 = r3.bank?.questions[0];
    assert.ok(q3 && q3.type === "sum");
    assert.equal(q3.answer, b2.questions[0]?.answer);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
