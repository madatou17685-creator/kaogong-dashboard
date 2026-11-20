"use client";

import { useEffect, useMemo, useState } from "react";
import { scrollIntoViewSafe } from "@/lib/motion";
import { parseShenlunMaterialOrdinals } from "@/lib/shenlun-audit-feedback";
import type { ShenlunWorkbenchProjection } from "@/lib/shenlun-method-workbench";
import {
  makeShenlunManualPickId,
  shenlunManualQuoteMatches,
  shenlunQuoteOverlap,
  SHENLUN_WORKBENCH_MAX_MANUAL_PICKS,
  SHENLUN_WORKBENCH_MAX_MANUAL_QUOTE,
  type ShenlunWorkbenchState,
} from "@/lib/shenlun-method-workbench-learning";
import { shenlunWorkbenchSignalPresent } from "@/lib/shenlun-workbench-coaching";
import type { ShenlunWorkbenchProgress } from "@/components/shenlun/use-shenlun-workbench";

import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchCard,
  WorkbenchInner,
  WorkbenchSectionTitle,
} from "@/components/shenlun/method-workbench/workbench-ui";

const ROLE_OPTIONS = [
  { value: "", label: "角色未标" },
  { value: "effect", label: "成效" },
  { value: "measure", label: "做法" },
  { value: "problem", label: "问题" },
  { value: "cause", label: "原因" },
  { value: "countermeasure", label: "对策" },
  { value: "meaning", label: "意义" },
  { value: "background", label: "背景" },
];

const SIGNAL_OPTIONS = [
  { value: "", label: "信号未标" },
  { value: "first", label: "首位" },
  { value: "superlative", label: "最高级" },
  { value: "progressive", label: "递进" },
  { value: "contrast", label: "转折" },
  { value: "parallel", label: "并列" },
  { value: "conclusion", label: "结论" },
  { value: "quote", label: "观点" },
  { value: "symbol", label: "符号" },
];

const ROLE_LABEL_BY_VALUE = new Map(
  ROLE_OPTIONS.map((option) => [option.value, option.label] as const),
);

const TRAP_LABELS: Record<string, string> = {
  process: "流程/做法",
  background: "背景",
  "out-of-scope": "越界",
  duplicate: "重复",
};

const TRAP_NOTES: Record<string, string> = {
  process: "这句写的是动作、投入或流程，不是本题要的判断或变化。",
  background: "这句是背景/现象，不是本题要点的直接依据。",
  "out-of-scope": "这句不在本题材料范围内。",
  duplicate: "这句和另一条重复，写进答案会占字数。",
};

function findCopy(questionType: string): {
  title: string;
  hints: [string, string];
} {
  switch (questionType) {
    case "综合分析":
      return {
        title: "从材料里选出「分析句」，避开纯背景和故事细节",
        hints: [
          "先问：这句话是在解释含义、说明原因，还是在讲一个故事？解释、原因、影响句优先。",
          "每个事例至少一条；表态、分析、结论都要有材料依据，不要把人物经历从头抄到尾。",
        ],
      };
    case "公文写作":
      return {
        title: "从材料里选出「事实与亮点」，避开仪式细节",
        hints: [
          "先找导语要素：时间、地点、事件、与会人员；再看主体有几个亮点。",
          "标题、导语、亮点、意义各自至少一条；流程细节和形容词不是采分点。",
        ],
      };
    case "提出对策":
      return {
        title: "从材料里选出「问题与做法」，避开空泛背景",
        hints: [
          "先找问题句和做法句；问题和对应做法要成对出现。",
          "每个问题至少配一条材料里的做法；没有材料依据的对策不要自创。",
        ],
      };
    default:
      return {
        title: "从材料里选出「成效」，避开流程和背景",
        hints: [
          "先问：这句话写的是「动作」，还是「动作带来的变化」？问成效时，变化句优先。",
          "每个地区/主体至少一条；数据、行为变化、产业/品牌变化，通常比「启动、设置、投资」更接近成效。",
        ],
      };
  }
}

type Filter = "all" | "selected" | "unselected";

