"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { ShenlunWorkbenchProjection } from "@/lib/shenlun-method-workbench";
import {
  SHENLUN_WORKBENCH_STAGES,
  SHENLUN_WORKBENCH_STAGE_LABELS,
  isShenlunWorkbenchStageComplete,
} from "@/lib/shenlun-method-workbench-learning";
import { useShenlunWorkbench } from "@/components/shenlun/use-shenlun-workbench";
import { useShenlunAnnotations } from "@/components/shenlun/use-shenlun-annotations";
import { ShenlunMaterialReader } from "@/components/shenlun/shenlun-material-reader";
import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchCard,
  WorkbenchInner,
  WorkbenchSaveBadge,
  WorkbenchStageNav,
} from "@/components/shenlun/method-workbench/workbench-ui";
import { StageAudit } from "@/components/shenlun/method-workbench/stage-audit";
import { StageFind } from "@/components/shenlun/method-workbench/stage-find";
import { StageGroup } from "@/components/shenlun/method-workbench/stage-group";
import { StageWrite } from "@/components/shenlun/method-workbench/stage-write";
import { StageReview } from "@/components/shenlun/method-workbench/stage-review";

function formatBuiltAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

const METHOD_PAGE_BY_TYPE: Record<
  string,
  { pageId: string; label: string }
> = {
  归纳概括: { pageId: "slm-06", label: "归纳概括" },
  综合分析: { pageId: "slm-07", label: "综合分析" },
  提出对策: { pageId: "slm-08", label: "提出对策" },
  公文写作: { pageId: "slm-09", label: "公文写作" },
};

function methodPageFor(questionType: string): {
  pageId: string;
  label: string;
} {
  return (
    METHOD_PAGE_BY_TYPE[questionType] ?? {
      pageId: "slm-06",
      label: questionType || "方法",
    }
  );
}

