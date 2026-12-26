import assert from "node:assert/strict";
import test from "node:test";
import { loadAllXingceCourseManifestsIR, loadLessonIR } from "@kg/tutorial/ir";
import { DASHBOARD_ROOT } from "@kg/tutorial";
import {
  COURSE_RECOGNITION_CATEGORIES,
  buildRecognitionOptionsForCandidate,
  interleavePracticeCandidates,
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
      categories.length >= 6 && categories.length <= 12,
      `${manifest.courseKey} 识别分类数 ${categories.length} 应在 6–12 之间`,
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

test("practice-engine: due 与 error-tag 队列按课节/材料组/模型打散且保留到期优先", () => {
  const mkDue = (
    id: string,
    lessonId: string,
    isDue: boolean,
    dueAt: number,
    options?: { materialId?: string; leech?: boolean; categoryKey?: string },
  ): PracticeCandidate => {
    const c = makeStubCandidate({
      id,
      courseKey: "ziliaofenxi",
      lessonId,
      isDue,
      dueAt,
      errorTags: ["计算"],
    });
    if (options?.leech && c.progress) c.progress.leech = true;
    if (options?.categoryKey) {
      c.question.recognitionCategoryKey = options.categoryKey;
    }
    if (options?.materialId) {
      c.question.materialGroup = {
        id: options.materialId,
        title: `材料 ${options.materialId}`,
        stem: "共享材料",
        questionIndex: 1,
        totalInGroup: 2,
      };
    }
    return c;
  };

  const raw = [
    mkDue("a1", "zlx-c3-p1", true, 100, { materialId: "m1", categoryKey: "zlx-ab" }),
    mkDue("a2", "zlx-c3-p1", true, 110, { materialId: "m1", categoryKey: "zlx-ab" }),
    mkDue("b1", "zlx-c4-p1", true, 120, { categoryKey: "zlx-prop" }),
    mkDue("c1", "zlx-c5-p1", true, 130, { categoryKey: "zlx-salt" }),
    mkDue("s1", "zlx-c4-p1", false, 5000, { categoryKey: "zlx-prop" }),
  ];

  const interleaved = interleavePracticeCandidates(raw.slice(0, 4));
  for (let i = 1; i < interleaved.length; i++) {
    assert.notEqual(
      interleaved[i]!.question.lessonId,
      interleaved[i - 1]!.question.lessonId,
      "有其他课节可选时相邻两题不得撞同一课节",
    );
  }

  const dueQueue = selectPracticeQueue(raw, {
    mode: "due",
    courseKey: "ziliaofenxi",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: true,
    favoritesOnly: false,
    size: 10,
    seed: 1,
  });
  // 到期题始终排在未到期题之前
  assert.equal(dueQueue[dueQueue.length - 1]?.question.id, "s1");
  // 前两题不得连续来自 zlx-c3-p1
  assert.notEqual(
    dueQueue[0]?.question.lessonId,
    dueQueue[1]?.question.lessonId,
  );
  // 顽固错题（Leech）在同桶内优先
  const withLeech = [...raw];
  withLeech[3]!.progress!.leech = true;
  const leechQueue = selectPracticeQueue(withLeech, {
    mode: "due",
    courseKey: "ziliaofenxi",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 1,
  });
  assert.equal(leechQueue[0]?.question.id, "c1");
});

test("practice-engine: weak 模式在存在真题时自动过滤非真题教研微测", () => {
  const realQ = makeStubCandidate({
    id: "pd-real-1",
    courseKey: "panduan",
    lessonId: "panduan-c1-p1",
    maxGapPt: 10,
  });
  realQ.question.isRealQuestion = true;
  const drillQ = makeStubCandidate({
    id: "pd-drill-1",
    courseKey: "panduan",
    lessonId: "panduan-c6-p8",
    maxGapPt: 40,
  });
  drillQ.question.isRealQuestion = false;
  drillQ.question.sourceTier = "handout-drill";

  const picked = selectPracticeQueue([realQ, drillQ], {
    mode: "weak",
    courseKey: "panduan",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: true,
    includeScheduled: false,
    favoritesOnly: false,
    size: 5,
    seed: 1,
  });
  assert.deepEqual(
    picked.map((item) => item.question.id),
    ["pd-real-1"],
  );
});

test("practice-engine: courseKey=exam 按 excludeCourseKeys 排除非本考区专项课", () => {
  const candidates = [
    makeStubCandidate({ id: "q-zlx", courseKey: "ziliaofenxi", lessonId: "zlx-c1-p1" }),
    makeStubCandidate({ id: "q-kt", courseKey: "ketui", lessonId: "ketui-c1-p1" }),
    makeStubCandidate({ id: "q-st", courseKey: "shutui", lessonId: "shutui-c1-p1" }),
  ];

  // 浙江 A / 国考排除 ketui + shutui
  const zjPicked = selectPracticeQueue(candidates, {
    mode: "timed",
    courseKey: "exam",
    excludeCourseKeys: ["ketui", "shutui"],
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: true,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 1,
  });
  assert.deepEqual(
    zjPicked.map((i) => i.question.id),
    ["q-zlx"],
  );

  // 江苏 A 仅排除 ketui，保留 shutui
  const jsPicked = selectPracticeQueue(candidates, {
    mode: "timed",
    courseKey: "exam",
    excludeCourseKeys: ["ketui"],
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: true,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 1,
  });
  assert.deepEqual(
    jsPicked.map((i) => i.question.id).sort(),
    ["q-st", "q-zlx"],
  );

  // 显式选定单个跨区拓展课（courseKey=ketui）不受 excludeCourseKeys 阻断
  const explicitKetui = selectPracticeQueue(candidates, {
    mode: "timed",
    courseKey: "ketui",
    excludeCourseKeys: ["ketui", "shutui"],
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: true,
    includeScheduled: false,
    favoritesOnly: false,
    size: 10,
    seed: 1,
  });
  assert.deepEqual(
    explicitKetui.map((i) => i.question.id),
    ["q-kt"],
  );
});
