import type { Metadata } from "next";
import { io } from "next/cache";
import { BookOpen } from "lucide-react";
import { shenlunEssayDrillsByProvince } from "@kg/tutorial/shenlun-essay-drills";
import { SHENLUN_TEMPLATES } from "@kg/tutorial/shenlun-templates";
import { TemplateWorkspace } from "@/components/shenlun/template-workspace";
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
  return {
    title: "模板工坊 · 申论",
    description: `4 个大作文骨架：单主题 / 双主题 AB / 双主题 ABC / 多主题；按题型填槽位，再套到${shenlunProvinceLabel(province)} 真题提纲。`,
  };
}

export default async function ShenlunTemplateRoute({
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
        "/shenlun/template",
      )
    : [];
  const loaded = await loadShenlunEssayQuestionViews(province);
  const drills = shenlunEssayDrillsByProvince(province);
  const { questions, error } = loaded;

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 模板"
          title="模板工坊"
          description="4 个大作文骨架：先选题型，再填槽位，最后套到真题提纲。"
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
    <TemplateWorkspace
      province={province}
      provinceOptions={provinceOptions}
      questions={questions}
      drills={drills}
      templates={SHENLUN_TEMPLATES}
      initialQuestionKey={initialQuestionKey}
    />
  );
}