export function StageFind({
  projection,
  state,
  progress,
}: {
  projection: ShenlunWorkbenchProjection;
  state: ShenlunWorkbenchState;
  progress: ShenlunWorkbenchProgress;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const find = state.find;
  const submitted = find.submitted;
  const manualPicks = find.picks.filter((pick) => pick.manual);
  const paragraphOptions = useMemo(
    () =>
      projection.question.materials.flatMap((material) =>
        material.paragraphs.map((paragraph, index) => ({
          materialId: material.materialId,
          materialLabel: material.label,
          paragraphId: paragraph.paragraphId,
          paragraphIndex: index + 1,
          text: paragraph.text,
        })),
      ),
    [projection.question.materials],
  );
  const [manualParagraphId, setManualParagraphId] = useState(
    paragraphOptions[0]?.paragraphId ?? "",
  );
  const [manualQuote, setManualQuote] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [candidatePanelOpen, setCandidatePanelOpen] = useState(
    manualPicks.length > 0 || submitted,
  );
  useEffect(() => {
    if (manualPicks.length > 0 || submitted) setCandidatePanelOpen(true);
  }, [manualPicks.length, submitted]);
  const candidateById = useMemo(
    () =>
      new Map(
        projection.model.candidates.map((candidate) => [
          candidate.candidateId,
          candidate,
        ]),
      ),
    [projection.model.candidates],
  );
  const scopeOrdinals = useMemo(
    () => parseShenlunMaterialOrdinals(state.audit.fields.scope),
    [state.audit.fields.scope],
  );
  const scopeActive = scopeOrdinals.size > 0;
  const scopeMaterialIds = useMemo(
    () =>
      new Set(
        projection.question.materials
          .filter((material) => scopeOrdinals.has(material.ordinal))
          .map((material) => material.materialId),
      ),
    [projection.question.materials, scopeOrdinals],
  );
  const isOutOfScope = (materialId: string): boolean =>
    scopeActive && !scopeMaterialIds.has(materialId);
  const pickByCandidate = useMemo(
    () => new Map(find.picks.map((pick) => [pick.candidateId, pick])),
    [find.picks],
  );
  const pointById = useMemo(
    () => new Map(projection.question.points.map((point) => [point.pointId, point])),
    [projection.question.points],
  );
  const copy = findCopy(projection.model.questionType);
  const pointRange = projection.model.audit.expected.pointCountRange;
  const minPicks = Math.min(4, projection.question.points.length);
  const materialOrder = useMemo(
    () =>
      new Map(
        projection.question.materials.map((material, index) => [
          material.materialId,
          index,
        ]),
      ),
    [projection.question.materials],
  );
  const paragraphOrder = useMemo(() => {
    const map = new Map<string, number>();
    for (const material of projection.question.materials) {
      for (const [index, paragraph] of material.paragraphs.entries()) {
        map.set(paragraph.paragraphId, index);
      }
    }
    return map;
  }, [projection.question.materials]);
  const candidates = useMemo(
    () =>
      [...projection.model.candidates].sort((left, right) => {
        const materialDelta =
          (materialOrder.get(left.materialId) ?? 99) -
          (materialOrder.get(right.materialId) ?? 99);
        if (materialDelta !== 0) return materialDelta;
        const paragraphDelta =
          (paragraphOrder.get(left.paragraphId) ?? 99) -
          (paragraphOrder.get(right.paragraphId) ?? 99);
        if (paragraphDelta !== 0) return paragraphDelta;
        return left.quote.length - right.quote.length;
      }),
    [projection.model.candidates, materialOrder, paragraphOrder],
  );

  const filtered = candidates.filter((candidate) => {
    if (filter === "all") return true;
    const selected = pickByCandidate.has(candidate.candidateId);
    return filter === "selected" ? selected : !selected;
  });

  const positives = projection.model.candidates.filter(
    (candidate) => candidate.pointId !== null,
  );
  const traps = projection.model.candidates.filter(
    (candidate) => candidate.trap !== null,
  );
  const hitCount = positives.filter((candidate) =>
    pickByCandidate.has(candidate.candidateId),
  ).length;
  const missedCandidateCount = positives.length - hitCount;
  const coveredPointCount = new Set(
    positives
      .filter((candidate) => pickByCandidate.has(candidate.candidateId))
      .map((candidate) => candidate.pointId),
  ).size;
  const falsePositiveCount = traps.filter((candidate) =>
    pickByCandidate.has(candidate.candidateId),
  ).length;
  const excludedCount = traps.length - falsePositiveCount;

  const manualComparisons = manualPicks.map((pick) => {
    const quote = pick.manual?.quote ?? "";
    const matched =
      positives.find(
        (candidate) => shenlunQuoteOverlap(quote, candidate.quote) >= 0.6,
      ) ?? null;
    return { pick, matched };
  });
  const manualHitCount = manualComparisons.filter(
    (item) => item.matched !== null,
  ).length;
  const manualMissCount = manualPicks.length - manualHitCount;
  const roleMismatches = find.picks.flatMap((pick) => {
    if (pick.manual || !pick.role) return [];
    const candidate = candidateById.get(pick.candidateId);
    if (!candidate || !candidate.role || candidate.role === pick.role) return [];
    return [{ pick, candidate }];
  });
  const unlabeledPicks = find.picks.filter(
    (pick) => !pick.manual && !pick.role,
  ).length;
  const signalMisses = find.picks.filter((pick) => {
    if (!pick.signal) return false;
    const candidate = candidateById.get(pick.candidateId);
    const text = pick.manual?.quote ?? candidate?.quote ?? "";
    return text.length > 0 && !shenlunWorkbenchSignalPresent(pick.signal, text);
  }).length;

  const togglePick = (candidateId: string): void => {
    progress.update((current) => {
      const exists = current.find.picks.some(
        (pick) => pick.candidateId === candidateId,
      );
      if (exists) {
        return {
          ...current,
          find: {
            ...current.find,
            picks: current.find.picks.filter(
              (pick) => pick.candidateId !== candidateId,
            ),
          },
          group: {
            ...current.group,
            buckets: current.group.buckets.map((bucket) => ({
              ...bucket,
              candidateIds: bucket.candidateIds.filter(
                (id) => id !== candidateId,
              ),
            })),
          },
        };
      }
      return {
        ...current,
        find: {
          ...current.find,
          picks: [
            ...current.find.picks,
            {
              pickId: `pick-${Date.now()}-${candidateId}`,
              candidateId,
              role: "",
              signal: "",
              createdAt: Date.now(),
            },
          ],
        },
      };
    });
  };

  const setPickField = (
    candidateId: string,
    patch: { role?: string; signal?: string },
  ): void => {
    progress.update((current) => ({
      ...current,
      find: {
        ...current.find,
        picks: current.find.picks.map((pick) =>
          pick.candidateId === candidateId ? { ...pick, ...patch } : pick,
        ),
      },
    }));
  };

  const addManualPick = (): void => {
    const paragraph = paragraphOptions.find(
      (option) => option.paragraphId === manualParagraphId,
    );
    const quote = manualQuote.trim();
    if (!paragraph) {
      setManualError("先选一个段落。");
      return;
    }
    if (quote.length === 0) {
      setManualError("先贴一句材料原句。");
      return;
    }
    if (quote.length > SHENLUN_WORKBENCH_MAX_MANUAL_QUOTE) {
      setManualError(
        `自选原句最多 ${SHENLUN_WORKBENCH_MAX_MANUAL_QUOTE} 字；只贴最关键的一句。`,
      );
      return;
    }
    if (!shenlunManualQuoteMatches(paragraph.text, quote)) {
      setManualError("这句不在该段原文中；请复制材料原句。");
      return;
    }
    if (manualPicks.length >= SHENLUN_WORKBENCH_MAX_MANUAL_PICKS) {
      setManualError(
        `自选要点最多 ${SHENLUN_WORKBENCH_MAX_MANUAL_PICKS} 条；先整理已有自选。`,
      );
      return;
    }
    const candidateId = makeShenlunManualPickId(
      paragraph.paragraphId,
      quote,
    );
    if (find.picks.some((pick) => pick.candidateId === candidateId)) {
      setManualError("这条已经在你的找点里。");
      return;
    }
    progress.update((current) => ({
      ...current,
      find: {
        ...current.find,
        picks: [
          ...current.find.picks,
          {
            pickId: `pick-${Date.now()}-${candidateId}`,
            candidateId,
            role: "",
            signal: "",
            createdAt: Date.now(),
            manual: { paragraphId: paragraph.paragraphId, quote },
          },
        ],
      },
    }));
    setManualQuote("");
    setManualError(null);
  };

  const removeManualPick = (candidateId: string): void => {
    progress.update((current) => ({
      ...current,
      find: {
        ...current.find,
        picks: current.find.picks.filter(
          (pick) => pick.candidateId !== candidateId,
        ),
      },
      group: {
        ...current.group,
        buckets: current.group.buckets.map((bucket) => ({
          ...bucket,
          candidateIds: bucket.candidateIds.filter(
            (id) => id !== candidateId,
          ),
        })),
      },
    }));
  };

  const revealHint = (level: 1 | 2): void => {
    progress.update((current) => ({
      ...current,
      find: {
        ...current.find,
        hintLevel: Math.max(current.find.hintLevel, level),
      },
    }));
  };

  const submit = (): void => {
    progress.update((current) => ({
      ...current,
      find: { ...current.find, submitted: true },
    }));
  };

  const locate = (paragraphId: string): void => {
    scrollIntoViewSafe(
      document.getElementById(`shenlun-paragraph-${paragraphId}`),
      { block: "center" },
    );
  };

  return (
    <WorkbenchCard data-workbench-card="find">
      <WorkbenchSectionTitle
        eyebrow="第 2 步 · 找点"
        title={copy.title}
        description="先从材料里自己找 1–3 句，再看候选句做第二遍核对。提交后才显示命中、可选证据和陷阱。"
        aside={
          <WorkbenchBadge tone={submitted ? "positive" : "line"}>
            已选 {find.picks.length} 条
          </WorkbenchBadge>
        }
      />

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <WorkbenchButton
          variant="secondary"
          onClick={() => revealHint(1)}
          disabled={find.hintLevel >= 1}
          data-workbench-action="find-hint-1"
        >
          给我方法提示
        </WorkbenchButton>
        <WorkbenchButton
          variant="secondary"
          onClick={() => revealHint(2)}
          disabled={find.hintLevel < 1 || find.hintLevel >= 2}
          data-workbench-action="find-hint-2"
        >
          再给一步提示
        </WorkbenchButton>
        <span className="text-2xs text-subtle">已看 {find.hintLevel}/2</span>
      </div>
      {find.hintLevel >= 1 ? (
        <div className="mt-2 space-y-1.5">
          <p className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs leading-5 text-muted">
            {copy.hints[0]}
          </p>
          {find.hintLevel >= 2 ? (
            <p className="rounded-lg border border-mark/30 bg-mark-soft px-3 py-2 text-xs leading-5 text-muted">
              {copy.hints[1]}
            </p>
          ) : null}
        </div>
      ) : null}

      <WorkbenchInner className="mt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-1.5">
          <p className="text-xs font-medium text-ink">我的找点（先自己找）</p>
          <span className="text-2xs text-subtle num">
            自选 {manualPicks.length} 条 · 上限{" "}
            {SHENLUN_WORKBENCH_MAX_MANUAL_PICKS}
          </span>
        </div>
        <p className="mt-1 text-2xs leading-4 text-subtle">
          先读材料，把 1–3 句你认为的要点原句贴进来；候选句是第二遍核对，不是唯一入口。
        </p>
        {state.audit.fields.scope.trim().length === 0 ? (
          <p className="mt-1 text-2xs leading-4 text-subtle">
            第 1 步没填材料范围；
            <button
              type="button"
              onClick={() => progress.setStage("audit")}
              className="ml-1 underline decoration-line underline-offset-2 hover:text-accent"
            >
              回审题补一句
            </button>
            ，才能核对「范围外」。
          </p>
        ) : (
          <p className="mt-1 text-2xs leading-4 text-subtle">
            你在第 1 步锁定：{state.audit.fields.scope}
            {scopeActive ? "" : "（没识别出资料序号，暂不核对范围）"}
          </p>
        )}

        <div className="mt-2 grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <select
            aria-label="自选要点所在段落"
            value={manualParagraphId}
            onChange={(event) => setManualParagraphId(event.target.value)}
            className="min-h-8 w-full rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
          >
            {projection.question.materials.map((material) => (
              <optgroup key={material.materialId} label={material.label}>
                {material.paragraphs.map((paragraph, index) => (
                  <option
                    key={paragraph.paragraphId}
                    value={paragraph.paragraphId}
                  >
                    第 {index + 1} 段 · {paragraph.text.slice(0, 18)}…
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <WorkbenchButton
            variant="secondary"
            onClick={addManualPick}
            data-workbench-action="add-manual-pick"
          >
            加入我的找点
          </WorkbenchButton>
        </div>
        <textarea
          value={manualQuote}
          onChange={(event) => {
            setManualQuote(event.target.value);
            setManualError(null);
          }}
          rows={2}
          placeholder="粘贴材料原句；必须是该段连续原文。"
          className="mt-1.5 w-full resize-y rounded-lg border border-line bg-surface px-2.5 py-2 text-[13px] leading-6 text-ink placeholder:text-subtle focus:border-accent/60"
        />
        {manualError ? (
          <p
            className="mt-1 text-2xs leading-4 text-negative"
            data-workbench-manual-error
          >
            {manualError}
          </p>
        ) : null}
        {manualPicks.length > 0 ? (
          <div className="mt-2 space-y-1.5">
            {manualPicks.map((pick) => {
              const paragraph = paragraphOptions.find(
                (option) => option.paragraphId === pick.manual?.paragraphId,
              );
              const outOfScope = paragraph
                ? isOutOfScope(paragraph.materialId)
                : false;
              return (
                <div
                  key={pick.candidateId}
                  data-workbench-manual-pick={pick.candidateId}
                  className={`rounded-md border px-2 py-1.5 ${
                    outOfScope
                      ? "border-warning/40 bg-warning/5"
                      : "border-line bg-surface"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-1.5">
                    <p className="min-w-0 flex-1 text-xs leading-5 text-ink">
                      {pick.manual?.quote}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeManualPick(pick.candidateId)}
                      className="text-2xs text-subtle underline decoration-line underline-offset-2 hover:text-negative"
                    >
                      移除
                    </button>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
                    <span>
                      {paragraph
                        ? `${paragraph.materialLabel} · 第 ${paragraph.paragraphIndex} 段`
                        : "段落未知"}
                    </span>
                    {outOfScope ? (
                      <WorkbenchBadge tone="warning">范围外</WorkbenchBadge>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <select
                      aria-label="自选要点角色"
                      value={pick.role}
                      onChange={(event) =>
                        setPickField(pick.candidateId, {
                          role: event.target.value,
                        })
                      }
                      className="min-h-8 rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
                    >
                      {ROLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="自选要点信号词"
                      value={pick.signal}
                      onChange={(event) =>
                        setPickField(pick.candidateId, {
                          signal: event.target.value,
                        })
                      }
                      className="min-h-8 rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
                    >
                      {SIGNAL_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </WorkbenchInner>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["all", "全部"],
              ["selected", "只看已选"],
              ["unselected", "只看未选"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className="inline-flex min-h-8 items-center rounded-md border border-line px-2 text-2xs text-muted hover:text-ink aria-pressed:border-accent/40 aria-pressed:bg-accent/5 aria-pressed:text-accent"
            >
              {label}
            </button>
          ))}
        </div>
        <WorkbenchButton
          variant="primary"
          onClick={submit}
          disabled={find.picks.length < minPicks}
          data-workbench-action="submit-find"
        >
          {submitted ? "更新判定" : "提交找点"}
        </WorkbenchButton>
      </div>
      {find.picks.length < minPicks ? (
        <p className="mt-1 text-2xs text-subtle">
          先至少选 {minPicks} 条，再提交；本题参考要点是 {pointRange[0]}–
          {pointRange[1]} 个。
        </p>
      ) : null}
      {projection.model.questionType === "公文写作" ? (
        <p className="mt-2 rounded-lg border border-dashed border-line px-3 py-2 text-2xs leading-4 text-subtle">
          公文题的「格式」点不在材料候选句里：在成句阶段写标题、称谓、分条和结束语，再用「公文格式自检」检查。
        </p>
      ) : null}

      {submitted ? (
        <WorkbenchInner className="mt-3">
          <p className="text-xs font-medium text-ink">本轮找点动作</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            命中 <span className="num text-positive">{hitCount}</span> 条（覆盖{" "}
            <span className="num text-positive">{coveredPointCount}</span>/
            {projection.question.points.length} 个采分点） · 误选{" "}
            <span className="num text-negative">{falsePositiveCount}</span> 条 ·
            正确排除 <span className="num text-muted">{excludedCount}</span> 条
            {missedCandidateCount > 0 ? (
              <span className="text-subtle">
                {" "}
                · 还有 {missedCandidateCount} 条可选证据未选
              </span>
            ) : null}
          </p>
          {manualPicks.length > 0 ? (
            <p
              className="mt-1 text-xs leading-5 text-muted"
              data-workbench-manual-feedback
            >
              自选 {manualPicks.length} 条：命中候选{" "}
              <span className="num text-positive">{manualHitCount}</span> 条
              {manualMissCount > 0 ? (
                <>
                  {" "}
                  · 模型未收录{" "}
                  <span className="num text-warning">{manualMissCount}</span> 条
                </>
              ) : null}
            </p>
          ) : null}
          {manualMissCount > 0 ? (
            <p className="mt-1 text-2xs leading-4 text-subtle">
              模型未收录：
              {manualComparisons
                .filter((item) => !item.matched)
                .slice(0, 3)
                .map(
                  (item) =>
                    `「${(item.pick.manual?.quote ?? "").slice(0, 18)}…」`,
                )
                .join("、")}
              。这些句可以写进答案，但不参与参考骨架对照。
            </p>
          ) : null}
          {roleMismatches.length > 0 ? (
            <p className="mt-1 text-2xs leading-4 text-warning">
              角色标错 {roleMismatches.length} 条：
              {roleMismatches
                .slice(0, 3)
                .map(
                  ({ pick, candidate }) =>
                    `你标「${ROLE_LABEL_BY_VALUE.get(pick.role) ?? pick.role}」，参考「${ROLE_LABEL_BY_VALUE.get(candidate.role) ?? candidate.role}」`,
                )
                .join("；")}
            </p>
          ) : null}
          {unlabeledPicks > 0 ? (
            <p className="mt-1 text-2xs text-subtle">
              还有 {unlabeledPicks} 条候选没标角色；角色只用于复盘对照，不影响提交。
            </p>
          ) : null}
          {signalMisses > 0 ? (
            <p className="mt-1 text-2xs text-subtle">
              有 {signalMisses} 条没在句子里看到你标的信号词类型（提示，不是错误）。
            </p>
          ) : null}
          <p className="mt-1 text-2xs text-subtle">
            这不是得分，只统计找点动作；下一步要把选中的点归并成组。
          </p>
        </WorkbenchInner>
      ) : null}

      <details
        open={candidatePanelOpen}
        onToggle={(event) => setCandidatePanelOpen(event.currentTarget.open)}
        className="mt-3 rounded-lg border border-line bg-surface-2"
        data-workbench-candidate-panel
      >
        <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-muted hover:text-ink">
          对照候选句（{candidates.length}）· 模型已切好，第二遍核对用
        </summary>
        <div className="border-t border-line p-2">
          <div className="max-h-[68vh] space-y-2 overflow-y-auto pr-1">
        {filtered.map((candidate) => {
          const pick = pickByCandidate.get(candidate.candidateId);
          const selected = pick !== undefined;
          const isPositive = candidate.pointId !== null;
          const point = candidate.pointId
            ? pointById.get(candidate.pointId)
            : null;
          const feedback =
            submitted && isPositive
              ? selected
                ? { label: "命中本点", tone: "positive" as const }
                : { label: "未选证据", tone: "line" as const }
              : submitted && candidate.trap
                ? selected
                  ? { label: "误选陷阱", tone: "negative" as const }
                  : { label: "正确排除", tone: "line" as const }
                : null;
          return (
            <div
              key={candidate.candidateId}
              data-workbench-candidate={candidate.candidateId}
              className={`rounded-lg border px-3 py-2.5 ${
                selected
                  ? "border-accent/40 bg-accent/5"
                  : "border-line bg-surface-2"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => locate(candidate.paragraphId)}
                  className="text-2xs text-subtle underline decoration-line underline-offset-4 hover:text-accent"
                >
                  {projection.question.materials.find(
                    (material) => material.materialId === candidate.materialId,
                  )?.label ?? candidate.materialId}{" "}
                  · 第{" "}
                  {(paragraphOrder.get(candidate.paragraphId) ?? 0) + 1} 段
                </button>
                <div className="flex flex-wrap items-center gap-1">
                  {isOutOfScope(candidate.materialId) ? (
                    <WorkbenchBadge tone="warning">范围外</WorkbenchBadge>
                  ) : null}
                  {feedback ? (
                    <WorkbenchBadge tone={feedback.tone}>
                      {feedback.label}
                    </WorkbenchBadge>
                  ) : null}
                  <WorkbenchButton
                    variant={selected ? "secondary" : "primary"}
                    onClick={() => togglePick(candidate.candidateId)}
                    className="min-h-8 px-2 text-2xs"
                    data-workbench-action={`toggle-candidate-${candidate.candidateId}`}
                  >
                    {selected ? "移出要点篮" : "选入要点篮"}
                  </WorkbenchButton>
                </div>
              </div>
              <p className="mt-1.5 text-[13px] leading-6 text-ink">
                {candidate.quote}
              </p>
              {selected ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <select
                    aria-label="要点角色"
                    value={pick?.role ?? ""}
                    onChange={(event) =>
                      setPickField(candidate.candidateId, {
                        role: event.target.value,
                      })
                    }
                    className="min-h-8 rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
                  >
                    {ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="信号词类型"
                    value={pick?.signal ?? ""}
                    onChange={(event) =>
                      setPickField(candidate.candidateId, {
                        signal: event.target.value,
                      })
                    }
                    className="min-h-8 rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
                  >
                    {SIGNAL_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {submitted ? (
                <div className="mt-2 space-y-1">
                  {isPositive ? (
                    <p className="text-2xs leading-4 text-muted">
                      本点：{point?.label ?? candidate.pointId} ·{" "}
                      {candidate.note}
                    </p>
                  ) : (
                    <p className="text-2xs leading-4 text-muted">
                      陷阱：{TRAP_LABELS[candidate.trap ?? ""] ?? "干扰项"} ·{" "}
                      {candidate.note}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
          </div>
        </div>
      </details>

      {submitted ? (
        <details className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2">
          <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
            按采分点看命中（{projection.question.points.length} 点）
          </summary>
          <div className="mt-2 space-y-2">
            {projection.question.points.map((point) => {
              const pointCandidates = projection.model.candidates.filter(
                (candidate) => candidate.pointId === point.pointId,
              );
              const selected = pointCandidates.filter((candidate) =>
                pickByCandidate.has(candidate.candidateId),
              );
              return (
                <div
                  key={point.pointId}
                  className="rounded-md border border-line bg-surface px-2 py-1.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <p className="text-xs font-medium text-ink">
                      {point.label}
                    </p>
                    <WorkbenchBadge
                      tone={selected.length > 0 ? "positive" : "warning"}
                    >
                      {selected.length > 0
                        ? `已选 ${selected.length} 条`
                        : "本点没找到"}
                    </WorkbenchBadge>
                  </div>
                  <ul className="mt-1 space-y-1">
                    {pointCandidates.map((candidate) => (
                      <li
                        key={candidate.candidateId}
                        className="text-2xs leading-4 text-muted"
                      >
                        {pickByCandidate.has(candidate.candidateId) ? "✓" : "○"}{" "}
                        {candidate.quote}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </details>
      ) : null}
    </WorkbenchCard>
  );
}
