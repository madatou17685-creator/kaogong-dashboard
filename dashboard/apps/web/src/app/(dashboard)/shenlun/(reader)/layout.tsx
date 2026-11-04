import "katex/dist/katex.min.css";
import "../../tutorials/reader.css";
import type { ReactNode } from "react";

/** 申论方法论阅读子树：只在这里引入 KaTeX 与 reader.css，不污染 hub/题库 */
export default function ShenlunReaderLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
