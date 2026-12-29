import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import {
  emptyCourseLearningSnapshot,
  emptyShenlunEssayStudioSnapshot,
  getCourseLearningSnapshot,
  getShenlunEssayStudioSnapshot,
  listShenlunErrorArchive,
  loadActiveBlueprint,
  type LessonStatus,
} from "@kg/db";
import { SHENLUN_ARSENAL_CARDS } from "@kg/tutorial/shenlun-arsenal";
import type { ShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal-meta";
import {
  SHENLUN_CURRICULUM_COURSE_KEY,
  SHENLUN_LESSONS,
  SHENLUN_TRACKS,
  getLessonBlueprintPriority,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
  type ShenlunExamBlueprint,
} from "@kg/tutorial/shenlun-curriculum";
import { getExamPreset } from "@kg/db/exam-presets";
import { Panel } from "@/components/panel";
import { EmptyState, Skeleton } from "@/components/states";
import {
  ShenlunHomeView,
  type ShenlunHomeLessonRow,
} from "@/components/shenlun/shenlun-home-view";
import {
  readCachedShenlunOverviewSnapshot,
  withLearningReader,
} from "@/lib/learning-db";
import { withReader } from "@/lib/db";
import {
  isArsenalCardDue,
  sortArsenalFlashcardDeck,
  type ArsenalSrsEntry,
} from "@/lib/shenlun-arsenal-srs";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { resolveActiveExamBlueprintId } from "@/lib/shenlun-province-pref";
import { buildShenlunErrorCauseProfile } from "@/lib/shenlun-review-helpers";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "申论工坊 · 题型精学",
  description:
    "按考场题型分 6 篇 15 讲范例驱动精学：先看 1–2 道真题逐刀演示，再做全新真题自由划线与 25 格仿练，直连 61 道全真题双栏考场实战。",
};

function selectDailyMicroRecallBundle(
  prefs: Readonly<Record<string, unknown>>,
  essaySnap: ReturnType<typeof emptyShenlunEssayStudioSnapshot>,
) {
  // 首页「今日 10 卡微默写」仅向客户端下发 ≤ 10 张高 ROI 到期卡（严守 UI-05 首屏体积红线）
  const rawStars = prefs.arsenal_stars;
  const starredSet = new Set(
    Array.isArray(rawStars)
      ? rawStars.filter((x): x is string => typeof x === "string")
      : [],
  );
  const rawMastered = prefs.arsenal_mastered;
  const masteredSet = new Set(
    Array.isArray(rawMastered)
      ? rawMastered.filter((x): x is string => typeof x === "string")
      : [],
  );
  const rawSrs = prefs.arsenal_srs;
  const fullSrsMap =
    rawSrs && typeof rawSrs === "object" && !Array.isArray(rawSrs)
      ? (rawSrs as Record<string, ArsenalSrsEntry>)
      : {};

  const personalAssetCards: ShenlunArsenalCard[] = essaySnap.assets.map((a) => {
    let text = a.payloadJson;
    try {
      const parsed = JSON.parse(a.payloadJson) as { text?: string };
      if (parsed.text) text = parsed.text;
    } catch {
      // keep raw
    }
    return {
      id: `personal-${a.id}`,
      category: "case-quote",
      subCategory: `个人金句 · ${a.theme ?? "自建"}`,
      master: "克制政论",
      domain: "大作文通用",
      title: a.title,
      mantra: `个人专属素材（${a.theme ?? "通用"}）`,
      body: text,
      insertText: text,
      usageTip: "来自你的个人闪卡库，可在写作工作台侧栏一键插入。",
      flashcardFront: `【个人素材 · ${a.theme ?? "自建"}】闭眼默背「${a.title}」的核心表述：`,
      flashcardBack: text,
      tags: [a.theme ?? "个人素材", a.title],
      srsEligible: true,
    };
  });

  const starredAnnoCards: ShenlunArsenalCard[] = essaySnap.starredAnnotations
    .slice(0, 12)
    .map((anno) => ({
      id: `anno-${anno.id}`,
      category: "case-quote",
      subCategory: anno.refinedPhrase ? "星标好句 · 已提炼" : "星标材料原句",
      master: "实证说理",
      domain: "小题通用",
      title: (anno.refinedPhrase || anno.quote).slice(0, 20),
      mantra: "真题材料摘录",
      body: anno.refinedPhrase || anno.quote,
      insertText: anno.refinedPhrase || anno.quote,
      usageTip: `来源真题：${anno.questionKey}`,
      flashcardFront: `【星标材料好句】原句：「${anno.quote}」\n试着提炼其规范概括词或论证角度：`,
      flashcardBack: anno.refinedPhrase
        ? `你的提炼规范词：${anno.refinedPhrase}\n原句：${anno.quote}`
        : `原句储备：${anno.quote}`,
      tags: ["星标好句", anno.questionKey],
      srsEligible: true,
    }));

  const eligibleBuiltInCards = SHENLUN_ARSENAL_CARDS.filter(
    (c) => c.srsEligible === true || starredSet.has(c.id),
  );
  const nowTs = Date.now();
  const microCandidates = [
    ...personalAssetCards,
    ...starredAnnoCards,
    ...eligibleBuiltInCards,
  ];
  const duePool = microCandidates.filter((c) =>
    isArsenalCardDue(c.id, fullSrsMap, masteredSet, nowTs),
  );
  const dueSorted = sortArsenalFlashcardDeck(duePool, fullSrsMap, nowTs);
  const dailyMicroCards = dueSorted.slice(0, 10);
  const initialDailySrsMap: Record<string, ArsenalSrsEntry> = {};
  for (const card of dailyMicroCards) {
    const entry = fullSrsMap[card.id];
    if (entry) initialDailySrsMap[card.id] = entry;
  }
  return {
    dailyMicroCards,
    dailyMicroDueTotal: duePool.length,
    initialDailySrsMap,
  };
}

