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

export function resolveBaseRefLabel(org: string, index: number): string {
  if (/小马哥/u.test(org)) return "小马哥版";
  if (/白鹭/u.test(org)) return "白鹭版";
  if (/袁东/u.test(org)) return "袁东范文";
  if (/粉笔/u.test(org)) return "粉笔参考";
  return org || `参考 ${index + 1}`;
}

export function buildReferenceTabLabels(
  refs: ReadonlyArray<{ organization: string }>,
): string[] {
  const baseLabels = refs.map((r, idx) =>
    resolveBaseRefLabel(r.organization, idx),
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
