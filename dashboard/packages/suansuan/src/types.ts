/**
 * 速算练习题库契约（M20 SS1）
 *
 * 只放类型；`. ` 入口必须是客户端安全的，不得从本文件间接引入 node:fs/node:crypto。
 * 题库读取器在 `./bank` 子路径，仅服务端使用。
 */

export type SuansuanType =
  | "sum"
  | "subtract"
  | "multiply"
  | "divide"
  | "compare"
  | "assume";

export type SuansuanSection = "basic" | "divide" | "compare" | "assume";
export type SuansuanCohort = 61 | 62;
export type SuansuanKeyStatus = "matched" | "missing" | "excluded";

export interface SuansuanQuestionBase {
  /** ss-61-01-sum-01：期-套-题型-序号 */
  id: string;
  cohort: SuansuanCohort;
  /** 1..14 */
  assignment: number;
  section: SuansuanSection;
  type: SuansuanType;
  /** 同题型内序号，1 起 */
  index: number;
  source: {
    workbookPdfPage: number;
    workbookPrintedPage: number;
    /** 答案 PDF 页：1/2；缺失为 null */
    answerPdfPage: number | null;
  };
  keyStatus: SuansuanKeyStatus;
  /** key=答案 PDF 的值；computed=公式计算 */
  answerSource: "key" | "computed";
}

export type SuansuanQuestion =
  | (SuansuanQuestionBase & {
      type: "sum";
      operands: [number, number, number, number];
      /** 展示答案/答案 PDF 值 */
      answer: number;
      /** 公式精确值，判分用 */
      exact: number;
    })
  | (SuansuanQuestionBase & {
      type: "subtract";
      left: number;
      right: number;
      answer: number;
      exact: number;
    })
  | (SuansuanQuestionBase & {
      type: "multiply";
      base: number;
      ratePct: number;
      /** 1 位小数 */
      answer: number;
      exact: number;
    })
  | (SuansuanQuestionBase & {
      type: "divide";
      numerator: number;
      denominator: number;
      /** 百分数，2 位小数 */
      answerPct: number;
      exactPct: number;
    })
  | (SuansuanQuestionBase & {
      type: "compare";
      left: { numerator: number; denominator: number };
      right: { numerator: number; denominator: number };
      answer: "<" | ">";
    })
  | (SuansuanQuestionBase & {
      type: "assume";
      /** 本期 B */
      current: number;
      /** 增长率，百分数，可为负 */
      ratePct: number;
      answerA: number;
      answerX: number;
      /** 未取整的精确 A */
      exactA: number;
    });

export interface SuansuanBank {
  schemaVersion: 1;
  source: {
    label: string;
    generatedAt: string;
    /** 相对 content/suansuan/source 的路径 */
    files: string[];
  };
  questions: SuansuanQuestion[];
}

export type SuansuanSourceRole = "handout" | "workbook" | "answer" | "html";

export interface SuansuanManifestSourceFile {
  path: string;
  sha256: string;
  bytes: number;
  role: SuansuanSourceRole;
}

export interface SuansuanManifest {
  schemaVersion: 1;
  generatedAt: string;
  bankHash: string;
  counts: {
    questions: number;
    responses: number;
    keyed: number;
    computedOnly: number;
    byCohort: Record<
      "61" | "62",
      { questions: number; responses: number; keyed: number }
    >;
    byType: Record<SuansuanType, number>;
    byAssignment: Array<{
      cohort: SuansuanCohort;
      assignment: number;
      questions: number;
      responses: number;
      keyed: number;
    }>;
  };
  keyParity: {
    matched: number;
    missing: number;
    excluded: Array<{ id: string; reason: string }>;
    unexplained: number;
  };
  source: {
    root: string;
    files: SuansuanManifestSourceFile[];
  };
}

export type SuansuanAnswer =
  | { kind: "number"; value: number }
  | { kind: "compare"; value: "<" | ">" }
  | { kind: "pair"; a: number; x: number };

export type SuansuanPracticeMode = "practice" | "timed";
export type SuansuanMode = "assignment" | "type" | "review";

export interface SuansuanConfig {
  mode: SuansuanMode;
  practiceMode: SuansuanPracticeMode;
  cohort: SuansuanCohort | "mixed";
  assignment: number | null;
  type: SuansuanType | null;
  count: number;
  seed: string;
  ids: string[];
}

// ---------------------------------------------------------------------------
// 题库索引（首页只传索引，不传完整题库）
// ---------------------------------------------------------------------------

export interface SuansuanTypeCount {
  questions: number;
  responses: number;
}

export interface SuansuanCohortIndex {
  questions: number;
  responses: number;
  keyed: number;
  excluded: number;
}

export interface SuansuanAssignmentIndex {
  cohort: SuansuanCohort;
  assignment: number;
  questions: number;
  responses: number;
  keyed: number;
  computedOnly: number;
  excluded: number;
  byType: Record<SuansuanType, SuansuanTypeCount>;
}

export interface SuansuanBankIndex {
  schemaVersion: 1;
  questionCount: number;
  responseCount: number;
  keyedCount: number;
  /** keyStatus="missing" 的题 id（62期作业十三 47 题） */
  computedOnly: string[];
  /** keyStatus="excluded" 的题 id（2 条） */
  excluded: string[];
  /** 按题库原顺序 */
  questionIds: string[];
  byCohort: Record<"61" | "62", SuansuanCohortIndex>;
  byType: Record<SuansuanType, SuansuanTypeCount>;
  byAssignment: SuansuanAssignmentIndex[];
}

// ---------------------------------------------------------------------------
// 本机存储（kg:suansuan:v1）
// ---------------------------------------------------------------------------

