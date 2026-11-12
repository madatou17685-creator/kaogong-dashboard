"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Search,
} from "lucide-react";
import type {
  ShenlunEssayCrossExample,
  ShenlunEssayDrill,
} from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunBankProvince } from "@kg/tutorial/shenlun-bank";
import { Panel } from "@/components/panel";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { EssayDrillCard } from "@/components/shenlun/essay-drill-card";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { useShenlunEssayOutline } from "@/components/shenlun/use-shenlun-essay-outline";
import { countFilledShenlunEssayOutlines } from "@/lib/shenlun-essay-outline";
import type { ShenlunEssayQuestionView } from "@/lib/shenlun-essay-view";
import { latestShenlunAttempt } from "@/lib/shenlun-learning";
import {
  buildProvinceHref,
  shenlunProvinceLabel,
} from "@/lib/shenlun-province";

const SELF_CHECKS = [
  "标题、总论点、开头末句是不是同一句意思？",
  "题干关键词是否都进了标题或总论点？",
  "主题类型判对了吗（单/双/多，AB/ABC）？",
  "三个分论点是否都是总论点的必要条件？",
  "三个分论点句式是否统一、包装是否同一套？",
  "每段是否有解释 / 例子 / 回扣，而不是只举未证？",
  "结尾是否回扣标题，完成「名言 → 影响 → 展望」？",
  "字数、段落、卷面是否接近要求？",
] as const;