async function ShenlunHomeContent() {
  await io();
  const { manifest, error } = await loadShenlunManifest();

  if (!manifest) {
    return (
      <Panel title="申论题库未就绪">
        <EmptyState
          title="还没有可练习的申论题"
          description={
            <span>
              {error ?? "题库未构建。"}
              <br />
              运行{" "}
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

  const expectedItemCounts = buildShenlunExpectedItemCounts(manifest);
  const overview = readCachedShenlunOverviewSnapshot(expectedItemCounts);

  const { courseSnapshot, errorItems, essaySnap } = withLearningReader(
    (db) => ({
      courseSnapshot: getCourseLearningSnapshot(
        db,
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
      errorItems: listShenlunErrorArchive(db),
      essaySnap: getShenlunEssayStudioSnapshot(db),
    }),
    {
      courseSnapshot: emptyCourseLearningSnapshot(
        SHENLUN_CURRICULUM_COURSE_KEY,
      ),
      errorItems: [],
      essaySnap: emptyShenlunEssayStudioSnapshot(),
    },
  );

  const { dailyMicroCards, dailyMicroDueTotal, initialDailySrsMap } =
    selectDailyMicroRecallBundle(overview.prefs, essaySnap);

  let examDate: string | null = null;
  try {
    examDate = withReader((db) => loadActiveBlueprint(db).examDate ?? null);
  } catch {
    examDate = null;
  }

  const errorProfile = buildShenlunErrorCauseProfile(errorItems, 12);
  const rawBlueprintId = resolveActiveExamBlueprintId();
  const shenlunBlueprint: ShenlunExamBlueprint | null =
    rawBlueprintId === "jiangsu-a" ||
    rawBlueprintId === "zhejiang-a" ||
    rawBlueprintId === "guangdong"
      ? rawBlueprintId
      : null;
  const activePresetLabel = rawBlueprintId
    ? (getExamPreset(rawBlueprintId)?.shortLabel ?? null)
    : null;

  const lessonRows: ShenlunHomeLessonRow[] = SHENLUN_LESSONS.map((lesson) => {
    const status = resolveCurriculumLessonStatus(
      courseSnapshot.lessons,
      lesson.slug,
    ) as LessonStatus;
    const bookmarked = courseSnapshot.lessons[lesson.slug]?.bookmarked ?? false;
    const guidedState =
      courseSnapshot.questions[guidedExampleQuestionId(lesson.slug)];
    const guidedDone =
      Boolean(guidedState?.currentCorrect) || status === "mastered";
    const guidedHasDraft =
      !guidedDone && (guidedState?.draftPayload?.trim().length ?? 0) > 0;
    const bankDone = lesson.practiceKeys.filter(
      (qk) => (overview.questions[qk]?.submittedCount ?? 0) > 0,
    ).length;

    return {
      slug: lesson.slug,
      order: lesson.order,
      code: lesson.code,
      trackId: lesson.trackId,
      title: lesson.title,
      subtitle: lesson.subtitle,
      mantra: lesson.mantra,
      durationMin: lesson.durationMin,
      status,
      bookmarked,
      guidedDone,
      guidedHasDraft,
      bankDone,
      bankTotal: lesson.practiceKeys.length,
      practiceKeys: lesson.practiceKeys,
      priority: getLessonBlueprintPriority(lesson, shenlunBlueprint),
    };
  });

  return (
    <ShenlunHomeView
      manifest={manifest}
      overview={overview}
      tracks={SHENLUN_TRACKS}
      lessonRows={lessonRows}
      errorProfile={errorProfile}
      activePresetId={rawBlueprintId}
      activePresetLabel={activePresetLabel}
      dailyMicroCards={dailyMicroCards}
      dailyMicroDueTotal={dailyMicroDueTotal}
      initialDailySrsMap={initialDailySrsMap}
      examDate={examDate}
    />
  );
}

function ShenlunHomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-32 rounded-card" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-24 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-72 rounded-card" />
    </div>
  );
}

export default function ShenlunHomeRoute() {
  return (
    <Suspense fallback={<ShenlunHomeSkeleton />}>
      <ShenlunHomeContent />
    </Suspense>
  );
}
