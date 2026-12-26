/**
 * 题库 RSC / API 服务端查询层（强制数据层防剧透）
 *
 * - 只读访问 learning.db（文件不存在时不创建空库）；
 * - 未提交的题目与进行中的模考绝不返回 answer / referenceAccuracy / questionType / category / analysis / peanutNotes / materialLocators / sourceExam。
 */
import {
  emptyCourseLearningSnapshot,
  emptyQbankBankStats,
  getCourseLearningSnapshot,
  getQbankBankStats,
  getQbankSessionById,
  listQbankSessions,
  type CourseLearningSnapshot,
  type QbankBankStats,
  type QbankSessionRecord,
} from "@kg/db";
import {
  QBANK_PITFALL_ACCURACY_THRESHOLD,
  QBANK_SUBJECTS,
  extractRevealedQuestion,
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
import { withLearningReader } from "@/lib/learning-db";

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
  /** 仅包含 DB 中已提交作答、且不在进行中模考内的题目解析 */
  revealedByQuestionId: Record<string, QbankRevealedQuestion>;
  /** 供客户端显示「本套历史模考完成次数」等 */
  benchmark: QbankSetData["benchmark"];
  /** 整套参考题数 */
  totalQuestions: number;
}

export type QbankDrillMode = "category" | "pitfall" | "review";
export type QbankReviewTab = "due" | "wrong" | "favorite";

export interface QbankDrillItem {
  question: QbankPublicQuestion;
  material: QbankPublicMaterial;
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

    const { stats, snapshot } = withLearningReader(
      (db) => ({
        stats: getQbankBankStats(db, definition.bankKey, now),
        snapshot: getCourseLearningSnapshot(db, courseKey),
      }),
      {
        stats: emptyQbankBankStats(definition.bankKey),
        snapshot: emptyCourseLearningSnapshot(courseKey),
      },
    );

    const catMap = new Map<string, QbankCategoryStat>();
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
          if (q.referenceAccuracy < QBANK_PITFALL_ACCURACY_THRESHOLD) {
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
): QbankSetPageData | null {
  const defs = listQbankDefinitions();
  const definition = defs.find((d) => d.bankKey === bankKey) ?? null;
  if (!definition || definition.status !== "active") return null;

  const fullSet = loadQbankSet(bankKey, setNo);
  if (!fullSet) return null;

  const courseKey = qbankCourseKey(bankKey);
  const { snapshot, sessions } = withLearningReader(
    (db) => ({
      snapshot: getCourseLearningSnapshot(db, courseKey),
      sessions: listQbankSessions(db, { bankKey, setNo, limit: 30 }),
    }),
    {
      snapshot: emptyCourseLearningSnapshot(courseKey),
      sessions: [] as QbankSessionRecord[],
    },
  );

  const activeMockSession =
    sessions.find((s) => s.mode === "mock" && s.status === "in_progress") ??
    null;

  // 若存在未交卷的模考会话，服务端同样绝不泄露已做过题目的答案（防止重刷时提前剧透）
  const revealedByQuestionId = activeMockSession
    ? {}
    : buildRevealedMapForSet(fullSet, snapshot, false);

  const totalQuestions = fullSet.materials.reduce(
    (sum, m) => sum + m.questions.length,
    0,
  );

  return {
    definition,
    courseKey,
    set: stripSetSpoilers(fullSet),
    snapshot,
    sessions,
    activeMockSession,
    revealedByQuestionId,
    benchmark: fullSet.benchmark,
    totalQuestions,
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
        if (q.referenceAccuracy < QBANK_PITFALL_ACCURACY_THRESHOLD) {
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
      return question.referenceAccuracy < QBANK_PITFALL_ACCURACY_THRESHOLD;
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

  // 严格防剧透：专项刷题初始不泄露任何未提交答案
  const items: QbankDrillItem[] = filtered.map(({ set, material, question }) => {
    const st = snapshot.questions[question.id];
    const hasSubmitted =
      st?.currentChoice !== null && st?.currentChoice !== undefined;
    // 在「到期复习」Tab 中即使过去提交过也先隐藏，避免提前剧透；其余仅已作答才揭晓
    const shouldReveal = options.mode === "review" && reviewTab === "due"
      ? false
      : hasSubmitted;
    const publicMat = stripMaterialSpoilers(material);
    return {
      question: stripQuestionSpoilers(question),
      material: { ...publicMat, questions: [] },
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
