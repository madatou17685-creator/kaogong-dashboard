import assert from "node:assert/strict";
import test from "node:test";
import { loadAllXingceCourseManifestsIR, loadLessonIR } from "@kg/tutorial/ir";
import { DASHBOARD_ROOT } from "@kg/tutorial";
import {
  COURSE_RECOGNITION_CATEGORIES,
  buildRecognitionOptionsForCandidate,
  resolveRecognitionCategory,
  selectPracticeQueue,
  type PracticeCandidate,
} from "./practice-engine.ts";

test("practice-engine: 全 7 门行测课互斥识别分类覆盖完整且无作业/重复陷阱", () => {
  const manifests = loadAllXingceCourseManifestsIR(DASHBOARD_ROOT);
  assert.equal(manifests.length, 7);

  for (const manifest of manifests) {
    const categories = COURSE_RECOGNITION_CATEGORIES[manifest.courseKey] ?? [];
    assert.ok(
      categories.length >= 6 && categories.length <= 10,
      `${manifest.courseKey} 识别分类数 ${categories.length} 应在 6–10 之间`,
    );
    const labels = new Set(categories.map((c) => c.label));
    assert.equal(labels.size, categories.length, `${manifest.courseKey} 分类名称存在重复`);

    const matchedCategories = new Set<string>();
    for (const lessonMeta of manifest.lessons) {
      const lesson = loadLessonIR(manifest.courseKey, lessonMeta.lessonId, DASHBOARD_ROOT);
      assert.ok(lesson, `缺少 IR 课节 ${manifest.courseKey}/${lessonMeta.lessonId}`);
      if (lesson.practiceQuestions.length === 0) continue;

      const resolved = resolveRecognitionCategory({
        courseKey: manifest.courseKey,
        lessonId: lesson.lessonId,
        chapterTitle: lesson.chapterTitle,
      });
      assert.ok(
        categories.some((c) => c.key === resolved.key),
        `${manifest.courseKey}/${lesson.lessonId} 映射到了未知分类 ${resolved.key}`,
      );
      matchedCategories.add(resolved.key);
    }

    assert.ok(
      matchedCategories.size >= 6,
      `${manifest.courseKey} 有题课节至少命中 6 个互斥识别分类（实际 ${matchedCategories.size}）`,
    );
  }
});

function makeStubCandidate(overrides: {
  id: string;
  courseKey: string;
  lessonId: string;
  chapterTitle?: string | null;
  isFiveOption?: boolean;
  maxGapPt?: number;
  isDue?: boolean;
  dueAt?: number | null;
  errorTags?: string[];
  latestAttemptCorrect?: boolean | null;
}): PracticeCandidate {
  return {
    question: {
      id: overrides.id,
      courseKey: overrides.courseKey,
      lessonId: overrides.lessonId,
      kind: "choice",
      methodHintTitle: "提示标题",
      sourceLabel: "2024 江苏真题",
      sourceTier: "real-exam",
      isRealQuestion: true,
      isFiveOption: overrides.isFiveOption ?? false,
      sourcePageNumbers: [],
      keypoints: [],
      stem: `题干 ${overrides.id}`,
      options: [
        { key: "A", text: "A" },
        { key: "B", text: "B" },
        { key: "C", text: "C" },
        { key: "D", text: "D" },
      ],
      answer: "A",
      analysis: [],
    },
    lessonTitle: `课节 ${overrides.lessonId}`,
    chapterTitle: overrides.chapterTitle ?? "第一讲 · 方程思维",
    maxGapPt: overrides.maxGapPt ?? 0,
    triggerSignals: ["信号词"],
    progress:
      overrides.dueAt !== undefined ||
      overrides.errorTags !== undefined ||
      overrides.latestAttemptCorrect !== undefined
        ? {
            courseKey: overrides.courseKey,
            questionId: overrides.id,
            lessonId: overrides.lessonId,
            dueAt: overrides.dueAt ?? null,
            isDue: overrides.isDue ?? false,
            streak: 0,
            favorite: false,
            errorTags: overrides.errorTags ?? [],
            attemptCount: 1,
            firstAttemptCorrect: false,
            latestAttemptCorrect: overrides.latestAttemptCorrect ?? false,
            latestAttemptAt: 1000,
          }
        : null,
  };
}

