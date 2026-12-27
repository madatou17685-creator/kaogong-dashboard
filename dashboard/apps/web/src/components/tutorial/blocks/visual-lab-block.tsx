"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import type { VisualLabKind } from "@kg/tutorial";
import type { TuxingSpatial3DLabKind } from "@/components/tutorial/blocks/tuxing-spatial-3d-lab";
import type { KetuiVisualLabKind } from "@/components/tutorial/blocks/ketui-visual-lab";
import { cn } from "@/lib/cn";

function LabSkeleton({
  minHeightClass,
  label,
  variant = "sheet",
}: {
  minHeightClass: string;
  label: string;
  variant?: "sheet" | "card";
}) {
  return (
    <div
      aria-busy="true"
      className={cn(
        variant === "sheet"
          ? "riso-sheet p-5 text-xs text-subtle"
          : "rounded-card border border-line bg-surface p-5 text-xs text-subtle",
        minHeightClass,
      )}
    >
      {label}
    </div>
  );
}

/**
 * 视口附近自动懒加载容器（决策 2）：
 * - 在教具滚入视口附近（rootMargin 120px）前仅渲染与教具等高的固定 min-h 骨架，
 *   避免首屏预加载 Three.js / Mafs / GSAP / React Flow 等重型 chunk，同时消除 CLS；
 * - 滚入视口附近自动挂载，不增加手动点击启动门槛。
 */
function ViewportLazyLab({
  labKind,
  minHeightClass,
  label,
  variant = "sheet",
  children,
}: {
  labKind: VisualLabKind;
  minHeightClass: string;
  label: string;
  variant?: "sheet" | "card";
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = window.setTimeout(() => setShouldLoad(true), 0);
      return () => window.clearTimeout(id);
    }
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px 0px", threshold: 0.01 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <div
      ref={containerRef}
      data-visual-lab-kind={labKind}
      data-visual-lab-state={shouldLoad ? "mounted" : "deferred"}
      className={minHeightClass}
    >
      {shouldLoad ? (
        children
      ) : (
        <LabSkeleton
          minHeightClass={minHeightClass}
          label={label}
          variant={variant}
        />
      )}
    </div>
  );
}

const DynamicTuxingSpatial3DLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/tuxing-spatial-3d-lab").then(
      (mod) => mod.TuxingSpatial3DLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[540px]"
        label="正在加载 3D 空间交互工作台…"
      />
    ),
  },
);

const DynamicTuxingDecisionTreeLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/tuxing-decision-tree-lab").then(
      (mod) => mod.TuxingDecisionTreeLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[520px]"
        label="正在加载 3+3 交互决策树…"
        variant="card"
      />
    ),
  },
);

const DynamicZlxFractionCardsLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-fraction-cards-lab").then(
      (mod) => mod.ZiliaofenxiFractionCardsLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[460px]"
        label="正在加载百化分与 415 闪卡速记器…"
      />
    ),
  },
);

const DynamicZlxSplitBaoziLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-split-baozi-lab").then(
      (mod) => mod.ZiliaofenxiSplitBaoziLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[600px]"
        label="正在加载拆分法「切大块 + 买包子」分步沙盒…"
      />
    ),
  },
);

const DynamicZlxRatioScaleLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-ratio-scale-lab").then(
      (mod) => mod.ZiliaofenxiRatioScaleLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[600px]"
        label="正在加载等比放缩「同比例天平」交互沙盒…"
      />
    ),
  },
);

const DynamicZlxRoundingLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-rounding-lab").then(
      (mod) => mod.ZiliaofenxiRoundingLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[660px]"
        label="正在加载截位直除「ABCD 四选项落点红绿灯」实验室…"
      />
    ),
  },
);

const DynamicZlxDivToMulLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-div-to-mul-lab").then(
      (mod) => mod.ZiliaofenxiDivToMulLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[680px]"
        label="正在加载化除为乘可视化补丁沙盒…"
      />
    ),
  },
);

const DynamicZlxAssumeAssignLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-assume-assign-lab").then(
      (mod) => mod.ZiliaofenxiAssumeAssignLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[620px]"
        label="正在加载假设分配步进拆解沙盒…"
      />
    ),
  },
);

const DynamicShuliangPermModelsLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-perm-models-lab").then(
      (mod) => mod.ShuliangPermModelsLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[520px]"
        label="正在加载排列组合模型演示器…"
      />
    ),
  },
);

const DynamicShuliangIndefSolverLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-indef-solver-lab").then(
      (mod) => mod.ShuliangIndefSolverLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[560px]"
        label="正在加载不定方程秒杀透视器…"
      />
    ),
  },
);

const DynamicShuliangVennBuilderLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-venn-builder-lab").then(
      (mod) => mod.ShuliangVennBuilderLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[580px]"
        label="正在加载容斥韦恩图填数器…"
      />
    ),
  },
);

const DynamicShuliangProbSimulatorLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-prob-simulator-lab").then(
      (mod) => mod.ShuliangProbSimulatorLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[540px]"
        label="正在加载概率定位与伯努利沙盒…"
      />
    ),
  },
);

const DynamicShuliangGeoModelsLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-geo-models-lab").then(
      (mod) => mod.ShuliangGeoModelsLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[560px]"
        label="正在加载平面几何拖拽画板…"
      />
    ),
  },
);

const DynamicShuliangTravelSandboxLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-travel-sandbox-lab").then(
      (mod) => mod.ShuliangTravelSandboxLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[560px]"
        label="正在加载行程 6 模型沙盒…"
      />
    ),
  },
);

const DynamicShuliangCrossLeverLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-cross-lever-lab").then(
      (mod) => mod.ShuliangCrossLeverLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[520px]"
        label="正在加载十字交叉动态杠杆…"
      />
    ),
  },
);

const DynamicZlxSaltwaterLeverLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-saltwater-lever-lab").then(
      (mod) => mod.ZiliaofenxiSaltwaterLeverLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[520px]"
        label="正在加载盐水动态杠杆…"
      />
    ),
  },
);

const DynamicKetuiCircuitLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ketui-circuit-lab").then(
      (mod) => mod.KetuiCircuitLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[520px]"
        label="正在加载动态串联电路教具…"
      />
    ),
  },
);

const DynamicKetuiContourLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ketui-contour-lab").then(
      (mod) => mod.KetuiContourLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[520px]"
        label="正在加载等高线地形剖面教具…"
      />
    ),
  },
);

const DynamicYanyuPassageXrayLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/yanyu-passage-xray-lab").then(
      (mod) => mod.YanyuPassageXrayLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[640px]"
        label="正在加载文段脉络 X 光透视器…"
      />
    ),
  },
);

const DynamicYanyuIdiomMatrixLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/yanyu-idiom-matrix-lab").then(
      (mod) => mod.YanyuIdiomMatrixLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[560px]"
        label="正在加载高频成语四维辨析矩阵…"
      />
    ),
  },
);

const DynamicPanduanLogicChainLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/panduan-logic-chain-lab").then(
      (mod) => mod.PanduanLogicChainLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[620px]"
        label="正在加载假言逻辑链推演器…"
      />
    ),
  },
);

const DynamicPanduanArgumentCausalLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/panduan-argument-causal-lab").then(
      (mod) => mod.PanduanArgumentCausalLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[640px]"
        label="正在加载论证因果力度天平…"
      />
    ),
  },
);

const DynamicPanduanSyllogismVennLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/panduan-syllogism-venn-lab").then(
      (mod) => mod.PanduanSyllogismVennLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[540px]"
        label="正在加载三段论圈点文氏图板…"
      />
    ),
  },
);

const DynamicPanduanYituowuBoardLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/panduan-yituowu-board-lab").then(
      (mod) => mod.PanduanYituowuBoardLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[460px]"
        label="正在加载一拖五约束排座沙盘…"
      />
    ),
  },
);

const DynamicZlxRatioCagrLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-ratio-cagr-lab").then(
      (mod) => mod.ZiliaofenxiRatioCagrLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[540px]"
        label="正在加载比重差·平均数·年均格尺教具…"
      />
    ),
  },
);

const DynamicZlxCompoundRLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-compound-r-lab").then(
      (mod) => mod.ZiliaofenxiCompoundRLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[600px]"
        label="正在加载复合增长率交互实验室…"
      />
    ),
  },
);

const DynamicZlxFractionCompareLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-fraction-compare-lab").then(
      (mod) => mod.ZiliaofenxiFractionCompareLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[620px]"
        label="正在加载比值大小比较同源射线与双线淘汰实验室…"
      />
    ),
  },
);

const DynamicZlxIncrementCompareLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-increment-compare-lab").then(
      (mod) => mod.ZiliaofenxiIncrementCompareLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[620px]"
        label="正在加载增量等高面反转与顺差追及实验室…"
      />
    ),
  },
);

const DynamicTxStrokeGridLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/tuxing-stroke-grid-lab").then(
      (mod) => mod.TuxingStrokeGridLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[540px]"
        label="正在加载一笔画与宫格交互教具…"
        variant="card"
      />
    ),
  },
);

const DynamicKetuiVisualLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ketui-visual-lab").then(
      (mod) => mod.KetuiVisualLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[580px]"
        label="正在加载科学推理交互教具…"
        variant="card"
      />
    ),
  },
);

const DynamicShutuiSequenceLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shutui-visual-lab").then(
      (mod) => mod.ShutuiSequenceLab,
    ),
  {
    ssr: false,
    loading: () => (
      <LabSkeleton
        minHeightClass="min-h-[480px]"
        label="正在加载数字推理交互推演板…"
        variant="card"
      />
    ),
  },
);

function isKetuiVisualLabKind(kind: VisualLabKind): kind is KetuiVisualLabKind {
  return kind === "kt-physics-lab";
}

function isSpatial3DLabKind(kind: VisualLabKind): kind is TuxingSpatial3DLabKind {
  return (
    kind === "cube-net" ||
    kind === "cross-section" ||
    kind === "ortho-views"
  );
}

