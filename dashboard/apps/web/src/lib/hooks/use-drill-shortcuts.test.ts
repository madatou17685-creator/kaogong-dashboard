import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isEditableTarget,
  isInteractiveControlTarget,
  resolveDrillShortcut,
  resolveEnterModeAction,
} from "./use-drill-shortcuts.ts";

const ALL_CAPS = {
  optionKeys: ["A", "B", "C", "D"],
  canPrev: true,
  canNext: true,
  canEnter: true,
  canToggleScratchpad: true,
  canTogglePause: true,
  canToggleHelp: true,
} as const;

describe("resolveDrillShortcut", () => {
  it("maps A-D and 1-4 to options, and supports 5-option E/5", () => {
    assert.deepEqual(resolveDrillShortcut({ key: "a" }, ALL_CAPS), {
      type: "select-option",
      optionIndex: 0,
      optionKey: "A",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "D" }, ALL_CAPS), {
      type: "select-option",
      optionIndex: 3,
      optionKey: "D",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "2" }, ALL_CAPS), {
      type: "select-option",
      optionIndex: 1,
      optionKey: "B",
    });
    assert.equal(resolveDrillShortcut({ key: "E" }, ALL_CAPS), null);
    assert.equal(resolveDrillShortcut({ key: "5" }, ALL_CAPS), null);

    const fiveCaps = { ...ALL_CAPS, optionKeys: ["A", "B", "C", "D", "E"] };
    assert.deepEqual(resolveDrillShortcut({ key: "e" }, fiveCaps), {
      type: "select-option",
      optionIndex: 4,
      optionKey: "E",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "5" }, fiveCaps), {
      type: "select-option",
      optionIndex: 4,
      optionKey: "E",
    });
  });

  it("maps ArrowLeft/ArrowRight, Enter, P, Space, and ?", () => {
    assert.deepEqual(resolveDrillShortcut({ key: "ArrowLeft" }, ALL_CAPS), {
      type: "prev",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "ArrowRight" }, ALL_CAPS), {
      type: "next",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "Enter" }, ALL_CAPS), {
      type: "enter",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "p" }, ALL_CAPS), {
      type: "toggle-scratchpad",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "P" }, ALL_CAPS), {
      type: "toggle-scratchpad",
    });
    assert.deepEqual(resolveDrillShortcut({ key: " ", code: "Space" }, ALL_CAPS), {
      type: "toggle-pause",
    });
    assert.deepEqual(resolveDrillShortcut({ key: "?" }, ALL_CAPS), {
      type: "toggle-help",
    });
    assert.deepEqual(
      resolveDrillShortcut({ key: "/", code: "Slash", shiftKey: true }, ALL_CAPS),
      { type: "toggle-help" },
    );
    assert.deepEqual(resolveDrillShortcut({ key: "？" }, ALL_CAPS), {
      type: "toggle-help",
    });
  });

  it("yields when focused on editable inputs or modifier keys are held", () => {
    for (const key of ["a", "1", "ArrowLeft", "ArrowRight", "Enter", "p", " ", "?"]) {
      assert.equal(
        resolveDrillShortcut({ key, targetEditable: true }, ALL_CAPS),
        null,
      );
      assert.equal(resolveDrillShortcut({ key, ctrlKey: true }, ALL_CAPS), null);
      assert.equal(resolveDrillShortcut({ key, metaKey: true }, ALL_CAPS), null);
      assert.equal(resolveDrillShortcut({ key, altKey: true }, ALL_CAPS), null);
      assert.equal(
        resolveDrillShortcut({ key, isComposing: true }, ALL_CAPS),
        null,
      );
      assert.equal(
        resolveDrillShortcut({ key, defaultPrevented: true }, ALL_CAPS),
        null,
      );
    }
  });

  it("yields Space and Enter when focus is on interactive buttons/links", () => {
    assert.equal(
      resolveDrillShortcut(
        { key: " ", code: "Space", targetInteractive: true },
        ALL_CAPS,
      ),
      null,
    );
    assert.equal(
      resolveDrillShortcut({ key: "Enter", targetInteractive: true }, ALL_CAPS),
      null,
    );
    assert.deepEqual(
      resolveDrillShortcut(
        { key: "Enter", targetInteractive: true },
        { ...ALL_CAPS, allowEnterOnInteractive: true },
      ),
      { type: "enter" },
    );
    // Arrow keys and P still work when a button happens to hold focus
    assert.deepEqual(
      resolveDrillShortcut({ key: "ArrowRight", targetInteractive: true }, ALL_CAPS),
      { type: "next" },
    );
  });

  it("respects disabled capability flags", () => {
    assert.equal(
      resolveDrillShortcut({ key: "ArrowLeft" }, { canPrev: false }),
      null,
    );
    assert.equal(
      resolveDrillShortcut({ key: "p" }, { canToggleScratchpad: false }),
      null,
    );
    assert.equal(
      resolveDrillShortcut({ key: " " }, { canTogglePause: false }),
      null,
    );
    assert.equal(
      resolveDrillShortcut({ key: "A" }, { optionKeys: [] }),
      null,
    );
  });
});

