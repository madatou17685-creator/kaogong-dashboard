import type { ReactNode } from "react";

/** 申论方法手册 2.0 子树：原生申论组件，不再引入行测 KaTeX 与 reader.css */
export default function ShenlunReaderLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
