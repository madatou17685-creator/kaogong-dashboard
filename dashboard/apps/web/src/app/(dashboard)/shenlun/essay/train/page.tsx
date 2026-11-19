import type { Metadata } from "next";
import { io } from "next/cache";
import { BookOpen } from "lucide-react";
import { shenlunEssayDrillsByProvince } from "@kg/tutorial/shenlun-essay-drills";
import { EssayTrainPage } from "@/components/shenlun/essay-train-page";
import { EmptyState } from "@/components/states";
import { PageHeader } from "@/components/ui/page-header";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { loadShenlunEssayTrainQuestionViews } from "@/lib/shenlun-essay-view-server";
import {
  buildShenlunProvinceSwitchOptions,
  readShenlunProvince,
  shenlunProvinceLabel,
} from "@/lib/shenlun-province";

export const instant = false;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await searchParams;
  const province = readShenlunProvince(params.province);
  const count = shenlunEssayDrillsByProvince(province).length;
  return {
    title: "大作文方法训练 · 申论",
    description: `${count} 道${shenlunProvinceLabel(province)} 大作文：判主题类型、圈题干、定骨架、填模板、上手写；本地对照自评，不评分。`,
  };
}

export default async function ShenlunEssayTrainRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, bank] = await Promise.all([
    searchParams,
    getShenlunBankManifest(),
  ]);
  const province = readShenlunProvince(params.province);
  const provinceOptions = bank.data
    ? buildShenlunProvinceSwitchOptions(
        bank.data,
        province,
        "/shenlun/essay/train",
      )
    : [];
  const loaded = await loadShenlunEssayTrainQuestionViews(province);
  const drills = shenlunEssayDrillsByProvince(province);
  const { questions, error } = loaded;
  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 大作文 / 方法训练"
          title="大作文方法训练"
          description="先拆题，再填模板，最后上手写。"
        />
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="题库还没有构建"
            description={
              <span>
                {error}
                <br />
                在 dashboard/ 下运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                  {SHENLUN_BANK_BUILD_COMMAND}
                </code>
                ，然后刷新本页。
              </span>
            }
          />
        </section>
      </div>
    );
  }

  const drillKeys = new Set(drills.map((drill) => drill.questionKey));
  const initialQuestionParam = params.question;
  const initialQuestionKey =
    typeof initialQuestionParam === "string" &&
    questions.some(
      (question) =>
        question.questionKey === initialQuestionParam &&
        drillKeys.has(question.questionKey),
    )
      ? initialQuestionParam
      : null;

  return (
    <EssayTrainPage
      province={province}
      provinceOptions={provinceOptions}
      questions={questions}
      drills={drills}
      initialQuestionKey={initialQuestionKey}
    />
  );
}
