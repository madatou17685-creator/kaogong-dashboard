import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { getCourseLearningSnapshot } from "@kg/db";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { withLearningReader } from "@/lib/learning-db";
import { getTutorialIndex } from "@/lib/tutorial";

export const metadata: Metadata = {
  title: "方法手册 · 申论",
  description: "申论方法论 4 章 17 节：通用方法、小题、大作文与江浙高频专题。",
};

export const instant = false;

export default async function ShenlunMethodRoute() {
  await io();
  const index = getTutorialIndex("shenlun-fangfa");

  if (!index) {
    return (
      <ShenlunPage
        active="method"
        eyebrow="学习 / 申论 / 方法手册"
        title="申论方法手册"
      >
        <Panel title="方法手册未就绪">
          <EmptyState
            title="未找到方法手册内容"
            description="请运行 npm run tutorial:build:shenlun-fangfa 后刷新。"
          />
        </Panel>
      </ShenlunPage>
    );
  }

  const readLessons = withLearningReader(
    (db) => {
      const snap = getCourseLearningSnapshot(db, "shenlun-fangfa");
      return new Set(
        Object.values(snap.lessons)
          .filter((l) => l.status !== "unstarted")
          .map((l) => l.lessonId),
      );
    },
    new Set<string>(),
  );

  return (
    <ShenlunPage
      active="method"
      eyebrow="学习 / 申论 / 方法手册"
      title="申论方法手册"
      description={`4 章 17 节纯静读讲义（已读 ${readLessons.size}/17 节）；含浙江短评与江苏一段话压缩专题，每节直连真题精练。`}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        {index.toc.map((chapter, cIdx) => {
          const children = chapter.children ?? [];
          const done = children.filter(
            (child) => child.pageId && readLessons.has(child.pageId),
          ).length;
          return (
            <Panel
              key={chapter.id}
              eyebrow={`第 0${cIdx + 1} 章`}
              title={chapter.title}
              description={`已读 ${done}/${children.length} 节`}
              bodyClassName="p-0"
            >
              <ul className="divide-y divide-line">
                {children.map((node) => {
                  const pid = node.pageId ?? "";
                  const isRead = pid ? readLessons.has(pid) : false;
                  return (
                    <li key={node.id}>
                      <Link
                        href={`/shenlun/method/${pid}`}
                        prefetch={false}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-surface-2/40"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="font-mono text-2xs text-subtle">
                            {pid.toUpperCase()}
                          </span>
                          <span className="truncate font-medium text-ink">
                            {node.title}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-2xs">
                          {isRead ? (
                            <CheckCircle2 className="size-3.5 text-positive" />
                          ) : (
                            <ArrowRight className="size-3.5 text-subtle" />
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          );
        })}
      </div>
    </ShenlunPage>
  );
}
