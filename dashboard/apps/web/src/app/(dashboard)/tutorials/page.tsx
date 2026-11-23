import type { Metadata } from "next";
import { io } from "next/cache";
import { WorkbenchHome } from "@/components/tutorial/workbench/workbench-home";
import { loadTutorialWorkbenchHomeData } from "@/lib/queries/tutorial-workbench";

export const metadata: Metadata = {
  title: "教程",
};

// 动态读取本机 fenbi.db（只读）+ learning.db（读写分离）
export const instant = false;

export default async function TutorialsPage() {
  await io();
  const data = loadTutorialWorkbenchHomeData();

  return <WorkbenchHome data={data} />;
}