export function ShenlunWorkbench({
  projection,
}: {
  projection: ShenlunWorkbenchProjection;
}) {
  const progress = useShenlunWorkbench(
    projection.question.questionKey,
    projection.methodVersion,
  );
  const annotationController = useShenlunAnnotations(
    projection.question.questionKey,
  );
  const methodPage = methodPageFor(projection.question.questionType);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const stageIndex = SHENLUN_WORKBENCH_STAGES.indexOf(progress.state.stage);
  const currentStage = progress.state.stage;
  const stageComplete = isShenlunWorkbenchStageComplete(
    progress.state,
    currentStage,
  );
  const nextStage =
    stageIndex >= 0 && stageIndex < SHENLUN_WORKBENCH_STAGES.length - 1
      ? SHENLUN_WORKBENCH_STAGES[stageIndex + 1]
      : null;
  const previousStage = stageIndex > 0 ? SHENLUN_WORKBENCH_STAGES[stageIndex - 1] : null;
  const sectionRef = useRef<HTMLElement | null>(null);

  const selectedParagraphIds = useMemo(() => {
    if (
      currentStage !== "find" &&
      currentStage !== "group" &&
      currentStage !== "write"
    ) {
      return [];
    }
    const candidateIds = new Set(
      progress.state.find.picks.map((pick) => pick.candidateId),
    );
    return [
      ...new Set(
        projection.model.candidates
          .filter((candidate) => candidateIds.has(candidate.candidateId))
          .map((candidate) => candidate.paragraphId),
      ),
    ];
  }, [currentStage, progress.state.find.picks, projection.model.candidates]);

  const reviewEvidenceParagraphIds = useMemo(
    () =>
      currentStage === "review"
        ? [
            ...new Set(
              projection.question.points.flatMap((point) =>
                point.evidence.map((evidence) => evidence.paragraphId),
              ),
            ),
          ]
        : [],
    [currentStage, projection.question.points],
  );

  return (
    <section
      ref={sectionRef}
      className="space-y-3"
      data-shenlun-workbench
      data-workbench-ready={progress.ready ? "1" : "0"}
    >
      <header className="rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/shenlun/method/${methodPage.pageId}`}
              prefetch={false}
              className="text-2xs text-muted underline decoration-line underline-offset-4 hover:text-accent"
            >
              ← 回到{methodPage.label}方法页
            </Link>
            <p className="mt-1 text-2xs tracking-wide text-accent">
              小题方法工作台 · 半独立练习
            </p>
            <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-ink">
              {projection.question.title}
            </h1>
            <p className="mt-1 text-xs leading-5 text-muted">
              {projection.question.paperTitle} · 第{" "}
              {projection.question.ordinal} 题 ·{" "}
              {projection.question.questionType}
              {projection.question.maxScore !== null
                ? ` · ${projection.question.maxScore} 分`
                : ""}
              {projection.question.wordLimit
                ? ` · ${projection.question.wordLimit.label}`
                : ""}
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              方法模型 {projection.methodVersion} · 题库版本{" "}
              <span className="num">
                {projection.questionHash.slice(0, 12)}…
              </span>{" "}
              · 共 5 个阶段
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 text-right">
            <p className="text-xs text-muted num">
              第 {stageIndex + 1} / {SHENLUN_WORKBENCH_STAGES.length} 阶段
            </p>
            <WorkbenchSaveBadge progress={progress} />
            <WorkbenchButton
              variant="ghost"
              onClick={() => setConfirmingReset(true)}
              className="min-h-8 px-2 text-2xs"
              data-workbench-action="open-reset"
            >
              重新开始
            </WorkbenchButton>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="工作台阶段进度"
          aria-valuemin={1}
          aria-valuemax={SHENLUN_WORKBENCH_STAGES.length}
          aria-valuenow={stageIndex + 1}
          className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className="h-full bg-accent transition-[width] motion-reduce:transition-none"
            style={{
              width: `${((stageIndex + 1) / SHENLUN_WORKBENCH_STAGES.length) * 100}%`,
            }}
          />
        </div>

        {progress.staleVersion ? (
          <p className="mt-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-2xs leading-4 text-warning">
            本机存有旧版本的工作台进度：版本已更新，旧进度不混入本次；首次操作会覆盖旧记录。
          </p>
        ) : null}
        {progress.storageError ? (
          <p className="mt-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-2xs leading-4 text-warning">
            {progress.storageError}
          </p>
        ) : null}
      </header>

      {confirmingReset ? (
        <div
          data-workbench-reset-confirm
          className="rounded-lg border border-negative/40 bg-negative/5 px-3 py-2"
        >
          <p className="text-xs leading-5 text-ink">
            重新开始只清空当前题的工作台阶段、草稿和复盘记录；阅读进度、批注、自测和正式作答都不受影响。
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <WorkbenchButton
              variant="danger"
              onClick={() => {
                progress.reset();
                setConfirmingReset(false);
                progress.setStage("audit");
              }}
              data-workbench-action="confirm-reset"
            >
              确认重新开始
            </WorkbenchButton>
            <WorkbenchButton
              variant="secondary"
              onClick={() => setConfirmingReset(false)}
            >
              取消
            </WorkbenchButton>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] 2xl:items-start">
        <div className="order-2 min-w-0 2xl:order-1 2xl:sticky 2xl:top-20 2xl:max-h-[calc(100dvh-6rem)] 2xl:overflow-y-auto 2xl:pr-1">
          <WorkbenchCard className="p-0 sm:p-0">
            <div className="border-b border-line px-3 py-2 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h2 className="text-sm font-semibold text-ink">给定资料</h2>
                <span className="text-2xs text-subtle">
                  {projection.question.materials.length} 份 · 默认全文
                </span>
              </div>
            </div>
            <div className="p-3 sm:p-4">
              <ShenlunMaterialReader
                materials={projection.question.materials}
                focusParagraphIds={selectedParagraphIds}
                evidenceParagraphIds={reviewEvidenceParagraphIds}
                showEvidenceLegend={currentStage === "review"}
                defaultShowParagraphNumbers
                annotationController={annotationController}
                annotationPresentation="auto"
              />
            </div>
          </WorkbenchCard>
        </div>

        <div className="order-1 min-w-0 space-y-3 2xl:order-2">
          <WorkbenchInner>
            <div className="flex flex-wrap items-baseline justify-between gap-1.5">
              <p className="text-2xs text-accent">
                题干 · 第 {projection.question.ordinal} 题 ·{" "}
                {projection.question.questionType}
              </p>
              <span className="text-2xs text-subtle num">
                {projection.question.maxScore !== null
                  ? `${projection.question.maxScore} 分`
                  : "分值未标注"}
                {projection.question.wordLimit
                  ? ` · ${projection.question.wordLimit.label}`
                  : ""}
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 text-ink">
              {projection.question.prompt}
            </p>
            {projection.question.requirements.length > 0 ? (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted">
                {projection.question.requirements.map((requirement) => (
                  <li key={requirement}>{requirement}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-1.5 text-2xs text-subtle">
              {projection.question.paperTitle} ·{" "}
              {projection.question.source.volume} ·{" "}
              {projection.question.source.sourceQuestionLabel}
            </p>
          </WorkbenchInner>

          <WorkbenchStageNav state={progress.state} onChange={progress.setStage} />

          {currentStage === "audit" ? (
            <StageAudit
              projection={projection}
              state={progress.state}
              progress={progress}
            />
          ) : null}
          {currentStage === "find" ? (
            <StageFind
              projection={projection}
              state={progress.state}
              progress={progress}
            />
          ) : null}
          {currentStage === "group" ? (
            <StageGroup
              projection={projection}
              state={progress.state}
              progress={progress}
            />
          ) : null}
          {currentStage === "write" ? (
            <StageWrite
              projection={projection}
              state={progress.state}
              progress={progress}
            />
          ) : null}
          {currentStage === "review" ? (
            <StageReview
              projection={projection}
              state={progress.state}
              progress={progress}
            />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <WorkbenchButton
                variant="secondary"
                onClick={() => previousStage && progress.setStage(previousStage)}
                disabled={previousStage === null}
                data-workbench-action="previous-stage"
              >
                上一步
              </WorkbenchButton>
              <WorkbenchButton
                variant="primary"
                onClick={() => nextStage && progress.setStage(nextStage)}
                disabled={!stageComplete || nextStage === null}
                data-workbench-action="next-stage"
              >
                下一步
              </WorkbenchButton>
              {!stageComplete && nextStage !== null ? (
                <span className="text-2xs text-subtle">
                  先完成本阶段，再继续。
                </span>
              ) : null}
            </div>
            <WorkbenchBadge>
              当前：{SHENLUN_WORKBENCH_STAGE_LABELS[currentStage]}
            </WorkbenchBadge>
          </div>

          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-2xs leading-4 text-subtle">
            <p>
              方法模型只存教学脚本；题干、材料、参考答案与采分点来自题库。模型构建于{" "}
              {formatBuiltAt(projection.methodBuiltAt)}，rubric{" "}
              {projection.rubricVersion}。
            </p>
            <p className="mt-1">
              工作台进度只存本机 <code>kg:shenlun-method-workbench:v1</code>
              ；不生成正式作答，不计分，不写错题本。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
