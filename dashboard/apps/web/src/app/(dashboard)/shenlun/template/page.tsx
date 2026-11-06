import type { Metadata } from "next";
import { io } from "next/cache";
import { BookOpen } from "lucide-react";
import {
  SHENLUN_ESSAY_DRILLS,
} from "@kg/tutorial/shenlun-essay-drills";
import { SHENLUN_TEMPLATES } from "@kg/tutorial/shenlun-templates";
import { TemplateWorkspace } from "@/components/shenlun/template-workspace";
import { EmptyState } from "@/components/states";
import {
  getShenlunBankManifest,
  getShenlunBankQuestion,
} from "@/lib/shenlun-bank";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import type { ShenlunEssayQuestionView } from "@/lib/shenlun-essay-view";

export const metadata: Metadata = {
  title: "模板工坊 · 申论 · 考公仪表盘",
  description:
    "4 个大作文骨架：单主题 / 双主题 AB / 双主题 ABC / 多主题；按题型填槽位，再套到真题提纲。",
};

export const instant = false;

export default async function ShenlunTemplateRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, manifest] = await Promise.all([
    searchParams,
    getShenlunBankManifest(),
  ]);

  if (manifest.data === null) {
    return (
      <div className="space-y-4">
        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            模板工坊
          </h1>
          <p className="text-sm text-muted">
            4 个大作文骨架：先选题型，再填槽位，最后套到真题提纲。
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
      wordLimitLabel: entry.question.wordLimit?.label ?? "字数未标注",
      maxScore: entry.question.maxScore ?? 0,
      pointLabels: entry.question.rubric.points.map((point) => point.label),
    });
  }

  const initialQuestionParam = params.question;
  const initialQuestionKey =
    typeof initialQuestionParam === "string" &&
    questions.some((question) => question.questionKey === initialQuestionParam)
      ? initialQuestionParam
      : null;

  return (
    <TemplateWorkspace
      questions={questions}
      drills={SHENLUN_ESSAY_DRILLS}
      templates={SHENLUN_TEMPLATES}
      initialQuestionKey={initialQuestionKey}
    />
  );
}
