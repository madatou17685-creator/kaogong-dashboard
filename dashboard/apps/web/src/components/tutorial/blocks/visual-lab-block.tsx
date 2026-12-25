"use client";

import dynamic from "next/dynamic";
import type { VisualLabKind } from "@kg/tutorial";
import type { TuxingSpatial3DLabKind } from "@/components/tutorial/blocks/tuxing-spatial-3d-lab";
import type { ZlxVisualLabKind } from "@/components/tutorial/blocks/ziliaofenxi-visual-lab";
import type { YanyuVisualLabKind } from "@/components/tutorial/blocks/yanyu-visual-lab";
import type { PanduanVisualLabKind } from "@/components/tutorial/blocks/panduan-visual-lab";
import type { KetuiVisualLabKind } from "@/components/tutorial/blocks/ketui-visual-lab";

const DynamicTuxingSpatial3DLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/tuxing-spatial-3d-lab").then(
      (mod) => mod.TuxingSpatial3DLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载 3D 空间交互工作台…
      </div>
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
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载 3+3 交互决策树…
      </div>
    ),
  },
);

const DynamicZiliaofenxiVisualLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-visual-lab").then(
      (mod) => mod.ZiliaofenxiVisualLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载资料分析交互教具…
      </div>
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
      <div className="riso-sheet min-h-[520px] p-5 text-xs text-subtle">
        正在加载排列组合模型演示器…
      </div>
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
      <div className="riso-sheet min-h-[560px] p-5 text-xs text-subtle">
        正在加载不定方程秒杀透视器…
      </div>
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
      <div className="riso-sheet min-h-[580px] p-5 text-xs text-subtle">
        正在加载容斥韦恩图填数器…
      </div>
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
      <div className="riso-sheet min-h-[540px] p-5 text-xs text-subtle">
        正在加载概率定位与伯努利沙盒…
      </div>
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
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载平面几何拖拽画板…
      </div>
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
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载行程 6 模型沙盒…
      </div>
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
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载十字交叉动态杠杆…
      </div>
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
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载盐水动态杠杆…
      </div>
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
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载动态串联电路教具…
      </div>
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
      <div className="riso-sheet p-5 text-xs text-subtle">
        正在加载等高线地形剖面教具…
      </div>
    ),
  },
);

const DynamicYanyuVisualLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/yanyu-visual-lab").then(
      (mod) => mod.YanyuVisualLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载言语理解交互教具…
      </div>
    ),
  },
);

const DynamicPanduanVisualLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/panduan-visual-lab").then(
      (mod) => mod.PanduanVisualLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载判断推理交互教具…
      </div>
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
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载两期比重与年均格尺教具…
      </div>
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
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载一笔画与宫格交互教具…
      </div>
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
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载科学推理交互教具…
      </div>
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
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载数字推理交互推演板…
      </div>
    ),
  },
);

function isZlxVisualLabKind(kind: VisualLabKind): kind is ZlxVisualLabKind {
  return (
    kind === "zlx-fraction-cards" ||
    kind === "zlx-rounding-lab" ||
    kind === "zlx-div-to-mul" ||
    kind === "zlx-assume-assign"
  );
}

function isYanyuVisualLabKind(kind: VisualLabKind): kind is YanyuVisualLabKind {
  return kind.startsWith("yy-");
}

function isPanduanVisualLabKind(kind: VisualLabKind): kind is PanduanVisualLabKind {
  return kind.startsWith("pd-");
}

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
    return <DynamicTuxingSpatial3DLab labKind={labKind} />;
  }
  if (labKind === "zlx-ratio-cagr-lab") {
    const labMode =
      mode === "share-diff" || mode === "cagr" || mode === "both"
        ? mode
        : "both";
    return <DynamicZlxRatioCagrLab mode={labMode} />;
  }
  if (labKind === "tx-stroke-grid-lab") {
    return <DynamicTxStrokeGridLab />;
  }
  if (labKind === "decision-tree-3x3") {
    return <DynamicTuxingDecisionTreeLab />;
  }
  if (labKind === "st-sequence-lab") {
    return <DynamicShutuiSequenceLab />;
  }
  if (labKind === "sl-geo-models") {
    return <DynamicShuliangGeoModelsLab />;
  }
  if (labKind === "sl-travel-sandbox") {
    return <DynamicShuliangTravelSandboxLab />;
  }
  if (labKind === "sl-cross-lever") {
    return <DynamicShuliangCrossLeverLab />;
  }
  if (labKind === "zlx-saltwater-lever") {
    return <DynamicZlxSaltwaterLeverLab />;
  }
  if (labKind === "kt-circuit-lab") {
    return <DynamicKetuiCircuitLab />;
  }
  if (labKind === "kt-contour-lab") {
    return <DynamicKetuiContourLab />;
  }
  if (isZlxVisualLabKind(labKind)) {
    return <DynamicZiliaofenxiVisualLab labKind={labKind} />;
  }
  if (labKind === "sl-perm-models") {
    return <DynamicShuliangPermModelsLab />;
  }
  if (labKind === "sl-indef-solver") {
    return <DynamicShuliangIndefSolverLab />;
  }
  if (labKind === "sl-venn-builder") {
    return <DynamicShuliangVennBuilderLab />;
  }
  if (labKind === "sl-prob-simulator") {
    return <DynamicShuliangProbSimulatorLab />;
  }
  if (isYanyuVisualLabKind(labKind)) {
    return <DynamicYanyuVisualLab labKind={labKind} />;
  }
  if (isPanduanVisualLabKind(labKind)) {
    return <DynamicPanduanVisualLab labKind={labKind} />;
  }
  if (isKetuiVisualLabKind(labKind)) {
    return <DynamicKetuiVisualLab labKind={labKind} />;
  }
  return null;
}
