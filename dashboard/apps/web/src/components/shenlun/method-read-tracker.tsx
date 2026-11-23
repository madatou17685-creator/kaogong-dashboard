"use client";

import { useEffect } from "react";

/**
 * 轻量方法手册阅读打卡：停留 1.5s 自动记录到 learning.db 的 lesson_progress。
 */
export function MethodReadTracker({ lessonId }: { lessonId: string }) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "visitLesson",
          courseKey: "shenlun-fangfa",
          lessonId,
          readPercent: 100,
        }),
      }).catch(() => {});
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [lessonId]);

  return null;
}
