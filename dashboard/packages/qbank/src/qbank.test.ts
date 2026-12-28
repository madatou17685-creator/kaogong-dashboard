import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  TUXING_QBANK_CATEGORY_SET,
  analyzeMaterialLocatorMatches,
  formatPeanutDelta,
  formatQbankSetDisplayTitle,
  isQbankPitfallQuestion,
  loadAllReadyQbankSets,
  normalizeQbankCategory,
  stripSetSpoilers,
  toQbankAssetUrl,
  validateQbankBank,
  loadQbankManifest,
  loadQbankSet,
  type QbankManifest,
  type QbankSetData,
} from "./index.ts";

test("qbank: ziliaofenxi-600 全量 01-30 套通过强门禁校验（600 题）", () => {
  const manifest = loadQbankManifest("ziliaofenxi-600");
  assert.ok(manifest, "manifest.json 应存在");
  assert.equal(manifest.readySetCount, 30);
  assert.equal(manifest.readyQuestionCount, 600);
  assert.equal(manifest.sets.length, 30);
  assert.equal(
    manifest.sets.every((s) => s.status === "ready"),
    true,
    "全部 30 套应为 ready（0 套 pending）",
  );

  const report = validateQbankBank("ziliaofenxi-600");
  assert.equal(report.ok, true, JSON.stringify(report.issues, null, 2));
  assert.equal(report.readySets, 30);
  assert.equal(report.readyMaterials, 120);
  assert.equal(report.readyQuestions, 600);
  assert.equal(report.assetCount, 178);
  assert.equal(report.issues.length, 0);

  // Batch 2: 全量 600 题「其他」占比 < 2%，且 600/600 题材料定位高亮（原文或表格/图表块级）100% 命中
  const otherEntry = manifest.categoryCounts.find((c) => c.category === "其他");
  assert.ok((otherEntry?.count ?? 0) <= 2, `「其他」应 <= 2 题，实际 ${otherEntry?.count}`);

  const allSets = loadAllReadyQbankSets("ziliaofenxi-600");
  let locText = 0;
  let locBlock = 0;
  let locNone = 0;
  for (const s of allSets) {
    for (const m of s.materials) {
      for (const q of m.questions) {
        const locs = m.locators.filter((l) => l.questionNo === q.questionNo);
        const res = analyzeMaterialLocatorMatches(m.blocks, locs);
        if (res.kind === "text") locText += 1;
        else if (res.kind === "block") locBlock += 1;
        else locNone += 1;
      }
    }
  }
  assert.equal(locNone, 0, "全部 600 题材料定位高亮必须 100% 命中（0 失配）");
  assert.equal(locText + locBlock, 600);

  // 验证第 03 套第 10 题（zlx600-s03-q10）包含 4 张互不相同的独立选项图表
  const set3 = loadQbankSet("ziliaofenxi-600", 3);
  assert.ok(set3);
  const q10 = set3.materials
    .flatMap((m) => m.questions)
    .find((q) => q.id === "zlx600-s03-q10");
  assert.ok(q10);
  assert.equal(q10.options.length, 4);
  const optionSrcs = q10.options.map((opt) => {
    assert.ok(opt.media, `选项 ${opt.key} 应包含独立图表 media`);
    assert.match(opt.media.src, /^assets\/[a-f0-9]{64}\.png$/);
    return opt.media.src;
  });
  assert.equal(new Set(optionSrcs).size, 4, "4 个图表选项应为互不相同的 PNG");

  // 验证第 16 套第 15 题（zlx600-s16-q15）包含 4 张互不相同的独立选项饼图
  const set16 = loadQbankSet("ziliaofenxi-600", 16);
  assert.ok(set16);
  const q15 = set16.materials
    .flatMap((m) => m.questions)
    .find((q) => q.id === "zlx600-s16-q15");
  assert.ok(q15);
  assert.equal(q15.options.length, 4);
  const s16OptionSrcs = q15.options.map((opt) => {
    assert.ok(opt.media, `选项 ${opt.key} 应包含独立图表 media`);
    assert.match(opt.media.src, /^assets\/[a-f0-9]{64}\.png$/);
    return opt.media.src;
  });
  assert.equal(
    new Set(s16OptionSrcs).size,
    4,
    "第 16 套第 15 题 4 个饼图选项应为互不相同的 PNG",
  );

  // 验证第 27 套第 19 题（zlx600-s27-q19）包含 4 张互不相同的独立选项折线图
  const set27 = loadQbankSet("ziliaofenxi-600", 27);
  assert.ok(set27);
  const s27q19 = set27.materials
    .flatMap((m) => m.questions)
    .find((q) => q.id === "zlx600-s27-q19");
  assert.ok(s27q19);
  assert.equal(s27q19.options.length, 4);
  const s27OptionSrcs = s27q19.options.map((opt) => {
    assert.ok(opt.media, `选项 ${opt.key} 应包含独立图表 media`);
    assert.match(opt.media.src, /^assets\/[a-f0-9]{64}\.png$/);
    return opt.media.src;
  });
  assert.equal(
    new Set(s27OptionSrcs).size,
    4,
    "第 27 套第 19 题 4 个折线图选项应为互不相同的 PNG",
  );
});

