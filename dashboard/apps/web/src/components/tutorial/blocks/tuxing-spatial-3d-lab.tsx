"use client";

import { CubeNet3DLab } from "./spatial-3d/cube-net-3d";
import { CrossSection3DLab } from "./spatial-3d/cross-section-3d";
import { OrthoViews3DLab } from "./spatial-3d/ortho-views-3d";

export type TuxingSpatial3DLabKind =
  | "cube-net"
  | "cross-section"
  | "ortho-views";

export function TuxingSpatial3DLab({
  labKind,
}: {
  labKind: TuxingSpatial3DLabKind;
}) {
  if (labKind === "cube-net") return <CubeNet3DLab />;
  if (labKind === "cross-section") return <CrossSection3DLab />;
  return <OrthoViews3DLab />;
}
