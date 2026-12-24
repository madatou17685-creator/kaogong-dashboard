import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunEssayStudioSnapshot,
  emptyShenlunOverviewSnapshot,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  listShenlunErrorArchive,
  loadActiveBlueprint,
} from "@kg/db";
import type { ArsenalCategory } from "@kg/tutorial/shenlun-arsenal";
import {
  ShenlunArsenalView,
  type PersonalSrsReviewItem,
} from "@/components/shenlun/arsenal/shenlun-arsenal-view";
import { withReader } from "@/lib/db";
import { withLearningReader } from "@/lib/learning-db";
import type { ArsenalSrsEntry } from "@/lib/shenlun-arsenal-srs";
import { getShenlunBankQuestion } from "@/lib/shenlun-bank";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import {
  SHENLUN_ERROR_CAUSE_META,
  shenlunPaperProvinceDisplay,
} from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "素材与速查 · 申论工坊",
  description:
    "聚焦考场实用武器与高 ROI 主动记忆：公文 5 档 25 格标准格式图鉴、56 组规范词默写、8 组段落极限压字、34 组鲜活案例与个人漏点 SRS。",
};

export const instant = false;

function readStringArray(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === "string")
    : [];
}

const VALID_CATS = new Set<string>([
  "all",
  "mine",
  "phrase-convert",
  "paragraph-compress",
  "case-quote",
  "theory-effect",
]);

const CAUSE_LABEL = new Map<string, string>(
  Object.entries(SHENLUN_ERROR_CAUSE_META).map(([id, meta]) => [
    id,
    meta.label,
  ]),
);

export default async function ShenlunArsenalRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [sp, { manifest }] = await Promise.all([
    searchParams,
    loadShenlunManifest(),
  ]);
  const rawCat =
    typeof sp.cat === "string"
      ? sp.cat
      : typeof sp.tab === "string"
        ? sp.tab
        : "all";
  const initialCategory = (
    VALID_CATS.has(rawCat) ? rawCat : "all"
  ) as ArsenalCategory | "all" | "mine";
  const initialMode: "gongwen" | "browse" | "flashcard" =
    sp.view === "gongwen"
      ? "gongwen"
      : sp.mode === "flashcard"
        ? "flashcard"
        : "browse";
  const initialFocusId = typeof sp.focus === "string" ? sp.focus : null;

  const { overview, essaySnap, errorArchive } = withLearningReader(
    (db) => ({
      overview: getShenlunOverviewSnapshot(db),
      essaySnap: getShenlunEssayStudioSnapshot(db),
      errorArchive: listShenlunErrorArchive(db),
    }),
    {
      overview: emptyShenlunOverviewSnapshot(),
      essaySnap: emptyShenlunEssayStudioSnapshot(),
      errorArchive: [],
    },
  );

  // 将个人真题薄弱漏点 + 星标材料好句转成高优先 SRS 记忆卡
  const personalSrsItems: PersonalSrsReviewItem[] = [];
  const qMetaMap = new Map(
    (manifest?.questions ?? []).map((q) => [q.questionKey, q]),
  );

  const uniqueErrorKeys = [...new Set(errorArchive.map((e) => e.questionKey))].slice(
    0,
    24,
  );
  const loadedRubricLabels = new Map<
    string,
    { label: string; detail: string }
  >();

  await Promise.all(
    uniqueErrorKeys.map(async (qk) => {
      const [paperId, qid] = qk.split("/");
      if (!paperId || !qid) return;
      const res = await getShenlunBankQuestion(paperId, qid);
      const q = res.data?.question;
      if (!q) return;
      for (const pt of q.rubric.points) {
        loadedRubricLabels.set(`${qk}::${pt.pointId}`, {
          label: pt.label,
          detail: pt.note ?? "",
        });
      }
      for (const ec of q.rubric.essayCriteria) {
        loadedRubricLabels.set(`${qk}::${ec.criterionId}`, {
          label: ec.label,
          detail: ec.description,
        });
      }
    }),
  );

  for (const err of errorArchive.slice(0, 40)) {
    const qMeta = qMetaMap.get(err.questionKey);
    const rubricMeta = loadedRubricLabels.get(`${err.questionKey}::${err.itemId}`);
    const sourceLabel = qMeta
      ? `${qMeta.year} ${shenlunPaperProvinceDisplay(qMeta.province, qMeta.paperId)} · ${qMeta.title}`
      : err.questionKey;
    const causeText =
      err.errorCauses.length > 0
        ? err.errorCauses.map((c) => CAUSE_LABEL.get(c) ?? c).join(" / ")
        : err.status === "missed" || err.status === "needs-work"
          ? "未命中要点"
          : "覆盖不全";
    const isEssay = qMeta?.questionType === "综合写作" || err.itemKind === "essay_criterion";
    personalSrsItems.push({
      id: `mistake-${err.questionKey}-${err.itemId}`,
      kind: "mistake",
      sourceLabel,
      questionKey: err.questionKey,
      questionType: isEssay ? "综合写作" : (qMeta?.questionType ?? "小题通用"),
      front: `【真题漏点复背 · ${sourceLabel}】\n上次失分归因：${causeText}。回想本题这项要点/维度的采分表述与避坑动作：`,
      back: [
        rubricMeta?.label ? `要点标准：${rubricMeta.label}` : `条目：${err.itemId}`,
        rubricMeta?.detail ?? "",
        err.note ? `你的复盘笔记：${err.note}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      insertText: rubricMeta?.label ?? err.note ?? err.itemId,
      badge: causeText,
    });
  }

  for (const anno of essaySnap.starredAnnotations.slice(0, 30)) {
    const qMeta = qMetaMap.get(anno.questionKey);
    const sourceLabel = qMeta
      ? `${qMeta.year} ${shenlunPaperProvinceDisplay(qMeta.province, qMeta.paperId)} · ${qMeta.title}`
      : anno.questionKey;
    personalSrsItems.push({
      id: `anno-${anno.id}`,
      kind: "starred-annotation",
      sourceLabel,
      questionKey: anno.questionKey,
      questionType: qMeta?.questionType ?? "小题通用",
      front: `【星标材料好句 · ${sourceLabel}】\n材料原句：「${anno.quote}」\n试着提炼其规范概括词或论证角度：`,
      back: anno.refinedPhrase
        ? `你的提炼规范词：${anno.refinedPhrase}\n原句：${anno.quote}`
        : `原句储备：${anno.quote}（可直接在工作台或复盘中心补充规范词提炼）`,
      insertText: anno.refinedPhrase || anno.quote,
      badge: anno.refinedPhrase ? "星标已提炼" : "星标原句",
    });
  }

  let examDate: string | null = null;
  try {
    examDate = withReader((db) => loadActiveBlueprint(db).examDate ?? null);
  } catch {
    examDate = null;
  }

  const rawSrs = overview.prefs.arsenal_srs;
  const initialSrsMap =
    rawSrs && typeof rawSrs === "object" && !Array.isArray(rawSrs)
      ? (rawSrs as Record<string, ArsenalSrsEntry>)
      : {};

  return (
    <ShenlunArsenalView
      initialStarredIds={readStringArray(overview.prefs.arsenal_stars)}
      initialMasteredIds={readStringArray(overview.prefs.arsenal_mastered)}
      initialSrsMap={initialSrsMap}
      initialPersonalAssets={essaySnap.assets}
      initialPersonalSrsItems={personalSrsItems}
      initialCategory={initialCategory}
      initialMode={initialMode}
      initialFocusId={initialFocusId}
      examDate={examDate}
    />
  );
}
