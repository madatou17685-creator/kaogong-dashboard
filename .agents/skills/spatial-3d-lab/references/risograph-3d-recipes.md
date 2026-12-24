# Risograph 3D Recipes（`spatial-3d-lab` 参考模板）

## 1. 双主题调色板与监听 Hook

对齐 `dashboard/apps/web/src/app/globals.css` 的 Light / Midnight Dark 令牌（仅在 WebGL 材质内部使用十六进制，外层 DOM 仍走 Tailwind 语义变量类）：

```tsx
"use client";

import { useEffect, useState } from "react";

export interface Riso3DPalette {
  canvas: string;
  face: string;
  faceAlt: string;
  edge: string;
  coral: string;
  mint: string;
  butter: string;
  cutPlane: string;
}

const LIGHT_PALETTE: Riso3DPalette = {
  canvas: "#faf4e8",
  face: "#fffdf7",
  faceAlt: "#f4ecdc",
  edge: "#1e1b3a",
  coral: "#ff7b6b",
  mint: "#6fd3b8",
  butter: "#ffd66b",
  cutPlane: "#bd3c2f",
};

const DARK_PALETTE: Riso3DPalette = {
  canvas: "#151329",
  face: "#1e1b3a",
  faceAlt: "#28244a",
  edge: "#faf4e8",
  coral: "#ff8676",
  mint: "#78dcc2",
  butter: "#ffe082",
  cutPlane: "#ff9486",
};

export function useRiso3DTheme(): Riso3DPalette {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return isDark ? DARK_PALETTE : LIGHT_PALETTE;
}
```

## 2. Mathigon 式递归铰链折叠树

每个子面相对父面的共享边建立 `<group position={pivot}>`，再把子面网格偏移半边长，使折叠角 `angle = progress * (Math.PI / 2)` 绕公共边纯刚体旋转：

```tsx
import { Edges } from "@react-three/drei";

interface HingeFaceNode {
  id: number;
  label: string;
  /** 相对父面中心到共享铰链边的偏移 */
  pivot: [number, number, number];
  /** 绕铰链轴的单位方向（折向纸面内侧用 +1/-1 控制） */
  axis: "x" | "y";
  sign: 1 | -1;
  /** 子面几何中心相对铰链边的偏移 */
  offset: [number, number, number];
  children?: HingeFaceNode[];
}

function HingeFace({
  node,
  progress,
  palette,
  isRoot = false,
}: {
  node: HingeFaceNode;
  progress: number;
  palette: Riso3DPalette;
  isRoot?: boolean;
}) {
  const angle = isRoot ? 0 : node.sign * progress * (Math.PI / 2);
  const rotation: [number, number, number] =
    node.axis === "x" ? [angle, 0, 0] : [0, angle, 0];

  return (
    <group position={node.pivot} rotation={rotation}>
      <group position={node.offset}>
        <mesh>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial color={palette.face} side={2} />
          <Edges threshold={1} color={palette.edge} />
        </mesh>
        {/* 面内图案（箭头/斜线/编号）放进同一 group，确保折叠时刚体同步旋转 */}
        {node.children?.map((child) => (
          <HingeFace
            key={child.id}
            node={child}
            progress={progress}
            palette={palette}
          />
        ))}
      </group>
    </group>
  );
}
```

## 3. WebGL 可用性探测与 2D 兜底外壳

```tsx
"use client";

import { Component, type ReactNode, useEffect, useState } from "react";

function detectWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") || canvas.getContext("webgl"),
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export function Safe3DViewport({
  fallback2D,
  children,
}: {
  fallback2D: ReactNode;
  children: ReactNode;
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    setSupported(detectWebGL());
  }, []);

  if (supported === false || contextLost) return <>{fallback2D}</>;
  if (supported === null) {
    return (
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在初始化空间画布…
      </div>
    );
  }

  return (
    <CanvasErrorBoundary fallback={fallback2D}>
      <div
        className="relative touch-none overscroll-contain"
        onContextMenu={(e) => e.preventDefault()}
        onLostPointerCapture={() => undefined}
        data-webgl-guard
        ref={(el) => {
          const canvas = el?.querySelector("canvas");
          if (!canvas) return;
          canvas.addEventListener(
            "webglcontextlost",
            (ev) => {
              ev.preventDefault();
              setContextLost(true);
            },
            { once: true },
          );
        }}
      >
        {children}
      </div>
    </CanvasErrorBoundary>
  );
}
```

## 4. `three-bvh-csg` 截面切割与 `.dispose()` 清理

- 每次切刀平面变化重新计算 `Brush` / `Evaluator` 后，在 `useEffect` 清理函数与下次计算前显式释放旧几何体：

```ts
useEffect(() => {
  return () => {
    meshResult?.geometry.dispose();
    if (Array.isArray(meshResult?.material)) {
      meshResult.material.forEach((m) => m.dispose());
    } else {
      meshResult?.material.dispose();
    }
  };
}, [meshResult]);
```

- 仅当几何确实需要自由平面布尔切割时再引入 `three-bvh-csg`；正方体简单切片可直接计算平面与 12 条棱的交点并凸包排序生成 2D/3D 截面，包体积更小、零 GC 抖动。
