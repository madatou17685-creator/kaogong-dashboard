import type { SmallPointClue } from "@/lib/shenlun-small-checks";

export const POINT_STATUSES: ReadonlyArray<{
  value: "covered" | "partial" | "missed";
  label: string;
  activeClass: string;
}> = [
  {
    value: "covered",
    label: "已覆盖",
    activeClass: "border-positive/50 bg-positive/15 text-positive",
  },
  {
    value: "partial",
    label: "部分",
    activeClass: "border-warning/50 bg-warning/15 text-warning",
  },
  {
    value: "missed",
    label: "遗漏",
    activeClass: "border-negative/50 bg-negative/15 text-negative",
  },
];

export const ESSAY_STATUSES: ReadonlyArray<{
  value: "strong" | "adequate" | "needs-work";
  label: string;
  activeClass: string;
}> = [
  {
    value: "strong",
    label: "表现较好",
    activeClass: "border-positive/50 bg-positive/15 text-positive",
  },
  {
    value: "adequate",
    label: "基本达成",
    activeClass: "border-accent/50 bg-accent/15 text-accent",
  },
  {
    value: "needs-work",
    label: "待改进",
    activeClass: "border-negative/50 bg-negative/15 text-negative",
  },
];

export const CLUE_BADGE: Record<
  Exclude<SmallPointClue, "unknown">,
  { label: string; cls: string }
> = {
  "likely-covered": {
    label: "线索：疑似写到",
    cls: "border-positive/35 bg-positive/10 text-positive",
  },
  "likely-partial": {
    label: "线索：部分沾边",
    cls: "border-warning/35 bg-warning/10 text-warning",
  },
  "likely-missed": {
    label: "线索：可能遗漏",
    cls: "border-negative/35 bg-negative/10 text-negative",
  },
};

export interface ShenlunReferenceMetaLike {
  referenceId?: string;
  organization: string;
  sourceKind?: string;
  independence?: string;
  referenceGroup?: string | null;
}

/**
 * 判断参考稿是否属于「本地方法示范稿」（广东 6 卷与江苏 2026 回忆卷上的方法重构版）。
 * 本地示范稿供结构与 25 格压字对照，不计入机构/外部多源共识计数。
 */
export function isLocalRewriteReference(
  ref: ShenlunReferenceMetaLike,
  paperId?: string,
): boolean {
  if (ref.referenceGroup === "public-analysis") return false;
  if (ref.referenceGroup === "local-compact-demo") return true;
  if (/本地整理|本地示范|袁东体系范文|控格示范/u.test(ref.organization)) {
    return true;
  }
  if (
    ref.sourceKind === "teacher" &&
    (paperId?.startsWith("guangdong-") || paperId === "jiangsu-a-2026")
  ) {
    return true;
  }
  return false;
}

export function resolveBaseRefLabel(
  ref: string | ShenlunReferenceMetaLike,
  index: number,
  paperId?: string,
): string {
  const meta: ShenlunReferenceMetaLike =
    typeof ref === "string" ? { organization: ref } : ref;
  const org = meta.organization;
  if (meta.referenceGroup === "local-compact-demo" || /控格示范/u.test(org)) {
    return "考场控格示范";
  }
  const isLocal = isLocalRewriteReference(meta, paperId);

  if (isLocal) {
    if (/小马哥/u.test(org)) return "小马哥示范(本地)";
    if (/白鹭/u.test(org)) return "白鹭示范(本地)";
    if (/袁东/u.test(org)) return "袁东示范(本地)";
    return org ? `${org}(本地)` : `本地示范 ${index + 1}`;
  }
  if (meta.referenceGroup === "public-analysis" || /网络公开解析/u.test(org)) {
    return "公开解析(回忆)";
  }
  if (/小马哥/u.test(org)) return "小马哥版";
  if (/白鹭/u.test(org)) return "白鹭版";
  if (/袁东/u.test(org)) return "袁东范文";
  if (/粉笔/u.test(org)) return "粉笔参考";
  return org || `参考 ${index + 1}`;
}

