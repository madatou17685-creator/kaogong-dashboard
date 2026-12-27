/**
 * 题库 RSC / API 服务端查询层（强制数据层防剧透）
 *
 * - 只读访问 learning.db（文件不存在时不创建空库）；
 * - 未提交的题目与进行中的模考绝不返回 answer / referenceAccuracy / questionType / category / analysis / peanutNotes / materialLocators / sourceExam。
 */
import {
  emptyCourseLearningSnapshot,
  emptyQbankBankStats,
  getActiveQbankSession,
  getCourseLearningSnapshot,
  getCourseSpeedBudgetSec,
  getQbankBankStats,
  getQbankSessionById,
  getQuestionLearningState,
  getUserNoteText,
  listQbankSessions,
  loadActiveBlueprint,
  resolveExamPresetByName,
  type CourseLearningSnapshot,
  type LearningQuestionState,
  type QbankBankStats,
  type QbankSessionRecord,
} from "@kg/db";
import {
  QBANK_PITFALL_ACCURACY_THRESHOLD,
  QBANK_SUBJECTS,
  extractRevealedQuestion,
  findQbankQuestion,
  isQbankPitfallQuestion,
  listQbankDefinitions,
  loadAllReadyQbankSets,
  loadQbankManifest,
  loadQbankSet,
  qbankCourseKey,
  stripMaterialSpoilers,
  stripQuestionSpoilers,
  stripSetSpoilers,
  type QbankBankDefinition,
  type QbankManifest,
  type QbankPublicMaterial,
  type QbankPublicQuestion,
  type QbankPublicSetData,
  type QbankRevealedQuestion,
  type QbankSetData,
  type QbankSubjectMeta,
} from "@kg/qbank";
import { withReader } from "@/lib/db";
import {
  withCachedLearningReader,
  withLearningReader,
} from "@/lib/learning-db";

function readQbankSpeedBudgetSec(courseKey: string): number {
  try {
    return withReader((db) => {
      const bp = loadActiveBlueprint(db);
      const preset = resolveExamPresetByName(bp.name);
      return getCourseSpeedBudgetSec(courseKey, preset);
    });
  } catch {
    return getCourseSpeedBudgetSec(courseKey);
  }
}

export interface QbankCategoryStat {
  category: string;
  totalQuestions: number;
  answeredQuestions: number;
  firstAttemptSamples: number;
  firstAttemptCorrect: number;
}

export interface QbankHomeData {
  subjects: readonly QbankSubjectMeta[];
  banks: Array<{
    definition: QbankBankDefinition;
    manifest: QbankManifest | null;
    stats: QbankBankStats;
    categoryStats: QbankCategoryStat[];
    pitfallTotal: number;
    pitfallAnswered: number;
  }>;
}

export interface QbankSetPageData {
  definition: QbankBankDefinition;
  courseKey: string;
  set: QbankPublicSetData;
  snapshot: CourseLearningSnapshot;
  sessions: QbankSessionRecord[];
  activeMockSession: QbankSessionRecord | null;
  /** 若由 ?view=report[&sessionId=...] 直达，服务端预加载对应的已完成历史战报 */
  initialReportSession: QbankSessionRecord | null;
  /** 仅包含 DB 中已提交作答、且不在进行中模考内的题目解析 */
  revealedByQuestionId: Record<string, QbankRevealedQuestion>;
  /** 供客户端显示「本套历史模考完成次数」等（无基准分题库为 null） */
  benchmark: QbankSetData["benchmark"];
  /** 整套参考题数 */
  totalQuestions: number;
  /** 动态单题配速预算（秒），如资料分析 75/80s、图形推理 52s */
  speedBudgetSec: number;
  /** 是否存在下一套可练习套卷（用于战报与末篇「进入下一套」入口） */
  hasNextSet: boolean;
}

export type QbankDrillMode = "category" | "pitfall" | "review";
export type QbankReviewTab = "due" | "wrong" | "favorite";

export interface QbankDrillItem {
  question: QbankPublicQuestion;
  /** 引用 materialsById 中的去重材料 ID，避免 240 题 RSC 载荷重复序列化整篇材料 */
  materialId: string;
  setNo: number;
  setTitle: string;
  revealed?: QbankRevealedQuestion;
}

export interface QbankDrillPageData {
  definition: QbankBankDefinition;
  courseKey: string;
  mode: QbankDrillMode;
  category: string | null;
  reviewTab: QbankReviewTab;
  availableCategories: string[];
  /** 按材料 ID 去重后的共享材料字典（一次序列化，多题复用） */
  materialsById: Record<string, QbankPublicMaterial>;
  items: QbankDrillItem[];
  snapshot: CourseLearningSnapshot;
  counts: {
    due: number;
    wrong: number;
    favorite: number;
    pitfall: number;
  };
}

