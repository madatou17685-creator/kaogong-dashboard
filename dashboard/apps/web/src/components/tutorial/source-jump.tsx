"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { scrollIntoViewSafe } from "@/lib/motion";

/** 从题目 source 里解析“原稿 pN / pp.N–M”的第一页；解析不出返回 null */
export function parseSourcePage(source: string | undefined): number | null {
  if (!source) return null;
  const match = source.match(/原稿\s*p{1,2}\.?\s*(\d{1,3})/u);
  if (!match) return null;
  const page = Number(match[1]);
  return Number.isInteger(page) && page > 0 ? page : null;
}

/**
 * 题卡「回源」（M41）
 *
 * 只跳到本页已有的 pdf-page 块；本页没有该原稿页时如实显示“本页未附”，
 * 不伪造链接、不打开不存在的页面。
 */
export function SourceJump({ source }: { source?: string }) {
  const page = parseSourcePage(source);
  const [missing, setMissing] = useState(false);
  if (page === null) return null;

  if (missing) {
    return (
      <span
        className="inline-flex items-center gap-1 text-2xs text-subtle"
        title="本页没有附这一页原稿"
      >
        <FileText className="size-3" aria-hidden />
        原稿 p.{page}（本页未附）
      </span>
    );
  }

  return (
    <button
      type="button"
      data-source-jump={page}
      onClick={() => {
        const target = document.querySelector(
          `[data-pdf-page-number="${page}"]`,
        );
        if (!target) {
          setMissing(true);
          return;
        }
        scrollIntoViewSafe(target, { block: "start" });
        // 同页 PdfPageBlock 监听该事件，展开 <details> 并打开全屏查看器
        document.dispatchEvent(
          new CustomEvent("kg:open-pdf-page", {
            detail: { pageNumber: page },
          }),
        );
      }}
      className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-1.5 py-0.5 text-2xs text-muted transition-colors hover:border-mark/40 hover:bg-mark-soft hover:text-mark"
      title={`跳到原稿 p.${page}`}
    >
      <FileText className="size-3" aria-hidden />
      原稿 p.{page}
    </button>
  );
}