test("practice-engine: recognize 模式生成 4 选 1 互斥选项，其他模式遵循过滤与排序", () => {
  const candidates: PracticeCandidate[] = [
    makeStubCandidate({
      id: "q1",
      courseKey: "panduan",
      lessonId: "panduan-c4-p1",
      dueAt: 500,
      isDue: true,
      errorTags: ["审题"],
      maxGapPt: 18,
    }),
    makeStubCandidate({
      id: "q2",
      courseKey: "panduan",
      lessonId: "panduan-c1-p1",
      chapterTitle: "第 1 篇｜必然性推理（形式逻辑与朴素逻辑）",
      isFiveOption: true,
      dueAt: 800,
      isDue: false,
      maxGapPt: 5,
    }),
    makeStubCandidate({
      id: "q3",
      courseKey: "shuliang",
      lessonId: "shuliang-c2-p1",
      chapterTitle: "第二讲 · 和差倍比",
      maxGapPt: 25,
    }),
  ];

  // 1) due 模式默认只返回到期题
  const dueOnly = selectPracticeQueue(candidates, {
    mode: "due",
    courseKey: "all",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 42,
  });
  assert.deepEqual(
    dueOnly.map((q) => q.question.id),
    ["q1"],
  );

  // 2) onlyFourOption 过滤掉 5 选项拓展题
  const timedFourOnly = selectPracticeQueue(candidates, {
    mode: "timed",
    courseKey: "all",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: true,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 42,
  });
  assert.equal(timedFourOnly.some((q) => q.question.id === "q2"), false);

  // 3) error-tag 按错因标签精确过滤
  const byTag = selectPracticeQueue(candidates, {
    mode: "error-tag",
    courseKey: "all",
    chapterTitle: null,
    errorTag: "审题",
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 42,
  });
  assert.deepEqual(
    byTag.map((q) => q.question.id),
    ["q1"],
  );

  // 4) recognize 为 dingyi-c1-p1 生成 4 个不重复选项，且正确答案准确包含在内
  const recog = buildRecognitionOptionsForCandidate(candidates[0]!, () => 0.37);
  assert.equal(recog.options.length, 4);
  assert.equal(
    new Set(recog.options.map((o) => o.categoryKey)).size,
    4,
  );
  assert.ok(
    recog.options.some((o) => o.categoryKey === recog.correctCategoryKey),
  );
});

test("selectPracticeQueue weak 模式排序满足严格传递性（与输入排列无关）", () => {
  const mkWeak = (
    id: string,
    maxGapPt: number,
    latestAttemptCorrect: boolean | null,
    chapterTitle = "第 1 箭",
  ): PracticeCandidate =>
    makeStubCandidate({
      id,
      courseKey: "yanyu",
      lessonId: "yanyu-c1-p1",
      chapterTitle,
      maxGapPt,
      ...(latestAttemptCorrect === null ? {} : { latestAttemptCorrect }),
    });

  const fillers = Array.from({ length: 23 }, (_, idx) =>
    mkWeak(`qFill-${idx}`, 10.0, true, "第 1 箭"),
  );
  const a = mkWeak("qA", 0.1, true, "第 3 箭");
  const b = mkWeak("qB", 0.06, true, "第 3 箭");
  const c = mkWeak("qC", 0.02, false, "第 3 箭");

  const perms = [
    [a, b, c],
    [c, b, a],
    [b, c, a],
    [b, a, c],
  ];
  for (const perm of perms) {
    const picked = selectPracticeQueue([...fillers, ...perm], {
      mode: "weak",
      courseKey: "yanyu",
      chapterTitle: null,
      errorTag: null,
      onlyFourOption: false,
      includeScheduled: false,
      favoritesOnly: false,
      size: 12,
      seed: 7,
    });
    const ids = new Set(picked.map((item) => item.question.id));
    assert.equal(ids.has("qA"), true);
    assert.equal(ids.has("qB"), false);
    assert.equal(ids.has("qC"), false);
  }
});

