import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import {
  readShenlunMethodModel,
  readShenlunMethodModelManifest,
} from "@kg/tutorial/shenlun-method-model-io";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { WorkbenchDirectory } from "@/components/shenlun/method-workbench/workbench-directory";
import { getShenlunBankManifest } from "@/lib/shenlun-bank";
import { buildShenlunWorkbenchCatalog } from "@/lib/shenlun-workbench-catalog";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "小题方法工作台 · 申论",
    description:
      "按题型练审题、找点、归并、成句、复盘；不计分，不生成正式作答。",
  };
}

export default async function ShenlunWorkbenchDirectoryPage() {
  await io();
  const [modelManifest, bankManifest] = await Promise.all([
    Promise.resolve(readShenlunMethodModelManifest()),
    getShenlunBankManifest(),
  ]);

  if (!modelManifest.data || !bankManifest.data) {
    const error =
      modelManifest.error ?? bankManifest.error ?? "工作台模型或题库不可用。";
    return (
      <Panel title="小题方法工作台未就绪">
        <EmptyState
          title="还没有可用的工作台模型"
          description={
            <span>
              {error}
              <br />
              先运行{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                npm run shenlun:bank:build && npm run shenlun:method:build
              </code>
              ，然后刷新本页。
            </span>
          }
        />
      </Panel>
    );
  }

  const models = modelManifest.data.models.map((entry) => {
    const artifact = readShenlunMethodModel(entry.paperId, entry.questionId);
    return {
      ...entry,
      nextQuestions: artifact.data?.model.nextQuestions ?? [],
    };
  });
  const catalog = buildShenlunWorkbenchCatalog({
    models,
    questions: bankManifest.data.questions,
  });

  return (
    <div className="space-y-3">
      <Link
        href="/shenlun"
        prefetch={false}
        className="text-2xs text-muted underline decoration-line underline-offset-4 hover:text-accent"
      >
        ← 回到申论学习中心
      </Link>
      <WorkbenchDirectory entries={catalog.entries} missing={catalog.missing} />
    </div>
  );
}