export function buildRevealedMapForSet(
  fullSet: QbankSetData,
  snapshot: CourseLearningSnapshot,
  revealAll: boolean,
): Record<string, QbankRevealedQuestion> {
  const revealed: Record<string, QbankRevealedQuestion> = {};
  for (const mat of fullSet.materials) {
    for (const q of mat.questions) {
      const qState = snapshot.questions[q.id];
      const hasSubmitted =
        qState?.currentChoice !== null && qState?.currentChoice !== undefined;
      if (revealAll || hasSubmitted) {
        revealed[q.id] = extractRevealedQuestion(q, mat);
      }
    }
  }
  return revealed;
}

export function loadQbankHomeData(now: number = Date.now()): QbankHomeData {
  const defs = listQbankDefinitions();
  const banks = defs.map((definition) => {
    const manifest = loadQbankManifest(definition.bankKey);
    const courseKey = qbankCourseKey(definition.bankKey);
    const readySets =
      definition.status === "active"
        ? loadAllReadyQbankSets(definition.bankKey)
        : [];

    const { stats, snapshot } = withCachedLearningReader(
      `qbank:home:${definition.bankKey}`,
      (db) => ({
        stats: getQbankBankStats(db, definition.bankKey, now),
        snapshot: getCourseLearningSnapshot(db, courseKey, {
          annotationTargetIds: [],
        }),
      }),
      {
        stats: emptyQbankBankStats(definition.bankKey),
        snapshot: emptyCourseLearningSnapshot(courseKey),
      },
    );

    const catMap = new Map<string, QbankCategoryStat>();
    const pitfallThreshold =
      manifest?.pitfallThreshold ?? QBANK_PITFALL_ACCURACY_THRESHOLD;
    let pitfallTotal = 0;
    let pitfallAnswered = 0;

    for (const s of readySets) {
      for (const m of s.materials) {
        for (const q of m.questions) {
          let entry = catMap.get(q.category);
          if (!entry) {
            entry = {
              category: q.category,
              totalQuestions: 0,
              answeredQuestions: 0,
              firstAttemptSamples: 0,
              firstAttemptCorrect: 0,
            };
            catMap.set(q.category, entry);
          }
          entry.totalQuestions += 1;

          const qState = snapshot.questions[q.id];
          const answered = (qState?.attemptCount ?? 0) > 0;
          if (answered) {
            entry.answeredQuestions += 1;
            if (qState?.firstAttemptCorrect !== null && qState?.firstAttemptCorrect !== undefined) {
              entry.firstAttemptSamples += 1;
              if (qState.firstAttemptCorrect) entry.firstAttemptCorrect += 1;
            }
          }
          if (isQbankPitfallQuestion(q, pitfallThreshold)) {
            pitfallTotal += 1;
            if (answered) pitfallAnswered += 1;
          }
        }
      }
    }

    return {
      definition,
      manifest,
      stats,
      categoryStats: [...catMap.values()].sort(
        (a, b) => b.totalQuestions - a.totalQuestions,
      ),
      pitfallTotal,
      pitfallAnswered,
    };
  });

  return {
    subjects: QBANK_SUBJECTS,
    banks,
  };
}