export function ShenlunEssayPage({
  province,
  questions,
  drills,
  crossExamples,
}: {
  province: ShenlunBankProvince;
  questions: ShenlunEssayQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  crossExamples: readonly ShenlunEssayCrossExample[];
}) {
  const label = shenlunProvinceLabel(province);
  const total = questions.length;
  const { ready: progressReady, progress } = useShenlunBankProgress();
  const outlineStore = useShenlunEssayOutline();
  const questionKeys = useMemo(
    () => questions.map((question) => question.questionKey),
    [questions],
  );
  const outlineFilled = countFilledShenlunEssayOutlines(
    outlineStore.store,
    questionKeys,
  );
  const written = questions.filter((question) => {
    const latest = latestShenlunAttempt(progress, question.questionKey);
    return latest !== null;
  }).length;
  const reviewed = questions.filter((question) => {
    const latest = latestShenlunAttempt(progress, question.questionKey);
    return latest?.reviewCompletedAt != null;
  }).length;
  const lastUpdated = Object.values(outlineStore.store.outlines)
    .map((outline) => outline.updatedAt)
    .filter((value) => value > 0)
    .sort((left, right) => right - left)[0];

  const drillByKey = useMemo(
    () => new Map(drills.map((drill) => [drill.questionKey, drill])),
    [drills],
  );

  return (
    <div data-shenlun-essay-page className="space-y-6">
      <div>
        <Link
          href={buildProvinceHref("/shenlun", province)}
          prefetch={false}
          className="inline-flex items-center gap-1 text-2xs text-muted transition-colors hover:text-ink"
        >
          <ArrowRight className="size-3 rotate-180" aria-hidden />
          申论学习中心
        </Link>
        <PageHeader
          className="mt-3"
          eyebrow="学习 / 申论 / 大作文"
          title="大作文专项"
          description={`${total} 道${label} 真题 · 先用袁东方法列提纲，再进作答页写成文。`}
          meta="方法读 slm-11～15；提纲只存本机；不做 AI 评分、不预测分数。"
        />
      </div>

      <section className="rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="text-subtle">学习路径</span>
          <Link
            href="/shenlun/method/slm-11"
            prefetch={false}
            className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
          >
            方法 11–15
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <Link
            href={buildProvinceHref("/shenlun/essay/train", province)}
            prefetch={false}
            className="rounded-md border border-accent/40 bg-accent/10 px-2 py-1 text-accent"
          >
            方法训练
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <span className="rounded-md border border-line px-2 py-1 text-muted">
            提纲 {total} 题
          </span>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <Link
            href={buildProvinceHref("/shenlun/bank", province, {
              type: "综合写作",
            })}
            prefetch={false}
            className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
          >
            成文 {total} 篇
          </Link>
          <span className="text-subtle" aria-hidden>
            →
          </span>
          <span className="rounded-md border border-line px-2 py-1 text-muted">
            5 维自评
          </span>
          <Link
            href={buildProvinceHref("/shenlun/template", province)}
            prefetch={false}
            className="rounded-md border border-line px-2 py-1 text-muted hover:text-ink"
          >
            模板工坊
          </Link>
          <Link
            href="/shenlun/sentences"
            prefetch={false}
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-accent hover:bg-accent/15"
          >
            <Search className="size-3" aria-hidden />
            句库
          </Link>
        </div>
      </section>

      <StatRibbon label="大作文专项指标" columns={3}>
        <div data-shenlun-essay-kpi="outline">
          <Stat
            className="h-full"
            label="提纲"
            value={outlineStore.ready ? `${outlineFilled}` : "—"}
            unit={`/ ${total}`}
            note="本机：五个字段都填完才算已填；不代表正确"
          />
        </div>
        <div data-shenlun-essay-kpi="written">
          <Stat
            className="h-full"
            label="成文"
            value={progressReady ? `${written}` : "—"}
            unit={`/ ${total}`}
            note="题库 attempts > 0；与提纲分开计"
          />
        </div>
        <div data-shenlun-essay-kpi="reviewed">
          <Stat
            className="h-full"
            label="复盘"
            value={progressReady ? `${reviewed}` : "—"}
            unit={`/ ${total}`}
            note="5 个篇章维度全部评完才计入"
          />
        </div>
      </StatRibbon>

      <Panel
        title={`${total} 道${label} 真题`}
        description={`先列提纲，再对照参考；参考提纲据题库${province === "jiangsu-a" ? "袁东版范文" : "粉笔参考答案"}提炼，非官方评分标准。`}
        actions={
          lastUpdated ? (
            <span className="text-2xs num text-subtle">
              提纲最近更新{" "}
              {new Date(lastUpdated).toLocaleDateString("zh-CN")}
            </span>
          ) : null
        }
      >
        <div className="space-y-3">
          {questions.map((question) => {
            const drill = drillByKey.get(question.questionKey);
            if (!drill) return null;
            const latest = latestShenlunAttempt(progress, question.questionKey);
            return (
              <EssayDrillCard
                key={question.questionKey}
                question={question}
                drill={drill}
                outline={outlineStore.get(question.questionKey)}
                written={latest !== null}
                reviewed={latest?.reviewCompletedAt != null}
                onUpdate={(patch) =>
                  outlineStore.update(question.questionKey, patch)
                }
                onClear={() => outlineStore.clear(question.questionKey)}
              />
            );
          })}
        </div>
        {outlineStore.storageError ? (
          <p
            role="alert"
            className="mt-3 rounded-md border border-negative/40 bg-negative/10 px-2 py-1.5 text-2xs text-negative"
          >
            {outlineStore.storageError}
          </p>
        ) : null}
      </Panel>

      <Panel
        title="写完先过一遍：袁东 8 问"
        description="这是写作自检，不进入题库统计；题库的 5 维复盘仍是另一套视图。"
      >
        <ul className="grid gap-2 sm:grid-cols-2">
          {SELF_CHECKS.map((check, index) => (
            <li
              key={check}
              className="flex gap-2 rounded-md border border-line bg-surface-2/50 px-2.5 py-2 text-xs leading-5 text-muted"
            >
              <span className="num text-accent">{index + 1}.</span>
              {check}
            </li>
          ))}
        </ul>
      </Panel>

      {crossExamples.length > 0 ? (
        <Panel
          title="跨卷例题 · 非江苏 A"
          description="只做方法示例，不计入江苏 A 题库统计；先看题干，再展开提纲。"
        >
          <div className="space-y-2">
            {crossExamples.map((example) => (
              <details
                key={example.id}
                data-shenlun-essay-cross={example.id}
                className="rounded-lg border border-line bg-surface-2/50 px-3 py-2"
              >
                <summary className="cursor-pointer select-none text-xs text-ink">
                  <span className="mr-2 rounded-[3px] border border-line px-1 py-0.5 text-2xs text-subtle">
                    非江苏 A
                  </span>
                  {example.exam} · {example.themeType}
                </summary>
                <div className="mt-2 space-y-2 text-xs leading-6 text-muted">
                  <p>
                    <span className="text-subtle">题干：</span>
                    {example.prompt}
                  </p>
                  <p>
                    <span className="text-subtle">参考标题：</span>
                    {example.title}
                  </p>
                  <p>
                    <span className="text-subtle">总论点：</span>
                    {example.thesis}
                  </p>
                  <ol className="space-y-1">
                    {example.points.map((point, index) => (
                      <li key={point}>
                        <span className="mr-1 num text-subtle">
                          {index + 1}.
                        </span>
                        {point}
                      </li>
                    ))}
                  </ol>
                  <p className="text-2xs text-subtle">{example.sourceNote}</p>
                </div>
              </details>
            ))}
          </div>
        </Panel>
      ) : null}

      <section className="rounded-card border border-line bg-surface p-4 text-2xs leading-5 text-subtle">
        <div className="flex flex-wrap items-center gap-2 text-muted">
          <BookOpen className="size-3.5" aria-hidden />
          <span>口径</span>
          <span className="text-subtle">
            提纲 / 成文 / 复盘三个数字分别来自本机提纲、题库 attempts、5 维自评；
            不合成「能力分」。
          </span>
        </div>
        <p className="mt-2">
          方法整理自袁东 2027 大作文专项班复盘笔记（个人学习使用）；参考提纲据题库
          {province === "jiangsu-a" ? "袁东版范文" : "粉笔参考答案"}提炼，
          非官方答案。完整范文仍在作答页提交后查看。
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            href="/shenlun/method/slm-13"
            prefetch={false}
            className="inline-flex items-center gap-1 text-accent hover:text-ink"
          >
            <ClipboardCheck className="size-3" aria-hidden />
            标题与开头
          </Link>
          <Link
            href="/shenlun/method/slm-14"
            prefetch={false}
            className="inline-flex items-center gap-1 text-accent hover:text-ink"
          >
            <CheckCircle2 className="size-3" aria-hidden />
            分论点与论证
          </Link>
          <Link
            href="/shenlun/method/slm-15"
            prefetch={false}
            className="inline-flex items-center gap-1 text-accent hover:text-ink"
          >
            <CheckCircle2 className="size-3" aria-hidden />
            结尾与 7 天计划
          </Link>
        </div>
      </section>
    </div>
  );
}
