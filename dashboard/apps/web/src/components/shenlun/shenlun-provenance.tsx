import type {
  ShenlunBankDisplaySourceKind,
  ShenlunBankProvenance,
  ShenlunBankProvenanceFile,
} from "@kg/tutorial";
import { cn } from "@/lib/cn";

/**
 * 申论来源展示（M62.1）
 *
 * 只读展示层：数据来自 manifest.provenance；旧 manifest 没有该字段时，
 * 调用方不渲染本组件，保持原有「来源：册名 · 题号」文案。
 */

const KIND_LABEL: Record<ShenlunBankDisplaySourceKind, string> = {
  "fenbi-export": "粉笔导出",
  "fenbi-recollection": "回忆版",
  "public-analysis": "公开解析",
  "local-classification": "本地转录",
};

const KIND_HINT: Record<ShenlunBankDisplaySourceKind, string> = {
  "fenbi-export": "题干、材料与参考答案来自粉笔题库导出",
  "fenbi-recollection": "粉笔题库回忆版整理，不是官方原卷",
  "public-analysis": "网络公开解析 / 改写参考，不是粉笔官方答案",
  "local-classification": "用户本地整理的真题分类册转录",
};

export function shenlunSourceKindLabel(
  kind: ShenlunBankDisplaySourceKind,
): string {
  return KIND_LABEL[kind];
}

export function ShenlunProvenanceBadge({
  kind,
  className,
}: {
  kind: ShenlunBankDisplaySourceKind;
  className?: string;
}) {
  return (
    <span
      data-shenlun-provenance-kind={kind}
      title={KIND_HINT[kind]}
      className={cn(
        "inline-flex shrink-0 items-center rounded-[2px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs leading-4 text-muted",
        className,
      )}
    >
      {KIND_LABEL[kind]}
    </span>
  );
}

/** 卷级徽标：来源 + 答案来源不同时，额外标「答案」。 */
export function ShenlunPaperProvenanceBadges({
  sourceKind,
  answerSourceKind,
  className,
}: {
  sourceKind: ShenlunBankDisplaySourceKind | null;
  answerSourceKind: ShenlunBankDisplaySourceKind | null;
  className?: string;
}) {
  if (!sourceKind && !answerSourceKind) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {sourceKind ? <ShenlunProvenanceBadge kind={sourceKind} /> : null}
      {answerSourceKind && answerSourceKind !== sourceKind ? (
        <span className="inline-flex items-center gap-1 text-2xs text-subtle">
          答案
          <ShenlunProvenanceBadge kind={answerSourceKind} />
        </span>
      ) : null}
    </span>
  );
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "大小未知";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function fileStatusLabel(file: ShenlunBankProvenanceFile): string {
  if (file.status === "verified") return "已核对";
  if (file.status === "missing") return "缺失";
  return "未存证";
}

function ProvenanceFileRow({ file }: { file: ShenlunBankProvenanceFile }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-2xs leading-5">
      <span
        className={cn(
          "shrink-0",
          file.status === "missing" ? "text-negative" : "text-muted",
        )}
      >
        {fileStatusLabel(file)}
      </span>
      <span className="min-w-0 break-all text-muted">{file.name}</span>
      <span className="num shrink-0 text-subtle">
        {formatBytes(file.bytes)}
      </span>
      {file.sha256 ? (
        <span className="num shrink-0 text-subtle">
          sha256 {file.sha256.slice(0, 12)}…
        </span>
      ) : null}
    </li>
  );
}

/** 首页「内容口径」一句话：回忆版 / 公开解析 / 缺卷。 */
export function summarizeShenlunProvenance(
  provenance: ShenlunBankProvenance,
): string {
  const parts: string[] = [];
  const overrides = provenance.paperOverrides ?? {};
  const recollectionYears = Object.entries(overrides)
    .filter(([, override]) => override.sourceKind === "fenbi-recollection")
    .map(([paperId]) => paperId.slice(-4));
  const publicAnalysisYears = Object.entries(overrides)
    .filter(([, override]) => override.answerSourceKind === "public-analysis")
    .map(([paperId]) => paperId.slice(-4));
  if (recollectionYears.length > 0) {
    parts.push(`${recollectionYears.join("、")} 卷为粉笔回忆版`);
  }
  if (publicAnalysisYears.length > 0) {
    parts.push(`${publicAnalysisYears.join("、")} 答案为网络公开解析（非官方）`);
  }
  if (provenance.missingYears.length > 0) {
    parts.push(`${provenance.missingYears.join("、")} 卷缺卷，不补造`);
  }
  if (parts.length === 0) {
    parts.push(`${shenlunSourceKindLabel(provenance.sourceKind)}来源，仅个人本地学习`);
  }
  return parts.join("；");
}

/** 省级来源面板：版权、说明、缺卷、文件存证状态。 */
export function ShenlunProvenancePanel({
  provenance,
  compact = false,
  defaultOpen = false,
  className,
}: {
  provenance: ShenlunBankProvenance | null | undefined;
  compact?: boolean;
  defaultOpen?: boolean;
  className?: string;
}) {
  if (!provenance) return null;
  return (
    <details
      data-shenlun-provenance-panel
      open={defaultOpen}
      className={cn(
        "rounded-card border border-line bg-surface",
        compact ? "px-3 py-2" : "p-4",
        className,
      )}
    >
      <summary className="flex cursor-pointer select-none flex-wrap items-center gap-2 text-xs text-muted hover:text-ink">
        <span className="font-medium text-ink">内容来源</span>
        <ShenlunProvenanceBadge kind={provenance.sourceKind} />
        <span className="min-w-0 truncate">{provenance.displayName}</span>
      </summary>
      <div className="mt-3 space-y-2">
        <p className="text-xs leading-5 text-muted">{provenance.rightsNote}</p>
        {provenance.notes ? (
          <p className="text-2xs leading-5 text-subtle">{provenance.notes}</p>
        ) : null}
        {provenance.missingYears.length > 0 ? (
          <p className="text-2xs leading-5 text-subtle">
            缺卷：{provenance.missingYears.join("、")}（不补造）
          </p>
        ) : null}
        {provenance.files.length > 0 ? (
          <ul className="space-y-1 border-t border-line pt-2">
            {provenance.files.map((file) => (
              <ProvenanceFileRow key={file.name} file={file} />
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}

/**
 * 单题来源行：把内部册名换成可读出处。
 * 例：2025 年江苏省考申论 A 卷 · 第一题（粉笔回忆版整理，非官方原卷）
 */
export function formatShenlunPaperSourceLine(input: {
  year: number;
  provinceLabel: string;
  paperTitle?: string | null;
  sourceQuestionLabel?: string | null;
  volume?: string | null;
  sourceKind?: ShenlunBankDisplaySourceKind | null;
}): string {
  const paper =
    input.paperTitle?.trim() || `${input.year} 年${input.provinceLabel}`;
  const head = input.sourceQuestionLabel
    ? `${paper} · ${input.sourceQuestionLabel}`
    : paper;
  switch (input.sourceKind) {
    case "fenbi-recollection":
      return `${head}（粉笔回忆版整理，非官方原卷）`;
    case "public-analysis":
      return `${head}（参考答案：网络公开解析，非官方）`;
    case "fenbi-export":
      return `${head}（粉笔题库导出）`;
    case "local-classification":
      return input.volume
        ? `${head}（转录自本地分类册《${input.volume}》）`
        : `${head}（本地分类册转录）`;
    default:
      return input.volume ? `${head}（来源册《${input.volume}》）` : head;
  }
}
