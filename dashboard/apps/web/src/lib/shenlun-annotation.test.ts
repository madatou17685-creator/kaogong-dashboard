import test from "node:test";
import assert from "node:assert/strict";
import {
  addShenlunAnnotation,
  annotationsForQuestion,
  buildShenlunAnnotationParagraphMeta,
  buildShenlunAnnotationSegments,
  emptyShenlunAnnotations,
  isShenlunQuestionKey,
  isValidShenlunAnnotation,
  parseShenlunAnnotations,
  removeShenlunAnnotation,
  resolveShenlunAnnotationRange,
  SHENLUN_ANNOTATION_KEY,
  SHENLUN_ANNOTATION_MAX_NOTE,
  SHENLUN_ANNOTATION_MAX_PER_QUESTION,
  trimShenlunSelection,
  updateShenlunAnnotation,
  type ShenlunAnnotation,
  type ShenlunAnnotationColor,
} from "./shenlun-annotation.ts";

const QUESTION_KEY = "jiangsu-a-2026/q1";

function annotation(
  overrides: Partial<ShenlunAnnotation> = {},
): ShenlunAnnotation {
  return {
    annotationId: "ann-1",
    questionKey: QUESTION_KEY,
    materialId: "m1",
    paragraphId: "m1-p1",
    start: 0,
    end: 2,
    quote: "羽绒",
    color: "accent",
    note: "",
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

function color(value: string): ShenlunAnnotationColor {
  return value as ShenlunAnnotationColor;
}

test("存储 key 固定，题目标识只接受 paperId/qN", () => {
  assert.equal(SHENLUN_ANNOTATION_KEY, "kg:shenlun-annotation:v1");
  assert.equal(isShenlunQuestionKey("jiangsu-a-2026/q1"), true);
  assert.equal(isShenlunQuestionKey("jiangsu-a-2026/q12"), true);
  assert.equal(isShenlunQuestionKey("Q1"), false);
  assert.equal(isShenlunQuestionKey("jiangsu-a-2026/"), false);
  assert.equal(isShenlunQuestionKey("jiangsu-a-2026/q0"), false);
  assert.equal(isShenlunQuestionKey("jiangsu-a-2026/q1/extra"), false);
});

test("parse：坏 JSON / 非 v1 / 坏记录逐条丢弃", () => {
  assert.deepEqual(
    parseShenlunAnnotations(null),
    emptyShenlunAnnotations(),
  );
  assert.deepEqual(
    parseShenlunAnnotations("{bad"),
    emptyShenlunAnnotations(),
  );
  assert.deepEqual(
    parseShenlunAnnotations(JSON.stringify({ schemaVersion: 2 })),
    emptyShenlunAnnotations(),
  );
  assert.deepEqual(
    parseShenlunAnnotations(
      JSON.stringify({ schemaVersion: 1, questions: "nope" }),
    ),
    emptyShenlunAnnotations(),
  );

  const parsed = parseShenlunAnnotations(
    JSON.stringify({
      schemaVersion: 1,
      questions: {
        [QUESTION_KEY]: [
          annotation(),
          annotation({ annotationId: "bad-offset", end: 3 }),
          annotation({ annotationId: "bad-color", color: color("purple") }),
          annotation({ annotationId: "bad-quote", quote: "" }),
          annotation({ annotationId: "bad-note", note: "x".repeat(SHENLUN_ANNOTATION_MAX_NOTE + 1) }),
          annotation({ annotationId: "bad-time", updatedAt: 0 }),
          annotation({ annotationId: "ann-1" }),
          annotation({
            annotationId: "other-question",
            questionKey: "jiangsu-a-2025/q1",
          }),
        ],
        "not-a-question": [annotation()],
        "jiangsu-a-2026/q2": [
          annotation({ annotationId: "q2-ann", questionKey: "jiangsu-a-2026/q2" }),
        ],
      },
    }),
  );

  assert.deepEqual(
    parsed.questions[QUESTION_KEY]?.map((item) => item.annotationId),
    ["ann-1", "bad-note"],
    "超长备注应截断保留，而不是丢掉整条批注",
  );
  assert.equal(
    parsed.questions[QUESTION_KEY]?.[1]?.note.length,
    SHENLUN_ANNOTATION_MAX_NOTE,
  );
  assert.equal(parsed.questions["not-a-question"], undefined);
  assert.equal(parsed.questions["jiangsu-a-2026/q2"]?.length, 1);
});

test("parse：每题超过上限时保留最新 N 条", () => {
  const list = Array.from(
    { length: SHENLUN_ANNOTATION_MAX_PER_QUESTION + 3 },
    (_, index) =>
      annotation({
        annotationId: `ann-${index}`,
        start: 0,
        end: 2,
        quote: "羽绒",
        createdAt: 1_000 + index,
        updatedAt: 1_000 + index,
      }),
  );
  const parsed = parseShenlunAnnotations(
    JSON.stringify({
      schemaVersion: 1,
      questions: { [QUESTION_KEY]: list },
    }),
  );
  const kept = parsed.questions[QUESTION_KEY] ?? [];
  assert.equal(kept.length, SHENLUN_ANNOTATION_MAX_PER_QUESTION);
  assert.equal(kept[0]?.annotationId, "ann-3");
  assert.equal(
    kept.at(-1)?.annotationId,
    `ann-${SHENLUN_ANNOTATION_MAX_PER_QUESTION + 2}`,
  );
});

test("校验：quote 长度必须等于 offset 差", () => {
  assert.equal(isValidShenlunAnnotation(annotation()), true);
  assert.equal(isValidShenlunAnnotation(annotation({ end: 3 })), false);
  assert.equal(isValidShenlunAnnotation(annotation({ start: 2, end: 2 })), false);
  assert.equal(
    isValidShenlunAnnotation(annotation({ note: "x".repeat(SHENLUN_ANNOTATION_MAX_NOTE + 1) })),
    false,
  );
  assert.equal(isValidShenlunAnnotation(annotation(), "jiangsu-a-2026/q2"), false);
});

test("add：合法追加；重复 id / 非法内容 / 超上限原样返回", () => {
  const empty = emptyShenlunAnnotations();
  const added = addShenlunAnnotation(empty, annotation());
  assert.equal(annotationsForQuestion(added, QUESTION_KEY).length, 1);
  assert.equal(annotationsForQuestion(empty, QUESTION_KEY).length, 0);
  assert.equal(
    addShenlunAnnotation(added, annotation()),
    added,
    "重复 id 不应改变 store",
  );
  assert.equal(
    addShenlunAnnotation(added, annotation({ annotationId: "ann-2", end: 3 })),
    added,
    "非法 offset 不应改变 store",
  );

  let full = emptyShenlunAnnotations();
  for (let index = 0; index < SHENLUN_ANNOTATION_MAX_PER_QUESTION; index += 1) {
    full = addShenlunAnnotation(
      full,
      annotation({
        annotationId: `ann-${index}`,
        createdAt: 1_000 + index,
        updatedAt: 1_000 + index,
      }),
    );
  }
  assert.equal(
    annotationsForQuestion(full, QUESTION_KEY).length,
    SHENLUN_ANNOTATION_MAX_PER_QUESTION,
  );
  assert.equal(
    addShenlunAnnotation(
      full,
      annotation({ annotationId: "overflow", createdAt: 99_000, updatedAt: 99_000 }),
    ),
    full,
  );
});

test("update：只改颜色/备注，createdAt 不动，updatedAt 单调", () => {
  const added = addShenlunAnnotation(emptyShenlunAnnotations(), annotation());
  const updated = updateShenlunAnnotation(
    added,
    QUESTION_KEY,
    "ann-1",
    { color: "warning", note: "  关键句  " },
    900,
  );
  const item = annotationsForQuestion(updated, QUESTION_KEY)[0];
  assert.equal(item?.color, "warning");
  assert.equal(item?.note, "  关键句  ");
  assert.equal(item?.createdAt, 1_000);
  assert.equal(item?.updatedAt, 1_000, "now 小于旧 updatedAt 时不应倒退");
  assert.equal(
    updateShenlunAnnotation(updated, QUESTION_KEY, "missing", { note: "x" }, 2_000),
    updated,
  );
  assert.equal(
    updateShenlunAnnotation(updated, "other/q1", "ann-1", { note: "x" }, 2_000),
    updated,
  );
  assert.equal(
    updateShenlunAnnotation(updated, QUESTION_KEY, "ann-1", {}, 2_000),
    updated,
    "空 patch 不应改变 store",
  );
  assert.equal(
    updateShenlunAnnotation(
      updated,
      QUESTION_KEY,
      "ann-1",
      { color: color("purple") },
      2_000,
    ),
    updated,
    "未知颜色不应生效",
  );

  const longNote = updateShenlunAnnotation(
    updated,
    QUESTION_KEY,
    "ann-1",
    { note: "x".repeat(SHENLUN_ANNOTATION_MAX_NOTE + 5) },
    2_000,
  );
  assert.equal(
    annotationsForQuestion(longNote, QUESTION_KEY)[0]?.note.length,
    SHENLUN_ANNOTATION_MAX_NOTE,
  );
});

test("remove：删除最后一条时清掉题目 key，不修改输入", () => {
  const added = addShenlunAnnotation(emptyShenlunAnnotations(), annotation());
  const removed = removeShenlunAnnotation(added, QUESTION_KEY, "ann-1");
  assert.deepEqual(removed.questions, {});
  assert.equal(annotationsForQuestion(added, QUESTION_KEY).length, 1);
  assert.equal(
    removeShenlunAnnotation(added, QUESTION_KEY, "missing"),
    added,
  );
});

test("trim：裁掉首尾空白，全空白/非法下标返回 null", () => {
  assert.deepEqual(trimShenlunSelection("  ab  ", 0, 6), { start: 2, end: 4 });
  assert.deepEqual(trimShenlunSelection("ab", -5, 99), { start: 0, end: 2 });
  assert.deepEqual(trimShenlunSelection("  \u3000 ", 0, 4), null);
  assert.deepEqual(trimShenlunSelection("ab", 2, 1), null);
  assert.deepEqual(trimShenlunSelection("ab", 0.5, 2), null);
});

test("resolve：offset 精确命中 / quote 唯一修复 / 找不到或重复则失效", () => {
  const text = "D品牌以多元叙事方式讲好品牌故事。";
  const exact = resolveShenlunAnnotationRange(text, {
    start: 4,
    end: 8,
    quote: "多元叙事",
  });
  assert.deepEqual(exact, { start: 4, end: 8, repaired: false });

  const shifted = resolveShenlunAnnotationRange(`前言。${text}`, {
    start: 4,
    end: 8,
    quote: "多元叙事",
  });
  assert.deepEqual(shifted, { start: 7, end: 11, repaired: true });

  assert.equal(
    resolveShenlunAnnotationRange(text, {
      start: 0,
      end: 2,
      quote: "不存在",
    }),
    null,
  );
  assert.equal(
    resolveShenlunAnnotationRange("甲 乙 甲", {
      start: 1,
      end: 2,
      quote: "甲",
    }),
    null,
    "quote 重复且原 offset 失效时不应猜测",
  );
});

test("segments：无批注/单条/重叠，文本始终不丢字", () => {
  const text = "0123456789";
  const none = buildShenlunAnnotationSegments(text, []);
  assert.equal(none.length, 1);
  assert.equal(none[0]?.primaryId, null);
  assert.equal(none.map((item) => item.text).join(""), text);

  const one = buildShenlunAnnotationSegments(text, [
    annotation({ annotationId: "a", start: 2, end: 5, quote: "234" }),
  ]);
  assert.equal(one.map((item) => item.text).join(""), text);
  assert.deepEqual(
    one.map((item) => [item.text, item.primaryId]),
    [
      ["01", null],
      ["234", "a"],
      ["56789", null],
    ],
  );

  const overlap = buildShenlunAnnotationSegments(text, [
    annotation({
      annotationId: "old",
      start: 2,
      end: 7,
      quote: "23456",
      createdAt: 1_000,
      updatedAt: 1_000,
      color: "accent",
    }),
    annotation({
      annotationId: "new",
      start: 4,
      end: 9,
      quote: "45678",
      createdAt: 2_000,
      updatedAt: 2_000,
      color: "warning",
      note: "重点",
    }),
  ]);
  assert.equal(overlap.map((item) => item.text).join(""), text);
  assert.deepEqual(
    overlap.map((item) => [item.text, item.primaryId, item.annotationIds]),
    [
      ["01", null, []],
      ["23", "old", ["old"]],
      ["456", "new", ["new", "old"]],
      ["78", "new", ["new"]],
      ["9", null, []],
    ],
  );
  const noteSegments = overlap.filter((item) => item.noteAtEnd);
  assert.equal(noteSegments.length, 1);
  assert.equal(noteSegments[0]?.text, "78");
  assert.equal(noteSegments[0]?.primaryHasNote, true);
});

test("segments：quote 位移后仍按新位置渲染；失效批注不进 segment", () => {
  const text = "前缀。D品牌讲好品牌故事。";
  const segments = buildShenlunAnnotationSegments(text, [
    annotation({
      annotationId: "moved",
      start: 8,
      end: 12,
      quote: "讲好品牌",
    }),
    annotation({
      annotationId: "lost",
      start: 0,
      end: 2,
      quote: "不存在",
    }),
  ]);
  assert.equal(segments.map((item) => item.text).join(""), text);
  assert.deepEqual(
    segments.filter((item) => item.primaryId).map((item) => item.text),
    ["讲好品牌"],
  );
});

test("segments：同一 offset 的批注按 updatedAt 决定行内主样式", () => {
  const text = "abcdef";
  const segments = buildShenlunAnnotationSegments(text, [
    annotation({
      annotationId: "a",
      start: 1,
      end: 5,
      quote: "bcde",
      updatedAt: 1_000,
      color: "accent",
    }),
    annotation({
      annotationId: "b",
      start: 1,
      end: 5,
      quote: "bcde",
      updatedAt: 2_000,
      color: "negative",
    }),
  ]);
  const mark = segments.find((item) => item.primaryId !== null);
  assert.equal(mark?.primaryId, "b");
  assert.equal(mark?.primaryColor, "negative");
  assert.deepEqual(mark?.annotationIds, ["b", "a"]);
});

test("annotationsForQuestion 只返回当前题，不串题", () => {
  const store = addShenlunAnnotation(
    addShenlunAnnotation(
      emptyShenlunAnnotations(),
      annotation(),
    ),
    annotation({
      annotationId: "q2",
      questionKey: "jiangsu-a-2026/q2",
    }),
  );
  assert.equal(annotationsForQuestion(store, QUESTION_KEY).length, 1);
  assert.equal(
    annotationsForQuestion(store, "jiangsu-a-2026/q2")[0]?.annotationId,
    "q2",
  );
  assert.equal(
    annotationsForQuestion(store, "jiangsu-a-2025/q1").length,
    0,
  );
});

test("段落索引：资料序号、材料内段号与原文", () => {
  const meta = buildShenlunAnnotationParagraphMeta([
    {
      materialId: "m1",
      ordinal: 1,
      label: "给定资料 1",
      paragraphs: [
        { paragraphId: "m1-p1", text: "第一段" },
        { paragraphId: "m1-p2", text: "第二段" },
      ],
    },
  ]);
  assert.deepEqual(meta.get("m1-p2"), {
    materialId: "m1",
    materialOrdinal: 1,
    materialLabel: "给定资料 1",
    paragraphIndex: 2,
    text: "第二段",
  });
});
