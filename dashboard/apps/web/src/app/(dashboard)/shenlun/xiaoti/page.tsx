import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunSmallStudioSnapshot,
  getShenlunQuestionWorkspaceData,
  getShenlunSmallStudioSnapshot,
  listShenlunSubmittedQuestionKeys,
  type ShenlunMicroDrillSkillKind,
} from "@kg/db";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import type { ShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import {
  XiaotiStudio,
  type XiaotiStudioItem,
  type XiaotiStudioMode,
  type XiaotiStudioStep,
  type XiaotiStudioSummary,
} from "@/components/shenlun/xiaoti/xiaoti-studio";
import { withLearningReader } from "@/lib/learning-db";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { buildShenlunMicroDrillPool } from "@/lib/shenlun-micro-drills";
import {
  isActiveBlueprintGuokao,
  resolveDefaultShenlunProvince,
} from "@/lib/shenlun-province-pref";
import {
  loadShenlunManifest,
  loadShenlunUnifiedQuestion,
} from "@/lib/shenlun2-projection";
import {
  isShenlunShortReviewTitle,
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
} from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "小题专项 · 申论工坊",
  description:
    "江浙粤 44 道小题写前精拆与 3 分钟微训：30 秒审题切块、句级透视镜排雷、归并定类拼装，一键带入工坊成文。",
};

export const instant = false;

let cachedMicroDrillPool: {
  key: string;
  pool: ReturnType<typeof buildShenlunMicroDrillPool>;
} | null = null;

function getCachedMicroDrillPool(
  manifest: ReturnType<typeof readShenlunMethodModelManifest>["data"],
): ReturnType<typeof buildShenlunMicroDrillPool> {
  const key = `${manifest?.builtAt ?? "none"}:${manifest?.counts.models ?? 0}`;
  if (cachedMicroDrillPool && cachedMicroDrillPool.key === key) {
    return cachedMicroDrillPool.pool;
  }
  const loadedModels: ShenlunMethodModel[] = [];
  for (const entry of manifest?.models ?? []) {
    const res = readShenlunMethodModel(entry.paperId, entry.questionId);
    if (res.data) loadedModels.push(res.data.model);
  }
  const pool = buildShenlunMicroDrillPool(loadedModels);
  cachedMicroDrillPool = { key, pool };
  return pool;
}

export default async function ShenlunXiaotiRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, { manifest, error }] = await Promise.all([
    searchParams,
    loadShenlunManifest(),
  ]);

  if (!manifest) {
    return (
      <Panel title="小题题库未就绪">
        <EmptyState
          title="还没有可训练的小题"
          description={
            <span>
              {error ?? "题库未构建。"}
              <br />
              请先运行{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-xs text-ink">
                {SHENLUN_BANK_BUILD_COMMAND}
              </code>
              ，然后刷新本页。
            </span>
          }
        />
      </Panel>
    );
  }

  const modelManifest = readShenlunMethodModelManifest();
  const modelKeySet = new Set(
    modelManifest.data?.models.map((m) => m.questionKey) ?? [],
  );

  // 仅向前端传轻量题单与微练池，避免把全部 32 份完整 method-models 一次性序列化进 RSC
  const smallQuestions = manifest.questions
    .filter((q) => q.questionType !== "综合写作")
    .sort(
      (a, b) =>
        Number(modelKeySet.has(b.questionKey)) -
          Number(modelKeySet.has(a.questionKey)) ||
        b.year - a.year ||
        a.ordinal - b.ordinal,
    );

  const summaries: XiaotiStudioSummary[] = smallQuestions.map((q) => ({
    questionKey: q.questionKey,
    paperId: q.paperId,
    questionId: q.questionKey.split("/")[1] ?? "q1",
    ordinal: q.ordinal,
    year: q.year,
    province: q.province,
    provinceLabel: shenlunPaperProvinceDisplay(q.province, q.paperId),
    questionType: q.questionType,
    isShortReview: isShenlunShortReviewTitle(q.title),
    title: q.title,
    hasMethodModel: modelKeySet.has(q.questionKey),
  }));

  const microDrillPool = getCachedMicroDrillPool(modelManifest.data);

  const requestedType =
    typeof params.type === "string" ? params.type : "all";
  const initialProvinceFilter = resolveDefaultShenlunProvince(params.province);

  const requestedKey =
    typeof params.question === "string" &&
    summaries.some((s) => s.questionKey === params.question)
      ? params.question
      : (summaries.find((s) => {
          if (!matchesShenlunTrackFilter(s, initialProvinceFilter)) {
            return false;
          }
          if (requestedType === "浙江短评") return s.isShortReview;
          if (requestedType !== "all") return s.questionType === requestedType;
          return true;
        })?.questionKey ?? summaries[0]?.questionKey);

  const [initialPaperId, initialQuestionId] = requestedKey
    ? requestedKey.split("/")
    : [];

  const initialLoaded =
    initialPaperId && initialQuestionId
      ? await loadShenlunUnifiedQuestion(initialPaperId, initialQuestionId)
      : { data: null, error: null };

  if (!initialLoaded.data || summaries.length === 0) {
    return (
      <Panel title="小题数据未就绪">
        <EmptyState
          title="无法加载首道小题"
          description={
            <span>
              {initialLoaded.error ?? "请确认题库已构建后刷新。"}
            </span>
          }
        />
      </Panel>
    );
  }

  const initialQuestion = initialLoaded.data;

  const { snapshot, initialWorkspace, submittedKeys } = withLearningReader(
    (db) => {
      const snap = getShenlunSmallStudioSnapshot(db);
      const submitted = listShenlunSubmittedQuestionKeys(db);
      const workspace = getShenlunQuestionWorkspaceData(
        db,
        initialQuestion.questionKey,
        initialQuestion.paperId,
      );
      return {
        snapshot: snap,
        initialWorkspace: workspace,
        submittedKeys: submitted,
      };
    },
    {
      snapshot: emptyShenlunSmallStudioSnapshot(),
      initialWorkspace: {
        questionKey: initialQuestion.questionKey,
        draft: null,
        attempts: [],
        reviewsByAttempt: {},
        aiFeedbackByAttempt: {},
        annotations: [],
        paperAnnotations: [],
        smallWork: null,
        essayWork: null,
        activePaperSession: null,
      },
      submittedKeys: [],
    },
  );

  const initialItem: XiaotiStudioItem = {
    question: initialQuestion,
    workspace: initialWorkspace,
  };

  const rawStep = typeof params.step === "string" ? params.step : "audit";
  const initialStep: XiaotiStudioStep =
    rawStep === "find" || rawStep === "group" ? rawStep : "audit";
  const initialMode: XiaotiStudioMode =
    params.mode === "micro-drill" ? "micro-drill" : "four-step";
  const rawSkill = typeof params.skill === "string" ? params.skill : "";
  const initialSkill: ShenlunMicroDrillSkillKind | undefined =
    rawSkill === "trap-hunt" ||
    rawSkill === "compress" ||
    rawSkill === "grouping" ||
    rawSkill === "gongwen-format"
      ? rawSkill
      : undefined;
  const isGuokaoBlueprint = isActiveBlueprintGuokao();

  return (
    <XiaotiStudio
      summaries={summaries}
      initialItem={initialItem}
      initialSubmittedKeys={submittedKeys}
      initialSnapshot={snapshot}
      microDrillPool={microDrillPool}
      initialStep={initialStep}
      initialMode={initialMode}
      initialSkill={initialSkill}
      initialTypeFilter={requestedType}
      initialProvinceFilter={initialProvinceFilter}
      isGuokaoBlueprint={isGuokaoBlueprint}
    />
  );
}
