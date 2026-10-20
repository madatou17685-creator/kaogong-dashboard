import test from "node:test";
import assert from "node:assert/strict";
import { shouldSkipFocusedElement } from "./focus-guard.ts";

test("focus guard: range 不阻塞自动刷新，文本类控件仍阻塞", () => {
  assert.equal(
    shouldSkipFocusedElement({
      tagName: "INPUT",
      type: "range",
      isContentEditable: false,
    }),
    false,
  );

  for (const type of ["text", "search", "number", "date", "password"]) {
    assert.equal(
      shouldSkipFocusedElement({
        tagName: "INPUT",
        type,
        isContentEditable: false,
      }),
      true,
      type,
    );
  }

  assert.equal(
    shouldSkipFocusedElement({
      tagName: "TEXTAREA",
      isContentEditable: false,
    }),
    true,
  );
  assert.equal(
    shouldSkipFocusedElement({
      tagName: "SELECT",
      isContentEditable: false,
    }),
    true,
  );
  assert.equal(
    shouldSkipFocusedElement({
      tagName: "DIV",
      isContentEditable: true,
    }),
    true,
  );
  assert.equal(
    shouldSkipFocusedElement({
      tagName: "BUTTON",
      isContentEditable: false,
    }),
    false,
  );
});
