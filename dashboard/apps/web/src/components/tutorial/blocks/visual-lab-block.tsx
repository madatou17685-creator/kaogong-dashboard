"use client";

import dynamic from "next/dynamic";
import type { VisualLabKind } from "@kg/tutorial";
import type { VisualLabKind as TuxingVisualLabKind } from "@/components/tutorial/blocks/tuxing-visual-lab";
import type { ZlxVisualLabKind } from "@/components/tutorial/blocks/ziliaofenxi-visual-lab";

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

function isZlxVisualLabKind(kind: VisualLabKind): kind is ZlxVisualLabKind {
  return kind.startsWith("zlx-");
}

export function VisualLabBlock({ labKind }: { labKind: VisualLabKind }) {
  if (isZlxVisualLabKind(labKind)) {
    return <DynamicZiliaofenxiVisualLab labKind={labKind} />;
  }
  return <DynamicTuxingVisualLab labKind={labKind as TuxingVisualLabKind} />;
}
