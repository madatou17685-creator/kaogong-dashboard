import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createDefaultProfile, layoutBlock } from "./shenlun-layout/index.ts";

const QUESTIONS_DIR = path.resolve(
  import.meta.dirname,
  "shenlun-bank/source/questions",
);

const CLICHE_PATTERN =
  /答好[^，。！？\n]{0,12}答卷|以[^，。！？\n]{1,10}为笔|绘就[^，。！？\n]{0,10}画卷|谱写[^，。！？\n]{0,10}新篇|擦亮[^，。！？\n]{0,10}底色/u;

const GRID_PROFILE = createDefaultProfile();

function computePhysicalCells(answerText: string): number {
  const layout = layoutBlock(
    {
      blockId: "hygiene-check",
      blockTitle: "核查",
      text: answerText,
      capacity: 2400,
    },
    GRID_PROFILE,
  );
  return layout.physicalCellCount;
}

function resolveEffectiveGridCap(
  wordLimit: { min: number | null; max: number | null; label: string } | null,
  isEssay: boolean,
): number | null {
  if (!wordLimit) return isEssay ? 1150 : null;
  const label = wordLimit.label ?? "";
  if (wordLimit.max !== null && wordLimit.max > 0) {
    if (/(?:左右|约)/u.test(label)) {
      return isEssay
        ? Math.round(wordLimit.max * 1.05)
        : Math.round(wordLimit.max * 1.1);
    }
    return wordLimit.max;
  }
  const approx = /(?:约\s*(\d+)\s*字|(\d+)\s*字左右)/u.exec(label);
  if (approx) {
    const target = Number(approx[1] ?? approx[2]);
    return Math.round(target * (isEssay ? 1.15 : 1.1));
  }
  const range = /(\d+)\s*[—\-～~至]\s*(\d+)\s*字/u.exec(label);
  if (range) {
    return Math.max(Number(range[1]), Number(range[2]));
  }
  const maxOnly = /(?:不超过\s*(\d+)\s*字|(\d+)\s*字以内)/u.exec(label);
  if (maxOnly) {
    return Number(maxOnly[1] ?? maxOnly[2]);
  }
  return isEssay ? 1150 : null;
}

describe("shenlun bank local teacher demo & recollection hygiene", () => {
  it("keeps all Guangdong & jiangsu-a-2026 local teacher demonstrations within 25-grid physical limits and free of clichés", () => {
    const files = fs
      .readdirSync(QUESTIONS_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort();

    let checkedCount = 0;
    const violations: string[] = [];

    for (const file of files) {
      const q = JSON.parse(
        fs.readFileSync(path.join(QUESTIONS_DIR, file), "utf8"),
      ) as {
        paperId: string;
        question: {
          questionId: string;
          questionType: string;
          wordLimit: { min: number | null; max: number | null; label: string } | null;
          rubric: { reviewMode: string };
          references: Array<{
            referenceId: string;
            organization: string;
            sourceKind: string;
            referenceGroup: string | null;
            answerText: string;
          }>;
        };
      };

      const isTargetPaper =
        q.paperId.startsWith("guangdong-") || q.paperId === "jiangsu-a-2026";
      if (!isTargetPaper) continue;

      const isEssay =
        q.question.rubric.reviewMode === "essay" ||
        q.question.questionType === "综合写作";
      const cap = resolveEffectiveGridCap(q.question.wordLimit, isEssay);

      for (const ref of q.question.references) {
        if (ref.sourceKind !== "teacher") continue;
        if (ref.referenceGroup === "public-analysis") continue;
        checkedCount += 1;

        const cells = computePhysicalCells(ref.answerText);
        if (cap !== null && cells > cap) {
          violations.push(
            `${q.paperId}/${q.question.questionId} [${ref.referenceId} ${ref.organization}]: ${cells} 格 > 上限 ${cap} 格`,
          );
        }
        const clicheMatch = CLICHE_PATTERN.exec(ref.answerText);
        if (clicheMatch) {
          violations.push(
            `${q.paperId}/${q.question.questionId} [${ref.referenceId} ${ref.organization}]: 命中套壳词「${clicheMatch[0]}」`,
          );
        }
      }
    }

    assert.ok(
      checkedCount >= 30,
      `Expected >= 30 local teacher demonstrations, checked ${checkedCount}`,
    );
    assert.deepEqual(violations, []);
  });

  it("keeps jiangsu-a-2026/q1 single-paragraph and free of fabricated 全心+服务品牌", () => {
    const filePath = path.join(QUESTIONS_DIR, "jiangsu-a-2026-q1.json");
    const q = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      question: {
        references: Array<{ referenceId: string; answerText: string }>;
      };
    };
    for (const ref of q.question.references) {
      assert.equal(
        /全心\s*\+\s*服务品牌/u.test(ref.answerText),
        false,
        `${ref.referenceId} should not contain hallucinated 全心+服务品牌`,
      );
      const nonEmptyLines = ref.answerText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      assert.equal(
        nonEmptyLines.length,
        1,
        `${ref.referenceId} must obey 一段话 requirement (got ${nonEmptyLines.length} paragraphs)`,
      );
    }
  });
});
