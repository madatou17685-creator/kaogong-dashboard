import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { applyContentPatches } from "./apply-content-patches.ts";
import { verifyTutorial } from "../packages/tutorial/src/verify.ts";

function writeJson(filePath: string, value: unknown): void {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function makeFixture(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kg-content-patches-"));
  const contentDir = path.join(root, "content", "demo");
  const pagesDir = path.join(contentDir, "pages");
  const patchDir = path.join(root, "content-patches", "demo");
  mkdirSync(pagesDir, { recursive: true });
  mkdirSync(patchDir, { recursive: true });

  writeJson(path.join(contentDir, "outline.json"), {
    tutorial: {
      id: 1,
      tutorialKey: "demo",
      title: "Demo",
      subtitle: null,
      description: null,
      accessMode: "local",
    },
    unlocked: true,
    defaultPageId: "demo-p1",
    toc: [],
    pages: [
      {
        id: "demo-p1",
        nodeId: "demo-p1",
        title: "Demo page",
        accessLevel: "free",
        accessible: true,
      },
    ],
  });

  writeJson(path.join(contentDir, "manifest.json"), {
    source: "fixture",
    tutorialKey: "demo",
    fetchedAt: "2026-11-14T00:00:00.000Z",
    outlinePageCount: 1,
    importedPageCount: 1,
    pages: ["demo-p1"],
    counts: {
      pages: 1,
      blocks: 1,
      questions: 1,
      tables: 0,
      stemTables: 0,
      formulas: 0,
      fractions: 0,
      hintTerms: 0,
      images: 0,
      materialHighlights: 0,
      pdfPages: 0,
      shenlunMaterials: 0,
      shenlunQuestions: 0,
      shenlunReferences: 0,
      shenlunRubricPoints: 0,
      shenlunGuides: 0,
      unknownBlocks: 0,
    },
    missingAssets: [],
    hashes: { outline: "", pages: "", assets: "" },
  });

  writeJson(path.join(pagesDir, "demo-p1.json"), {
    id: "demo-p1",
    nodeId: "demo-p1",
    title: "Demo page",
    blocks: [
      {
        id: "q1",
        type: "example-reveal",
        stem: "1+1=?",
        answer: "A",
        analysis: [[{ text: "1+1=2，所以选 A。" }]],
        options: [],
      },
    ],
  });

  writeJson(path.join(patchDir, "manifest.json"), ["demo-p1.json"]);
  writeJson(path.join(patchDir, "demo-p1.json"), {
    pageId: "demo-p1",
    patches: [
      {
        blockId: "q1",
        set: {
          options: [
            { key: "A", text: [{ text: "2" }] },
            { key: "B", text: [{ text: "3" }] },
          ],
          source: "fixture",
        },
      },
    ],
  });

  return root;
}

function readDemoPage(root: string): {
  blocks: Array<Record<string, unknown>>;
} {
  return JSON.parse(
    readFileSync(
      path.join(root, "content", "demo", "pages", "demo-p1.json"),
      "utf8",
    ),
  ) as { blocks: Array<Record<string, unknown>> };
}

test("正常 set：顶层字段整体替换", () => {
  const root = makeFixture();
  try {
    const result = applyContentPatches({
      key: "demo",
      dashboardRoot: root,
      log: () => {},
    });
    assert.equal(result.files, 1);
    assert.equal(result.patches, 1);
    assert.equal(result.written, true);

    const page = readDemoPage(root);
    const block = page.blocks[0];
    assert.ok(block);
    assert.deepEqual(block.options, [
      { key: "A", text: [{ text: "2" }] },
      { key: "B", text: [{ text: "3" }] },
    ]);
    assert.equal(block.source, "fixture");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("目标 block 不存在：直接失败", () => {
  const root = makeFixture();
  try {
    const patchFile = path.join(
      root,
      "content-patches",
      "demo",
      "demo-p1.json",
    );
    writeJson(patchFile, {
      pageId: "demo-p1",
      patches: [{ blockId: "missing", set: { source: "x" } }],
    });

    assert.throws(
      () =>
        applyContentPatches({
          key: "demo",
          dashboardRoot: root,
          log: () => {},
        }),
      /目标 block 不存在/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("重复应用幂等：第二次不产生字段差异", () => {
  const root = makeFixture();
  try {
    applyContentPatches({ key: "demo", dashboardRoot: root, log: () => {} });
    const first = readFileSync(
      path.join(root, "content", "demo", "pages", "demo-p1.json"),
      "utf8",
    );

    const second = applyContentPatches({
      key: "demo",
      dashboardRoot: root,
      log: () => {},
    });
    const after = readFileSync(
      path.join(root, "content", "demo", "pages", "demo-p1.json"),
      "utf8",
    );

    assert.equal(after, first);
    assert.equal(second.written, false);
    assert.deepEqual(second.changedFields, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("unset 删除字段", () => {
  const root = makeFixture();
  try {
    const patchFile = path.join(
      root,
      "content-patches",
      "demo",
      "demo-p1.json",
    );
    writeJson(patchFile, {
      pageId: "demo-p1",
      patches: [{ blockId: "q1", unset: ["stem"] }],
    });

    applyContentPatches({ key: "demo", dashboardRoot: root, log: () => {} });
    const page = readDemoPage(root);
    const block = page.blocks[0];
    assert.ok(block);
    assert.equal("stem" in block, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("--check 只校验，不写盘", () => {
  const root = makeFixture();
  try {
    const before = readFileSync(
      path.join(root, "content", "demo", "pages", "demo-p1.json"),
      "utf8",
    );
    const result = applyContentPatches({
      key: "demo",
      dashboardRoot: root,
      check: true,
      log: () => {},
    });
    const after = readFileSync(
      path.join(root, "content", "demo", "pages", "demo-p1.json"),
      "utf8",
    );

    assert.equal(result.written, false);
    assert.equal(after, before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("导入后未打补丁 → patch → verify 链路可重放", () => {
  const root = makeFixture();
  const contentDir = path.join(root, "content", "demo");
  const pagePath = path.join(contentDir, "pages", "demo-p1.json");

  try {
    const before = verifyTutorial({ contentDir });
    const tut18Before = before.checks.find((check) => check.id === "TUT-18");
    assert.equal(tut18Before?.ok, false);

    applyContentPatches({ key: "demo", dashboardRoot: root, log: () => {} });
    const after = verifyTutorial({ contentDir });
    const tut18After = after.checks.find((check) => check.id === "TUT-18");
    assert.equal(tut18After?.ok, true);
    assert.equal(after.counts.questions, 1);

    // 模拟下一次 tutorial:import --all 覆盖 pages/：补丁必须在导入后重放
    const unpatched = JSON.parse(readFileSync(pagePath, "utf8")) as {
      blocks: Array<Record<string, unknown>>;
    };
    const block = unpatched.blocks[0];
    assert.ok(block);
    block.options = [];
    writeJson(pagePath, unpatched);

    const reverted = verifyTutorial({ contentDir });
    assert.equal(
      reverted.checks.find((check) => check.id === "TUT-18")?.ok,
      false,
    );

    applyContentPatches({ key: "demo", dashboardRoot: root, log: () => {} });
    const replayed = verifyTutorial({ contentDir });
    assert.equal(
      replayed.checks.find((check) => check.id === "TUT-18")?.ok,
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
