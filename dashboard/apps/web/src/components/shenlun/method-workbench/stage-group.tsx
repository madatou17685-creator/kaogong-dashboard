"use client";

import { useMemo } from "react";
import type { ShenlunCandidateRole } from "@kg/tutorial/shenlun-method-model";
import type { ShenlunWorkbenchProjection } from "@/lib/shenlun-method-workbench";
import {
  diffShenlunWorkbenchBuckets,
  shenlunLabelMaterialSupport,
  type ShenlunWorkbenchState,
} from "@/lib/shenlun-method-workbench-learning";
import type { ShenlunWorkbenchProgress } from "@/components/shenlun/use-shenlun-workbench";
import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchCard,
  WorkbenchInner,
  WorkbenchSectionTitle,
} from "@/components/shenlun/method-workbench/workbench-ui";

const ROLE_LABELS: Record<string, string> = {
  effect: "成效",
  measure: "做法",
  problem: "问题",
  cause: "原因",
  countermeasure: "对策",
  meaning: "意义",
  background: "背景",
};

function groupHints(questionType: string): [string, string] {
  switch (questionType) {
    case "综合分析":
      return [
        "先看材料里有几个事例、几个分析层次。",
        "按「表态—分析—结论」或「事例—判断」归并；每个人物/层次一组，不要把故事细节单独成组。",
      ];
    case "公文写作":
      return [
        "先看简讯/公文的主体有几个亮点、背景与意义。",
        "按「标题与导语—亮点—意义」归并；格式类要点单列，不塞进材料事实组。",
      ];
    case "提出对策":
      return [
        "先看材料里有几个问题、几个做法。",
        "按「问题—对策」配对归并；一个问题一组，不要把所有对策堆成一组。",
      ];
    default:
      return [
        "先看材料本身怎么组织：按地区/主体分段，还是按时间/流程展开。",
        "按材料骨架归并，一个主体一组，顺序跟材料第一次出现；不要把做法和成效拆成两类。",
      ];
  }
}

function kindLabel(kind: string): string {
  switch (kind) {
    case "matched":
      return "已对上";
    case "split":
      return "拆成了多组";
    case "missing":
      return "漏了参考组";
    case "extra":
      return "多出的组";
    default:
      return kind;
  }
}

