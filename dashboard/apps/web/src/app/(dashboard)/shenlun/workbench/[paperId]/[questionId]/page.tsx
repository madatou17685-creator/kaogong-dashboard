import type { Metadata } from "next";
import { io } from "next/cache";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunWorkbench } from "@/components/shenlun/method-workbench/shenlun-workbench";
import { getShenlunWorkbenchPageData } from "@/lib/shenlun-method-workbench";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
}): Promise<Metadata> {
  const { paperId, questionId } = await params;
  const result = await getShenlunWorkbenchPageData(paperId, questionId);
  return {
    title: result.projection
      ? `${result.projection.question.title} · 小题方法工作台`
      : "小题方法工作台",
  };
}

export default async function ShenlunWorkbenchRoute({
  params,
}: {
  params: Promise<{ paperId: string; questionId: string }>;
}) {
  await io();
  const { paperId, questionId } = await params;
  const result = await getShenlunWorkbenchPageData(paperId, questionId);

  if (!result.projection) {
    const error = result.error ?? "方法模型不可用";
    return (
      <Panel title="小题方法工作台未就绪">
        <EmptyState
          title="这道题还没有可用的方法模型"
          description={
            <span>
              {error}
              <br />
              运行{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                npm run shenlun:method:build
              </code>
              ，然后刷新本页。题干、材料与参考答案仍可在{" "}
              <a
                href={`/shenlun/q/${paperId}/${questionId}`}
                className="text-accent underline decoration-line underline-offset-4"
              >
                作答页
              </a>{" "}
              查看。
            </span>
          }
        />
      </Panel>
    );
  }

  return <ShenlunWorkbench projection={result.projection} />;
}
