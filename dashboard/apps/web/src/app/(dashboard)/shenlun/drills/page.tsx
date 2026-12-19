import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import {
  ShenlunDrillsView,
  type AuditDrillQuestion,
  type DrillTab,
} from "@/components/shenlun/drills/shenlun-drills-view";
import type {
  PointHuntCandidate,
  PointHuntDrillQuestion,
} from "@/components/shenlun/drills/shenlun-extra-drills";
import { withLearningReader } from "@/lib/learning-db";
import { getShenlunBankQuestion } from "@/lib/shenlun-bank";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { isShenlunShortReviewTitle } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "专项微训 · 申论工坊",
  description:
    "6 大靶向碎片快训：30 秒审题秒判、44 题材料找点剔噪、大白话压字转化、公文格式排雷、17 道大作文立意快训与病文找茬实训。",
};

export const instant = false;

const ROLE_ZH: Record<string, string> = {
  measure: "做法举措",
  effect: "成效结果",
  problem: "核心问题",
  cause: "原因症结",
  meaning: "本质内涵",
  view: "观点表态",
  background: "背景铺垫",
  example: "细碎举例",
  process: "筹备过程",
  other: "修饰语境",
};

function buildDeterministicSelection(
  candidates: ReadonlyArray<{
    candidateId: string;
    quote: string;
    role: string;
    pointId: string | null;
    trap: string | null;
    note: string;
  }>,
  seed: number,
): PointHuntCandidate[] {
  const points = candidates
    .filter((c) => c.pointId !== null && c.trap === null)
    .slice(0, 3);
  const traps = candidates
    .filter((c) => c.trap !== null || c.pointId === null)
    .slice(0, 2);
  const merged: PointHuntCandidate[] = [...points, ...traps].map((c) => ({
    id: c.candidateId,
    quote: c.quote,
    isPoint: c.pointId !== null && c.trap === null,
    roleLabel: ROLE_ZH[c.role] ?? c.role,
    note: c.note,
  }));
  // 确定性交错排序，保证每次刷新一致且采分点与陷阱自然穿插
  return merged.sort((a, b) => {
    const ha = (a.id.charCodeAt(a.id.length - 1) + seed) % 13;
    const hb = (b.id.charCodeAt(b.id.length - 1) + seed) % 13;
    return ha - hb || a.id.localeCompare(b.id);
  });
}

export default async function ShenlunDrillsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [sp, { manifest }] = await Promise.all([
    searchParams,
    loadShenlunManifest(),
  ]);

  const overview = withLearningReader(
    (db) => getShenlunOverviewSnapshot(db),
    emptyShenlunOverviewSnapshot(),
  );
  const rawDone = overview.prefs.drills_done;
  const doneIds = Array.isArray(rawDone)
    ? rawDone.filter((x): x is string => typeof x === "string")
    : [];

  // 1. 精选 16 道覆盖 3 省与 4 类小题做「30 秒审题秒判快训」
  const auditQuestions: AuditDrillQuestion[] = [];
  if (manifest) {
    const candidates = manifest.questions
      .filter((q) => q.questionType !== "综合写作")
      .sort((a, b) => b.year - a.year || a.ordinal - b.ordinal)
      .slice(0, 16);

    const loaded = await Promise.all(
      candidates.map(async (q) => {
        const qid = q.questionKey.split("/")[1] ?? "q1";
        const res = await getShenlunBankQuestion(q.paperId, qid);
        const full = res.data?.question;
        if (!full) return null;
        return {
          questionKey: q.questionKey,
          paperId: q.paperId,
          year: q.year,
          province: q.province,
          title: q.title,
          questionType: q.questionType,
          isShortReview: isShenlunShortReviewTitle(q.title),
          prompt: full.prompt,
          requirements: full.requirements,
          wordLimit: full.wordLimit,
        } satisfies AuditDrillQuestion;
      }),
    );
    for (const item of loaded) {
      if (item) auditQuestions.push(item);
    }
  }

  // 2. 直连 44 道句级透视模型，精选最新 20 道含陷阱项的真题构建「材料找点剔噪」快训
  const pointHuntItems: PointHuntDrillQuestion[] = [];
  const mmRes = readShenlunMethodModelManifest();
  if (manifest && mmRes.data) {
    const qMap = new Map(manifest.questions.map((q) => [q.questionKey, q]));
    const sortedModels = [...mmRes.data.models].sort((a, b) => {
      const qa = qMap.get(a.questionKey);
      const qb = qMap.get(b.questionKey);
      return (qb?.year ?? 0) - (qa?.year ?? 0) || a.questionKey.localeCompare(b.questionKey);
    });
    for (let i = 0; i < sortedModels.length; i += 1) {
      if (pointHuntItems.length >= 20) break;
      const entry = sortedModels[i]!;
      const qMeta = qMap.get(entry.questionKey);
      if (!qMeta) continue;
      const modelRes = readShenlunMethodModel(entry.paperId, entry.questionId);
      const model = modelRes.data?.model;
      if (!model) continue;
      const picked = buildDeterministicSelection(model.candidates, i + 3);
      const hasPoints = picked.some((c) => c.isPoint);
      const hasTraps = picked.some((c) => !c.isPoint);
      if (!hasPoints || !hasTraps) continue;
      const [minPts, maxPts] = model.audit.expected.pointCountRange;
      const ptsHint = minPts === maxPts ? `${minPts}` : `${minPts}–${maxPts}`;
      pointHuntItems.push({
        questionKey: qMeta.questionKey,
        paperId: qMeta.paperId,
        year: qMeta.year,
        province: qMeta.province,
        title: qMeta.title,
        questionType: qMeta.questionType,
        promptSummary: `作答对象：${model.audit.expected.object}（预判 ${ptsHint} 个采分点）`,
        candidates: picked,
      });
    }
  }

  const validTabs: readonly DrillTab[] = [
    "audit-speed",
    "point-hunt",
    "compress",
    "gongwen-format",
    "essay-outline",
    "bad-essay",
  ];
  const initialTab: DrillTab =
    typeof sp.tab === "string" &&
    (validTabs as readonly string[]).includes(sp.tab)
      ? (sp.tab as DrillTab)
      : "audit-speed";

  return (
    <ShenlunDrillsView
      auditQuestions={auditQuestions}
      pointHuntItems={pointHuntItems}
      initialDoneIds={doneIds}
      initialTab={initialTab}
    />
  );
}
