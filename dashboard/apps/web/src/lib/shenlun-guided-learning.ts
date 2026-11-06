/**
 * 申论方法论 · 真题带做本机状态（M23.1）
 *
 * 客户端安全纯函数层：不 import `server-only` / `node:fs`，不直接读 localStorage。
 *
 * 存储 key：`kg:shenlun-method-guide:v1`（唯一，按 guideId 分条目）
 *
 * 边界：
 *  - 不写 `kg:shenlun:v1`（正式作答）、不写 `kg:tutorial:v1:shenlun-fangfa`（已读/自测）；
 *  - 不产生正确率、掌握度、预测分或能力评分；
 *  - guide 版本变化后旧数据不混入当前进度，也不在读取时删除；
 *  - 损坏 JSON / 错误类型 / 超限数据逐条回退，不阻断阅读。
 */
import type {
  ShenlunGuideDefinition,
  ShenlunGuideStep,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";

export const SHENLUN_GUIDED_SCHEMA_VERSION = 1;
/** 与 guided-practice.ts 保持一致；这里再导出一次，避免客户端 import 服务端模块。 */
export const SHENLUN_GUIDED_STORAGE_KEY = "kg:shenlun-method-guide:v1";

export const SHENLUN_GUIDED_DRAFT_LIMIT = 2000;
export const SHENLUN_GUIDED_GUIDE_LIMIT = 32;
export const SHENLUN_GUIDED_STEP_LIMIT = 16;
export const SHENLUN_GUIDED_HINT_MAX = 2;

export interface ShenlunGuidedStepState {
  /** 客观步骤：已选选项 / 排序项 id 顺序 */
  selection: string[];
  submitted: boolean;
  /** 仅客观步骤；draft 恒为 null */
  correct: boolean | null;
  draft: string;
  /** 0 = 未看，1 = 方法提示，2 = 范围提示 */
  hintLevel: number;
  evidenceRevealed: boolean;
  sampleRevealed: boolean;
}

export interface ShenlunGuidedGuideState {
  guideId: string;
  guideVersion: string;
  questionKey: string;
  stepIndex: number;
  steps: Record<string, ShenlunGuidedStepState>;
  startedAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface ShenlunGuidedStore {
  schemaVersion: typeof SHENLUN_GUIDED_SCHEMA_VERSION;
  guides: Record<string, ShenlunGuidedGuideState>;
}

export type ShenlunGuidedGuideStatus =
  | "not-started"
  | "in-progress"
  | "completed"
  | "stale";

export function emptyShenlunGuidedStore(): ShenlunGuidedStore {
  return { schemaVersion: SHENLUN_GUIDED_SCHEMA_VERSION, guides: {} };
}

// ---------------------------------------------------------------------------
// 容错读取
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stringArray(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (!result.includes(trimmed)) result.push(trimmed);
    if (result.length >= limit) break;
  }
  return result;
}

function clampText(value: unknown, limit: number): string {
  if (typeof value !== "string") return "";
  return value.slice(0, limit);
}

function parseStepState(value: unknown): ShenlunGuidedStepState | null {
  if (!isRecord(value)) return null;
  const submitted = value.submitted === true;
  const correct =
    typeof value.correct === "boolean" ? value.correct : submitted ? false : null;
  const hintLevel = finiteNumber(value.hintLevel);
  return {
    selection: stringArray(value.selection, 16),
    submitted,
    correct,
    draft: clampText(value.draft, SHENLUN_GUIDED_DRAFT_LIMIT),
    hintLevel: clamp(hintLevel ?? 0, 0, SHENLUN_GUIDED_HINT_MAX),
    evidenceRevealed: value.evidenceRevealed === true,
    sampleRevealed: value.sampleRevealed === true,
  };
}

function parseGuideState(value: unknown): ShenlunGuidedGuideState | null {
  if (!isRecord(value)) return null;
  const guideId = typeof value.guideId === "string" ? value.guideId.trim() : "";
  const guideVersion =
    typeof value.guideVersion === "string" ? value.guideVersion.trim() : "";
  const questionKey =
    typeof value.questionKey === "string" ? value.questionKey.trim() : "";
  if (!guideId || !guideVersion || !questionKey) return null;

  const steps: Record<string, ShenlunGuidedStepState> = {};
  if (isRecord(value.steps)) {
    let count = 0;
    for (const [stepId, rawStep] of Object.entries(value.steps)) {
      if (count >= SHENLUN_GUIDED_STEP_LIMIT) break;
      if (stepId.trim().length === 0) continue;
      const step = parseStepState(rawStep);
      if (!step) continue;
      steps[stepId] = step;
      count += 1;
    }
  }

  const startedAt = finiteNumber(value.startedAt) ?? Date.now();
  const updatedAt = finiteNumber(value.updatedAt) ?? startedAt;
  const completedAt = finiteNumber(value.completedAt);
  const stepIndex = finiteNumber(value.stepIndex);

  return {
    guideId,
    guideVersion,
    questionKey,
    stepIndex: clamp(stepIndex ?? 0, 0, SHENLUN_GUIDED_STEP_LIMIT - 1),
    steps,
    startedAt,
    updatedAt,
    completedAt,
  };
}

/** 损坏 JSON、错误类型、超大数据都回退成空 store；不抛出。 */
export function parseShenlunGuidedStore(
  raw: string | null | undefined,
): ShenlunGuidedStore {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return emptyShenlunGuidedStore();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyShenlunGuidedStore();
  }
  if (!isRecord(parsed)) return emptyShenlunGuidedStore();
  if (parsed.schemaVersion !== SHENLUN_GUIDED_SCHEMA_VERSION) {
    return emptyShenlunGuidedStore();
  }
  const guides: Record<string, ShenlunGuidedGuideState> = {};
  if (isRecord(parsed.guides)) {
    let count = 0;
    for (const rawGuide of Object.values(parsed.guides)) {
      if (count >= SHENLUN_GUIDED_GUIDE_LIMIT) break;
      const guide = parseGuideState(rawGuide);
      if (!guide) continue;
      guides[guide.guideId] = guide;
      count += 1;
    }
  }
  return { schemaVersion: SHENLUN_GUIDED_SCHEMA_VERSION, guides };
}

