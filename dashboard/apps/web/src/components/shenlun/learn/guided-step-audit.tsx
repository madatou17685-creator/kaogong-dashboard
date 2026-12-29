"use client";

import { ArrowRight, Eye, MapPin, PenLine } from "lucide-react";
import { AUDIT_ROLE_STYLE } from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type {
  EssayGuidedExampleData,
  SmallGuidedExampleData,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { cn } from "@/lib/cn";

const FORM_ZH: Record<string, string> = {
  "one-paragraph": "一段话（不分条、不加序号）",
  bullets: "分条列点（前置提炼词）",
  "official-doc": "公文/应用文规范排版",
  free: "自然段落成文",
};

const AUDIT_FLAG_OPTIONS = [
  "一段话（不分条/无序号）",
  "先梳理问题、再提对策",
  "公文格式（需判 5 档）",
  "免头尾/局部内容",
  "去编号夹叙夹议（短评）",
] as const;

export function formatPointCountRange(
  range: readonly [number, number],
): string {
  const [min, max] = range;
  return min === max ? `${min}` : `${min}–${max}`;
}

function formatAuditChipPreview(text: string): string {
  const cleaned = text
    .trim()
    .replace(/^[，。、；：！？\s]+|[，。、；：！？\s]+$/gu, "");
  const display = cleaned || text.trim();
  return display.length > 18 ? `${display.slice(0, 18)}…` : display;
}

export function GuidedSmallStepAudit({
  data,
  auditObjectNote,
  auditFlags,
  auditRevealed,
  hasSmallAuditInput,
  activeChunkIdx,
  onChangeObjectNote,
  onToggleFlag,
  onToggleReveal,
  onSelectChunkIdx,
  onNextStep,
}: {
  data: SmallGuidedExampleData;
  auditObjectNote: string;
  auditFlags: readonly string[];
  auditRevealed: boolean;
  hasSmallAuditInput: boolean;
  activeChunkIdx: number | null;
  onChangeObjectNote: (val: string) => void;
  onToggleFlag: (flag: string) => void;
  onToggleReveal: () => void;
  onSelectChunkIdx: (idx: number) => void;
  onNextStep: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          第 1 步 · 先自己审题定边界
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          看
          <span className="hidden @[800px]/guided:inline">左侧</span>
          <span className="@[800px]/guided:hidden">上方</span>
          全新真题题干，用一句话写清作答对象与特殊硬约束
        </h3>
      </div>

      <div className="space-y-3 rounded-control border border-line bg-surface-2/50 p-3.5 text-xs">
        <label className="block space-y-1">
          <span className="font-bold text-ink">
            1. 本题核心作答对象是什么？（自己提炼 1 句话）
          </span>
          <input
            type="text"
            value={auditObjectNote}
            onChange={(e) => onChangeObjectNote(e.target.value)}
            placeholder="例如：概括 M 村发展林下经济的主要做法与成效…"
            className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle focus:border-accent"
          />
        </label>

        <div className="space-y-1.5">
          <p className="font-bold text-ink">
            2. 勾选本题存在的形式硬开关（可多选或全不选）：
          </p>
          <div className="flex flex-wrap gap-1.5">
            {AUDIT_FLAG_OPTIONS.map((flag) => {
              const on = auditFlags.includes(flag);
              return (
                <button
                  key={flag}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggleFlag(flag)}
                  className={cn(
                    "tap-compact rounded-full border px-2.5 py-1 text-2xs transition-colors",
                    on
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {on ? "✓ " : ""}
                  {flag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            data-reveal-small-audit-btn
            disabled={!auditRevealed && !hasSmallAuditInput}
            onClick={onToggleReveal}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Eye className="size-3.5" aria-hidden />
            {auditRevealed ? "收起标准审题对照" : "核对标准审题边界"}
          </button>
          <button
            type="button"
            onClick={onNextStep}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            进入第 2 步划线找点
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
        {!auditRevealed && !hasSmallAuditInput ? (
          <p className="text-2xs text-subtle">
            先在上方写 1 句核心作答对象（≥3 字）或勾选至少 1 个形式硬开关，再解锁标准审题对照（防零思考剧透）。
          </p>
        ) : null}
      </div>

      {auditRevealed ? (
        <div className="space-y-3 rounded-control border-2 border-line-strong bg-surface p-3.5 text-xs">
          <p className="font-bold text-mark">标准审题边界对照</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-control border border-line bg-surface-2/60 p-2.5">
              <p className="text-2xs text-subtle">精准作答对象</p>
              <p className="mt-0.5 font-bold text-ink">
                {data.model.audit.expected.object}
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2/60 p-2.5">
              <p className="text-2xs text-subtle">呈现形式与要点预判</p>
              <p className="mt-0.5 font-bold text-ink">
                {FORM_ZH[data.model.audit.expected.answerForm] ??
                  data.model.audit.expected.answerForm}
              </p>
              <p className="num text-2xs text-mark">
                约{" "}
                {formatPointCountRange(data.model.audit.expected.pointCountRange)}{" "}
                个采分点
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {data.model.audit.chunks.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                title={ch.text}
                onClick={() => onSelectChunkIdx(idx)}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-2xs",
                  activeChunkIdx === idx
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface-2 text-muted",
                )}
              >
                {AUDIT_ROLE_STYLE[ch.role].label}：
                {formatAuditChipPreview(ch.text)}
              </button>
            ))}
          </div>
          {data.model.audit.traps.length > 0 ? (
            <div className="rounded-control border border-negative/30 bg-negative/5 p-2.5 text-2xs">
              <p className="font-bold text-negative">审题雷区：</p>
              <ul className="mt-1 space-y-0.5 text-ink">
                {data.model.audit.traps.map((t, i) => (
                  <li key={i}>• {t}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function GuidedEssayStepOutline({
  data,
  essayTitle,
  essayThesis,
  essayPts,
  essayOutlineRevealed,
  essayOutlineLiveCheck,
  onChangeTitle,
  onChangeThesis,
  onChangePoint,
  onToggleReveal,
  onNextStep,
  onLocateParagraph,
}: {
  data: EssayGuidedExampleData;
  essayTitle: string;
  essayThesis: string;
  essayPts: readonly [string, string, string];
  essayOutlineRevealed: boolean;
  essayOutlineLiveCheck: {
    covered: string[];
    missing: string[];
    allCovered: boolean;
    hasCliche: boolean;
    filledPts: number;
    hasInput: boolean;
  } | null;
  onChangeTitle: (val: string) => void;
  onChangeThesis: (val: string) => void;
  onChangePoint: (idx: number, val: string) => void;
  onToggleReveal: () => void;
  onNextStep: () => void;
  onLocateParagraph: (paragraphId: string, materialId?: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          第 1 步 · 先列立意与 3 条分论点（
          <span className="hidden @[800px]/guided:inline">左栏</span>
          <span className="@[800px]/guided:hidden">上方材料</span>
          可随手划线存素材）
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          动笔前 3 分钟锁死主题词与骨架，防跑题、防交叉
        </h3>
      </div>

      <div className="space-y-2.5 text-xs">
        <label className="block space-y-1">
          <span className="font-bold text-ink">拟定标题</span>
          <input
            type="text"
            value={essayTitle}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="紧扣题干核心主题词拟出克制政论标题…"
            className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-bold text-ink">总论点（1 句话）</span>
          <input
            type="text"
            value={essayThesis}
            onChange={(e) => onChangeThesis(e.target.value)}
            placeholder="点透主题词逻辑关系…"
            className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink"
          />
        </label>
        <div className="space-y-1.5">
          <p className="font-bold text-ink">3 条分论点骨架</p>
          {[0, 1, 2].map((idx) => (
            <input
              key={idx}
              type="text"
              value={essayPts[idx]}
              onChange={(e) => onChangePoint(idx, e.target.value)}
              placeholder={`分论点 ${idx + 1}…`}
              className="w-full rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink"
            />
          ))}
        </div>
      </div>

      {essayOutlineLiveCheck?.hasInput ? (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-2xs">
          {essayOutlineLiveCheck.allCovered ? (
            <span className="font-bold text-positive">
              ✓ 关键词已全覆盖（{essayOutlineLiveCheck.covered.join(" + ")}）
            </span>
          ) : (
            <span className="font-bold text-warning">
              ⚠ 标题/总论点待补关键词：
              {essayOutlineLiveCheck.missing.join("、")}
            </span>
          )}
          {essayOutlineLiveCheck.hasCliche ? (
            <span className="font-bold text-negative">
              · 检出套话，建议换材料实词
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-reveal-essay-outline-btn
          disabled={!essayOutlineRevealed && !essayOutlineLiveCheck?.hasInput}
          onClick={onToggleReveal}
          className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Eye className="size-3.5" />
          {essayOutlineRevealed
            ? "收起参考立意与锚点"
            : "核对参考立意与多角度方案"}
        </button>
        <button
          type="button"
          onClick={onNextStep}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <PenLine className="size-3.5" />
          进入第 2 步：25 格完整作答纸写稿
          <ArrowRight className="size-3.5" />
        </button>
      </div>
      {!essayOutlineRevealed && !essayOutlineLiveCheck?.hasInput ? (
        <p className="text-2xs text-subtle">
          先动笔拟出标题（≥3 字）、总论点（≥6 字）或至少 1 条分论点（≥4 字），再解锁参考立意与材料锚点。
        </p>
      ) : null}

      {essayOutlineRevealed ? (
        <div className="space-y-2.5 rounded-control border-2 border-line-strong bg-surface-2/60 p-3.5 text-xs">
          <p className="font-bold text-mark">
            参考立意（{data.drill.themeType} · {data.drill.genre}）
          </p>
          <p className="font-display text-sm font-bold text-ink">
            《{data.drill.referenceTitle}》
          </p>
          <p className="text-ink">{data.drill.referenceThesis}</p>
          <ol className="list-decimal space-y-1 pl-4 text-ink">
            {data.drill.referencePoints.map((pt, i) => (
              <li key={i}>{pt.text}</li>
            ))}
          </ol>
          {data.drill.materialAnchors &&
          data.drill.materialAnchors.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {data.drill.materialAnchors.map((anc) => (
                <button
                  key={`${anc.materialId}:${anc.paragraphId}`}
                  type="button"
                  onClick={() =>
                    onLocateParagraph(anc.paragraphId, anc.materialId)
                  }
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-2 py-0.5 text-2xs text-ink"
                >
                  <MapPin className="size-3 text-accent" />
                  {anc.materialId.toUpperCase()} · {anc.note}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
