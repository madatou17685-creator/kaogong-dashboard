# 2D 数学与动效教具集成模板（`interactive-math-motion-lab`）

## 1. Mafs CSS 变量双主题覆盖

Mafs 默认配色不会自动跟随 `kaogong-dashboard` 的 `.dark` 切换，在外层容器覆盖 CSS 自定义属性即可同步 Light / Midnight Dark：

```css
/* 在教具局部 CSS Module 或 scoped class 中绑定 */
.kg-mafs-host {
  --mafs-bg: var(--canvas);
  --mafs-fg: var(--ink);
  --mafs-origin-color: var(--line-strong);
  --mafs-line-color: var(--line);
  --mafs-blue: var(--mark);
  --mafs-red: var(--accent);
  --mafs-green: var(--positive);
  --mafs-orange: var(--warning);
  --mafs-yellow: var(--riso-butter);
}
```

要求：数字坐标标签或外部读数面板加 `.num`；不要在 `globals.css` 写入 `0.01ms` 压制规则（`UI-02`）。

## 2. GSAP 时间线 + `seek` + 减动效降级（React 19 Compiler 安全）

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";

export interface StepTimelineControls {
  steps: readonly string[];
  onBuildTimeline: (root: HTMLElement) => gsap.core.Timeline;
}

export function useStepTimeline({
  stepCount,
  build,
}: {
  stepCount: number;
  build: (root: HTMLElement) => gsap.core.Timeline;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let ctx: { revert: () => void } | undefined;
    // 在 dynamic 导入的教具里按需引入 gsap，确保独立分片
    import("gsap").then(({ gsap }) => {
      ctx = gsap.context(() => {
        const tl = build(root).pause(0);
        tlRef.current = tl;
      }, root);
    });
    return () => {
      tlRef.current = null;
      ctx?.revert();
    };
  }, [build]);

  const seekToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(stepCount - 1, next));
    setStepIndex(clamped);
    const tl = tlRef.current;
    if (!tl) return;
    const target = stepCount <= 1 ? 0 : (clamped / (stepCount - 1)) * tl.duration();
    if (prefersReducedMotion()) {
      tl.pause(target);
      setPlaying(false);
    } else {
      tl.tweenTo(target, { onComplete: () => setPlaying(false) });
    }
  };

  return { rootRef, stepIndex, playing, setPlaying, seekToStep };
}
```

注意点：
- 绝不在 render 主体读写 `tlRef.current` 或 `rootRef.current`。
- 若选用纯 MIT 备选，可用 `motion` 的 `useReducedMotion` + 关键帧状态切换，或 `animejs` 时间线配合 `seek()` 达到相同播控能力。

## 3. React Flow（`@xyflow/react`）Risograph 节点与窄屏防护

- **禁止 `outline-none`**：覆盖默认节点聚焦样式时保留可见 `:focus-visible` 环（`outline: 2px solid var(--focus)`）。
- **双主题节点**：自定义节点使用 `.riso-card-sm` 或 `.riso-sheet` 类，文字使用 `text-ink` / `text-muted`，选中高亮使用 `bg-riso-butter text-riso-ink`。
- **窄屏防劫持纵滑**：
  - `<ReactFlow preventScrolling={false} zoomOnScroll={false} panOnScroll={false} panOnDrag={unlocked} ... />`，并提供显式「锁定 / 解锁拖动画布」切换按钮（热区 `≥ 44×44px`）。
  - 在 `< 640px` 视口优先支持切换为垂直有序判定步骤卡列表，确保 `390×844` 可轻松单手阅读与点按。
- **CSS 导入隔离**：`@xyflow/react/dist/style.css` 仅在该动态懒加载组件内引入，不要挂到全局 `layout.tsx` 或 `globals.css`。
