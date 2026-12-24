"use client";

import { useState } from "react";
import type { RawMindMapBlock, RawMindMapNode } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { clampMaxWidth } from "@/lib/media";
import { cn } from "@/lib/cn";

/**
 * 上岸啦脑图块（M65）
 *
 * root → branches → children 的树形摘要；compact 模式隐藏 `compactHidden` 节点。
 * 纯展示，无交互依赖；390px 下分支纵向堆叠。
 */

const TONE_BORDER: Record<string, string> = {
  blue: "border-l-accent",
  cyan: "border-l-accent",
  teal: "border-l-accent",
  purple: "border-l-accent",
  indigo: "border-l-accent",
  fuchsia: "border-l-accent",
  slate: "border-l-line-strong",
  orange: "border-l-warning",
  amber: "border-l-warning",
  green: "border-l-positive",
  lime: "border-l-positive",
  rose: "border-l-negative",
  red: "border-l-negative",
};

const TONE_BADGE: Record<string, string> = {
  blue: "border-accent/30 bg-accent/10 text-accent",
  cyan: "border-accent/30 bg-accent/10 text-accent",
  teal: "border-accent/30 bg-accent/10 text-accent",
  purple: "border-accent/30 bg-accent/10 text-accent",
  indigo: "border-accent/30 bg-accent/10 text-accent",
  fuchsia: "border-accent/30 bg-accent/10 text-accent",
  slate: "border-line bg-surface-2 text-muted",
  orange: "border-warning/30 bg-warning/10 text-warning",
  amber: "border-warning/30 bg-warning/10 text-warning",
  green: "border-positive/30 bg-positive/10 text-positive",
  lime: "border-positive/30 bg-positive/10 text-positive",
  rose: "border-negative/30 bg-negative/10 text-negative",
  red: "border-negative/30 bg-negative/10 text-negative",
};

function toneBorder(tone?: string): string {
  return (tone && TONE_BORDER[tone]) || "border-l-accent";
}

function toneBadge(tone?: string): string {
  return (tone && TONE_BADGE[tone]) || "border-line bg-surface-2 text-muted";
}

function Node({
  node,
  compact,
  depth,
}: {
  node: RawMindMapNode;
  compact: boolean;
  depth: number;
}) {
  if (compact && node.compactHidden) return null;

  return (
    <div
      className={cn(
        "rounded-control border border-line bg-surface-2/60 p-2.5",
        depth > 0 && "ml-2 border-l-2",
        depth > 0 && toneBorder(node.tone),
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-sm font-medium leading-5 text-ink">{node.title}</p>
        {node.badge ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-[4px] border px-1 py-px text-2xs font-medium leading-4",
              toneBadge(node.tone),
            )}
          >
            {node.badge}
          </span>
        ) : null}
      </div>
      {node.subtitle && node.subtitle.length > 0 ? (
        <RichParagraph
          tokens={node.subtitle}
          className="mt-1 text-xs leading-5 text-muted"
        />
      ) : null}
      {node.children && node.children.length > 0 ? (
        <div className="mt-2 space-y-2">
          {node.children.map((child, index) => (
            <Node
              key={child.id ?? `${node.id ?? "node"}-${index}`}
              node={child}
              compact={compact}
              depth={depth + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function hasCompactHiddenNode(nodes: readonly RawMindMapNode[]): boolean {
  for (const node of nodes) {
    if (node.compactHidden) return true;
    if (node.children && hasCompactHiddenNode(node.children)) return true;
  }
  return false;
}

export function MindMapBlock({ block }: { block: RawMindMapBlock }) {
  const hasToggle = Boolean(block.modeToggle) && hasCompactHiddenNode(block.branches);
  const [compact, setCompact] = useState(
    hasToggle && block.modeToggle?.defaultMode !== "full",
  );

  return (
    <section
      aria-label={block.title ?? `${block.rootTitle}脑图`}
      className="space-y-3"
    >
      {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}

      <div
        className="riso-sheet p-4"
        style={{ maxWidth: clampMaxWidth(block.maxWidth) }}
      >
        <div
          className={cn(
            "rounded-control border border-line-sheet bg-surface-2 px-3 py-2.5",
          )}
        >
          <p className="text-base font-semibold leading-6 text-ink">
            {block.rootTitle}
          </p>
          {block.rootSubtitle && block.rootSubtitle.length > 0 ? (
            <RichParagraph
              tokens={block.rootSubtitle}
              className="mt-1 text-xs leading-5 text-muted"
            />
          ) : null}
        </div>

        {hasToggle ? (
          <div
            role="group"
            aria-label="脑图显示模式"
            className="mt-3 flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                ["compact", block.modeToggle?.compactLabel ?? "精简版"],
                ["full", block.modeToggle?.fullLabel ?? "完整版"],
              ] as const
            ).map(([mode, label]) => {
              const active = compact === (mode === "compact");
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCompact(mode === "compact")}
                  className={cn(
                    "inline-flex h-7 items-center rounded-control border px-2.5 text-xs font-medium transition-colors",
                    active
                      ? "border-mark bg-mark text-mark-ink"
                      : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          className={cn(
            "mt-3 grid gap-3",
            block.branches.length === 3
              ? "sm:grid-cols-3"
              : block.branches.length === 2 || block.branches.length === 4
                ? "sm:grid-cols-2"
                : "sm:grid-cols-2 xl:grid-cols-3",
          )}
        >
          {block.branches.map((branch, index) => (
            <Node
              key={branch.id ?? `branch-${index}`}
              node={branch}
              compact={compact}
              depth={0}
            />
          ))}
        </div>

        {block.footerFlow && block.footerFlow.steps.length > 0 ? (
          <div className="mt-4 border-t border-line pt-3">
            {block.footerFlow.title ? (
              <p className="text-xs font-medium text-muted">
                {block.footerFlow.title}
              </p>
            ) : null}
            <ol className="mt-2 flex flex-wrap items-center gap-1.5">
              {block.footerFlow.steps.map((step, index) => (
                <li key={step.id ?? `${step.title}-${index}`} className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-control border px-2 py-1 text-xs leading-4",
                      toneBadge(step.tone),
                    )}
                  >
                    <span className="mr-1 tabular-nums opacity-70">
                      {index + 1}
                    </span>
                    {step.title}
                  </span>
                  {index < block.footerFlow!.steps.length - 1 ? (
                    <span aria-hidden className="text-subtle">
                      →
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </section>
  );
}
