import "server-only";

import {
  getNotebookSnapshot,
  type LearningErrorTag,
  type LessonStatus,
  type NotebookSnapshot,
} from "@kg/db";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { richTextToPlain } from "@kg/tutorial/interactive-blocks";
import type { CourseManifestIR, LessonIR } from "@kg/tutorial/ir-types";
import { withLearningReader } from "@/lib/learning-db";
import {
  getTutorialCheatsheet,
  type CheatsheetSection,
} from "@/lib/tutorial-cheatsheet";
import {
  getAllXingceCourseManifestsIR,
  getLessonIR,
} from "@/lib/tutorial-ir";

export interface NotebookQuestionEntry {
  courseKey: string;
  courseTitle: string;
  lessonId: string | null;
  lessonTitle: string | null;
  questionId: string;
  stemPreview: string;
  stemMedia: { src: string; alt: string } | null;
  sourceLabel: string;
  answer: string | null;
  isDue: boolean;
  dueAt: number | null;
  streak: number;
  lapses: number;
  leech: boolean;
  fsrsStabilityDays: number | null;
  favorite: boolean;
  errorTags: LearningErrorTag[];
  attemptCount: number;
  firstAttemptCorrect: boolean | null;
  latestAttemptCorrect: boolean | null;
  latestAttemptAt: number | null;
  href: string;
  methodHref: string;
}

export interface NotebookNoteEntry {
  courseKey: string;
  courseTitle: string;
  lessonId: string | null;
  lessonTitle: string | null;
  targetId: string;
  targetLabel: string;
  noteText: string;
  updatedAt: number;
  href: string;
}

export interface NotebookBookmarkEntry {
  courseKey: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  chapterTitle: string | null;
  status: LessonStatus;
  lastVisitedAt: number | null;
  href: string;
}

export interface NotebookCheatsheetCourse {
  courseKey: string;
  title: string;
  moduleName: string;
  sections: CheatsheetSection[];
}

export interface TutorialNotebookData {
  renderedAt: number;
  courses: Array<{ courseKey: string; title: string }>;
  wrongQuestions: NotebookQuestionEntry[];
  favorites: NotebookQuestionEntry[];
  notes: NotebookNoteEntry[];
  bookmarks: NotebookBookmarkEntry[];
  cheatsheetCourses: NotebookCheatsheetCourse[];
}

const EMPTY_NOTEBOOK: NotebookSnapshot = {
  wrongQuestions: [],
  favorites: [],
  notes: [],
  bookmarks: [],
};

