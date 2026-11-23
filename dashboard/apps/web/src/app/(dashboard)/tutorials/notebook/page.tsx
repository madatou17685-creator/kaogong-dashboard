import type { Metadata } from "next";
import { io } from "next/cache";
import {
  NotebookWorkbench,
  type NotebookTab,
} from "@/components/tutorial/workbench/notebook-workbench";
import { loadTutorialNotebookData } from "@/lib/queries/tutorial-notebook";

export const metadata: Metadata = {
  title: "个人讲义夹 · 教程",
};

export const instant = false;

const VALID_TABS = new Set<NotebookTab>([
  "wrong",
  "favorites",
  "notes",
  "cheatsheet",
]);

function readTab(v: string | string[] | undefined): NotebookTab {
  return typeof v === "string" && VALID_TABS.has(v as NotebookTab)
    ? (v as NotebookTab)
    : "wrong";
}

export default async function TutorialNotebookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const [params, data] = await Promise.all([
    searchParams,
    Promise.resolve(loadTutorialNotebookData()),
  ]);

  const rawCourse =
    typeof params.course === "string" ? params.course.trim() : "";
  const initialCourse = data.courses.some((c) => c.courseKey === rawCourse)
    ? rawCourse
    : "all";

  return (
    <NotebookWorkbench
      data={data}
      initialTab={readTab(params.tab)}
      initialCourse={initialCourse}
    />
  );
}