export function serializeShenlunGuidedStore(store: ShenlunGuidedStore): string {
  return JSON.stringify(store);
}

// ---------------------------------------------------------------------------
// 查询 / 创建
// ---------------------------------------------------------------------------

export function getShenlunGuidedGuideState(
  store: ShenlunGuidedStore,
  guide: Pick<ShenlunGuideDefinition, "guideId" | "guideVersion">,
): { state: ShenlunGuidedGuideState | null; staleVersion: boolean } {
  const state = store.guides[guide.guideId] ?? null;
  if (!state) return { state: null, staleVersion: false };
  if (state.guideVersion !== guide.guideVersion) {
    return { state: null, staleVersion: true };
  }
  return { state, staleVersion: false };
}

export function getShenlunGuidedGuideStatus(
  store: ShenlunGuidedStore,
  guide: Pick<ShenlunGuideDefinition, "guideId" | "guideVersion">,
): ShenlunGuidedGuideStatus {
  const { state, staleVersion } = getShenlunGuidedGuideState(store, guide);
  if (staleVersion) return "stale";
  if (!state) return "not-started";
  if (state.completedAt !== null) return "completed";
  return "in-progress";
}

export function countCompletedShenlunGuides(
  store: ShenlunGuidedStore,
  guides: readonly Pick<
    ShenlunGuideDefinition,
    "guideId" | "guideVersion" | "steps"
  >[],
): number {
  return guides.filter(
    (guide) =>
      guide.steps.length > 0 &&
      getShenlunGuidedGuideStatus(store, guide) === "completed",
  ).length;
}

export function countInProgressShenlunGuides(
  store: ShenlunGuidedStore,
  guides: readonly Pick<
    ShenlunGuideDefinition,
    "guideId" | "guideVersion" | "steps"
  >[],
): number {
  return guides.filter(
    (guide) =>
      guide.steps.length > 0 &&
      getShenlunGuidedGuideStatus(store, guide) === "in-progress",
  ).length;
}

