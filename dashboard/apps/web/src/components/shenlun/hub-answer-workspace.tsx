"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type {
  RawShenlunPracticeBlock,
  ShenlunBankSource,
  ShenlunMaterial,
} from "@kg/tutorial";
import { ShenlunPracticeCard } from "@/components/tutorial/shenlun-practice-card";
import { ShenlunMaterialPanel } from "@/components/shenlun/hub-material-panel";
import { cn } from "@/lib/cn";

export interface ShenlunBankNeighborsView {
  previousQuestionId: string | null;
  nextQuestionId: string | null;
  index: number;
  total: number;
}

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

function originLabel(source: ShenlunBankSource): string {
  return source.answerOrigin === "public-analysis"
    ? "网络公开解析 · 非粉笔官方"
    : "粉笔题库";
}

function OriginBadge({ source }: { source: ShenlunBankSource }) {
  return (
    <span
      data-shenlun-origin={source.answerOrigin}
      className={cn(
        "rounded-[4px] border px-1.5 py-0.5 text-[10px]",
        source.answerOrigin === "public-analysis"
          ? "border-line text-ink"
          : "border-line text-subtle",
      )}
    >
      {originLabel(source)}
    </span>
  );
}

/**
 * 一站式作答页外壳（M22.2）
 *
 * 桌面：左侧 sticky 材料栏 + 右侧作答卡。
 * 移动：材料收进底部抽屉（role=dialog / aria-modal / Esc / 焦点回归）。
 * 作答、保存、提交、自评、参考对照全部由 ShenlunPracticeCard 负责，本组件不复制。
 */
export function HubAnswerWorkspace({
  block,
  year,
  source,
  answerNote,
  paperMaterials,
  neighbors,
  materialMode = "inline",
}: {
  block: RawShenlunPracticeBlock;
  year: number;
  source: ShenlunBankSource;
  answerNote: string | null;
  paperMaterials: readonly ShenlunMaterial[];
  neighbors: ShenlunBankNeighborsView;
  materialMode?: "link" | "inline";
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  const basePath = `/shenlun/q/${block.paperId}/${block.questionId}`;
  const evidenceParagraphIds = block.rubric.points.flatMap((point) =>
    point.materialEvidence.map((evidence) => evidence.paragraphId),
  );
  const questionMaterialIds = block.materials.map(
    (material) => material.materialId,
  );

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeRef.current?.focus();
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const root = panelRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          element.offsetParent !== null || element === document.activeElement,
      );
      if (focusables.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      if (!root.contains(current) || current === root) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey) {
        if (current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <Link
            href={`/shenlun/papers/${block.paperId}`}
            prefetch={false}
            className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"
          >
            <ChevronLeft className="size-3" aria-hidden />
            {block.paperTitle}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-base font-semibold text-ink">
              {year} 江苏 A · 第
              {ORDINALS[block.ordinal - 1] ?? block.ordinal}题
            </h1>
            <span className="text-[11px] text-subtle">{block.questionType}</span>
            <span className="tabular-nums text-[11px] text-muted">
              {block.maxScore ?? "—"} 分
            </span>
            <span className="tabular-nums text-[11px] text-muted">
              {block.wordLimit?.label ?? "—"}
            </span>
            <OriginBadge source={source} />
            <span className="tabular-nums text-[10px] text-subtle">
              {neighbors.index}/{neighbors.total}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            data-shenlun-material-trigger
            className="inline-flex min-h-9 items-center gap-1 rounded-[6px] border border-line px-2.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:hidden"
          >
            看材料
          </button>
          {neighbors.previousQuestionId ? (
            <Link
              href={`/shenlun/q/${block.paperId}/${neighbors.previousQuestionId}`}
              prefetch={false}
              className="inline-flex min-h-9 items-center gap-0.5 rounded-[6px] border border-line px-2.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
            >
              <ChevronLeft className="size-3" aria-hidden />
              上一题
            </Link>
          ) : (
            <span className="inline-flex min-h-9 items-center rounded-[6px] border border-line px-2.5 text-[11px] text-subtle opacity-50">
              上一题
            </span>
          )}
          {neighbors.nextQuestionId ? (
            <Link
              href={`/shenlun/q/${block.paperId}/${neighbors.nextQuestionId}`}
              prefetch={false}
              className="inline-flex min-h-9 items-center gap-0.5 rounded-[6px] border border-line px-2.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
            >
              下一题
              <ChevronRight className="size-3" aria-hidden />
            </Link>
          ) : (
            <span className="inline-flex min-h-9 items-center rounded-[6px] border border-line px-2.5 text-[11px] text-subtle opacity-50">
              下一题
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <aside className="hidden lg:block" aria-label="给定资料">
          <div className="sticky top-16 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-card border border-line bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">给定资料</h2>
              <span className="text-[10px] text-subtle">
                {block.rubric.reviewMode === "essay"
                  ? `作文题 · 全卷 ${paperMaterials.length} 份`
                  : `本题 ${questionMaterialIds.length} 份 · 全卷 ${paperMaterials.length} 份`}
              </span>
            </div>
            <ShenlunMaterialPanel
              materials={paperMaterials}
              questionMaterialIds={questionMaterialIds}
              evidenceParagraphIds={evidenceParagraphIds}
              showAll={block.rubric.reviewMode === "essay"}
            />
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          <ShenlunPracticeCard
            block={block}
            tutorialKey="shenlun"
            basePath={basePath}
            materialMode={materialMode}
          />

          <section className="rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">
                参考答案说明（解析）
              </h2>
              <span className="text-[10px] text-subtle">
                据参考答案整理，非官方评分标准
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-subtle">
              来源：{source.volume} · {source.sourceQuestionLabel} · {year} 年 ·
              答案：{originLabel(source)}
            </p>
            {source.answerOriginNote ? (
              <p className="mt-1 text-[11px] leading-5 text-muted">
                {source.answerOriginNote}
              </p>
            ) : null}
            {answerNote ? (
              <details className="mt-3 rounded-[6px] border border-line bg-surface-2 px-3 py-2">
                <summary className="cursor-pointer select-none text-[11px] text-muted hover:text-ink">
                  展开参考答案解析与点评
                </summary>
                <pre className="mt-2 max-h-[28rem] overflow-y-auto whitespace-pre-wrap font-sans text-[12px] leading-6 text-muted">
                  {answerNote}
                </pre>
              </details>
            ) : (
              <p className="mt-3 text-[11px] text-subtle">
                本题暂无结构点评。
              </p>
            )}
          </section>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shenlun-material-title"
            tabIndex={-1}
            data-shenlun-material-dialog
            className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-xl border-t border-line bg-canvas"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2
                id="shenlun-material-title"
                className="text-sm font-semibold text-ink"
              >
                给定资料
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭材料"
                className="inline-flex size-8 items-center justify-center rounded-card text-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <ShenlunMaterialPanel
                materials={paperMaterials}
                questionMaterialIds={questionMaterialIds}
                evidenceParagraphIds={evidenceParagraphIds}
                showAll={block.rubric.reviewMode === "essay"}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
