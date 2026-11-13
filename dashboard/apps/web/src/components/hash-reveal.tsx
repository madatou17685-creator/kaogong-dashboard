"use client";

import { useEffect } from "react";

/**
 * 流式渲染的锚点补齐。
 *
 * `/modules#keypoints` 的目标区块在 Suspense 之后才挂载，浏览器首次
 * hash 滚动时它还不在 DOM 里；而且挂载后上方的模块卡/清单还会继续撑高。
 * 这里在挂载后立即滚一次，并在短窗口内补滚两次；一旦用户主动滚轮/
 * 触摸/按键，就停止补滚，避免和用户抢滚动。
 */
export function HashReveal({ id }: { id: string }) {
  useEffect(() => {
    let userScrolled = false;
    let timers: number[] = [];

    const markScrolled = (): void => {
      userScrolled = true;
    };

    const reveal = (): void => {
      if (userScrolled) return;
      if (window.location.hash !== `#${id}`) return;
      document
        .getElementById(id)
        ?.scrollIntoView({ block: "start", behavior: "auto" });
    };

    const schedule = (): void => {
      userScrolled = false;
      reveal();
      timers.forEach((timer) => window.clearTimeout(timer));
      timers = [
        window.setTimeout(reveal, 120),
        window.setTimeout(reveal, 500),
        window.setTimeout(reveal, 1000),
      ];
    };

    schedule();
    window.addEventListener("hashchange", schedule);
    window.addEventListener("wheel", markScrolled, { passive: true });
    window.addEventListener("touchmove", markScrolled, { passive: true });
    window.addEventListener("keydown", markScrolled);

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("hashchange", schedule);
      window.removeEventListener("wheel", markScrolled);
      window.removeEventListener("touchmove", markScrolled);
      window.removeEventListener("keydown", markScrolled);
    };
  }, [id]);

  return null;
}
