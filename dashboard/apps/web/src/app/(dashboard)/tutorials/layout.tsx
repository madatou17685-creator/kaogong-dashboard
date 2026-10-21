import "katex/dist/katex.min.css";
import "./reader.css";
import type { ReactNode } from "react";

/** 教程模块布局：只在这里引入 KaTeX 样式，不污染其他页面 */
export default function TutorialsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
