import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { ShenlunHubPage } from "@/components/shenlun-hub/hub-page";
import { buildTutorialLearningCatalog } from "@/lib/tutorial-learning-catalog";

export const metadata: Metadata = {
  title: "申论学习中心",
};

// 本机内容在请求时读取，不做静态预渲染。
export const instant = false;

const HUB_TUTORIAL_KEYS = new Set(["shenlun", "shenlun-fangfa"]);

/** 聚合页：不是第 9 个教程，不注册 TUTORIAL_REGISTRY，也不伪造 moduleName */
export default async function ShenlunHubRoute() {
  await io();
  const catalog = await buildTutorialLearningCatalog([
    "shenlun",
    "shenlun-fangfa",
  ]);
  const tutorials = catalog.tutorials.filter((tutorial) =>
    HUB_TUTORIAL_KEYS.has(tutorial.tutorialKey),
  );

  return (
    <div className="space-y-4">
      <div
        data-shenlun-legacy-notice
        className="rounded-card border border-accent/30 bg-accent/5 px-3 py-2 text-xs leading-5 text-muted"
      >
        申论已迁移到{" "}
        <Link href="/shenlun" className="text-accent underline decoration-line underline-offset-4">
          /shenlun
        </Link>
        ；本旧路由只保留兼容，不再作为主入口。
      </div>
      <ShenlunHubPage catalog={{ tutorials }} />
    </div>
  );
}
