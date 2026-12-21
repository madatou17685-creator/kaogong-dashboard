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

  // Hard: 正向候选句与干扰项在同段发生完全重复或包含碰撞
  const positives = model.candidates.filter((candidate) => candidate.pointId !== null);
  const trapCandidates = model.candidates.filter((candidate) => candidate.trap !== null);
  for (const pos of positives) {
    for (const trap of trapCandidates) {
      if (
        pos.paragraphId === trap.paragraphId &&
        (pos.quote === trap.quote ||
          pos.quote.includes(trap.quote) ||
          trap.quote.includes(pos.quote))
      ) {
        pushIssue(
          issues,
          "hard",
          "CANDIDATE_POSITIVE_TRAP_COLLISION",
          `同段正向候选 ${pos.candidateId} 与干扰项 ${trap.candidateId} 文本重叠：「${pos.quote}」vs「${trap.quote}」。`,
        );
      }
    }
  }

  // Hard: 同一段同一原句被重复归入两个不同采分点
  for (let i = 0; i < positives.length; i += 1) {
    for (let j = i + 1; j < positives.length; j += 1) {
      const a = positives[i]!;
      const b = positives[j]!;
      if (
        a.pointId !== b.pointId &&
        a.paragraphId === b.paragraphId &&
        a.quote === b.quote
      ) {
        pushIssue(
          issues,
          "hard",
          "CANDIDATE_CROSS_POINT_DUPLICATE",
          `正向候选 ${a.candidateId}(${a.pointId}) 与 ${b.candidateId}(${b.pointId}) 引用了完全相同的原句：「${a.quote}」。`,
        );
      }
    }
  }

  // Soft: shapes[].wordCount 与对应参考答案实际去空白字数不一致
  for (const shape of model.shapes) {
    const matchedRef =
      shape.version === "xiaoma"
        ? references.find((ref) => ref.organization.includes("小马哥"))
        : shape.version === "bailu"
          ? references.find((ref) => ref.organization.includes("白鹭"))
          : shape.version === "single" && references.length === 1
            ? references[0]
            : undefined;
    if (matchedRef) {
      const actualWords = matchedRef.answerText.replace(/\s+/gu, "").length;
      if (shape.wordCount !== actualWords) {
        pushIssue(
          issues,
          "soft",
          "SHAPE_WORDCOUNT_DRIFT",
          `shape「${shape.version}」标注字数 ${shape.wordCount} 与参考答案实测去空白字数 ${actualWords} 不一致。`,
        );
      }
    }
  }

  // Soft: bucket.labelSource === "material" 但标签词不在本题材料原文中
  const materialCorpus = question.materials
    .flatMap((mat) => mat.paragraphs.map((pg) => pg.text))
    .join("\n");
  for (const bucket of model.buckets) {
    if (bucket.labelSource === "material") {
      const stripped = bucket.label.replace(/[：:、，。！？「」『』“”（）()\s·—-]/gu, "");
      if (
        stripped.length > 0 &&
        !materialCorpus.includes(bucket.label) &&
        !materialCorpus.includes(stripped)
      ) {
        pushIssue(
          issues,
          "soft",
          "BUCKET_LABEL_NOT_MATERIAL",
          `分类桶 ${bucket.bucketId}「${bucket.label}」标为 material，但未在给定材料原文中出现。`,
        );
      }
    }
  }

  // Soft: checks.summarySentence === "forbidden" 但采分点或分类桶里存在总括项
  if (model.checks.summarySentence === "forbidden") {
    const hasSummaryPoint = points.some((pt) => /^总括|^总起|^综述/u.test(pt.label));
    const hasSummaryBucket = model.buckets.some(
      (b) => /summary/i.test(b.bucketId) || /^总括|^总起|^综述/u.test(b.label),
    );
    if (hasSummaryPoint || hasSummaryBucket) {
      pushIssue(
        issues,
        "soft",
        "SUMMARY_FORBIDDEN_VS_BUCKET",
        "checks.summarySentence 标为 forbidden，但评分点/分类桶包含总括项，存在口径冲突。",
      );
    }
  }

  // Soft: 单要素「做法/举措」归纳概括题的正向候选不得混入纯成效（effect）或背景（background）干扰
  if (model.questionType === "归纳概括") {
    const obj = model.audit.expected.object;
    const asksOnlyMeasures =
      /(?:做法|举措|措施|经验)/u.test(obj) &&
      !/(?:成效|效果|作用|意义|影响|变化|成绩|原因|问题|难点|优势|特点)/u.test(obj);
    if (asksOnlyMeasures) {
      for (const pos of positives) {
        if (pos.role === "effect" || pos.role === "background") {
          pushIssue(
            issues,
            "soft",
            "CANDIDATE_ELEMENT_POLLUTION",
            `单要素做法题正向候选 ${pos.candidateId}（${pos.pointId}）标为 ${pos.role}：「${pos.quote}」，易与审题规则矛盾。`,
          );
        }
      }
    }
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