test("qbank: stripSetSpoilers 数据层严格剥离全部防剧透字段", () => {
  const full = loadQbankSet("ziliaofenxi-600", 1);
  assert.ok(full);
  const pub = stripSetSpoilers(full);
  const serialized = JSON.stringify(pub);

  for (const forbidden of [
    '"answer"',
    '"referenceAccuracy"',
    '"questionType"',
    '"category"',
    '"analysis"',
    '"peanutNotes"',
    '"materialHints"',
    '"sourceExam"',
    '"fullAnswerKey"',
    '"locators"',
    "四川省公务员",
    "假设分配①",
    "CBABC",
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `脱敏结果不应包含 ${forbidden}`,
    );
  }
});

test("qbank: 纯函数工具（分类归一化 / 花生均分对比 / 资产 URL）", () => {
  assert.equal(normalizeQbankCategory("ABRX类之基期"), "基期");
  assert.equal(normalizeQbankCategory("ABRX类之增长量"), "增长量");
  assert.equal(normalizeQbankCategory("ABRX类之乘积增长率"), "增长率");
  assert.equal(normalizeQbankCategory("比重类之基期比重"), "比重");
  assert.equal(normalizeQbankCategory("平均类之一般平均数"), "平均数与倍数");
  assert.equal(normalizeQbankCategory("平均类之一般平均值"), "平均数与倍数");
  assert.equal(normalizeQbankCategory("平均类之时间平均值"), "平均数与倍数");
  assert.equal(normalizeQbankCategory("查找比较+平均类之一般平均值"), "平均数与倍数");
  assert.equal(normalizeQbankCategory("盐水类之两部分量之比"), "增长率");
  assert.equal(normalizeQbankCategory("盐水类之三浓度排序问题"), "增长率");
  assert.equal(normalizeQbankCategory("盐水类之定量分析"), "增长率");
  assert.equal(normalizeQbankCategory("简单计算"), "简单计算与查找比较");
  assert.equal(normalizeQbankCategory("比较类之查找比较"), "简单计算与查找比较");
  assert.equal(normalizeQbankCategory("查找比较+简单计算"), "简单计算与查找比较");
  assert.equal(normalizeQbankCategory("比较类之替代比较"), "简单计算与查找比较");
  assert.equal(normalizeQbankCategory("简单判断"), "简单计算与查找比较");
  assert.equal(normalizeQbankCategory("特殊考点之容斥问题"), "其他");
  assert.equal(normalizeQbankCategory("综合分析题（包含考点：基期）"), "综合分析");

  assert.equal(formatPeanutDelta(15, 12.6).tone, "positive");
  assert.equal(formatPeanutDelta(15, 12.6).label, "高于均分 +2.4");
  assert.equal(formatPeanutDelta(10, 12.6).tone, "negative");
  assert.equal(formatPeanutDelta(12.6, 12.6).tone, "neutral");

  const fakeSha = "a".repeat(64);
  assert.equal(
    toQbankAssetUrl("ziliaofenxi-600", `assets/${fakeSha}.png`),
    `/qbank/ziliaofenxi-600/assets/${fakeSha}.png`,
  );
  assert.equal(
    toQbankAssetUrl("ziliaofenxi-600", "/qbank/custom/x.png"),
    "/qbank/custom/x.png",
  );
});