export function StageGroup({
  projection,
  state,
  progress,
}: {
  projection: ShenlunWorkbenchProjection;
  state: ShenlunWorkbenchState;
  progress: ShenlunWorkbenchProgress;
}) {
  const group = state.group;
  const submitted = group.submitted;
  const hints = groupHints(projection.model.questionType);
  const paragraphMaterial = useMemo(() => {
    const map = new Map<string, string>();
    for (const material of projection.question.materials) {
      for (const paragraph of material.paragraphs) {
        map.set(paragraph.paragraphId, material.materialId);
      }
    }
    return map;
  }, [projection.question.materials]);
  const candidateById = useMemo(() => {
    const map = new Map(
      projection.model.candidates.map((candidate) => [
        candidate.candidateId,
        candidate,
      ]),
    );
    for (const pick of state.find.picks) {
      if (!pick.manual) continue;
      map.set(pick.candidateId, {
        candidateId: pick.candidateId,
        materialId: paragraphMaterial.get(pick.manual.paragraphId) ?? "",
        paragraphId: pick.manual.paragraphId,
        quote: pick.manual.quote,
        role: (pick.role || "measure") as ShenlunCandidateRole,
        pointId: null,
        trap: null,
        note: "自选要点",
      });
    }
    return map;
  }, [projection.model.candidates, state.find.picks, paragraphMaterial]);
  const pickByCandidate = useMemo(
    () => new Map(state.find.picks.map((pick) => [pick.candidateId, pick])),
    [state.find.picks],
  );
  const materialTexts = useMemo(
    () =>
      projection.question.materials.flatMap((material) =>
        material.paragraphs.map((paragraph) => paragraph.text),
      ),
    [projection.question.materials],
  );
  const selectedCandidates = state.find.picks
    .map((pick) => candidateById.get(pick.candidateId))
    .filter((candidate): candidate is NonNullable<typeof candidate> =>
      Boolean(candidate),
    );
  const bucketByCandidate = useMemo(() => {
    const map = new Map<string, string>();
    for (const bucket of group.buckets) {
      for (const candidateId of bucket.candidateIds) {
        map.set(candidateId, bucket.bucketId);
      }
    }
    return map;
  }, [group.buckets]);
  const unassigned = selectedCandidates.filter(
    (candidate) => !bucketByCandidate.has(candidate.candidateId),
  );
  const canSubmit =
    selectedCandidates.length > 0 &&
    unassigned.length === 0 &&
    group.buckets.length >= 3;
  const diffs = submitted
    ? diffShenlunWorkbenchBuckets(projection.model, group.buckets)
    : [];
  const mergedBuckets = group.buckets
    .map((bucket) => {
      const pointIds = [
        ...new Set(
          bucket.candidateIds
            .map((candidateId) => candidateById.get(candidateId)?.pointId)
            .filter((pointId): pointId is string => Boolean(pointId)),
        ),
      ];
      return { bucket, pointIds };
    })
    .filter((entry) => entry.pointIds.length > 1);

  const createBucket = (): void => {
    progress.update((current) => {
      if (current.group.buckets.length >= 12) return current;
      const bucketId = `bucket-${Date.now()}`;
      return {
        ...current,
        group: {
          ...current.group,
          buckets: [
            ...current.group.buckets,
            {
              bucketId,
              label: `组 ${current.group.buckets.length + 1}`,
              candidateIds: [],
            },
          ],
        },
      };
    });
  };

  const renameBucket = (bucketId: string, label: string): void => {
    progress.update((current) => ({
      ...current,
      group: {
        ...current.group,
        buckets: current.group.buckets.map((bucket) =>
          bucket.bucketId === bucketId ? { ...bucket, label } : bucket,
        ),
      },
    }));
  };

  const deleteBucket = (bucketId: string): void => {
    progress.update((current) => ({
      ...current,
      group: {
        ...current.group,
        buckets: current.group.buckets.filter(
          (bucket) => bucket.bucketId !== bucketId,
        ),
      },
    }));
  };

  const moveCandidate = (candidateId: string, bucketId: string | null): void => {
    progress.update((current) => {
      const stripped = current.group.buckets.map((bucket) => ({
        ...bucket,
        candidateIds: bucket.candidateIds.filter((id) => id !== candidateId),
      }));
      if (bucketId === null) {
        return {
          ...current,
          group: { ...current.group, buckets: stripped },
        };
      }
      return {
        ...current,
        group: {
          ...current.group,
          buckets: stripped.map((bucket) =>
            bucket.bucketId === bucketId
              ? {
                  ...bucket,
                  candidateIds: [...bucket.candidateIds, candidateId],
                }
              : bucket,
          ),
        },
      };
    });
  };

  const moveBucket = (bucketId: string, delta: -1 | 1): void => {
    progress.update((current) => {
      const index = current.group.buckets.findIndex(
        (bucket) => bucket.bucketId === bucketId,
      );
      const target = index + delta;
      if (index < 0 || target < 0 || target >= current.group.buckets.length) {
        return current;
      }
      const next = [...current.group.buckets];
      const [item] = next.splice(index, 1);
      if (!item) return current;
      next.splice(target, 0, item);
      return {
        ...current,
        group: { ...current.group, buckets: next },
      };
    });
  };

  const submit = (): void => {
    progress.update((current) => ({
      ...current,
      group: { ...current.group, submitted: true },
    }));
  };

  const revealHint = (level: 1 | 2): void => {
    progress.update((current) => ({
      ...current,
      group: {
        ...current.group,
        hintLevel: Math.max(current.group.hintLevel, level),
      },
    }));
  };

  if (selectedCandidates.length === 0) {
    return (
      <WorkbenchCard data-workbench-card="group">
        <WorkbenchSectionTitle
          eyebrow="第 3 步 · 归并"
          title="先把要点选进篮子"
          description="找点阶段至少选 4 条，再回来分组。"
        />
        <p className="mt-3 rounded-lg border border-dashed border-line px-3 py-2 text-xs leading-5 text-subtle">
          当前还没有已选要点。回到「找点」，从材料候选句里选出你认为的要点句。
        </p>
      </WorkbenchCard>
    );
  }

  return (
    <WorkbenchCard data-workbench-card="group">
      <WorkbenchSectionTitle
        eyebrow="第 3 步 · 归并"
        title="把要点分成组，并给每组一个概括词"
        description="组名优先用材料原词；分组维度跟着材料骨架走，不要按领域自创分类。"
        aside={
          <WorkbenchBadge tone={submitted ? "positive" : "line"}>
            {group.buckets.length} 组 · 未分组 {unassigned.length}
          </WorkbenchBadge>
        }
      />

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <WorkbenchButton
          variant="secondary"
          onClick={() => revealHint(1)}
          disabled={group.hintLevel >= 1}
          data-workbench-action="group-hint-1"
        >
          给我方法提示
        </WorkbenchButton>
        <WorkbenchButton
          variant="secondary"
          onClick={() => revealHint(2)}
          disabled={group.hintLevel < 1 || group.hintLevel >= 2}
          data-workbench-action="group-hint-2"
        >
          再给一步提示
        </WorkbenchButton>
        <span className="text-2xs text-subtle">
          已看 {group.hintLevel}/2
        </span>
      </div>
      {group.hintLevel >= 1 ? (
        <div className="mt-2 space-y-1.5">
          <p className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs leading-5 text-muted">
            {hints[0]}
          </p>
          {group.hintLevel >= 2 ? (
            <p className="rounded-lg border border-mark/30 bg-mark-soft px-3 py-2 text-xs leading-5 text-muted">
              {hints[1]}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink">
              已选要点（{selectedCandidates.length}）
            </p>
            <WorkbenchBadge tone={unassigned.length > 0 ? "warning" : "positive"}>
              {unassigned.length > 0 ? `未分组 ${unassigned.length}` : "全部分组"}
            </WorkbenchBadge>
          </div>
          <div className="mt-1.5 space-y-1.5">
            {selectedCandidates.map((candidate) => {
              const pick = pickByCandidate.get(candidate.candidateId);
              const currentBucketId =
                bucketByCandidate.get(candidate.candidateId) ?? "";
              return (
                <div
                  key={candidate.candidateId}
                  className="rounded-lg border border-line bg-surface-2 px-2.5 py-2"
                >
                  <p className="text-xs leading-5 text-ink">
                    {candidate.quote}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <WorkbenchBadge>
                      {ROLE_LABELS[pick?.role ?? ""] ?? "角色未标"}
                    </WorkbenchBadge>
                    {pick?.manual ? (
                      <WorkbenchBadge tone="mark">自选</WorkbenchBadge>
                    ) : null}
                    <select
                      aria-label="移到分组"
                      value={currentBucketId}
                      onChange={(event) =>
                        moveCandidate(
                          candidate.candidateId,
                          event.target.value || null,
                        )
                      }
                      className="min-h-8 rounded-md border border-line bg-surface px-1.5 text-2xs text-ink focus:border-accent/60"
                    >
                      <option value="">未分组</option>
                      {group.buckets.map((bucket) => (
                        <option key={bucket.bucketId} value={bucket.bucketId}>
                          {bucket.label || "未命名组"}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink">我的分组</p>
            <WorkbenchButton
              variant="secondary"
              onClick={createBucket}
              className="min-h-8 px-2 text-2xs"
              data-workbench-action="create-bucket"
            >
              新建分组
            </WorkbenchButton>
          </div>
          <div className="mt-1.5 space-y-2">
            {group.buckets.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-3 py-2 text-xs leading-5 text-subtle">
                先新建一个组，再把左边的要点移进来。
              </p>
            ) : null}
            {group.buckets.map((bucket, index) => {
              const bucketCandidates = bucket.candidateIds
                .map((candidateId) => candidateById.get(candidateId))
                .filter((candidate): candidate is NonNullable<typeof candidate> =>
                  Boolean(candidate),
                );
              const labelInMaterial =
                shenlunLabelMaterialSupport(bucket.label, materialTexts)
                  .supported;
              return (
                <div
                  key={bucket.bucketId}
                  className="rounded-lg border border-line bg-surface-2 px-2.5 py-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      value={bucket.label}
                      onChange={(event) =>
                        renameBucket(bucket.bucketId, event.target.value)
                      }
                      aria-label={`第 ${index + 1} 组概括词`}
                      className="min-h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-xs text-ink focus:border-accent/60"
                    />
                    <WorkbenchBadge
                      tone={labelInMaterial ? "positive" : "warning"}
                    >
                      {labelInMaterial ? "材料原词" : "材料未出现"}
                    </WorkbenchBadge>
                    <WorkbenchButton
                      variant="ghost"
                      onClick={() => moveBucket(bucket.bucketId, -1)}
                      disabled={index === 0}
                      className="min-h-8 px-1.5 text-2xs"
                      aria-label="上移分组"
                    >
                      ↑
                    </WorkbenchButton>
                    <WorkbenchButton
                      variant="ghost"
                      onClick={() => moveBucket(bucket.bucketId, 1)}
                      disabled={index === group.buckets.length - 1}
                      className="min-h-8 px-1.5 text-2xs"
                      aria-label="下移分组"
                    >
                      ↓
                    </WorkbenchButton>
                    <WorkbenchButton
                      variant="danger"
                      onClick={() => deleteBucket(bucket.bucketId)}
                      className="min-h-8 px-1.5 text-2xs"
                      aria-label="删除分组"
                    >
                      删
                    </WorkbenchButton>
                  </div>
                  {bucketCandidates.length === 0 ? (
                    <p className="mt-1.5 text-2xs text-subtle">
                      把左侧要点移到这一组。
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1">
                      {bucketCandidates.map((candidate) => (
                        <li
                          key={candidate.candidateId}
                          className="flex items-start gap-1.5 text-2xs leading-4 text-muted"
                        >
                          <span className="min-w-0 flex-1">
                            {candidate.quote}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              moveCandidate(candidate.candidateId, null)
                            }
                            className="shrink-0 text-subtle underline decoration-line underline-offset-2 hover:text-negative"
                          >
                            移出
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {labelInMaterial ? null : (
                    <p className="mt-1 text-2xs leading-4 text-warning">
                      概括词最好从本组材料原句里选；自创词容易概括掉关键词。
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <WorkbenchButton
          variant="primary"
          onClick={submit}
          disabled={!canSubmit}
          data-workbench-action="submit-group"
        >
          {submitted ? "更新对照" : "提交归并"}
        </WorkbenchButton>
        {!canSubmit ? (
          <span className="text-2xs text-subtle">
            先把所有已选要点分到至少 3 组，再提交。
          </span>
        ) : null}
      </div>

      {submitted ? (
        <div className="mt-3 space-y-2" data-workbench-group-feedback>
          {mergedBuckets.length > 0 ? (
            <WorkbenchInner className="border-warning/40 bg-warning/10">
              <p className="text-xs font-medium text-warning">
                有分组把多个参考点混在一起
              </p>
              <ul className="mt-1 space-y-1 text-2xs leading-4 text-muted">
                {mergedBuckets.map(({ bucket, pointIds }) => (
                  <li key={bucket.bucketId}>
                    「{bucket.label}」包含：
                    {pointIds
                      .map(
                        (pointId) =>
                          projection.question.points.find(
                            (point) => point.pointId === pointId,
                          )?.label ?? pointId,
                      )
                      .join(" / ")}
                  </li>
                ))}
              </ul>
            </WorkbenchInner>
          ) : null}

          <WorkbenchInner>
            <p className="text-xs font-medium text-ink">和参考归并比一比</p>
            <div className="mt-2 space-y-2">
              {diffs.map((diff, index) => (
                <div
                  key={`${diff.pointId}-${index}`}
                  className="rounded-md border border-line bg-surface px-2 py-1.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <p className="text-xs text-ink">
                      {diff.referenceLabel || "未对应参考点"}
                    </p>
                    <WorkbenchBadge
                      tone={
                        diff.kind === "matched"
                          ? "positive"
                          : diff.kind === "missing"
                            ? "negative"
                            : "warning"
                      }
                    >
                      {kindLabel(diff.kind)}
                    </WorkbenchBadge>
                  </div>
                  <p className="mt-0.5 text-2xs text-subtle">
                    我的组：
                    {diff.userBucketIds.length === 0
                      ? "无"
                      : diff.userBucketIds
                          .map(
                            (bucketId) =>
                              group.buckets.find(
                                (bucket) => bucket.bucketId === bucketId,
                              )?.label ?? bucketId,
                          )
                          .join(" / ")}
                  </p>
                  {diff.missingCandidateIds.length > 0 ? (
                    <p className="mt-1 text-2xs leading-4 text-warning">
                      漏了：{diff.missingCandidateIds
                        .map(
                          (candidateId) =>
                            candidateById.get(candidateId)?.quote ?? candidateId,
                        )
                        .slice(0, 3)
                        .join("；")}
                      {diff.missingCandidateIds.length > 3 ? "…" : ""}
                    </p>
                  ) : null}
                  {diff.extraCandidateIds.length > 0 ? (
                    <p className="mt-1 text-2xs leading-4 text-negative">
                      多/错：
                      {diff.extraCandidateIds
                        .map(
                          (candidateId) =>
                            candidateById.get(candidateId)?.quote ?? candidateId,
                        )
                        .slice(0, 3)
                        .join("；")}
                      {diff.extraCandidateIds.length > 3 ? "…" : ""}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
            {state.find.picks.some((pick) => pick.manual) ? (
              <p className="mt-2 text-2xs leading-4 text-subtle">
                自选要点不参与「和参考归并比一比」，但会保留在分组和成句里。
              </p>
            ) : null}
          </WorkbenchInner>

          <details className="rounded-lg border border-line bg-surface-2 px-3 py-2">
            <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
              看参考骨架（{projection.model.buckets.length} 组）
            </summary>
            <div className="mt-2 space-y-2">
              {projection.model.buckets
                .slice()
                .sort((left, right) => left.order - right.order)
                .map((bucket) => (
                  <div
                    key={bucket.bucketId}
                    className="rounded-md border border-line bg-surface px-2 py-1.5"
                  >
                    <p className="text-xs font-medium text-ink">
                      {bucket.label}
                      <span className="ml-1 text-2xs font-normal text-subtle">
                        {bucket.labelSource === "material"
                          ? "材料原词"
                          : "材料近义提炼"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-2xs leading-4 text-muted">
                      {bucket.rationale}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {bucket.candidateIds.map((candidateId) => (
                        <li
                          key={candidateId}
                          className="text-2xs leading-4 text-subtle"
                        >
                          · {candidateById.get(candidateId)?.quote ?? candidateId}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          </details>
        </div>
      ) : null}
    </WorkbenchCard>
  );
}