export function loadQbankSetPageData(
  bankKey: string,
  setNo: number,
  options?: { view?: string | null; sessionId?: string | null },
): QbankSetPageData | null {
  const defs = listQbankDefinitions();
  const definition = defs.find((d) => d.bankKey === bankKey) ?? null;
  if (!definition || definition.status !== "active") return null;

  const fullSet = loadQbankSet(bankKey, setNo);
  if (!fullSet) return null;

  const courseKey = qbankCourseKey(bankKey);
  const { snapshot, sessions } = withLearningReader(
    (db) => {
      const setSessions = listQbankSessions(db, { bankKey, setNo, limit: 30 });
      // 仅按当前套卷裁剪下发手写笔迹（含材料级、单题级与模考会话隔离级），绝不下发其余套无用笔迹
      const annotationTargetIds: string[] = [];
      for (const mat of fullSet.materials) {
        annotationTargetIds.push(`mat:${mat.id}`);
        for (const s of setSessions) {
          annotationTargetIds.push(`mat:${mat.id}:sess:${s.id}`);
        }
        for (const q of mat.questions) {
          annotationTargetIds.push(q.id);
          annotationTargetIds.push(`q:${q.id}`);
          for (const s of setSessions) {
            annotationTargetIds.push(`q:${q.id}:sess:${s.id}`);
          }
        }
      }
      return {
        snapshot: getCourseLearningSnapshot(db, courseKey, {
          annotationTargetIds,
        }),
        sessions: setSessions,
      };
    },
    {
      snapshot: emptyCourseLearningSnapshot(courseKey),
      sessions: [] as QbankSessionRecord[],
    },
  );

  const activeMockSession =
    sessions.find((s) => s.mode === "mock" && s.status === "in_progress") ??
    null;

  let initialReportSession: QbankSessionRecord | null = null;
  if (!activeMockSession && options?.view === "report") {
    const completed = sessions.filter(
      (s) => s.mode === "mock" && s.status === "completed",
    );
    initialReportSession =
      (options.sessionId
        ? completed.find((s) => s.id === options.sessionId)
        : undefined) ??
      completed[0] ??
      null;
  }

  // 若存在未交卷的模考会话，服务端同样绝不泄露已做过题目的答案（防止重刷时提前剧透）；
  // 若直达已完成历史战报视图，则返回完整 20 题解析以支持直接复盘。
  const revealedByQuestionId = activeMockSession
    ? {}
    : buildRevealedMapForSet(fullSet, snapshot, Boolean(initialReportSession));

  const totalQuestions = fullSet.materials.reduce(
    (sum, m) => sum + m.questions.length,
    0,
  );
  const hasNextSet = loadQbankSet(bankKey, setNo + 1) !== null;
  const speedBudgetSec = readQbankSpeedBudgetSec(courseKey);

  return {
    definition,
    courseKey,
    set: stripSetSpoilers(fullSet),
    snapshot,
    sessions,
    activeMockSession,
    initialReportSession,
    revealedByQuestionId,
    benchmark: fullSet.benchmark,
    totalQuestions,
    speedBudgetSec,
    hasNextSet,
  };
}

export type QbankAttemptedRevealResult =
  | {
      status: "ok";
      revealed: QbankRevealedQuestion;
      questionState: LearningQuestionState;
      noteText: string;
    }
  | {
      status: "mock_in_progress";
      setNo: number;
      sessionId: string;
    }
  | { status: "not_found" }
  | { status: "not_attempted" };

/**
 * 只读查看「已作答过题目」的历史解析与笔记（绝不写入新的 question_attempts）：
 * - 若该题所属套卷正有进行中的整套模考，拒绝泄露（防剧透）；
 * - 若该题在 DB 中尚无历史作答记录，拒绝泄露。
 */
export function loadQbankAttemptedQuestionReveal(
  bankKey: string,
  questionId: string,
): QbankAttemptedRevealResult {
  const found = findQbankQuestion(bankKey, questionId);
  if (!found) return { status: "not_found" };

  type RevealReadState =
    | { kind: "mock_in_progress"; setNo: number; sessionId: string }
    | { kind: "ready"; qState: LearningQuestionState | null; noteText: string };

  const courseKey = qbankCourseKey(bankKey);
  const stateResult = withLearningReader<RevealReadState>(
    (db) => {
      const activeMock = getActiveQbankSession(db, {
        bankKey,
        setNo: found.set.setNo,
        mode: "mock",
      });
      if (activeMock) {
        return {
          kind: "mock_in_progress",
          setNo: found.set.setNo,
          sessionId: activeMock.id,
        };
      }
      const qState = getQuestionLearningState(db, courseKey, questionId);
      const noteText = getUserNoteText(db, courseKey, questionId);
      return { kind: "ready", qState, noteText };
    },
    { kind: "ready", qState: null, noteText: "" },
  );

  if (stateResult.kind === "mock_in_progress") {
    return {
      status: "mock_in_progress",
      setNo: stateResult.setNo,
      sessionId: stateResult.sessionId,
    };
  }

  const qState = stateResult.qState;
  const hasHistory =
    qState !== null &&
    (qState.attemptCount > 0 ||
      (qState.currentChoice !== null && qState.currentChoice !== undefined));
  if (!hasHistory || !qState) {
    return { status: "not_attempted" };
  }

  return {
    status: "ok",
    revealed: extractRevealedQuestion(found.question, found.material),
    questionState: qState,
    noteText: stateResult.noteText,
  };
}

export interface QbankCompletedSessionReport {
  session: QbankSessionRecord;
  revealedByQuestionId: Record<string, QbankRevealedQuestion>;
}

/**
 * 读取已完成模考会话的完整解析（严格防剧透：仅 status === "completed" 放行）。
 */
export function loadQbankCompletedSessionReport(
  sessionId: string,
): QbankCompletedSessionReport | null {
  const session = withLearningReader(
    (db) => getQbankSessionById(db, sessionId),
    null,
  );
  if (!session || session.status !== "completed") {
    return null;
  }

  const fullSet = loadQbankSet(session.bankKey, session.setNo);
  if (!fullSet) {
    return null;
  }

  const courseKey = qbankCourseKey(session.bankKey);
  return {
    session,
    revealedByQuestionId: buildRevealedMapForSet(
      fullSet,
      emptyCourseLearningSnapshot(courseKey),
      true,
    ),
  };
}

