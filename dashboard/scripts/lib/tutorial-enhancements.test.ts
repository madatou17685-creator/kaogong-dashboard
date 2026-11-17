import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { RawPage } from "@kg/tutorial";
import {
  applyEnhancementsToPage,
  parseEnhancementFile,
  readEnhancementFiles,
} from "./tutorial-enhancements.ts";
import type { EnhancementFile } from "./tutorial-enhancements.ts";

function page(): RawPage {
  return {
    id: "demo-p1",
    nodeId: "demo-demo-p1",
    title: "示例页",
    subtitle: "原稿 p.1",
    intro: [{ text: "原始导语。" }],
    sectionNav: {
      title: "本页导航",
      items: [{ id: "nav-1", label: "第一段", targetBlockId: "b1" }],
    },
    blocks: [
      { id: "b1", type: "section-heading", title: "第一段" },
      { id: "b2", type: "prose", paragraphs: [[{ text: "原文。" }]] },
      { id: "b3", type: "pdf-page", src: "assets/x.jpg", alt: "原稿", pageNumber: 1, ocrText: "原稿", width: 100, height: 100 },
    ],
  };
}

function enhancement(operations: EnhancementFile["operations"]): EnhancementFile {
  return { pageId: "demo-p1", operations };
}

test("insertAfter / update / pageUpdate 按顺序生效", () => {
  const result = applyEnhancementsToPage(
    page(),
    enhancement([
      {
        op: "insertAfter",
        blockId: "b2",
        blocks: [{ id: "sc1", type: "prose", paragraphs: [[{ text: "新增。" }]] }],
      },
      {
        op: "update",
        blockId: "b2",
        set: { paragraphs: [[{ text: "改写。" }]] },
      },
      {
        op: "navInsert",
        after: "nav-1",
        item: { id: "nav-2", label: "来源", targetBlockId: "sc1" },
      },
      {
        op: "pageUpdate",
        set: { intro: [{ text: "新导语。" }] },
      },
    ]),
  );

  assert.deepEqual(
    result.blocks.map((block) => block.id),
    ["b1", "b2", "sc1", "b3"],
  );
  const prose = result.blocks.find((block) => block.id === "b2");
  assert.equal(
    (prose as { paragraphs: Array<Array<{ text: string }>> }).paragraphs[0]![0]!
      .text,
    "改写。",
  );
  assert.equal(result.sectionNav?.items.length, 2);
  assert.equal(result.sectionNav?.items[1]!.targetBlockId, "sc1");
  assert.equal(result.intro?.[0]!.text, "新导语。");
});

test("replace 保持原 id；不同 id 直接失败", () => {
  const replaced = applyEnhancementsToPage(
    page(),
    enhancement([
      {
        op: "replace",
        blockId: "b2",
        block: {
          id: "b2",
          type: "step-drill",
          title: "推演",
          steps: [
            {
              id: "s1",
              prompt: "第一步",
              options: [
                { key: "A", text: "对" },
                { key: "B", text: "错" },
              ],
              answer: "A",
              explanation: [[{ text: "解析" }]],
            },
            {
              id: "s2",
              prompt: "第二步",
              options: [
                { key: "A", text: "对" },
                { key: "B", text: "错" },
              ],
              answer: "B",
              explanation: [[{ text: "解析" }]],
            },
          ],
        },
      },
    ]),
  );
  assert.equal(replaced.blocks[1]!.type, "step-drill");

  assert.throws(
    () =>
      applyEnhancementsToPage(
        page(),
        enhancement([
          {
            op: "replace",
            blockId: "b2",
            block: { id: "new-id", type: "prose", paragraphs: [] },
          },
        ]),
      ),
    /必须保持原 block id/,
  );
});

test("insert 的目标不存在 / id 重复直接失败", () => {
  assert.throws(
    () =>
      applyEnhancementsToPage(
        page(),
        enhancement([
          {
            op: "insertAfter",
            blockId: "missing",
            blocks: [{ id: "x", type: "prose", paragraphs: [] }],
          },
        ]),
      ),
    /block 不存在/,
  );

  assert.throws(
    () =>
      applyEnhancementsToPage(
        page(),
        enhancement([
          {
            op: "insertAfter",
            blockId: "b1",
            blocks: [{ id: "b2", type: "prose", paragraphs: [] }],
          },
        ]),
      ),
    /block id 重复/,
  );
});

test("parseEnhancementFile：坏结构失败", () => {
  assert.throws(() => parseEnhancementFile({}), /pageId/);
  assert.throws(
    () => parseEnhancementFile({ pageId: "p", operations: [{}] }),
    /op 缺失/,
  );
  assert.throws(
    () =>
      parseEnhancementFile({
        pageId: "p",
        operations: [{ op: "unknown" }],
      }),
    /不支持/,
  );
});

test("readEnhancementFiles：目录不存在返回空；manifest 顺序生效", () => {
  const root = mkdtempSync(path.join(tmpdir(), "kg-enhance-"));
  try {
    assert.equal(readEnhancementFiles(path.join(root, "missing")).size, 0);

    const dir = path.join(root, "demo");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, "manifest.json"),
      JSON.stringify(["demo-p1.json"]),
      "utf8",
    );
    writeFileSync(
      path.join(dir, "demo-p1.json"),
      JSON.stringify({ pageId: "demo-p1", operations: [] }),
      "utf8",
    );
    const files = readEnhancementFiles(dir);
    assert.equal(files.size, 1);
    assert.equal(files.get("demo-p1")?.pageId, "demo-p1");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
