import "katex/dist/katex.min.css";
import "./reader.css";
import "./workbench.css";
import type { ReactNode } from "react";
import { LearningMigrator } from "@/components/tutorial/learning-migrator";

/** 教程模块布局：只在这里引入 KaTeX 样式，并挂载本地学习库自动无损迁移器 */
export default function TutorialsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <LearningMigrator />
      {children}
    </>
  );
}
