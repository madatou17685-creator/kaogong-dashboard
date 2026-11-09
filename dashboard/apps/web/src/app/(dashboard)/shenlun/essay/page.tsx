import type { Metadata } from "next";
import { io } from "next/cache";
import { BookOpen } from "lucide-react";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  SHENLUN_ESSAY_DRILLS,
} from "@kg/tutorial/shenlun-essay-drills";
import { ShenlunEssayPage } from "@/components/shenlun/essay-page";
import { EmptyState } from "@/components/states";
import { PageHeader } from "@/components/ui/page-header";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { loadShenlunEssayQuestionViews } from "@/lib/shenlun-essay-view-server";

export const metadata: Metadata = {
  title: "大作文专项 · 申论 · 考公仪表盘",
  description:
    "6 道江苏 A 大作文真题：袁东方法、提纲训练、成文与自评；另附 3 道跨省例题。",
};

export const instant = false;

export default async function ShenlunEssayRoute() {
  await io();
  const { questions, error } = await loadShenlunEssayQuestionViews();
  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 大作文"
          title="大作文专项"
          description="6 道江苏 A 大作文真题：先列提纲，再对照袁东版范文。"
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

  return (
    <ShenlunEssayPage
      questions={questions}
      drills={SHENLUN_ESSAY_DRILLS}
      crossExamples={SHENLUN_ESSAY_CROSS_EXAMPLES}
    />
  );
}
