"use client";

import dynamic from "next/dynamic";
import type { VisualLabKind } from "@kg/tutorial";
import type { TuxingSpatial3DLabKind } from "@/components/tutorial/blocks/tuxing-spatial-3d-lab";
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

const DynamicZlxFractionCardsLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/ziliaofenxi-fraction-cards-lab").then(
      (mod) => mod.ZiliaofenxiFractionCardsLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[460px] p-5 text-xs text-subtle">
        正在加载百化分与 415 闪卡速记器…
      </div>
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
      <div className="riso-sheet min-h-[560px] p-5 text-xs text-subtle">
        正在加载截位直除误差实验室…
      </div>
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
      <div className="riso-sheet min-h-[680px] p-5 text-xs text-subtle">
        正在加载化除为乘可视化补丁沙盒…
      </div>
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
      <div className="riso-sheet min-h-[620px] p-5 text-xs text-subtle">
        正在加载假设分配步进拆解沙盒…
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
      <div className="riso-sheet min-h-[520px] p-5 text-xs text-subtle">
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

const DynamicYanyuPassageXrayLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/yanyu-passage-xray-lab").then(
      (mod) => mod.YanyuPassageXrayLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[640px] p-5 text-xs text-subtle">
        正在加载文段脉络 X 光透视器…
      </div>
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
      <div className="riso-sheet min-h-[560px] p-5 text-xs text-subtle">
        正在加载高频成语四维辨析矩阵…
      </div>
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
      <div className="riso-sheet min-h-[620px] p-5 text-xs text-subtle">
        正在加载假言逻辑链推演器…
      </div>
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
      <div className="riso-sheet min-h-[640px] p-5 text-xs text-subtle">
        正在加载论证因果力度天平…
      </div>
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
      <div className="riso-sheet min-h-[540px] p-5 text-xs text-subtle">
        正在加载三段论圈点文氏图板…
      </div>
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
      <div className="riso-sheet min-h-[460px] p-5 text-xs text-subtle">
        正在加载一拖五约束排座沙盘…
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
      <div className="riso-sheet min-h-[540px] p-5 text-xs text-subtle">
        正在加载比重差·平均数·年均格尺教具…
      </div>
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
      <div className="riso-sheet min-h-[600px] p-5 text-xs text-subtle">
        正在加载复合增长率交互实验室…
      </div>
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
      <div className="riso-sheet min-h-[620px] p-5 text-xs text-subtle">
        正在加载比值大小比较同源射线与双线淘汰实验室…
      </div>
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
      <div className="riso-sheet min-h-[620px] p-5 text-xs text-subtle">
        正在加载增量等高面反转与顺差追及实验室…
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
      mode === "share-diff" ||
      mode === "avg-ratio" ||
      mode === "cagr" ||
      mode === "both"
        ? mode
        : "both";
    return <DynamicZlxRatioCagrLab mode={labMode} />;
  }
  if (labKind === "zlx-compound-r-lab") {
    const compoundMode =
      mode === "ratio-product" ? "ratio-product" : "interval";
    return <DynamicZlxCompoundRLab mode={compoundMode} />;
  }
  if (labKind === "zlx-fraction-compare-lab") {
    return <DynamicZlxFractionCompareLab />;
  }
  if (labKind === "zlx-increment-compare-lab") {
    return <DynamicZlxIncrementCompareLab />;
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
    const leverMode =
      mode === "qualitative" || mode === "find-ratio" || mode === "error-fix"
        ? mode
        : "error-fix";
    return <DynamicZlxSaltwaterLeverLab mode={leverMode} />;
  }
  if (labKind === "kt-circuit-lab") {
    return <DynamicKetuiCircuitLab />;
  }
  if (labKind === "kt-contour-lab") {
    return <DynamicKetuiContourLab />;
  }
  if (labKind === "zlx-fraction-cards") {
    return <DynamicZlxFractionCardsLab />;
  }
  if (labKind === "zlx-rounding-lab") {
    return <DynamicZlxRoundingLab />;
  }
  if (labKind === "zlx-div-to-mul") {
    return <DynamicZlxDivToMulLab />;
  }
  if (labKind === "zlx-assume-assign") {
    return <DynamicZlxAssumeAssignLab />;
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
  if (labKind === "yy-passage-xray") {
    return <DynamicYanyuPassageXrayLab />;
  }
  if (labKind === "yy-idiom-matrix") {
    return <DynamicYanyuIdiomMatrixLab />;
  }
  if (labKind === "pd-logic-chain") {
    return <DynamicPanduanLogicChainLab />;
  }
  if (labKind === "pd-argument-causal") {
    return <DynamicPanduanArgumentCausalLab />;
  }
  if (labKind === "pd-syllogism-venn") {
    return <DynamicPanduanSyllogismVennLab />;
  }
  if (labKind === "pd-yituowu-board") {
    return <DynamicPanduanYituowuBoardLab />;
  }
  if (isKetuiVisualLabKind(labKind)) {
    return <DynamicKetuiVisualLab labKind={labKind} />;
  }
  return null;
}
