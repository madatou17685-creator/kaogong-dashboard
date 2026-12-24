import assert from "node:assert/strict";
import test from "node:test";
import {
  YANYU_EXTRA_QUESTION_SPECS,
  YANYU_MIND_MAPS,
  YANYU_STEP_DRILLS,
  YANYU_VISUAL_LABS,
  deriveYanyuHintTerms,
  extractYanyuExamYear,
  resolveYanyuRecognitionCategoryKey,
} from "./index.ts";
import { YANYU_KEYPOINTS } from "../yanyu-keypoints.ts";

const VALID_YY_CATS = new Set([
  "yy-center",
  "yy-policy",
  "yy-turn-cause",
  "yy-detail",
  "yy-sentence-fill",
  "yy-order",
  "yy-cloze-base",
  "yy-cloze-parallel",
  "yy-cloze-multi",
  "yy-trap",
]);

test("yanyu 29/29 课节全部配齐 mind-map、step-drill 与考点映射", () => {
  const lessonIds = Object.keys(YANYU_KEYPOINTS);
  assert.equal(lessonIds.length, 29);

  for (const id of lessonIds) {
    assert.ok(YANYU_MIND_MAPS[id], `缺少 mind-map: ${id}`);
    assert.ok(YANYU_STEP_DRILLS[id], `缺少 step-drill: ${id}`);
    const drill = YANYU_STEP_DRILLS[id];
    assert.equal(drill.drillKind, "step-drill");
    assert.equal(drill.payload.type, "step-drill");
    assert.equal(drill.payload.preserveInTeach, true);
    assert.ok(drill.payload.steps.length >= 2);
    for (const s of drill.payload.steps) {
      assert.ok(
        s.options.some((o) => o.key === s.answer),
        `${id}#${s.id} answer 不在 options 内`,
      );
    }
    const cat = resolveYanyuRecognitionCategoryKey(id);
    assert.ok(VALID_YY_CATS.has(cat), `无效秒判分类: ${id} -> ${cat}`);
  }

  assert.equal(Object.keys(YANYU_VISUAL_LABS).length, 2);

  // 全部 29 张脑图必须包含 compactHidden 节点，确保「精简版/完整版」切换有效
  for (const id of lessonIds) {
    const mm = YANYU_MIND_MAPS[id]!;
    assert.equal(mm.diagramKind, "mind-map");
    const hasCompactHidden = (
      nodes: typeof mm.branches | undefined,
    ): boolean =>
      Array.isArray(nodes) &&
      nodes.some(
        (n) =>
          Boolean(n.compactHidden) ||
          (Array.isArray(n.children) && hasCompactHidden(n.children)),
      );
    assert.ok(
      hasCompactHidden(mm.branches),
      `脑图缺少 compactHidden 节点（精简版切换将失效）: ${id}`,
    );
  }
});

test("yanyu 新增教研微测题诚实标注且 hintTerms 为题干精确子串，答案均衡且填空位完整", () => {
  const ids = new Set<string>();
  const answerCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
  assert.ok(YANYU_EXTRA_QUESTION_SPECS.length >= 70);

  for (const q of YANYU_EXTRA_QUESTION_SPECS) {
    assert.ok(!ids.has(q.id), `重复题号: ${q.id}`);
    ids.add(q.id);
    assert.ok(VALID_YY_CATS.has(q.recognitionCategoryKey), `无效分类: ${q.id}`);
    assert.equal(q.options.length, 4);
    assert.ok(q.options.some((o) => o.key === q.answer));
    answerCounts[q.answer] = (answerCounts[q.answer] ?? 0) + 1;
    for (const o of q.options) {
      assert.ok(o.note.trim().length > 0, `缺少选项解析: ${q.id}.${o.key}`);
    }
    assert.ok(q.hintTerms.length >= 2, `hintTerms 过少: ${q.id}`);
    for (const term of q.hintTerms) {
      assert.ok(
        q.stem.includes(term),
        `${q.id}: hintTerm「${term}」不是题干子串`,
      );
    }
    if (/填入画横线|横线处/u.test(q.stem)) {
      const blanks = q.stem.match(/_{2,}/gu) ?? [];
      const opt0 = q.options[0]!.text.trim();
      const parts = opt0.split(/\s+/u).filter(Boolean).length;
      const expected = opt0.length > 8 && parts === 1 ? 1 : parts;
      assert.equal(
        blanks.length,
        expected,
        `${q.id}: 横线数 ${blanks.length} 与选项词段数 ${expected} 不一致`,
      );
    }
  }

  for (const key of ["A", "B", "C", "D"] as const) {
    const ratio = (answerCounts[key] ?? 0) / YANYU_EXTRA_QUESTION_SPECS.length;
    assert.ok(
      ratio >= 0.15 && ratio <= 0.35,
      `教研微测答案分布失衡: ${JSON.stringify(answerCounts)}`,
    );
  }
});

test("extractYanyuExamYear 准确提取 4 位与 2 位真实年份且不伪造", () => {
  assert.equal(extractYanyuExamYear("例 1（2026 四川）· 原稿 p.1"), 2026);
  assert.equal(extractYanyuExamYear("例 2（26 国考行政执法回忆）· 原稿 p.8"), 2026);
  assert.equal(extractYanyuExamYear("例 8（2025 陕西）· 原稿 p.37"), 2025);
  assert.equal(extractYanyuExamYear("排序入门练习（笔记7 p41）· 原稿 p.41"), undefined);
});

test("deriveYanyuHintTerms 提取真实存在的话语信号词", () => {
  const h = deriveYanyuHintTerms(
    "近年来智慧农业发展迅速，但中小农户运维短板突出，因此必须补齐公共服务体系。",
  );
  assert.ok(h?.stem && h.stem.length >= 2);
  for (const t of h.stem) {
    assert.ok(
      "近年来智慧农业发展迅速，但中小农户运维短板突出，因此必须补齐公共服务体系。".includes(t),
    );
  }
});