function clipText(raw: string, maxLen = 88): string {
  const clean = raw.replace(/\s+/gu, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen)}…`;
}

/**
 * 加载 `/tutorials/notebook` 个人讲义夹数据（仅联查 learning.db + 涉及到的 IR 课节）。
 */
export function loadTutorialNotebookData(): TutorialNotebookData {
  const manifests = getAllXingceCourseManifestsIR();
  const manifestByKey = new Map<string, CourseManifestIR>();
  const lessonTitleMap = new Map<string, { title: string; chapterTitle: string | null }>();
  for (const m of manifests) {
    manifestByKey.set(m.courseKey, m);
    for (const ls of m.lessons) {
      lessonTitleMap.set(`${m.courseKey}::${ls.lessonId}`, {
        title: ls.title,
        chapterTitle: ls.chapterTitle,
      });
    }
  }

  const snap = withLearningReader(
    (db) => getNotebookSnapshot(db, { excludeCoursePrefixes: ["qbank:"] }),
    EMPTY_NOTEBOOK,
  );

  // 仅按需读取有记录的 IR 课节（避免无记录时全量扫盘）
  const lessonCache = new Map<string, LessonIR | null>();
  const getCachedLesson = (courseKey: string, lessonId: string): LessonIR | null => {
    const cacheKey = `${courseKey}::${lessonId}`;
    if (!lessonCache.has(cacheKey)) {
      lessonCache.set(cacheKey, getLessonIR(courseKey, lessonId));
    }
    return lessonCache.get(cacheKey) ?? null;
  };

  // 如果某条旧迁移记录只有 questionId 而缺 lessonId，为其所属课程建一次 question->lesson 查表
  const courseQuestionIndex = new Map<string, Map<string, string>>();
  const findLessonIdForQuestion = (
    courseKey: string,
    questionId: string,
    hintLessonId: string | null,
  ): string | null => {
    if (hintLessonId) return hintLessonId;
    const m = manifestByKey.get(courseKey);
    if (!m) return null;
    if (!courseQuestionIndex.has(courseKey)) {
      const idx = new Map<string, string>();
      for (const ls of m.lessons) {
        const lesson = getCachedLesson(courseKey, ls.lessonId);
        if (!lesson) continue;
        for (const q of lesson.practiceQuestions) {
          idx.set(q.id, ls.lessonId);
        }
      }
      courseQuestionIndex.set(courseKey, idx);
    }
    return courseQuestionIndex.get(courseKey)?.get(questionId) ?? null;
  };

  const resolveQuestionEntry = (
    item: NotebookSnapshot["wrongQuestions"][number],
  ): NotebookQuestionEntry | null => {
    const m = manifestByKey.get(item.courseKey);
    if (!m) return null;
    const lessonId = findLessonIdForQuestion(
      item.courseKey,
      item.questionId,
      item.lessonId,
    );
    const lesson = lessonId ? getCachedLesson(item.courseKey, lessonId) : null;
    const question = lesson?.practiceQuestions.find((q) => q.id === item.questionId);
    const lessonMeta = lessonId
      ? lessonTitleMap.get(`${item.courseKey}::${lessonId}`)
      : undefined;

    const rawStemMedia = question?.stemMedia ?? null;
    const stemMedia = rawStemMedia
      ? {
          src: toAssetUrl(rawStemMedia.src, item.courseKey),
          alt: rawStemMedia.alt || "题干配图",
        }
      : null;

    return {
      courseKey: item.courseKey,
      courseTitle: m.title,
      lessonId,
      lessonTitle: lessonMeta?.title ?? lesson?.title ?? null,
      questionId: item.questionId,
      stemPreview: question
        ? clipText(richTextToPlain(question.stem)) || "图形/表格题目（点进原课查看）"
        : `题目 ${item.questionId}`,
      stemMedia,
      sourceLabel: question?.sourceLabel ?? "讲义练习",
      answer: question?.answer ?? null,
      isDue: item.isDue,
      dueAt: item.dueAt,
      streak: item.streak,
      lapses: item.lapses,
      leech: item.leech,
      fsrsStabilityDays: item.fsrsStabilityDays,
      favorite: item.favorite,
      errorTags: item.errorTags,
      attemptCount: item.attemptCount,
      firstAttemptCorrect: item.firstAttemptCorrect,
      latestAttemptCorrect: item.latestAttemptCorrect,
      latestAttemptAt: item.latestAttemptAt,
      href: lessonId
        ? `${m.basePath}/${lessonId}?tab=practice&q=${encodeURIComponent(item.questionId)}`
        : m.basePath,
      methodHref: lessonId ? `${m.basePath}/${lessonId}` : m.basePath,
    };
  };

  const wrongQuestions = snap.wrongQuestions
    .map(resolveQuestionEntry)
    .filter((x): x is NotebookQuestionEntry => x !== null);

  const favorites = snap.favorites
    .map(resolveQuestionEntry)
    .filter((x): x is NotebookQuestionEntry => x !== null);

  const notes: NotebookNoteEntry[] = [];
  for (const n of snap.notes) {
    const m = manifestByKey.get(n.courseKey);
    if (!m) continue;
    const lessonId =
      n.lessonId ??
      (n.targetId.startsWith("lesson:")
        ? n.targetId.slice("lesson:".length)
        : findLessonIdForQuestion(n.courseKey, n.targetId, null));
    const lessonMeta = lessonId
      ? lessonTitleMap.get(`${n.courseKey}::${lessonId}`)
      : undefined;
    const lesson = lessonId ? getCachedLesson(n.courseKey, lessonId) : null;
    const question = lesson?.practiceQuestions.find((q) => q.id === n.targetId);

    const targetLabel = n.targetId.startsWith("lesson:")
      ? "整节方法总结笔记"
      : question
        ? `题目笔记 · ${clipText(richTextToPlain(question.stem), 44)}`
        : "随堂思考笔记";

    notes.push({
      courseKey: n.courseKey,
      courseTitle: m.title,
      lessonId,
      lessonTitle: lessonMeta?.title ?? null,
      targetId: n.targetId,
      targetLabel,
      noteText: n.noteText,
      updatedAt: n.updatedAt,
      href: lessonId
        ? n.targetId.startsWith("lesson:")
          ? `${m.basePath}/${lessonId}`
          : `${m.basePath}/${lessonId}?tab=practice&q=${encodeURIComponent(n.targetId)}`
        : m.basePath,
    });
  }

  const bookmarks: NotebookBookmarkEntry[] = [];
  for (const b of snap.bookmarks) {
    const m = manifestByKey.get(b.courseKey);
    if (!m) continue;
    const lessonMeta = lessonTitleMap.get(`${b.courseKey}::${b.lessonId}`);
    if (!lessonMeta) continue;
    bookmarks.push({
      courseKey: b.courseKey,
      courseTitle: m.title,
      lessonId: b.lessonId,
      lessonTitle: lessonMeta.title,
      chapterTitle: lessonMeta.chapterTitle,
      status: b.status,
      lastVisitedAt: b.lastVisitedAt,
      href: `${m.basePath}/${b.lessonId}`,
    });
  }

  const cheatsheetCourses: NotebookCheatsheetCourse[] = manifests.map((m) => ({
    courseKey: m.courseKey,
    title: m.title,
    moduleName: m.moduleName,
    sections: getTutorialCheatsheet(m.courseKey),
  }));

  return {
    renderedAt: Date.now(),
    courses: manifests.map((m) => ({
      courseKey: m.courseKey,
      title: m.title,
    })),
    wrongQuestions,
    favorites,
    notes,
    bookmarks,
    cheatsheetCourses,
  };
}
