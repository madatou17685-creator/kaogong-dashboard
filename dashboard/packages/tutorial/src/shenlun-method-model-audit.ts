/**
 * 申论小题方法模型 · 覆盖审计（M65，纯函数）
 *
 * 只读模型与题库，不写盘、不判分：
 *  - hard：某点没有正向候选 / 没有锚点 / 桶数不是 1；
 *  - soft：某点候选少于 2、没有干扰项、没有 commonTraps、没有迁移题、
 *          shapes 仍有“待补”、某份参考答案没有锚点。
 */

import type { ShenlunMethodModel } from "./shenlun-method-model.ts";
import type { ShenlunBankQuestion } from "./shenlun-bank.ts";

export type ShenlunMethodAuditSeverity = "hard" | "soft";

export interface ShenlunMethodAuditIssue {
  severity: ShenlunMethodAuditSeverity;
  code: string;
  message: string;
}

export interface ShenlunMethodPointCoverage {
  pointId: string;
  label: string;
  /** 公文格式点没有材料候选，靠成句阶段写出来 */
  formatPoint: boolean;
  positiveCandidates: number;
  buckets: number;
  totalAnchors: number;
  anchorsByReference: Record<string, number>;
}

export interface ShenlunMethodReferenceCoverage {
  referenceId: string;
  label: string;
  anchors: number;
}

export interface ShenlunMethodModelAudit {
  questionKey: string;
  questionType: string;
  points: number;
  candidates: number;
  traps: number;
  anchors: number;
  references: number;
  pointCoverage: ShenlunMethodPointCoverage[];
  referenceCoverage: ShenlunMethodReferenceCoverage[];
  issues: ShenlunMethodAuditIssue[];
  hardIssueCount: number;
  softIssueCount: number;
}

function pushIssue(
  issues: ShenlunMethodAuditIssue[],
  severity: ShenlunMethodAuditSeverity,
  code: string,
  message: string,
): void {
  issues.push({ severity, code, message });
}

function isPlaceholder(value: string): boolean {
  return /待补|TODO|待人工/u.test(value);
}

export function auditShenlunMethodModel(
  model: ShenlunMethodModel,
  question: ShenlunBankQuestion,
): ShenlunMethodModelAudit {
  const points = question.question.rubric.points;
  const references = question.question.references;
  const issues: ShenlunMethodAuditIssue[] = [];

  const pointCoverage: ShenlunMethodPointCoverage[] = points.map((point) => {
    const formatPoint =
      point.label.startsWith("格式") || point.materialEvidence.length === 0;
    const positiveCandidates = model.candidates.filter(
      (candidate) => candidate.pointId === point.pointId,
    ).length;
    const buckets = model.buckets.filter(
      (bucket) => bucket.pointId === point.pointId,
    ).length;
    const anchorsByReference: Record<string, number> = {};
    let totalAnchors = 0;
    for (const reference of references) {
      const count = model.referenceAnchors.filter(
        (anchor) =>
          anchor.pointId === point.pointId &&
          anchor.referenceId === reference.referenceId,
      ).length;
      anchorsByReference[reference.referenceId] = count;
      totalAnchors += count;
    }

    if (positiveCandidates === 0 && !formatPoint) {
      pushIssue(
        issues,
        "hard",
        "POINT_NO_CANDIDATE",
        `采分点 ${point.pointId}「${point.label}」没有正向候选句。`,
      );
    }
    if (totalAnchors === 0) {
      pushIssue(
        issues,
        "hard",
        "POINT_NO_ANCHOR",
        `采分点 ${point.pointId}「${point.label}」没有任何参考答案锚点。`,
      );
    }
    if (buckets !== 1) {
      pushIssue(
        issues,
        "hard",
        "POINT_BUCKET_COUNT",
        `采分点 ${point.pointId} 对应 ${buckets} 个桶；应为 1 个。`,
      );
    }
    if (!formatPoint && positiveCandidates > 0 && positiveCandidates < 2) {
      pushIssue(
        issues,
        "soft",
        "POINT_FEW_CANDIDATES",
        `采分点 ${point.pointId} 只有 ${positiveCandidates} 条正向候选，找点区分度偏低。`,
      );
    }

    return {
      pointId: point.pointId,
      label: point.label,
      formatPoint,
      positiveCandidates,
      buckets,
      totalAnchors,
      anchorsByReference,
    };
  });

  const referenceCoverage: ShenlunMethodReferenceCoverage[] = references.map(
    (reference) => {
      const anchors = model.referenceAnchors.filter(
        (anchor) => anchor.referenceId === reference.referenceId,
      ).length;
      if (anchors === 0) {
        pushIssue(
          issues,
          "soft",
          "REFERENCE_NO_ANCHOR",
          `参考答案 ${reference.referenceId}「${reference.organization}」没有任何锚点；复盘列可能显示「未单列参考句」。`,
        );
      }
      return {
        referenceId: reference.referenceId,
        label: reference.organization,
        anchors,
      };
    },
  );

  const traps = model.candidates.filter(
    (candidate) => candidate.trap !== null,
  ).length;
  if (traps === 0) {
    pushIssue(
      issues,
      "soft",
      "NO_TRAP",
      "模型没有干扰项；找点阶段缺少“正确排除”的训练。",
    );
  }
  if (model.commonTraps.length === 0) {
    pushIssue(issues, "soft", "NO_COMMON_TRAPS", "模型没有 commonTraps。");
  }
  if (model.nextQuestions.length === 0) {
    pushIssue(
      issues,
      "soft",
      "NO_NEXT_QUESTIONS",
      "模型没有同类迁移题 nextQuestions。",
    );
  }
  if (
    model.shapes.some(
      (shape) =>
        isPlaceholder(shape.sentencePattern) ||
        isPlaceholder(shape.risk) ||
        isPlaceholder(shape.bestFor),
    )
  ) {
    pushIssue(
      issues,
      "soft",
      "SHAPE_PLACEHOLDER",
      "shapes 仍有“待补”内容，需要人工改写句式/风险/适用场景。",
    );
  }

  return {
    questionKey: model.questionKey,
    questionType: model.questionType,
    points: points.length,
    candidates: model.candidates.length,
    traps,
    anchors: model.referenceAnchors.length,
    references: references.length,
    pointCoverage,
    referenceCoverage,
    issues,
    hardIssueCount: issues.filter((issue) => issue.severity === "hard").length,
    softIssueCount: issues.filter((issue) => issue.severity === "soft").length,
  };
}