test("qbank: 校验器捕获缺题 / 五字母不一致 / 剧透 / 坏资产，且兼容四图表选项", () => {
  const tmpDir = path.join(
    "/tmp",
    `kaogong-qbank-val-${process.pid}-${Date.now()}`,
  );
  mkdirSync(path.join(tmpDir, "sets"), { recursive: true });
  mkdirSync(path.join(tmpDir, "assets"), { recursive: true });

  try {
    const imgBytes = Buffer.from("fake-png-bytes-for-chart-option");
    const sha = createHash("sha256").update(imgBytes).digest("hex");
    writeFileSync(path.join(tmpDir, "assets", `${sha}.png`), imgBytes);

    const makeValidSet = (): QbankSetData => ({
      bankKey: "ziliaofenxi-600",
      setNo: 3,
      title: "练习题 03 套",
      status: "ready",
      recommendedMinutes: 25,
      benchmark: { peanutAvgCorrect: 12.5, peanutAvgWrong: 7.5 },
      sourcePages: { questionPdf: [11, 15], answerPdf: [27, 40] },
      materials: [1, 2, 3, 4].map((mNo) => ({
        id: `m${mNo}`,
        materialNo: mNo,
        title: `材料${mNo}`,
        questionRange: [(mNo - 1) * 5 + 1, mNo * 5] as [number, number],
        sourceExam: "模拟真题",
        fullAnswerKey: "ABCDA",
        blocks: [{ type: "paragraph", text: "这是一段无剧透的测试材料正文。" }],
        locators: [],
        questions: [0, 1, 2, 3, 4].map((qi) => {
          const qNo = (mNo - 1) * 5 + qi + 1;
          const answer = (["A", "B", "C", "D", "A"] as const)[qi]!;
          const isChartOpt = mNo === 1 && qi === 0;
          return {
            id: `s03-q${qNo}`,
            bankKey: "ziliaofenxi-600",
            setNo: 3,
            materialNo: mNo,
            questionNo: qNo,
            globalNo: 40 + qNo,
            stem: isChartOpt ? "以下柱状图符合要求的是：" : `测试题干 ${qNo}`,
            options: (["A", "B", "C", "D"] as const).map((k) =>
              isChartOpt
                ? {
                    key: k,
                    media: {
                      src: `assets/${sha}.png`,
                      alt: `选项 ${k} 统计图`,
                    },
                  }
                : { key: k, text: `选项${k}` },
            ),
            answer,
            referenceAccuracy: 65,
            questionType: "比重类之现期比重",
            category: "比重",
            tags: ["测试"],
            analysis: ["解析内容"],
            peanutNotes: [],
            materialHints: [],
            crossCheck: {
              questionPdfPage: 11,
              answerPdfPage: 27,
              stemMatches: true,
              optionsMatch: true,
              optionCount: 4,
            },
          };
        }),
      })),
    });

    const manifest: QbankManifest = {
      schemaVersion: 1,
      bankKey: "ziliaofenxi-600",
      courseKey: "qbank:ziliaofenxi-600",
      title: "测试",
      subtitle: "测试",
      subject: "ziliaofenxi",
      totalPlannedSets: 1,
      totalPlannedQuestions: 20,
      readySetCount: 1,
      readyQuestionCount: 20,
      pitfallThreshold: 60,
      sets: [
        {
          setNo: 3,
          title: "练习题 03 套",
          status: "ready",
          questionCount: 20,
          materialCount: 4,
          recommendedMinutes: 25,
          benchmark: { peanutAvgCorrect: 12.5, peanutAvgWrong: 7.5 },
          sourcePages: { questionPdf: [11, 15], answerPdf: [27, 40] },
          categories: ["比重"],
          pitfallCount: 0,
        },
      ],
      categoryCounts: [{ category: "比重", count: 20 }],
      pitfallQuestionIds: [],
      updatedAt: new Date().toISOString(),
    };

    writeFileSync(
      path.join(tmpDir, "manifest.json"),
      JSON.stringify(manifest),
    );
    const validSet = makeValidSet();
    writeFileSync(
      path.join(tmpDir, "sets", "set-03.json"),
      JSON.stringify(validSet),
    );

    // 1. 四图表选项合法通过
    const okReport = validateQbankBank("ziliaofenxi-600", { contentDir: tmpDir });
    assert.equal(okReport.ok, true, JSON.stringify(okReport.issues));
    assert.equal(okReport.assetCount, 1);

    // 2. 注入多个错误：五字母不一致 + 剧透词 + 交叉比对 false + 坏图片
    const broken = makeValidSet();
    broken.materials[0]!.fullAnswerKey = "BBBBB";
    broken.materials[0]!.blocks = [
      { type: "paragraph", text: "这里误混入了（第1题数据）标注" },
    ];
    broken.materials[0]!.questions[1]!.crossCheck.stemMatches = false;
    broken.materials[0]!.questions[0]!.options[0]!.media!.src =
      "assets/not-exist.png";
    writeFileSync(
      path.join(tmpDir, "sets", "set-03.json"),
      JSON.stringify(broken),
    );

    const badReport = validateQbankBank("ziliaofenxi-600", {
      contentDir: tmpDir,
    });
    assert.equal(badReport.ok, false);
    const codes = new Set(badReport.issues.map((i) => i.code));
    assert.ok(codes.has("FULL_ANSWER_MISMATCH"));
    assert.ok(codes.has("PRE_SUBMIT_SPOILER"));
    assert.ok(codes.has("CROSSCHECK_STEM_MISMATCH"));
    assert.ok(codes.has("BAD_ASSET_PATH"));

    // 3. Batch 4 新增 6 大盲区门禁：空 quote、越界 paragraphIndex、孤立资产、分类不匹配、缺表标题、重复题干
    const blindBroken = makeValidSet();
    blindBroken.materials[0]!.locators = [
      { questionNo: 1, quote: "", label: "空定位" },
      { questionNo: 2, paragraphIndex: 5, quote: "越界段号", label: "越界" },
    ];
    blindBroken.materials[0]!.blocks.push({
      type: "table",
      table: { columns: ["A", "B"], rows: [["1", "2"]] },
    });
    blindBroken.materials[0]!.questions[1]!.category = "增长率"; // questionType 为比重
    blindBroken.materials[0]!.questions[2]!.stem =
      "2023年某省高新技术产业增加值占规上工业增加值的比重约为多少：";
    blindBroken.materials[0]!.questions[3]!.stem =
      "2023年某省高新技术产业增加值占规上工业增加值的比重约为多少：";
    writeFileSync(
      path.join(tmpDir, "sets", "set-03.json"),
      JSON.stringify(blindBroken),
    );
    writeFileSync(
      path.join(tmpDir, "assets", `${"f".repeat(64)}.png`),
      Buffer.from("orphan"),
    );

    const blindReport = validateQbankBank("ziliaofenxi-600", {
      contentDir: tmpDir,
    });
    assert.equal(blindReport.ok, false);
    const blindCodes = new Set(blindReport.issues.map((i) => i.code));
    assert.ok(blindCodes.has("LOCATOR_EMPTY_QUOTE"));
    assert.ok(blindCodes.has("LOCATOR_PARAGRAPH_OOB"));
    assert.ok(blindCodes.has("TABLE_MISSING_TITLE"));
    assert.ok(blindCodes.has("CATEGORY_MISMATCH"));
    assert.ok(blindCodes.has("DUPLICATE_STEM"));
    assert.ok(blindCodes.has("ORPHAN_ASSET"));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("qbank: validator 支持 standalone-sets 结构（适配未来言语/判断/图推/数量单题型）", () => {
  const tmpDir = path.join(
    "/tmp",
    `kaogong-qbank-standalone-${process.pid}-${Date.now()}`,
  );
  mkdirSync(path.join(tmpDir, "sets"), { recursive: true });
  try {
    const standaloneSet: QbankSetData = {
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      title: "言语理解模拟 01 套",
      status: "ready",
      recommendedMinutes: 15,
      benchmark: { peanutAvgCorrect: 0, peanutAvgWrong: 0 },
      sourcePages: { questionPdf: [1, 3], answerPdf: [1, 5] },
      materials: [
        {
          id: "yanyu-s01-all",
          materialNo: 1,
          title: "独立单题",
          questionRange: [1, 10],
          sourceExam: "",
          fullAnswerKey: "ABCDABCDAB",
          blocks: [],
          locators: [],
          questions: Array.from({ length: 10 }, (_, idx) => {
            const qNo = idx + 1;
            const ans = (["A", "B", "C", "D"] as const)[idx % 4]!;
            return {
              id: `yy-s01-q${String(qNo).padStart(2, "0")}`,
              bankKey: "ziliaofenxi-600",
              setNo: 1,
              materialNo: 1,
              questionNo: qNo,
              globalNo: qNo,
              stem: `独立言语题干第 ${qNo} 题：下列哪一项最能概括这段文字的主旨含义`,
              options: (["A", "B", "C", "D"] as const).map((k) => ({
                key: k,
                text: `选项 ${k}`,
              })),
              answer: ans,
              referenceAccuracy: 70,
              questionType: "中心理解题",
              category: "中心理解",
              tags: ["主旨"],
              analysis: ["解析"],
              peanutNotes: [],
              materialHints: [],
              crossCheck: {
                questionPdfPage: 1,
                answerPdfPage: 1,
                stemMatches: true,
                optionsMatch: true,
                optionCount: 4,
              },
            };
          }),
        },
      ],
    };
    const manifest: QbankManifest = {
      schemaVersion: 1,
      bankKey: "ziliaofenxi-600",
      courseKey: "qbank:ziliaofenxi-600",
      title: "言语测试",
      subtitle: "言语测试",
      subject: "yanyu",
      totalPlannedSets: 1,
      totalPlannedQuestions: 10,
      readySetCount: 1,
      readyQuestionCount: 10,
      pitfallThreshold: 60,
      structure: {
        kind: "standalone-sets",
        questionsPerSet: 10,
        hasBenchmark: false,
      },
      sets: [
        {
          setNo: 1,
          title: "言语理解模拟 01 套",
          status: "ready",
          questionCount: 10,
          materialCount: 1,
          recommendedMinutes: 15,
          benchmark: null,
          sourcePages: { questionPdf: [1, 3], answerPdf: [1, 5] },
          categories: ["中心理解"],
          pitfallCount: 0,
        },
      ],
      categoryCounts: [{ category: "中心理解", count: 10 }],
      pitfallQuestionIds: [],
      updatedAt: new Date().toISOString(),
    };
    writeFileSync(path.join(tmpDir, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(
      path.join(tmpDir, "sets", "set-01.json"),
      JSON.stringify(standaloneSet),
    );
    const report = validateQbankBank("ziliaofenxi-600", {
      contentDir: tmpDir,
      structure: manifest.structure,
    });
    assert.equal(report.ok, true, JSON.stringify(report.issues, null, 2));
    assert.equal(report.readyQuestions, 10);
    assert.equal(report.issues.length, 0);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("qbank: tuxing-700 全量 01–35 套（700 题 / 0 pending）通过强门禁校验且无虚假正确率", () => {
  const manifest = loadQbankManifest("tuxing-700");
  assert.ok(manifest, "tuxing-700 manifest.json 应存在");
  assert.equal(manifest.totalPlannedSets, 35);
  assert.equal(manifest.readySetCount, 35);
  assert.equal(manifest.readyQuestionCount, 700);
  assert.equal(manifest.sets.length, 35);
  assert.equal(
    manifest.sets.every((s) => s.status === "ready"),
    true,
    "全部 35 套应为 ready（0 套 pending）",
  );
  assert.equal(manifest.structure?.kind, "standalone-sets");
  assert.equal(manifest.structure?.hasBenchmark, false);
  assert.equal(manifest.structure?.hasReferenceAccuracy, false);

  const report = validateQbankBank("tuxing-700");
  assert.equal(report.ok, true, JSON.stringify(report.issues, null, 2));
  assert.equal(report.readySets, 35);
  assert.equal(report.readyQuestions, 700);
  assert.equal(report.issues.length, 0, JSON.stringify(report.issues, null, 2));

  const sets = loadAllReadyQbankSets("tuxing-700");
  const pitfallIds: string[] = [];
  for (const s of sets) {
    assert.equal(s.benchmark, null);
    for (const m of s.materials) {
      assert.equal(m.blocks.length, 0);
      for (const q of m.questions) {
        assert.equal(q.referenceAccuracy, undefined, `${q.id} 不应编造 referenceAccuracy`);
        assert.equal(
          TUXING_QBANK_CATEGORY_SET.has(q.category),
          true,
          `${q.id} 分类 "${q.category}" 应在规范 9 大类内`,
        );
        assert.ok(q.sourceExam && q.sourceExam.length > 0, `${q.id} 应保留 sourceExam`);
        if (isQbankPitfallQuestion(q)) pitfallIds.push(q.id);
      }
    }
  }
  assert.deepEqual(
    pitfallIds.sort(),
    [...manifest.pitfallQuestionIds].sort(),
    "isPitfall 集合必须与 manifest.pitfallQuestionIds 完全一致",
  );
});

test("qbank: tuxing-700 stripSetSpoilers 严密剥离 sourceExam/isPitfall/answer/analysis", () => {
  const full = loadQbankSet("tuxing-700", 1);
  assert.ok(full);
  const pub = stripSetSpoilers(full);
  const serialized = JSON.stringify(pub);

  for (const forbidden of [
    '"answer"',
    '"sourceExam"',
    '"isPitfall"',
    '"referenceAccuracy"',
    '"questionType"',
    '"category"',
    '"analysis"',
    '"peanutNotes"',
    '"fullAnswerKey"',
    "26 广东事业",
    "24 内蒙古事业",
    "DCABACACCDCBBCBCDDBA",
    "【思路】",
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `tuxing-700 脱敏结果不应包含 ${forbidden}`,
    );
  }
});

test("qbank: validator 拦截 UNEXPECTED_ACCURACY/思路泄露/超格水印/出处前缀，且不同 stemMedia 不误报 DUPLICATE_STEM", () => {
  const tmpDir = path.join(
    "/tmp",
    `kaogong-tx700-val-${process.pid}-${Date.now()}`,
  );
  mkdirSync(path.join(tmpDir, "sets"), { recursive: true });
  mkdirSync(path.join(tmpDir, "assets"), { recursive: true });

  try {
    const b1 = Buffer.from("fake-tuxing-stem-1");
    const b2 = Buffer.from("fake-tuxing-stem-2");
    const sha1 = createHash("sha256").update(b1).digest("hex");
    const sha2 = createHash("sha256").update(b2).digest("hex");
    writeFileSync(path.join(tmpDir, "assets", `${sha1}.png`), b1);
    writeFileSync(path.join(tmpDir, "assets", `${sha2}.png`), b2);

    const makeQ = (
      no: number,
      stem: string,
      sha: string,
      extra?: Partial<QbankSetData["materials"][number]["questions"][number]>,
    ): QbankSetData["materials"][number]["questions"][number] => ({
      id: `tx700-s01-q${String(no).padStart(2, "0")}`,
      bankKey: "tuxing-700",
      setNo: 1,
      materialNo: 1,
      questionNo: no,
      globalNo: no,
      stem,
      stemMedia: { src: `assets/${sha}.png`, alt: `第 ${no} 题题干图` },
      options: (["A", "B", "C", "D"] as const).map((k) => ({ key: k, text: k })),
      sourceExam: "26 广东事业",
      answer: "A",
      isPitfall: false,
      questionType: "立体拼合",
      category: "空间类",
      tags: [],
      analysis: ["【思路】示例解析"],
      peanutNotes: [],
      materialHints: [],
      crossCheck: {
        questionPdfPage: 7,
        answerPdfPage: 269,
        stemMatches: true,
        optionsMatch: true,
        optionCount: 4,
      },
      ...extra,
    });

    const txSet: QbankSetData = {
      bankKey: "tuxing-700",
      setNo: 1,
      title: "校验测试套",
      status: "ready",
      recommendedMinutes: 15,
      benchmark: null,
      sourcePages: { questionPdf: [7, 13], answerPdf: [269, 269] },
      materials: [
        {
          id: "tx700-s01-m1",
          materialNo: 1,
          title: "校验测试套",
          questionRange: [1, 2],
          sourceExam: "",
          fullAnswerKey: "AA",
          blocks: [],
          locators: [],
          questions: [
            makeQ(1, "（26 广东事业）超格学员专用：一个足够长的非通用图推题干文本在这里", sha1, {
              referenceAccuracy: 55,
            }),
            makeQ(2, "思路：一个足够长的非通用图推题干文本在这里", sha2),
          ],
        },
      ],
    };

    const manifest: QbankManifest = {
      schemaVersion: 1,
      bankKey: "tuxing-700",
      courseKey: "qbank:tuxing-700",
      title: "校验测试",
      subtitle: "校验测试",
      subject: "tuxing",
      totalPlannedSets: 1,
      totalPlannedQuestions: 2,
      readySetCount: 1,
      readyQuestionCount: 2,
      pitfallThreshold: 60,
      structure: {
        kind: "standalone-sets",
        questionsPerSet: 2,
        hasBenchmark: false,
        hasReferenceAccuracy: false,
      },
      sets: [
        {
          setNo: 1,
          title: "校验测试套",
          status: "ready",
          questionCount: 2,
          materialCount: 1,
          recommendedMinutes: 15,
          benchmark: null,
          sourcePages: { questionPdf: [7, 13], answerPdf: [269, 269] },
          categories: ["空间类"],
          pitfallCount: 1,
        },
      ],
      categoryCounts: [{ category: "空间类", count: 2 }],
      pitfallQuestionIds: ["tx700-s01-q01"],
      updatedAt: new Date().toISOString(),
    };

    writeFileSync(path.join(tmpDir, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(path.join(tmpDir, "sets", "set-01.json"), JSON.stringify(txSet));

    const bad = validateQbankBank("tuxing-700", {
      contentDir: tmpDir,
      structure: manifest.structure,
    });
    assert.equal(bad.ok, false);
    const codes = new Set(bad.issues.map((i) => i.code));
    assert.ok(codes.has("UNEXPECTED_ACCURACY"));
    assert.ok(codes.has("PRE_SUBMIT_SPOILER"));
    assert.equal(
      bad.issues.filter((i) => i.code === "PRE_SUBMIT_SPOILER").length >= 3,
      true,
      "应同时拦截出处前缀、超格水印与思路：",
    );
    assert.equal(codes.has("DUPLICATE_STEM"), false, "不同 stemMedia 不应误报 DUPLICATE_STEM");

    // 修复后应全绿（含同文本不同 stemMedia 不误报）
    txSet.materials[0]!.questions[0] = makeQ(
      1,
      "一个足够长的非通用图推题干文本在这里用于测试去重",
      sha1,
    );
    txSet.materials[0]!.questions[1] = makeQ(
      2,
      "一个足够长的非通用图推题干文本在这里用于测试去重",
      sha2,
    );
    manifest.pitfallQuestionIds = [];
    manifest.sets[0]!.pitfallCount = 0;
    writeFileSync(path.join(tmpDir, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(path.join(tmpDir, "sets", "set-01.json"), JSON.stringify(txSet));
    const good = validateQbankBank("tuxing-700", {
      contentDir: tmpDir,
      structure: manifest.structure,
    });
    assert.equal(good.ok, true, JSON.stringify(good.issues, null, 2));
    assert.equal(good.issues.length, 0);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("qbank: validator 无 stemMedia 纯图形选项题按 options[].media.src 去重", () => {
  const tmpDir = path.join(
    "/tmp",
    `kaogong-tx700-nostem-${process.pid}-${Date.now()}`,
  );
  mkdirSync(path.join(tmpDir, "sets"), { recursive: true });
  mkdirSync(path.join(tmpDir, "assets"), { recursive: true });

  try {
    const mkAsset = (label: string) => {
      const buf = Buffer.from(label);
      const sha = createHash("sha256").update(buf).digest("hex");
      writeFileSync(path.join(tmpDir, "assets", `${sha}.png`), buf);
      return `assets/${sha}.png`;
    };
    const opts1 = [mkAsset("o1a"), mkAsset("o1b"), mkAsset("o1c"), mkAsset("o1d")];
    const opts2 = [mkAsset("o2a"), mkAsset("o2b"), mkAsset("o2c"), mkAsset("o2d")];
    const keys = ["A", "B", "C", "D"] as const;
    const sharedStem = "哪一项可以由给定纸盒的外表面展开折合而成请认真观察四个选项";

    const makeNoStemQ = (no: number, srcs: string[]): QbankSetData["materials"][number]["questions"][number] => ({
      id: `tx700-s07-q${String(no).padStart(2, "0")}`,
      bankKey: "tuxing-700",
      setNo: 7,
      materialNo: 1,
      questionNo: no,
      globalNo: no,
      stem: sharedStem,
      options: keys.map((k, idx) => ({
        key: k,
        media: { src: srcs[idx]!, alt: `选项 ${k} 图形` },
      })),
      sourceExam: "24 浙江",
      answer: "A",
      isPitfall: false,
      questionType: "六面体",
      category: "空间类",
      tags: [],
      analysis: ["【思路】示例"],
      peanutNotes: [],
      materialHints: [],
      crossCheck: {
        questionPdfPage: 50,
        answerPdfPage: 269,
        stemMatches: true,
        optionsMatch: true,
        optionCount: 4,
      },
    });

    const txSet: QbankSetData = {
      bankKey: "tuxing-700",
      setNo: 7,
      title: "无题干图去重测试",
      status: "ready",
      recommendedMinutes: 15,
      benchmark: null,
      sourcePages: { questionPdf: [50, 56], answerPdf: [269, 269] },
      materials: [
        {
          id: "tx700-s07-m1",
          materialNo: 1,
          title: "无题干图去重测试",
          questionRange: [1, 2],
          sourceExam: "",
          fullAnswerKey: "AA",
          blocks: [],
          locators: [],
          questions: [makeNoStemQ(1, opts1), makeNoStemQ(2, opts2)],
        },
      ],
    };
    const manifest: QbankManifest = {
      schemaVersion: 1,
      bankKey: "tuxing-700",
      courseKey: "qbank:tuxing-700",
      title: "校验测试",
      subtitle: "校验测试",
      subject: "tuxing",
      totalPlannedSets: 1,
      totalPlannedQuestions: 2,
      readySetCount: 1,
      readyQuestionCount: 2,
      pitfallThreshold: 60,
      structure: {
        kind: "standalone-sets",
        questionsPerSet: 2,
        hasBenchmark: false,
        hasReferenceAccuracy: false,
      },
      sets: [
        {
          setNo: 7,
          title: "无题干图去重测试",
          status: "ready",
          questionCount: 2,
          materialCount: 1,
          recommendedMinutes: 15,
          benchmark: null,
          sourcePages: { questionPdf: [50, 56], answerPdf: [269, 269] },
          categories: ["空间类"],
          pitfallCount: 0,
        },
      ],
      categoryCounts: [{ category: "空间类", count: 2 }],
      pitfallQuestionIds: [],
      updatedAt: new Date().toISOString(),
    };
    writeFileSync(path.join(tmpDir, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(path.join(tmpDir, "sets", "set-07.json"), JSON.stringify(txSet));

    const diffOk = validateQbankBank("tuxing-700", {
      contentDir: tmpDir,
      structure: manifest.structure,
    });
    assert.equal(diffOk.ok, true, JSON.stringify(diffOk.issues, null, 2));

    // options[].media.src 也相同时仍应拦截 DUPLICATE_STEM
    txSet.materials[0]!.questions[1] = makeNoStemQ(2, opts1);
    writeFileSync(path.join(tmpDir, "sets", "set-07.json"), JSON.stringify(txSet));
    const sameBad = validateQbankBank("tuxing-700", {
      contentDir: tmpDir,
      structure: manifest.structure,
    });
    assert.equal(sameBad.ok, false);
    assert.ok(sameBad.issues.some((i) => i.code === "DUPLICATE_STEM"));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("qbank: formatQbankSetDisplayTitle 去重与非重复套卷标题", () => {
  assert.equal(
    formatQbankSetDisplayTitle("挑战图形推理 700 题", "挑战图推 700 题（一）", 1),
    "挑战图形推理 700 题 · 第 01 套",
  );
  assert.equal(
    formatQbankSetDisplayTitle("挑战图形推理 700 题", "挑战图推 700 题（二）", 2),
    "挑战图形推理 700 题 · 第 02 套",
  );
  assert.equal(
    formatQbankSetDisplayTitle("挑战图形推理 700 题", "挑战图推 700 题（第 03 套）", 3),
    "挑战图形推理 700 题 · 第 03 套",
  );
  assert.equal(
    formatQbankSetDisplayTitle("资料分析 600 题", "练习题 01 套", 1),
    "资料分析 600 题 · 练习题 01 套",
  );
  assert.equal(
    formatQbankSetDisplayTitle("示例题库", "示例题库（第 05 套）", 5),
    "示例题库 · 第 05 套",
  );
});