describe("resolveEnterModeAction", () => {
  it("submits when unselected=false and unsubmitted in immediate mode, then advances after submit", () => {
    assert.equal(
      resolveEnterModeAction({
        mode: "immediate",
        submitted: false,
        hasSelection: false,
        hasNext: true,
      }),
      "noop",
    );
    assert.equal(
      resolveEnterModeAction({
        mode: "immediate",
        submitted: false,
        hasSelection: true,
        hasNext: true,
      }),
      "submit",
    );
    assert.equal(
      resolveEnterModeAction({
        mode: "immediate",
        submitted: true,
        hasSelection: true,
        hasNext: true,
      }),
      "next",
    );
    assert.equal(
      resolveEnterModeAction({
        mode: "immediate",
        submitted: true,
        hasSelection: true,
        hasNext: false,
      }),
      "noop",
    );
  });

  it("advances directly in deferred mock mode once an option is selected", () => {
    assert.equal(
      resolveEnterModeAction({
        mode: "deferred",
        submitted: false,
        hasSelection: false,
        hasNext: true,
      }),
      "noop",
    );
    assert.equal(
      resolveEnterModeAction({
        mode: "deferred",
        submitted: false,
        hasSelection: true,
        hasNext: true,
      }),
      "next",
    );
    assert.equal(
      resolveEnterModeAction({
        mode: "deferred",
        submitted: false,
        hasSelection: true,
        hasNext: false,
      }),
      "noop",
    );
  });
});

describe("target element guards", () => {
  it("detects editable and interactive fallback targets cleanly", () => {
    assert.equal(isEditableTarget({ tagName: "INPUT" } as unknown as EventTarget), true);
    assert.equal(isEditableTarget({ tagName: "textarea" } as unknown as EventTarget), true);
    assert.equal(isEditableTarget({ tagName: "SELECT" } as unknown as EventTarget), true);
    assert.equal(
      isEditableTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget),
      true,
    );
    assert.equal(isEditableTarget({ tagName: "DIV" } as unknown as EventTarget), false);
    assert.equal(isEditableTarget(null), false);

    assert.equal(
      isInteractiveControlTarget({ tagName: "BUTTON" } as unknown as EventTarget),
      true,
    );
    assert.equal(
      isInteractiveControlTarget({ tagName: "A" } as unknown as EventTarget),
      true,
    );
    assert.equal(
      isInteractiveControlTarget({ tagName: "DIV", role: "button" } as unknown as EventTarget),
      true,
    );
    assert.equal(
      isInteractiveControlTarget({ tagName: "DIV" } as unknown as EventTarget),
      false,
    );
  });
});