export interface SuansuanAttempt {
  at: number;
  answer: SuansuanAnswer;
  correct: boolean;
  /** 本题有效用时；暂停不计 */
  elapsedMs: number;
  practiceMode: SuansuanPracticeMode;
  sessionId: string;
}

export interface SuansuanSessionItemStats {
  count: number;
  answered: number;
  correct: number;
  activeMs: number;
}

export interface SuansuanSession {
  id: string;
  at: number;
  mode: SuansuanMode;
  practiceMode: SuansuanPracticeMode;
  cohort: SuansuanCohort | "mixed";
  assignment: number | null;
  type: SuansuanType | null;
  itemCount: number;
  answeredCount: number;
  correctCount: number;
  skippedCount: number;
  activeMs: number;
  perType: Record<SuansuanType, SuansuanSessionItemStats>;
  perSection: Record<SuansuanSection, SuansuanSessionItemStats>;
}

export interface SuansuanWrongEntry {
  questionId: string;
  wrongCount: number;
  firstWrongAt: number;
  lastWrongAt: number;
  lastAnswer: SuansuanAnswer;
}

export interface SuansuanSettings {
  practiceMode: SuansuanPracticeMode;
}

export interface SuansuanStorageV1 {
  schemaVersion: 1;
  /** 每题最多 20 条 */
  attempts: Record<string, SuansuanAttempt[]>;
  /** 最多 50 组，最新在前 */
  sessions: SuansuanSession[];
  wrong: Record<string, SuansuanWrongEntry>;
  lastConfig: SuansuanConfig | null;
  settings: SuansuanSettings;
}

export interface SuansuanRecordAttemptInput {
  questionId: string;
  at: number;
  answer: SuansuanAnswer;
  correct: boolean;
  elapsedMs: number;
  practiceMode: SuansuanPracticeMode;
  sessionId: string;
}

// ---------------------------------------------------------------------------
// 判分
// ---------------------------------------------------------------------------

export type SuansuanDraft =
  | { kind: "number"; value: string }
  | { kind: "compare"; value: "<" | ">" | null }
  | { kind: "pair"; a: string; x: string };

export interface SuansuanGradeResult {
  /** 输入可解析且符合该题作答格式 */
  parsed: boolean;
  correct: boolean;
  /** 规范化后的作答；解析失败为 null */
  answer: SuansuanAnswer | null;
  expectedText: string;
  userText: string;
  /** 方法提示 */
  hint: string;
  /** 错题提示（为什么错） */
  detail: string;
}

// ---------------------------------------------------------------------------
// 会话选择
// ---------------------------------------------------------------------------

export type SuansuanConfigParseResult =
  | { ok: true; config: SuansuanConfig }
  | { ok: false; error: string };

export type SuansuanSelectionResult =
  | { ok: true; ids: string[]; droppedUnknown: string[] }
  | { ok: false; error: string };

// ---------------------------------------------------------------------------
// 统计
// ---------------------------------------------------------------------------

export interface SuansuanTypeStats {
  type: SuansuanType;
  attempts: number;
  correct: number;
  /** 0 次作答为 null */
  accuracy: number | null;
  /** 只取 elapsedMs>0 的作答 */
  medianElapsedMs: number | null;
  /** 该题型待重练（只计当前题库内的题） */
  wrongCount: number;
}

export interface SuansuanDayBucket {
  /** 本地日期 YYYY-MM-DD */
  date: string;
  count: number;
}

export type SuansuanNextAction =
  | {
      kind: "review";
      ids: string[];
      href: string;
      reason: string;
      wrongCount: number;
      unknownCount: number;
    }
  | { kind: "continue"; config: SuansuanConfig; href: string; reason: string }
  | { kind: "start"; type: SuansuanType; href: string; reason: string };

export interface SuansuanStats {
  todayCount: number;
  totalAttempts: number;
  correctCount: number;
  accuracy: number | null;
  /** 当前题库内的待重练题数 */
  wrongCount: number;
  /** 错题记录中不在当前题库的题数 */
  unknownWrongCount: number;
  /** 只取 elapsedMs>0 的作答 */
  medianElapsedMs: number | null;
  streakDays: number;
  /** 14 天，最早在前，最后一项是今天 */
  last14Days: SuansuanDayBucket[];
  byType: Record<SuansuanType, SuansuanTypeStats>;
  nextAction: SuansuanNextAction;
}

// ---------------------------------------------------------------------------
// 方法卡与分节标准
// ---------------------------------------------------------------------------

export interface SuansuanMethodExample {
  prompt: string;
  answer: string;
  note: string;
}

export interface SuansuanMethodCard {
  type: SuansuanType;
  title: string;
  whenToUse: string;
  /** 3–5 条 */
  steps: string[];
  example: SuansuanMethodExample;
  source: string;
}

export interface SuansuanRubricStandard {
  seconds: number;
  maxWrong: number;
}

export interface SuansuanRubricStandards {
  excellent: SuansuanRubricStandard;
  pass: SuansuanRubricStandard;
}

export interface SuansuanRubricSection {
  section: SuansuanSection;
  label: string;
  questionCount: number;
  /** 作业 PDF 自我测评表原值 */
  material: SuansuanRubricStandards;
  /** 网页作答每题的输入补偿（秒） */
  inputOverheadSeconds: number;
  /** 本站判级用：material + questionCount × inputOverheadSeconds */
  web: SuansuanRubricStandards;
  source: string;
}

export type SuansuanRubricLevel = "excellent" | "pass" | "keep";

export interface SuansuanRubricEvaluation {
  section: SuansuanSection;
  level: SuansuanRubricLevel;
  /** 达到优秀 / 达到及格 / 继续练 */
  label: string;
  timeOk: boolean;
  wrongOk: boolean;
  detail: string;
}