export function loadQbankDrillPageData(
  bankKey: string,
  options: {
    mode: QbankDrillMode;
    category?: string | null;
    reviewTab?: QbankReviewTab;
    now?: number;
  },
): QbankDrillPageData | null {
  const defs = listQbankDefinitions();
  const definition = defs.find((d) => d.bankKey === bankKey) ?? null;
  if (!definition || definition.status !== "active") return null;

  const now = options.now ?? Date.now();
  const courseKey = qbankCourseKey(bankKey);
  const manifest = loadQbankManifest(bankKey);
  const pitfallThreshold =
    manifest?.pitfallThreshold ?? QBANK_PITFALL_ACCURACY_THRESHOLD;
  const readySets = loadAllReadyQbankSets(bankKey);
  const snapshot = withLearningReader(
    (db) => getCourseLearningSnapshot(db, courseKey),
    emptyCourseLearningSnapshot(courseKey),
  );

  const allEntries: Array<{
    set: QbankSetData;
    material: QbankSetData["materials"][number];
    question: QbankSetData["materials"][number]["questions"][number];
  }> = [];
  const catSet = new Set<string>();
  let dueCount = 0;
  let wrongCount = 0;
  let favCount = 0;
  let pitfallCount = 0;

  for (const s of readySets) {
    for (const m of s.materials) {
      for (const q of m.questions) {
        allEntries.push({ set: s, material: m, question: q });
        catSet.add(q.category);
        if (isQbankPitfallQuestion(q, pitfallThreshold)) {
          pitfallCount += 1;
        }
        const st = snapshot.questions[q.id];
        if (st?.dueAt !== null && st?.dueAt !== undefined && st.dueAt <= now) {
          dueCount += 1;
        }
        if (
          st &&
          (st.latestAttemptCorrect === false ||
            st.firstAttemptCorrect === false ||
            st.errorTags.length > 0 ||
            (st.dueAt !== null && st.streak === 0 && st.latestAttemptCorrect !== true))
        ) {
          wrongCount += 1;
        }
        if (st?.favorite) favCount += 1;
      }
    }
  }

  const availableCategories = [...catSet];
  const activeCategory =
    options.mode === "category"
      ? options.category && catSet.has(options.category)
        ? options.category
        : (availableCategories[0] ?? null)
      : null;
  const reviewTab: QbankReviewTab = options.reviewTab ?? "due";

  const filtered = allEntries.filter(({ question }) => {
    const st = snapshot.questions[question.id];
    if (options.mode === "category") {
      return activeCategory ? question.category === activeCategory : true;
    }
    if (options.mode === "pitfall") {
      return isQbankPitfallQuestion(question, pitfallThreshold);
    }
    if (reviewTab === "due") {
      return st?.dueAt !== null && st?.dueAt !== undefined && st.dueAt <= now;
    }
    if (reviewTab === "favorite") {
      return Boolean(st?.favorite);
    }
    return Boolean(
      st &&
        (st.latestAttemptCorrect === false ||
          st.firstAttemptCorrect === false ||
          st.errorTags.length > 0 ||
          (st.dueAt !== null && st.streak === 0 && st.latestAttemptCorrect !== true)),
    );
  });

  // 严格防剧透 + 按 materialId 去重材料以削减 RSC 载荷体积（pitfall 240 题立省 ~388 KB）
  const materialsById: Record<string, QbankPublicMaterial> = {};
  const items: QbankDrillItem[] = filtered.map(({ set, material, question }) => {
    const st = snapshot.questions[question.id];
    const hasSubmitted =
      st?.currentChoice !== null && st?.currentChoice !== undefined;
    const shouldReveal = options.mode === "review" ? false : hasSubmitted;
    if (!materialsById[material.id]) {
      const publicMat = stripMaterialSpoilers(material);
      materialsById[material.id] = { ...publicMat, questions: [] };
    }
    return {
      question: stripQuestionSpoilers(question),
      materialId: material.id,
      setNo: set.setNo,
      setTitle: set.title,
      ...(shouldReveal
        ? { revealed: extractRevealedQuestion(question, material) }
        : {}),
    };
  });

  return {
    definition,
    courseKey,
    mode: options.mode,
    category: activeCategory,
    reviewTab,
    availableCategories,
    materialsById,
    items,
    snapshot,
    counts: {
      due: dueCount,
      wrong: wrongCount,
      favorite: favCount,
      pitfall: pitfallCount,
    },
  };
}
