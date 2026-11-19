import type { Metadata } from "next";
import { io } from "next/cache";
import { BookOpen } from "lucide-react";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  shenlunEssayDrillsByProvince,
} from "@kg/tutorial/shenlun-essay-drills";
import { ShenlunEssayPage } from "@/components/shenlun/essay-page";
import { EmptyState } from "@/components/states";
import { PageHeader } from "@/components/ui/page-header";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { loadShenlunEssayQuestionViews } from "@/lib/shenlun-essay-view-server";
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
  const label = shenlunProvinceLabel(province);
  return {
    title: "大作文专项 · 申论",
    description: `${count} 道${label} 大作文真题：袁东方法、提纲训练、成文与自评${
      province === "jiangsu-a" ? "；另附 3 道跨省例题" : ""
    }。`,
  };
}

export default async function ShenlunEssayRoute({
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
        "/shenlun/essay",
      )
    : [];
  const { questions, error } = await loadShenlunEssayQuestionViews(province);
  const drills = shenlunEssayDrillsByProvince(province);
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
  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 大作文"
          title="大作文专项"
          description={`${shenlunProvinceLabel(province)} 大作文真题：先列提纲，再对照参考答案。`}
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

  if (questions.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 大作文"
          title="大作文专项"
          description={`${shenlunProvinceLabel(province)} 暂无大作文题。`}
        />
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="当前省还没有大作文题"
            description={
              <span>
                题库未包含该省综合写作题；先运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                  {SHENLUN_BANK_BUILD_COMMAND}
                </code>
                ，然后刷新本页。不会加载另一省的作文题。
              </span>
            }
          />
        </section>
      </div>
    );
  }

  return (
    <ShenlunEssayPage
      province={province}
      provinceOptions={provinceOptions}
      questions={questions}
      drills={drills}
      crossExamples={
        province === "jiangsu-a" ? SHENLUN_ESSAY_CROSS_EXAMPLES : []
      }
      initialQuestionKey={initialQuestionKey}
    />
  );
}