test("selectPracticeQueue examScope 三态过滤与 examYear 套卷原序排序", () => {
  const baseOrig = makeStubCandidate({
    id: "orig-1",
    courseKey: "shuliang",
    lessonId: "shuliang-c1-p1",
    chapterTitle: "第一讲",
  });
  const gd2023Xz40: PracticeCandidate = {
    ...makeStubCandidate({
      id: "gd-2023-xz-40",
      courseKey: "shuliang",
      lessonId: "shuliang-c19-p7",
      chapterTitle: "广东省考近 5 年真题复盘（2022–2026）",
    }),
    question: {
      ...makeStubCandidate({
        id: "gd-2023-xz-40",
        courseKey: "shuliang",
        lessonId: "shuliang-c19-p7",
      }).question,
      sourceLabel: "2023 广东省考（乡镇卷） · 第 40 题",
      examTag: "guangdong",
      examTagLabel: "广东真题",
      examYear: 2023,
      examPaper: "2023 乡镇卷",
    },
  };
  const gd2023Xj31: PracticeCandidate = {
    ...makeStubCandidate({
      id: "gd-2023-xj-31",
      courseKey: "shuliang",
      lessonId: "shuliang-c19-p1",
      chapterTitle: "广东省考近 5 年真题复盘（2022–2026）",
    }),
    question: {
      ...makeStubCandidate({
        id: "gd-2023-xj-31",
        courseKey: "shuliang",
        lessonId: "shuliang-c19-p1",
      }).question,
      sourceLabel: "2023 广东省考（县级卷） · 第 31 题",
      examTag: "guangdong",
      examTagLabel: "广东真题",
      examYear: 2023,
      examPaper: "2023 县级卷",
    },
  };
  const gd2026Q36: PracticeCandidate = {
    ...makeStubCandidate({
      id: "gd-2026-36",
      courseKey: "shuliang",
      lessonId: "shuliang-c19-p1",
      chapterTitle: "广东省考近 5 年真题复盘（2022–2026）",
    }),
    question: {
      ...makeStubCandidate({
        id: "gd-2026-36",
        courseKey: "shuliang",
        lessonId: "shuliang-c19-p1",
      }).question,
      sourceLabel: "2026 广东省考 · 第 36 题",
      examTag: "guangdong",
      examTagLabel: "广东真题",
      examYear: 2026,
      examPaper: "2026",
    },
  };

  const pool = [baseOrig, gd2023Xj31, gd2026Q36, gd2023Xz40];

  const onlyGd = selectPracticeQueue(pool, {
    mode: "timed",
    courseKey: "shuliang",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    examScope: "only",
    examTag: "guangdong",
    size: 10,
    seed: 1,
  });
  assert.equal(onlyGd.length, 3);
  assert.equal(
    onlyGd.every((item) => item.question.examTag === "guangdong"),
    true,
  );

  const excludeGd = selectPracticeQueue(pool, {
    mode: "timed",
    courseKey: "shuliang",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    examScope: "exclude",
    examTag: "guangdong",
    size: 10,
    seed: 1,
  });
  assert.deepEqual(
    excludeGd.map((item) => item.question.id),
    ["orig-1"],
  );

  // 2023 年套卷按「乡镇卷先、县级增补后」顺序排列
  const year2023 = selectPracticeQueue(pool, {
    mode: "timed",
    courseKey: "shuliang",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    examScope: "only",
    examTag: "guangdong",
    examYear: 2023,
    size: 20,
    seed: 1,
  });
  assert.deepEqual(
    year2023.map((item) => item.question.id),
    ["gd-2023-xz-40", "gd-2023-xj-31"],
  );
});

test("practice-engine: 图形推理秒判平面题不混入空间干扰项且功能元素归口 tx-rel-mark", () => {
  const markCat = resolveRecognitionCategory({
    courseKey: "tuxing",
    lessonId: "tuxing-c2-p5",
    chapterTitle: "第二讲 · 样式规律与标记",
  });
  assert.equal(markCat.key, "tx-rel-mark");

  const planeCandidate = makeStubCandidate({
    id: "tuxing-c3-p2-q01",
    courseKey: "tuxing",
    lessonId: "tuxing-c3-p2",
    chapterTitle: "第三讲 · 属性规律",
  });
  planeCandidate.question.recognitionCategoryKey = "tx-attr";
  const recogPlane = buildRecognitionOptionsForCandidate(planeCandidate, () => 0.25);
  assert.equal(recogPlane.correctCategoryKey, "tx-attr");
  assert.equal(recogPlane.options.length, 4);
  for (const opt of recogPlane.options) {
    assert.equal(
      opt.categoryKey.startsWith("tx-space-"),
      false,
      `平面题秒判不应出现空间送分干扰项: ${opt.categoryKey}`,
    );
  }

  const spaceCandidate = makeStubCandidate({
    id: "tuxing-c6-p6-q01",
    courseKey: "tuxing",
    lessonId: "tuxing-c6-p6",
    chapterTitle: "第六讲 · 空间类",
  });
  spaceCandidate.question.recognitionCategoryKey = "tx-space-puzzle";
  const recogSpace = buildRecognitionOptionsForCandidate(spaceCandidate, () => 0.42);
  assert.equal(recogSpace.correctCategoryKey, "tx-space-puzzle");
  const spaceKeys = recogSpace.options
    .map((o) => o.categoryKey)
    .filter((k) => k.startsWith("tx-space-"));
  assert.equal(spaceKeys.length, 3, "空间题应包含全部 3 个空间子类互当干扰项");
});
