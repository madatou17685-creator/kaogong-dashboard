import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import {
  emptyCourseLearningSnapshot,
  getCourseLearningSnapshot,
  type LessonStatus,
  type ShenlunQuestionStage,
} from "@kg/db";
import { getShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal";
import {
  getShenlunCompactDemo,
  toCompactDemoReference,
} from "@kg/tutorial/shenlun-compact-demos";
import { SHENLUN_ESSAY_DRILLS } from "@kg/tutorial/shenlun-essay-drills";
import {
  SHENLUN_CHEATSHEET_TABS,
  SHENLUN_CURRICULUM_COURSE_KEY,
  SHENLUN_TRACKS,
  getAdjacentShenlunLessons,
  getLessonsForTrack,
  getPrimaryWorkedExampleIndex,
  getShenlunLesson,
  getShenlunTrack,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
  type ShenlunExamBlueprint,
} from "@kg/tutorial/shenlun-curriculum";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import {
  ShenlunLessonWorkbench,
  type ShenlunWorkbenchTab,
} from "@/components/shenlun/learn/shenlun-lesson-workbench";
import type { ShenlunOutlineTrackGroup } from "@/components/shenlun/learn/shenlun-lesson-drawers";
import type {
  GuidedExampleData,
  WorkedExampleLoadedItem,
} from "@/components/shenlun/learn/shenlun-guided-types";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import { buildReferenceTabLabels } from "@/components/shenlun/workspace/diagnosis-panel-meta";
import {
  readCachedShenlunOverviewSnapshot,
  withLearningReader,
} from "@/lib/learning-db";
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
  if (!lesson) return { title: "申论题型精学" };
  return {
    title: `${lesson.code} ${lesson.title} · 申论工坊`,
    description: lesson.mantra,
  };
}

