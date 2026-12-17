import type { Metadata } from "next";
import { io } from "next/cache";
import {
  emptyShenlunOverviewSnapshot,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import {
  ShenlunDrillsView,
  type AuditDrillQuestion,
} from "@/components/shenlun/drills/shenlun-drills-view";
import { withLearningReader } from "@/lib/learning-db";
import { getShenlunBankQuestion } from "@/lib/shenlun-bank";
import { loadShenlunManifest } from "@/lib/shenlun2-projection";
import { isShenlunShortReviewTitle } from "@/lib/shenlun2-types";

export const metadata: Metadata = {
  title: "专项刻意微训 · 申论工坊",
  description:
    "大作文 10 分钟立意与分论点快训（17 道真题）、白鹭 30 秒审题秒判、大白话转规范词极限压字与 DAY 51 病文找茬实训。",
};

export const instant = false;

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

  // 精选 16 道覆盖 5 大题型与 3 省的小题做「30 秒审题秒判快训」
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

  const initialTab =
    sp.tab === "audit-speed" ||
    sp.tab === "compress" ||
    sp.tab === "bad-essay"
      ? sp.tab
      : "essay-outline";

  return (
    <ShenlunDrillsView
      auditQuestions={auditQuestions}
      initialDoneIds={doneIds}
      initialTab={initialTab}
    />
  );
}
