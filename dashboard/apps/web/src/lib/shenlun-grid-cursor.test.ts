import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultProfile, layoutBlock } from "@kg/tutorial/shenlun-layout";
import {
  findFirstOverflowRange,
  findSentenceBoundsAtOffset,
  resolveGridCellSelection,
} from "./shenlun-grid-cursor.ts";

describe("shenlun-grid-cursor bidirectional selection helpers", () => {
  it("expands to full Chinese sentence boundaries without crossing newlines or terminators", () => {
    const text = "第一句优化布局。\n第二句打造高水平科创平台，持续提升效率！第三句收尾。";
    const idx = text.indexOf("科创");
    const bounds = findSentenceBoundsAtOffset(text, idx);
    assert.equal(
      text.slice(bounds.start, bounds.end),
      "第二句打造高水平科创平台，持续提升效率！",
    );
  });

  it("maps filled cells to exact spans and overflow cells to full sentence ranges", () => {
    const text = "一、优化营商环境，降低制度成本。二、加快数字赋能，推动政务服务提速增效并落地见效。";
    const layout = layoutBlock(
      { blockId: "t", blockTitle: "t", text, capacity: 20 },
      createDefaultProfile(),
    );
    const nonEmpty = layout.cells.find((c) => !c.empty && c.display === "营");
    assert.ok(nonEmpty);

    const exact = resolveGridCellSelection(text, nonEmpty, false);
    assert.equal(text.slice(exact.start, exact.end), "营");

    const overflow = findFirstOverflowRange(text, layout.rows, 20, 25);
    assert.ok(overflow);
    assert.ok(overflow.cellPos > 20);
    assert.equal(
      text.slice(overflow.start, overflow.end),
      "二、加快数字赋能，推动政务服务提速增效并落地见效。",
    );
  });
});