async function loadExampleData(
  questionKey: string,
  kind: "small" | "essay",
  paperTitleMap?: ReadonlyMap<string, string>,
): Promise<GuidedExampleData | null> {
  const [paperId, questionId] = questionKey.split("/");
  if (!paperId || !questionId) return null;

  const qRes = await getShenlunBankQuestion(paperId, questionId);
  const bankQ = qRes.data;
  if (!bankQ) return null;

  let rawMaterials = bankQ.materials;
  let resolvedPaperTitle = paperTitleMap?.get(bankQ.paperId) ?? "";
  if (rawMaterials.length === 0 || !resolvedPaperTitle) {
    const paperRes = await getShenlunBankPaper(paperId);
    if (rawMaterials.length === 0) {
      rawMaterials = paperRes.data?.materials ?? [];
    }
    if (!resolvedPaperTitle) {
      resolvedPaperTitle = paperRes.data?.title ?? bankQ.paperId;
    }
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

  const compactDemo = kind === "small" ? getShenlunCompactDemo(questionKey) : null;
  const rawReferences = compactDemo
    ? [...bankQ.question.references, toCompactDemoReference(compactDemo)]
    : bankQ.question.references;
  const refTabLabels = buildReferenceTabLabels(rawReferences, bankQ.paperId);
  const references = rawReferences.map((r, idx) => ({
    referenceId: r.referenceId,
    label: refTabLabels[idx] ?? (r.organization || `参考示范 ${idx + 1}`),
    organization: r.organization,
    referenceGroup: r.referenceGroup,
    notes: r.notes,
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
      paperTitle: resolvedPaperTitle,
      questionId: bankQ.question.questionId,
      year: bankQ.year,
      province: bankQ.province,
      provinceDisplay,
      questionType: bankQ.question.questionType,
      isShortReview: isShenlunShortReviewTitle(bankQ.question.title),
      maxScore: bankQ.question.maxScore,
      title: bankQ.question.title,
      prompt: bankQ.question.prompt,
      requirements: bankQ.question.requirements,
      wordLimit: bankQ.question.wordLimit,
      materials,
      points: bankQ.question.rubric.points.map((p) => ({
        pointId: p.pointId,
        label: p.label,
        materialEvidence: p.materialEvidence.map((ev) => ({
          paragraphId: ev.paragraphId,
          quote: ev.quote,
        })),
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
    paperTitle: resolvedPaperTitle,
    questionId: bankQ.question.questionId,
    year: bankQ.year,
    province: bankQ.province,
    provinceDisplay,
    maxScore: bankQ.question.maxScore,
    title: bankQ.question.title,
    prompt: bankQ.question.prompt,
    requirements: bankQ.question.requirements,
    wordLimit: bankQ.question.wordLimit,
    materials,
    references,
    essayCriteria: bankQ.question.rubric.essayCriteria.map((c) => ({
      criterionId: c.criterionId,
      label: c.label,
      description: c.description,
    })),
    drill,
  };
}

function parseSavedOutlines(
  raw: unknown,
): Record<string, SavedEssayOutlineDraft> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, SavedEssayOutlineDraft> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const rec = v as Record<string, unknown>;
    const ptsRaw = Array.isArray(rec.pts) ? rec.pts : [];
    out[k] = {
      pickedTheme: typeof rec.pickedTheme === "string" ? rec.pickedTheme : "",
      title: typeof rec.title === "string" ? rec.title : "",
      thesis: typeof rec.thesis === "string" ? rec.thesis : "",
      pts: [
        typeof ptsRaw[0] === "string" ? ptsRaw[0] : "",
        typeof ptsRaw[1] === "string" ? ptsRaw[1] : "",
        typeof ptsRaw[2] === "string" ? ptsRaw[2] : "",
      ],
      updatedAt: typeof rec.updatedAt === "number" ? rec.updatedAt : 0,
    };
  }
  return out;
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

  const { manifest } = await loadShenlunManifest();
  const paperTitleMap = new Map<string, string>(
    (manifest?.papers ?? []).map((p) => [p.paperId, p.title]),
  );

  const [modelManifestRes, workedLoadedRaw, guidedData] = await Promise.all([
    Promise.resolve(readShenlunMethodModelManifest()),
    Promise.all(
      lesson.workedExamples.map(async (cfg) => {
        const loaded = await loadExampleData(
          cfg.questionKey,
          cfg.kind,
          paperTitleMap,
        );
        return loaded ? { config: cfg, data: loaded } : null;
      }),
    ),
    loadExampleData(
      lesson.guidedExample.questionKey,
      lesson.guidedExample.kind,
      paperTitleMap,
    ),
  ]);

  const workedExamples: WorkedExampleLoadedItem[] = workedLoadedRaw.filter(
    (item): item is WorkedExampleLoadedItem => item !== null,
  );

  const expectedItemCounts = manifest
    ? buildShenlunExpectedItemCounts(manifest)
    : undefined;

  const overview = readCachedShenlunOverviewSnapshot(expectedItemCounts);
  const courseSnapshot = withLearningReader(
    (db) => getCourseLearningSnapshot(db, SHENLUN_CURRICULUM_COURSE_KEY),
    emptyCourseLearningSnapshot(SHENLUN_CURRICULUM_COURSE_KEY),
  );

  const track = getShenlunTrack(lesson.trackId);
  const { prev, next } = getAdjacentShenlunLessons(lesson.slug);
  const rawBlueprintId = resolveActiveExamBlueprintId();
  const shenlunBlueprint: ShenlunExamBlueprint | null =
    rawBlueprintId === "jiangsu-a" ||
    rawBlueprintId === "zhejiang-a" ||
    rawBlueprintId === "guangdong"
      ? rawBlueprintId
      : null;

  const defaultWorkedExampleIndex = getPrimaryWorkedExampleIndex(
    lesson,
    shenlunBlueprint,
  );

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

  // 通用全题型均衡模式：按年份降序展示本讲脱手真题，不按特定省份偏置排序
  const practiceQuestions = manifest
    ? lesson.practiceKeys
        .map((key) => manifest.questions.find((q) => q.questionKey === key))
        .filter((q): q is NonNullable<typeof q> => q !== undefined)
        .sort((a, b) => b.year - a.year)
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

  const initialOutlineDrafts = parseSavedOutlines(
    overview.prefs.drills_essay_outlines,
  );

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
      workedExamples={workedExamples}
      defaultWorkedExampleIndex={defaultWorkedExampleIndex}
      initialOutlineDrafts={initialOutlineDrafts}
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
    />
  );
}
