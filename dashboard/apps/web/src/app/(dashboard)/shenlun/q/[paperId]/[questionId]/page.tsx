import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { resolveShenlunPaperProvenance } from "@kg/tutorial";
import { HubAnswerWorkspace } from "@/components/shenlun/hub-answer-workspace";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import {
  SHENLUN_BANK_BUILD_COMMAND,
  buildShenlunBankPracticeBlock,
  getShenlunBankManifest,
  getShenlunBankNeighbors,
  getShenlunBankPaper,
  getShenlunBankQuestion,
} from "@/lib/shenlun-bank";
import { shenlunProvinceLabel } from "@/lib/shenlun-province";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
}): Promise<Metadata> {
  const { paperId, questionId } = await params;
  const result = await getShenlunBankQuestion(paperId, questionId);
  return {
    title: result.data
      ? `${result.data.question.title} · 申论`
      : "申论作答",
  };
}

export default async function ShenlunQuestionRoute({
  params,
  searchParams,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [{ paperId, questionId }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const [entryResult, paperResult, manifestResult] = await Promise.all([
    getShenlunBankQuestion(paperId, questionId),
    getShenlunBankPaper(paperId),
    getShenlunBankManifest(),
  ]);

  if (entryResult.data === null || paperResult.data === null) {
    const error = entryResult.error ?? paperResult.error ?? "题库不可用";
    if (error.includes("未构建")) {
      return (
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {error}
                <br />
                运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                  {SHENLUN_BANK_BUILD_COMMAND}
                </code>
                ，然后刷新本页。
              </span>
            }
          />
        </Panel>
      );
    }
    notFound();
  }

  const entry = entryResult.data;
  const paper = paperResult.data;
  const block = buildShenlunBankPracticeBlock(entry, paper);
  const neighbors = getShenlunBankNeighbors(paper, entry.question.questionId);
  const fromBank = query.from === "bank";
  const bankParams = new URLSearchParams();
  if (entry.province !== "jiangsu-a") {
    bankParams.set("province", entry.province);
  }
  for (const key of ["type", "year", "state", "sort"] as const) {
    const value = query[key];
    if (typeof value === "string" && value.length > 0) {
      bankParams.set(key, value);
    }
  }
  const bankHref = fromBank
    ? `/shenlun/bank${bankParams.size > 0 ? `?${bankParams.toString()}` : ""}`
    : null;
  const originParams = new URLSearchParams(bankParams);
  originParams.set("from", "bank");
  const originSuffix = fromBank ? `?${originParams.toString()}` : "";
  const provenance = manifestResult.data
    ? resolveShenlunPaperProvenance(
        manifestResult.data,
        paperId,
        entry.province,
      )
    : null;

  return (
    <HubAnswerWorkspace
      block={block}
      year={entry.year}
      provinceLabel={shenlunProvinceLabel(entry.province)}
      source={entry.source}
      answerNote={entry.answerNote}
      paperMaterials={paper.materials}
      neighbors={neighbors}
      materialMode="inline"
      fromPaper={query.from === "paper"}
      fromBank={fromBank}
      fromQueue={query.from === "queue"}
      bankHref={bankHref}
      originSuffix={originSuffix}
      provenance={provenance}
    />
  );
}
