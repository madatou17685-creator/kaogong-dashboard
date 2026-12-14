"use client";

import dynamic from "next/dynamic";
import type { VisualLabKind } from "@/components/tutorial/blocks/tuxing-visual-lab";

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

export function VisualLabBlock({ labKind }: { labKind: VisualLabKind }) {
  return <DynamicTuxingVisualLab labKind={labKind} />;
}