export function buildReferenceTabLabels(
  refs: ReadonlyArray<ShenlunReferenceMetaLike>,
  paperId?: string,
): string[] {
  const baseLabels = refs.map((r, idx) =>
    resolveBaseRefLabel(r, idx, paperId),
  );
  const totals = new Map<string, number>();
  for (const label of baseLabels) {
    totals.set(label, (totals.get(label) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return baseLabels.map((label) => {
    const count = totals.get(label) ?? 0;
    if (count <= 1) return label;
    const seq = (seen.get(label) ?? 0) + 1;
    seen.set(label, seq);
    return `${label} ${seq}`;
  });
}

export interface HonestPointConsensus {
  independentSupportCount: number;
  independentTotalCount: number;
  localDemoSupportCount: number;
  isMultiSource: boolean;
  badgeLabel: string;
  compactLabel: string;
  badgeTitle: string;
}

/**
 * 诚实计算要点共识：只统计外部/原卷参考版本，严格剔除本地方法示范稿，避免 1 份原卷 + 2 份本地示范伪造成「共识 3/3」。
 */
export function computeHonestPointConsensus(
  pointReferenceIds: readonly string[],
  allReferences: ReadonlyArray<ShenlunReferenceMetaLike & { referenceId: string }>,
  paperId?: string,
): HonestPointConsensus {
  const refById = new Map(allReferences.map((r) => [r.referenceId, r]));
  let independentTotalCount = 0;
  for (const r of allReferences) {
    if (!isLocalRewriteReference(r, paperId)) {
      independentTotalCount += 1;
    }
  }

  let independentSupportCount = 0;
  let localDemoSupportCount = 0;
  const seen = new Set<string>();
  for (const rid of pointReferenceIds) {
    if (seen.has(rid)) continue;
    seen.add(rid);
    const ref = refById.get(rid);
    if (!ref) {
      independentSupportCount += 1;
      continue;
    }
    if (isLocalRewriteReference(ref, paperId)) {
      localDemoSupportCount += 1;
    } else {
      independentSupportCount += 1;
    }
  }

  const denom = Math.max(independentTotalCount, independentSupportCount, 1);
  const isMultiSource = independentSupportCount >= 2;

  if (isMultiSource) {
    return {
      independentSupportCount,
      independentTotalCount: denom,
      localDemoSupportCount,
      isMultiSource: true,
      badgeLabel: `多源共识 ${independentSupportCount}/${denom}`,
      compactLabel: `共识 ${independentSupportCount}/${denom}`,
      badgeTitle:
        localDemoSupportCount > 0
          ? `有 ${independentSupportCount}/${denom} 份原卷/外部参考支持该要点（另附 ${localDemoSupportCount} 份本地方法示范稿，不计入共识）`
          : `有 ${independentSupportCount}/${denom} 份参考版本支持该要点，属高共识核心点`,
    };
  }

  if (localDemoSupportCount > 0) {
    return {
      independentSupportCount,
      independentTotalCount: denom,
      localDemoSupportCount,
      isMultiSource: false,
      badgeLabel: "单源参考 + 本地示范",
      compactLabel: "单源+示范",
      badgeTitle: `仅源自 ${independentSupportCount}/${denom} 份外部参考（另附 ${localDemoSupportCount} 份本地方法示范稿，已从多源共识剔除），同义表述即可算中`,
    };
  }

  return {
    independentSupportCount,
    independentTotalCount: denom,
    localDemoSupportCount: 0,
    isMultiSource: false,
    badgeLabel: "单源参考",
    compactLabel: "单源参考",
    badgeTitle: `仅源自 ${independentSupportCount}/${denom} 份参考版本，属单源参考要点，同义表述即可算中`,
  };
}
