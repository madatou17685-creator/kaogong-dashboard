import type { Metadata } from "next";
import { io } from "next/cache";
import { BookOpen } from "lucide-react";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  SHENLUN_ESSAY_DRILLS,
} from "@kg/tutorial/shenlun-essay-drills";
import { ShenlunEssayPage } from "@/components/shenlun/essay-page";
import { EmptyState } from "@/components/states";
import {
  getShenlunBankManifest,
  getShenlunBankQuestion,
} from "@/lib/shenlun-bank";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import type { ShenlunEssayQuestionView } from "@/lib/shenlun-essay-view";

export const metadata: Metadata = {
  title: "大作文专项 · 申论 · 考公仪表盘",
  description:
    "6 道江苏 A 大作文真题：袁东方法、提纲训练、成文与自评；另附 3 道跨省例题。",
};

export const instant = false;

export default async function ShenlunEssayRoute() {
  await io();
  const manifest = await getShenlunBankManifest();
  if (manifest.data === null) {
    return (
      <div className="space-y-4">
        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            大作文专项
          </h1>
          <p className="text-sm text-muted">
            6 道江苏 A 大作文真题：先列提纲，再对照袁东版范文。
          </p>
        </header>
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="题库还没有构建"
            description={
              <span>
                {manifest.error ?? "题库未就绪。"}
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

  const essayQuestions = manifest.data.questions
    .filter((question) => question.questionType === "综合写作")
    .sort((left, right) => right.year - left.year);

  const entries = await Promise.all(
    essayQuestions.map(async (question) => {
      const questionId = question.questionKey.split("/")[1] ?? "";
      const result = await getShenlunBankQuestion(
        question.paperId,
        questionId,
      );
      return result.data;
    }),
  );

  const questions: ShenlunEssayQuestionView[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    questions.push({
      paperId: entry.paperId,
      questionId: entry.question.questionId,
      questionKey: entry.questionKey,
      year: entry.year,
      title: entry.question.title,
      prompt: entry.question.prompt,
      requirements: entry.question.requirements,
      wordLimitLabel:
        entry.question.wordLimit?.label ?? "字数未标注",
      maxScore: entry.question.maxScore ?? 0,
      pointLabels: entry.question.rubric.points.map((point) => point.label),
    });
  }

  return (
    <ShenlunEssayPage
      questions={questions}
      drills={SHENLUN_ESSAY_DRILLS}
      crossExamples={SHENLUN_ESSAY_CROSS_EXAMPLES}
    />
  );
}