export function createShenlunGuidedGuideState(
  guide: Pick<ShenlunGuideDefinition, "guideId" | "guideVersion" | "questionKey">,
  now: number,
): ShenlunGuidedGuideState {
  return {
    guideId: guide.guideId,
    guideVersion: guide.guideVersion,
    questionKey: guide.questionKey,
    stepIndex: 0,
    steps: {},
    startedAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

export function emptyStepState(): ShenlunGuidedStepState {
  return {
    selection: [],
    submitted: false,
    correct: null,
    draft: "",
    hintLevel: 0,
    evidenceRevealed: false,
    sampleRevealed: false,
  };
}

function updateStep(
  state: ShenlunGuidedGuideState,
  stepId: string,
  updater: (step: ShenlunGuidedStepState) => ShenlunGuidedStepState,
  now: number,
): ShenlunGuidedGuideState {
  const current = state.steps[stepId] ?? emptyStepState();
  return {
    ...state,
    steps: { ...state.steps, [stepId]: updater(current) },
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// 客观步骤
// ---------------------------------------------------------------------------

/** 只保留该步骤真实存在的选项/排序项，避免旧数据或伪造 key 混入。 */
export function sanitizeShenlunGuidedSelection(
  step: ShenlunGuideStep,
  selection: readonly string[],
): string[] {
  if (step.kind === "single" || step.kind === "multiple") {
    const keys = new Set(step.options.map((option) => option.key));
    const result: string[] = [];
    for (const key of selection) {
      if (!keys.has(key) || result.includes(key)) continue;
      result.push(key);
    }
    return step.kind === "single" ? result.slice(0, 1) : result;
  }
  if (step.kind === "sort") {
    const ids = new Set(step.items.map((item) => item.id));
    const result: string[] = [];
    for (const id of selection) {
      if (!ids.has(id) || result.includes(id)) continue;
      result.push(id);
    }
    return result;
  }
  return [];
}

export function isShenlunGuidedSelectionCorrect(
  step: ShenlunGuideStep,
  selection: readonly string[],
  allItemIds?: readonly string[],
): boolean {
  if (step.kind === "single") {
    return selection.length === 1 && selection[0] === step.answer;
  }
  if (step.kind === "multiple") {
    const expected = new Set(step.answers);
    if (selection.length !== expected.size) return false;
    return selection.every((key) => expected.has(key));
  }
  if (step.kind === "sort") {
    const expected = step.correctOrder;
    if (selection.length !== expected.length) return false;
    if (allItemIds && selection.length !== allItemIds.length) return false;
    return selection.every((id, index) => id === expected[index]);
  }
  return false;
}

export function setShenlunGuidedSelection(
  state: ShenlunGuidedGuideState,
  step: ShenlunGuideStep,
  selection: readonly string[],
  now: number,
): ShenlunGuidedGuideState {
  const sanitized = sanitizeShenlunGuidedSelection(step, selection);
  return updateStep(
    state,
    step.stepId,
    (current) => ({ ...current, selection: sanitized }),
    now,
  );
}

export function submitShenlunGuidedStep(
  state: ShenlunGuidedGuideState,
  step: ShenlunGuideStep,
  selection: readonly string[],
  now: number,
): ShenlunGuidedGuideState {
  if (step.kind === "draft") return state;
  const sanitized = sanitizeShenlunGuidedSelection(step, selection);
  const correct = isShenlunGuidedSelectionCorrect(
    step,
    sanitized,
    step.kind === "sort" ? step.items.map((item) => item.id) : undefined,
  );
  return updateStep(
    state,
    step.stepId,
    (current) => ({
      ...current,
      selection: sanitized,
      submitted: true,
      correct,
    }),
    now,
  );
}

// ---------------------------------------------------------------------------
// 开放步骤
// ---------------------------------------------------------------------------

export function setShenlunGuidedDraft(
  state: ShenlunGuidedGuideState,
  stepId: string,
  text: string,
  now: number,
): ShenlunGuidedGuideState {
  const draft = text.slice(0, SHENLUN_GUIDED_DRAFT_LIMIT);
  return updateStep(
    state,
    stepId,
    (current) => ({ ...current, draft }),
    now,
  );
}

// ---------------------------------------------------------------------------
// 揭示
// ---------------------------------------------------------------------------

export function revealShenlunGuidedHint(
  state: ShenlunGuidedGuideState,
  stepId: string,
  level: number,
  now: number,
): ShenlunGuidedGuideState {
  const target = clamp(Math.floor(level), 0, SHENLUN_GUIDED_HINT_MAX);
  return updateStep(
    state,
    stepId,
    (current) => ({
      ...current,
      hintLevel: Math.max(current.hintLevel, target),
    }),
    now,
  );
}

export function revealShenlunGuidedEvidence(
  state: ShenlunGuidedGuideState,
  stepId: string,
  now: number,
): ShenlunGuidedGuideState {
  return updateStep(
    state,
    stepId,
    (current) => ({ ...current, evidenceRevealed: true }),
    now,
  );
}

export function revealShenlunGuidedSample(
  state: ShenlunGuidedGuideState,
  stepId: string,
  now: number,
): ShenlunGuidedGuideState {
  return updateStep(
    state,
    stepId,
    (current) => ({ ...current, sampleRevealed: true }),
    now,
  );
}

// ---------------------------------------------------------------------------
// 步骤推进 / 完成
// ---------------------------------------------------------------------------

export function isShenlunGuidedStepAttempted(
  step: Pick<ShenlunGuideStep, "stepId" | "kind">,
  state: ShenlunGuidedStepState | null | undefined,
): boolean {
  if (!state) return false;
  if (step.kind === "draft") return state.draft.trim().length > 0;
  return state.submitted;
}

/** 页面顶部的「带做 x/y 步」：draft 按正文是否有内容判定。 */
export function countAttemptedShenlunGuidedSteps(
  steps: readonly Pick<ShenlunGuideStep, "stepId" | "kind">[],
  state: ShenlunGuidedGuideState | null | undefined,
): number {
  if (!state) return 0;
  return steps.filter((step) =>
    isShenlunGuidedStepAttempted(step, state.steps[step.stepId]),
  ).length;
}

export interface ShenlunGuidedPageProgress {
  completed: number;
  total: number;
  inProgress: boolean;
  done: boolean;
}

/**
 * 本页带做进度：
 * - 逐项用 isShenlunGuidedStepAttempted 判定（draft 看内容，不只看 submitted）；
 * - completedAt 非空时，completed 至少等于 total，避免旧数据/边界状态显示 1/2 已完成。
 */
export function summarizeShenlunGuidedPageProgress(
  steps: readonly Pick<ShenlunGuideStep, "stepId" | "kind">[],
  state: ShenlunGuidedGuideState | null | undefined,
): ShenlunGuidedPageProgress {
  const total = steps.length;
  if (!state) {
    return { completed: 0, total, inProgress: false, done: false };
  }
  const done = state.completedAt !== null;
  const attempted = countAttemptedShenlunGuidedSteps(steps, state);
  return {
    completed: done ? total : Math.min(attempted, total),
    total,
    inProgress: !done,
    done,
  };
}

export function isShenlunGuidedGuideComplete(
  guide: Pick<ShenlunGuideDefinition, "steps">,
  state: ShenlunGuidedGuideState | null | undefined,
): boolean {
  if (!state || guide.steps.length === 0) return false;
  return guide.steps.every((step) =>
    isShenlunGuidedStepAttempted(step, state.steps[step.stepId]),
  );
}

export function completeShenlunGuidedGuideIfDone(
  state: ShenlunGuidedGuideState,
  guide: Pick<ShenlunGuideDefinition, "steps">,
  now: number,
): ShenlunGuidedGuideState {
  if (state.completedAt !== null) return state;
  if (!isShenlunGuidedGuideComplete(guide, state)) return state;
  return { ...state, completedAt: now, updatedAt: now };
}

export function goToShenlunGuidedStep(
  state: ShenlunGuidedGuideState,
  guide: Pick<ShenlunGuideDefinition, "steps">,
  index: number,
): ShenlunGuidedGuideState {
  const max = Math.max(0, guide.steps.length - 1);
  return { ...state, stepIndex: clamp(Math.floor(index), 0, max) };
}

export function nextShenlunGuidedStep(
  state: ShenlunGuidedGuideState,
  guide: Pick<ShenlunGuideDefinition, "steps">,
): ShenlunGuidedGuideState {
  return goToShenlunGuidedStep(state, guide, state.stepIndex + 1);
}

export function previousShenlunGuidedStep(
  state: ShenlunGuidedGuideState,
  guide: Pick<ShenlunGuideDefinition, "steps">,
): ShenlunGuidedGuideState {
  return goToShenlunGuidedStep(state, guide, state.stepIndex - 1);
}

export function setShenlunGuidedGuideState(
  store: ShenlunGuidedStore,
  state: ShenlunGuidedGuideState,
): ShenlunGuidedStore {
  return {
    ...store,
    guides: { ...store.guides, [state.guideId]: state },
  };
}

/** 只清当前 guide；其他 guide、阅读、自测、正式作答都不动。 */
export function resetShenlunGuidedGuide(
  store: ShenlunGuidedStore,
  guideId: string,
): ShenlunGuidedStore {
  const guides = { ...store.guides };
  delete guides[guideId];
  return { ...store, guides };
}

// ---------------------------------------------------------------------------
// 目录投影
// ---------------------------------------------------------------------------

export type ShenlunGuidedPageFlag =
  | "planned"
  | "available"
  | "in-progress"
  | "completed"
  | "stale";

export interface ShenlunGuidedCatalogNext {
  guideId: string;
  methodPageId: string;
  blockId: string;
  title: string;
  stepIndex: number;
  totalSteps: number;
  label: string;
}

export interface ShenlunGuidedCatalogView {
  total: number;
  available: number;
  completed: number;
  inProgress: number;
  byPageId: Record<string, ShenlunGuidedPageFlag>;
  next: ShenlunGuidedCatalogNext | null;
}

function flagFor(
  store: ShenlunGuidedStore,
  guide: Pick<ShenlunGuideDefinition, "guideId" | "guideVersion" | "steps">,
): ShenlunGuidedPageFlag {
  if (guide.steps.length === 0) return "planned";
  const status = getShenlunGuidedGuideStatus(store, guide);
  if (status === "stale") return "stale";
  if (status === "completed") return "completed";
  if (status === "in-progress") return "in-progress";
  return "available";
}

/**
 * `/shenlun/method` 的目录投影：
 *  - `completed` / `total` 用于「真题带做 x/7」；
 *  - `byPageId` 用于每节徽标；未接入的 guide 显示 planned，不冒充完成；
 *  - `next` 优先「带做中」，其次第一未开始，最后已完成的第一节。
 */
export function buildShenlunGuidedCatalog(
  store: ShenlunGuidedStore,
  guides: readonly ShenlunGuideDefinition[],
): ShenlunGuidedCatalogView {
  const byPageId: Record<string, ShenlunGuidedPageFlag> = {};
  const nextCandidates: Array<{
    guide: ShenlunGuideDefinition;
    flag: ShenlunGuidedPageFlag;
    stepIndex: number;
  }> = [];
  let available = 0;
  let completed = 0;
  let inProgress = 0;

  for (const guide of guides) {
    const flag = flagFor(store, guide);
    byPageId[guide.methodPageId] = flag;
    if (guide.steps.length === 0) continue;
    available += 1;
    if (flag === "completed") completed += 1;
    if (flag === "in-progress") inProgress += 1;
    if (flag === "in-progress" || flag === "available") {
      const { state } = getShenlunGuidedGuideState(store, guide);
      nextCandidates.push({
        guide,
        flag,
        stepIndex: state?.stepIndex ?? 0,
      });
    }
  }

  const primary =
    nextCandidates.find((entry) => entry.flag === "in-progress") ??
    nextCandidates.find((entry) => entry.flag === "available") ??
    null;

  return {
    total: guides.length,
    available,
    completed,
    inProgress,
    byPageId,
    next: primary
      ? {
          guideId: primary.guide.guideId,
          methodPageId: primary.guide.methodPageId,
          blockId: primary.guide.blockId,
          title: primary.guide.title,
          stepIndex: primary.stepIndex,
          totalSteps: primary.guide.steps.length,
          label: primary.flag === "in-progress" ? "继续带做" : "开始带做",
        }
      : null,
  };
}