export function VisualLabBlock({
  labKind,
  mode,
}: {
  labKind: VisualLabKind;
  mode?: string;
}) {
  if (isSpatial3DLabKind(labKind)) {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[540px]"
        label="滚动至此处自动加载 3D 空间交互工作台…"
      >
        <DynamicTuxingSpatial3DLab labKind={labKind} />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-ratio-cagr-lab") {
    const labMode =
      mode === "share-diff" ||
      mode === "avg-ratio" ||
      mode === "cagr" ||
      mode === "both"
        ? mode
        : "both";
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[540px]"
        label="滚动至此处自动加载比重差·平均数·年均格尺教具…"
      >
        <DynamicZlxRatioCagrLab mode={labMode} />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-compound-r-lab") {
    const compoundMode =
      mode === "ratio-product" ? "ratio-product" : "interval";
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[600px]"
        label="滚动至此处自动加载复合增长率交互实验室…"
      >
        <DynamicZlxCompoundRLab mode={compoundMode} />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-fraction-compare-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[620px]"
        label="滚动至此处自动加载比值大小比较实验室…"
      >
        <DynamicZlxFractionCompareLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-increment-compare-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[620px]"
        label="滚动至此处自动加载增量等高面反转与顺差追及实验室…"
      >
        <DynamicZlxIncrementCompareLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "tx-stroke-grid-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[540px]"
        label="滚动至此处自动加载一笔画与宫格交互教具…"
        variant="card"
      >
        <DynamicTxStrokeGridLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "decision-tree-3x3") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[520px]"
        label="滚动至此处自动加载 3+3 交互决策树…"
        variant="card"
      >
        <DynamicTuxingDecisionTreeLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "st-sequence-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[480px]"
        label="滚动至此处自动加载数字推理交互推演板…"
        variant="card"
      >
        <DynamicShutuiSequenceLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-geo-models") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[560px]"
        label="滚动至此处自动加载平面几何拖拽画板…"
      >
        <DynamicShuliangGeoModelsLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-travel-sandbox") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[560px]"
        label="滚动至此处自动加载行程 6 模型沙盒…"
      >
        <DynamicShuliangTravelSandboxLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-cross-lever") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[520px]"
        label="滚动至此处自动加载十字交叉动态杠杆…"
      >
        <DynamicShuliangCrossLeverLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-saltwater-lever") {
    const leverMode =
      mode === "qualitative" || mode === "find-ratio" || mode === "error-fix"
        ? mode
        : "error-fix";
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[520px]"
        label="滚动至此处自动加载盐水动态杠杆…"
      >
        <DynamicZlxSaltwaterLeverLab mode={leverMode} />
      </ViewportLazyLab>
    );
  }
  if (labKind === "kt-circuit-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[520px]"
        label="滚动至此处自动加载动态串联电路教具…"
      >
        <DynamicKetuiCircuitLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "kt-contour-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[520px]"
        label="滚动至此处自动加载等高线地形剖面教具…"
      >
        <DynamicKetuiContourLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-fraction-cards") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[460px]"
        label="滚动至此处自动加载百化分与 415 闪卡速记器…"
      >
        <DynamicZlxFractionCardsLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-split-baozi-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[600px]"
        label="滚动至此处自动加载拆分法「切大块 + 买包子」分步沙盒…"
      >
        <DynamicZlxSplitBaoziLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-ratio-scale-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[600px]"
        label="滚动至此处自动加载等比放缩「同比例天平」交互沙盒…"
      >
        <DynamicZlxRatioScaleLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-rounding-lab") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[660px]"
        label="滚动至此处自动加载截位直除「ABCD 四选项落点红绿灯」实验室…"
      >
        <DynamicZlxRoundingLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-div-to-mul") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[680px]"
        label="滚动至此处自动加载化除为乘可视化补丁沙盒…"
      >
        <DynamicZlxDivToMulLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "zlx-assume-assign") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[620px]"
        label="滚动至此处自动加载假设分配步进拆解沙盒…"
      >
        <DynamicZlxAssumeAssignLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-perm-models") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[520px]"
        label="滚动至此处自动加载排列组合模型演示器…"
      >
        <DynamicShuliangPermModelsLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-indef-solver") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[560px]"
        label="滚动至此处自动加载不定方程秒杀透视器…"
      >
        <DynamicShuliangIndefSolverLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-venn-builder") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[580px]"
        label="滚动至此处自动加载容斥韦恩图填数器…"
      >
        <DynamicShuliangVennBuilderLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "sl-prob-simulator") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[540px]"
        label="滚动至此处自动加载概率定位与伯努利沙盒…"
      >
        <DynamicShuliangProbSimulatorLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "yy-passage-xray") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[640px]"
        label="滚动至此处自动加载文段脉络 X 光透视器…"
      >
        <DynamicYanyuPassageXrayLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "yy-idiom-matrix") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[560px]"
        label="滚动至此处自动加载高频成语四维辨析矩阵…"
      >
        <DynamicYanyuIdiomMatrixLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "pd-logic-chain") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[620px]"
        label="滚动至此处自动加载假言逻辑链推演器…"
      >
        <DynamicPanduanLogicChainLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "pd-argument-causal") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[640px]"
        label="滚动至此处自动加载论证因果力度天平…"
      >
        <DynamicPanduanArgumentCausalLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "pd-syllogism-venn") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[540px]"
        label="滚动至此处自动加载三段论圈点文氏图板…"
      >
        <DynamicPanduanSyllogismVennLab />
      </ViewportLazyLab>
    );
  }
  if (labKind === "pd-yituowu-board") {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[460px]"
        label="滚动至此处自动加载一拖五约束排座沙盘…"
      >
        <DynamicPanduanYituowuBoardLab />
      </ViewportLazyLab>
    );
  }
  if (isKetuiVisualLabKind(labKind)) {
    return (
      <ViewportLazyLab
        labKind={labKind}
        minHeightClass="min-h-[580px]"
        label="滚动至此处自动加载科学推理交互教具…"
        variant="card"
      >
        <DynamicKetuiVisualLab labKind={labKind} />
      </ViewportLazyLab>
    );
  }
  return null;
}
