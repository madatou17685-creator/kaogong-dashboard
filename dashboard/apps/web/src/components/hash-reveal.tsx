"use client";

import { useEffect } from "react";

/**
 * 流式渲染的锚点补齐。
 *
 * `/modules#keypoints` 的目标区块在 Suspense 之后才挂载，浏览器首次
 * hash 滚动时它还不在 DOM 里。组件放在目标区块内部，挂载后按当前 hash
 * 再滚一次；不监听 scroll/resize，不用 smooth，避免和用户滚动打架。
 */
export function HashReveal({ id }: { id: string }) {
  useEffect(() => {
    const reveal = (): void => {
      if (window.location.hash !== `#${id}`) return;
      document
        .getElementById(id)
        ?.scrollIntoView({ block: "start", behavior: "auto" });
    };

    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [id]);

  return null;
}
