import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import {
  emptyCourseLearningSnapshot,
  emptyShenlunOverviewSnapshot,
  getCourseLearningSnapshot,
  getShenlunOverviewSnapshot,
  type LessonStatus,
  type ShenlunQuestionStage,
} from "@kg/db";
import { getShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal";
import { SHENLUN_ESSAY_DRILLS } from "@kg/tutorial/shenlun-essay-drills";
import { SHENLUN_CHEATSHEET_TABS } from "@kg/tutorial/shenlun-method";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import {
  SHENLUN_CURRICULUM_COURSE_KEY,
  SHENLUN_TRACKS,
  getAdjacentShenlunLessons,
  getLessonBlueprintPriority,
  getLessonsForTrack,
  getShenlunLesson,
  getShenlunTrack,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
} from "@kg/tutorial/shenlun-curriculum";
import {
  ShenlunLessonWorkbench,
  type ShenlunWorkbenchTab,
} from "@/components/shenlun/learn/shenlun-lesson-workbench";
import type { ShenlunOutlineTrackGroup } from "@/components/shenlun/learn/shenlun-lesson-drawers";
import type { GuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import { withLearningReader } from "@/lib/learning-db";
import {
  getShenlunBankPaper,
  getShenlunBankQuestion,
} from "@/lib/shenlun-bank";
import { resolveActiveExamBlueprintId } from "@/lib/shenlun-province-pref";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import {
  buildShenlunExpectedItemCounts,
  isShenlunShortReviewTitle,
  shenlunPaperProvinceDisplay,
} from "@/lib/shenlun2-types";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lesson = getShenlunLesson(slug);
  if (!lesson) return { title: "申论题型教程" };
  return {
    title: `${lesson.code} ${lesson.title} · 申论工坊`,
    description: lesson.mantra,
  };
}

async function loadGuidedExampleData(
  questionKey: string,
  kind: "small" | "essay",
): Promise<GuidedExampleData | null> {
  const [paperId, questionId] = questionKey.split("/");
  if (!paperId || !questionId) return null;

  const qRes = await getShenlunBankQuestion(paperId, questionId);
  const bankQ = qRes.data;
  if (!bankQ) return null;

  let rawMaterials = bankQ.materials;
  if (rawMaterials.length === 0) {
    const paperRes = await getShenlunBankPaper(paperId);
    rawMaterials = paperRes.data?.materials ?? [];
  }

  const materials = rawMaterials.map((m) => ({
    materialId: m.materialId,
    label: m.label,
    title: m.title,
    paragraphs: m.paragraphs.map((p) => ({
      paragraphId: p.paragraphId,
      text: p.text,
    })),
  }));

  const references = bankQ.question.references.map((r, idx) => ({
    referenceId: r.referenceId,
    label: r.organization || `参考示范 ${idx + 1}`,
    answerText: r.answerText,
  }));

  const provinceDisplay = shenlunPaperProvinceDisplay(
    bankQ.province,
    bankQ.paperId,
  );

  if (kind === "small") {
    const modelRes = readShenlunMethodModel(paperId, questionId);
    const model = modelRes.data?.model;
    if (!model) return null;

    return {
      kind: "small",
      questionKey: bankQ.questionKey,
      paperId: bankQ.paperId,
      questionId: bankQ.question.questionId,
      year: bankQ.year,
      provinceDisplay,
      questionType: bankQ.question.questionType,
      isShortReview: isShenlunShortReviewTitle(bankQ.question.title),
      title: bankQ.question.title,
      prompt: bankQ.question.prompt,
      requirements: bankQ.question.requirements,
      wordLimit: bankQ.question.wordLimit,
      materials,
      points: bankQ.question.rubric.points.map((p) => ({
        pointId: p.pointId,
        label: p.label,
      })),
      references,
      model,
    };
  }

  const drill = SHENLUN_ESSAY_DRILLS.find((d) => d.questionKey === questionKey);
  if (!drill) return null;

  return {
    kind: "essay",
    questionKey: bankQ.questionKey,
    paperId: bankQ.paperId,
    questionId: bankQ.question.questionId,
    year: bankQ.year,
    provinceDisplay,
    title: bankQ.question.title,
    prompt: bankQ.question.prompt,
    requirements: bankQ.question.requirements,
    wordLimit: bankQ.question.wordLimit,
    materials,
    references,
    drill,
  };
}

export default async function ShenlunLearnLessonRoute({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const lesson = getShenlunLesson(slug);
  if (!lesson) {
    notFound();
  }
  if (lesson.slug !== slug) {
    redirect(`/shenlun/learn/${lesson.slug}`);
  }

  const [{ manifest }, modelManifestRes, guidedData] = await Promise.all([
    loadShenlunManifest(),
    Promise.resolve(readShenlunMethodModelManifest()),
    loadGuidedExampleData(
      lesson.guidedExample.questionKey,
      lesson.guidedExample.kind,
    ),
  ]);

  const expectedItemCounts = manifest
    ? buildShenlunExpectedItemCounts(manifest)
    : undefined;

  const { courseSnapshot, overview } = withLearningReader(
    (db) => ({
      courseSnapshot: getCourseLearningSnapshot(
        db,
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
      overview: getShenlunOverviewSnapshot(db, { expectedItemCounts }),
    }),
    {
      courseSnapshot: emptyCourseLearningSnapshot(
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
      overview: emptyShenlunOverviewSnapshot(),
    },
  );

  const track = getShenlunTrack(lesson.trackId);
  const { prev, next } = getAdjacentShenlunLessons(lesson.slug);
  const blueprintId = resolveActiveExamBlueprintId();
  const blueprintBadge = getLessonBlueprintPriority(lesson, blueprintId);

  const outlineTracks: ShenlunOutlineTrackGroup[] = SHENLUN_TRACKS.map((t) => ({
    id: t.id,
    ordinal: t.ordinal,
    title: t.title,
    lessons: getLessonsForTrack(t.id).map((l) => ({
      slug: l.slug,
      code: l.code,
      shortTitle: l.shortTitle,
      status: resolveCurriculumLessonStatus(
        courseSnapshot.lessons,
        l.slug,
      ) as LessonStatus,
    })),
  }));

  const initialStatus = resolveCurriculumLessonStatus(
    courseSnapshot.lessons,
    lesson.slug,
  ) as LessonStatus;
  const initialBookmarked =
    courseSnapshot.lessons[lesson.slug]?.bookmarked ?? false;
  const initialNoteText =
    courseSnapshot.notes[`lesson:${lesson.slug}`]?.noteText ?? "";

  const guidedQState =
    courseSnapshot.questions[guidedExampleQuestionId(lesson.slug)];
  const initialGuidedDraft = guidedQState?.draftPayload ?? "";
  const initialGuidedCompleted =
    Boolean(guidedQState?.currentCorrect) || initialStatus === "mastered";

  const practiceQuestions = manifest
    ? lesson.practiceKeys
        .map((key) => manifest.questions.find((q) => q.questionKey === key))
        .filter((q): q is NonNullable<typeof q> => q !== undefined)
    : [];

  const questionStages: Record<string, ShenlunQuestionStage> = {};
  for (const [k, v] of Object.entries(overview.questions)) {
    questionStages[k] = v.stage;
  }

  const methodModelKeys = modelManifestRes.data
    ? modelManifestRes.data.models.map((m) => m.questionKey)
    : [];

  const linkedArsenalCards = lesson.linkedArsenalIds
    .map((id) => getShenlunArsenalCard(id))
    .filter((c): c is NonNullable<typeof c> => c !== null);

  const rawTab = typeof sp.tab === "string" ? sp.tab : undefined;
  const initialTab: ShenlunWorkbenchTab =
    rawTab === "practice" ? "practice" : rawTab === "bank" ? "bank" : "study";

  return (
    <ShenlunLessonWorkbench
      lesson={lesson}
      track={track}
      prevLesson={prev ? { slug: prev.slug, title: prev.title } : null}
      nextLesson={next ? { slug: next.slug, title: next.title } : null}
      outlineTracks={outlineTracks}
      cheatsheetTabs={SHENLUN_CHEATSHEET_TABS}
      linkedArsenalCards={linkedArsenalCards}
      guidedData={guidedData}
      initialGuidedDraft={initialGuidedDraft}
      initialGuidedCompleted={initialGuidedCompleted}
      practiceQuestions={practiceQuestions}
      questionStages={questionStages}
      methodModelKeys={methodModelKeys}
      initialStatus={initialStatus}
      initialBookmarked={initialBookmarked}
      initialNoteText={initialNoteText}
      initialTab={initialTab}
      blueprintBadge={blueprintBadge}
    />
  );
}
