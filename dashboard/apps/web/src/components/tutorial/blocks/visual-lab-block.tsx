"use client";

import dynamic from "next/dynamic";
import type { VisualLabKind } from "@kg/tutorial";
import type { VisualLabKind as TuxingVisualLabKind } from "@/components/tutorial/blocks/tuxing-visual-lab";
import type { TuxingSpatial3DLabKind } from "@/components/tutorial/blocks/tuxing-spatial-3d-lab";
import type { ZlxVisualLabKind } from "@/components/tutorial/blocks/ziliaofenxi-visual-lab";
import type { ShuliangVisualLabKind } from "@/components/tutorial/blocks/shuliang-visual-lab";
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

const DynamicTuxingVisualLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/tuxing-visual-lab").then(
      (mod) => mod.TuxingVisualLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载图形交互教具…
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

const DynamicShuliangVisualLab = dynamic(
  () =>
    import("@/components/tutorial/blocks/shuliang-visual-lab").then(
      (mod) => mod.ShuliangVisualLab,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-card border border-line bg-surface p-5 text-xs text-subtle">
        正在加载数量关系交互教具…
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
    kind === "zlx-assume-assign" ||
    kind === "zlx-saltwater-lever"
  );
}

function isShuliangVisualLabKind(kind: VisualLabKind): kind is ShuliangVisualLabKind {
  return kind.startsWith("sl-");
}

function isYanyuVisualLabKind(kind: VisualLabKind): kind is YanyuVisualLabKind {
  return kind.startsWith("yy-");
}

function isPanduanVisualLabKind(kind: VisualLabKind): kind is PanduanVisualLabKind {
  return kind.startsWith("pd-");
}

function isKetuiVisualLabKind(kind: VisualLabKind): kind is KetuiVisualLabKind {
  return kind.startsWith("kt-");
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
  if (isZlxVisualLabKind(labKind)) {
    return <DynamicZiliaofenxiVisualLab labKind={labKind} />;
  }
  if (isShuliangVisualLabKind(labKind)) {
    return <DynamicShuliangVisualLab labKind={labKind} />;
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
  return <DynamicTuxingVisualLab labKind={labKind as TuxingVisualLabKind} />;
}
