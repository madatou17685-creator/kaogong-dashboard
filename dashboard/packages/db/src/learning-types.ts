import type { FsrsRatingName } from "./fsrs.ts";
import type {
  AttemptSource,
  LearningErrorTag,
  LessonStatus,
} from "./learning-common.ts";

export interface QuestionAttemptScheduleResult {
  streak: number;
  dueAt: number | null;
  lapses: number;
  leech: boolean;
  stabilityDays: number | null;
  difficulty: number | null;
  fsrsState: number | null;
  intervalDays: number | null;
  rating: FsrsRatingName;
  graduated: boolean;
  examClamped: boolean;
}

export interface LearningAttemptRecord {
  id: number;
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  source: AttemptSource;
  choice: string;
  correct: boolean;
  durationMs: number | null;
  at: number;
}

export interface LearningQuestionState {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  currentChoice: string | null;
  currentCorrect: boolean | null;
  currentAt: number | null;
  draftChoice: string | null;
  draftExcludedKeys: string[];
  draftPayload: string | null;
  favorite: boolean;
  errorTags: LearningErrorTag[];
  dueAt: number | null;
  streak: number;
  firstAttemptUntraceable: boolean;
  lapses: number;
  leech: boolean;
  fsrsStabilityDays: number | null;
  fsrsDifficulty: number | null;
  fsrsState: number | null;
  attemptCount: number;
  firstAttemptCorrect: boolean | null;
  latestAttemptCorrect: boolean | null;
  latestAttemptAt: number | null;
}

export interface LearningLessonState {
  courseKey: string;
  lessonId: string;
  status: LessonStatus;
  readPercent: number;
  bookmarked: boolean;
  lastVisitedAt: number | null;
  methodsReadAt: number | null;
  masteredAt: number | null;
}

export interface LearningNoteRecord {
  courseKey: string;
  targetId: string;
  lessonId: string | null;
  noteText: string;
  updatedAt: number;
}

export interface LearningAnnotationRecord {
  courseKey: string;
  targetId: string;
  strokesJson: string;
  aspect: number | null;
  updatedAt: number;
}

export interface InteractiveBlockState {
  courseKey: string;
  blockId: string;
  lessonId: string | null;
  choice: string;
  correct: boolean;
  payloadJson: string | null;
  updatedAt: number;
}

export interface LearningDrillRunRecord {
  id: string;
  courseKey: string;
  kind: string;
  chapter: number | null;
  size: number;
  correct: number;
  durationMs: number;
  at: number;
}

export interface CourseLearningSummary {
  courseKey: string;
  lastLessonId: string | null;
  lastVisitedAt: number | null;
  methodsReadLessons: number;
  masteredLessons: number;
  answeredQuestions: number;
  firstAttemptSamples: number;
  firstAttemptCorrect: number;
  latestCorrect: number;
  dueReviews: number;
  scheduledReviews: number;
  leechCount: number;
  favoritesCount: number;
  notesCount: number;
  bookmarksCount: number;
}

export interface CourseLearningSnapshot {
  courseKey: string;
  lastLessonId: string | null;
  lastVisitedAt: number | null;
  lessons: Record<string, LearningLessonState>;
  questions: Record<string, LearningQuestionState>;
  notes: Record<string, LearningNoteRecord>;
  annotations: Record<string, LearningAnnotationRecord>;
  drillRuns: LearningDrillRunRecord[];
  interactiveBlocks: Record<string, InteractiveBlockState>;
}

export function emptyCourseLearningSnapshot(
  courseKey: string,
): CourseLearningSnapshot {
  return {
    courseKey,
    lastLessonId: null,
    lastVisitedAt: null,
    lessons: {},
    questions: {},
    notes: {},
    annotations: {},
    drillRuns: [],
    interactiveBlocks: {},
  };
}

export interface DueReviewItem {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  dueAt: number;
  streak: number;
  lapses: number;
  leech: boolean;
  fsrsStabilityDays: number | null;
  errorTags: LearningErrorTag[];
  attemptCount: number;
  latestAttemptAt: number | null;
  isDue: boolean;
}

export interface PracticeQuestionLedgerItem {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  favorite: boolean;
  errorTags: LearningErrorTag[];
  dueAt: number | null;
  isDue: boolean;
  streak: number;
  lapses: number;
  leech: boolean;
  fsrsStabilityDays: number | null;
  fsrsDifficulty: number | null;
  attemptCount: number;
  firstAttemptCorrect: boolean | null;
  latestAttemptCorrect: boolean | null;
  latestAttemptAt: number | null;
}

export interface PracticeLedgerSnapshot {
  questions: PracticeQuestionLedgerItem[];
  recentRuns: LearningDrillRunRecord[];
}

export interface NotebookBookmarkItem {
  courseKey: string;
  lessonId: string;
  status: LessonStatus;
  lastVisitedAt: number | null;
}

export interface NotebookSnapshot {
  wrongQuestions: PracticeQuestionLedgerItem[];
  favorites: PracticeQuestionLedgerItem[];
  notes: LearningNoteRecord[];
  bookmarks: NotebookBookmarkItem[];
}

export interface CourseQueryFilterOptions {
  now?: number;
  excludeCourseKeys?: readonly string[];
  excludeCoursePrefixes?: readonly string[];
  validQuestionIdsByCourse?: ReadonlyMap<string, ReadonlySet<string>>;
}

export interface SuansuanRunRecord {
  id: string;
  mode: string;
  practiceMode: string;
  label: string;
  itemCount: number;
  answeredCount: number;
  correctCount: number;
  activeMs: number;
  at: number;
}

export interface SuansuanSummary {
  totalRuns: number;
  totalQuestions: number;
  totalCorrect: number;
  last7dRuns: number;
  last7dQuestions: number;
  last7dCorrect: number;
  lastRunAt: number | null;
}

export function parseJsonStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}
