"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import {
  CheckCircle2,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { CrossSectionFallback2D } from "@/components/tutorial/blocks/tuxing-visual-lab";
import {
  SOLID_DIMENSIONS,
  SOLID_SECTIONS,
  computeCrossSection,
  computePlaneFrame,
  planePointTo3D,
  type CutPlaneParams,
  type Section2DLoop,
  type SectionSvgFallbackKind,
  type SolidKind,
} from "./cross-section-math";
import {
  RisoCanvasThemeSync,
  Safe3DViewport,
  WebGLContextGuard,
  useReducedMotion,
  useRiso3DTheme,
  useWebGLSupported,
  type Riso3DPalette,
} from "./shared";

const DEFAULT_CAM_POS = new THREE.Vector3(3.1, 2.35, 3.25);
const KEEP_EXPLODE_DIST = 0.1;
const UPPER_EXPLODE_DIST = 0.42;

type UpperMode = "ghost" | "exploded" | "hidden";

function buildHollowCylinderGeometry(): THREE.LatheGeometry {
  const { hollowOuterR: R, hollowInnerR: rIn, hollowHalfH: H } = SOLID_DIMENSIONS;
  // Counter-clockwise outer-to-inner closed manifold profile so normals face outward
  const profile = [
    new THREE.Vector2(rIn, H),
    new THREE.Vector2(R, H),
    new THREE.Vector2(R, -H),
    new THREE.Vector2(rIn, -H),
    new THREE.Vector2(rIn, H),
  ];
  return new THREE.LatheGeometry(profile, 64);
}

function buildBaseSolidGeometry(solid: SolidKind): THREE.BufferGeometry {
  const d = SOLID_DIMENSIONS;
  switch (solid) {
    case "cube":
      return new THREE.BoxGeometry(d.cubeHalf * 2, d.cubeHalf * 2, d.cubeHalf * 2);
    case "cylinder":
      return new THREE.CylinderGeometry(d.cylRadius, d.cylRadius, d.cylHalfH * 2, 64);
    case "cone":
      return new THREE.ConeGeometry(d.coneRadius, d.coneHalfH * 2, 64);
    case "hollow":
      return buildHollowCylinderGeometry();
  }
}

function ClippedEdges({
  geometry,
  threshold,
  color,
  clippingPlane,
  opacity = 1,
}: {
  geometry: THREE.BufferGeometry;
  threshold: number;
  color: string;
  clippingPlane?: THREE.Plane;
  opacity?: number;
}) {
  const { invalidate } = useThree();
  const edgesGeo = useMemo(
    () => new THREE.EdgesGeometry(geometry, threshold),
    [geometry, threshold],
  );

  useEffect(() => {
    invalidate();
    return () => {
      edgesGeo.dispose();
    };
  }, [edgesGeo, invalidate]);

  const transparent = opacity < 1;
  return (
    <lineSegments geometry={edgesGeo}>
      <lineBasicMaterial
        key={`${clippingPlane ? "clip" : "noclip"}-${transparent}`}
        color={color}
        clippingPlanes={clippingPlane ? [clippingPlane] : []}
        transparent={transparent}
        opacity={opacity}
      />
    </lineSegments>
  );
}

function buildCapShapeGeometry(loops: Section2DLoop[]): THREE.BufferGeometry | null {
  if (loops.length === 0) return null;
  const shapes: THREE.Shape[] = [];
  for (const loop of loops) {
    if (loop.points.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(loop.points[0]![0], loop.points[0]![1]);
    for (let i = 1; i < loop.points.length; i += 1) {
      shape.lineTo(loop.points[i]![0], loop.points[i]![1]);
    }
    shape.closePath();
    if (loop.holes) {
      for (const hole of loop.holes) {
        if (hole.length < 3) continue;
        const path = new THREE.Path();
        path.moveTo(hole[0]![0], hole[0]![1]);
        for (let i = 1; i < hole.length; i += 1) {
          path.lineTo(hole[i]![0], hole[i]![1]);
        }
        path.closePath();
        shape.holes.push(path);
      }
    }
    shapes.push(shape);
  }
  if (shapes.length === 0) return null;
  return new THREE.ShapeGeometry(shapes);
}

function CrossSectionScene({
  solid,
  params,
  upperMode,
  showPlaneFrame,
  isBadPreset,
  resetTick,
  palette,
  reducedMotion,
}: {
  solid: SolidKind;
  params: CutPlaneParams;
  upperMode: UpperMode;
  showPlaneFrame: boolean;
  isBadPreset: boolean;
  resetTick: number;
  palette: Riso3DPalette;
  reducedMotion: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, invalidate } = useThree();

  const solidGeo = useMemo(() => buildBaseSolidGeometry(solid), [solid]);
  useEffect(() => {
    invalidate();
    return () => {
      solidGeo.dispose();
    };
  }, [solidGeo, invalidate]);

  const frame = useMemo(() => computePlaneFrame(params), [params]);
  const section = useMemo(
    () => computeCrossSection(solid, params),
    [solid, params],
  );

  const keepShift = upperMode === "exploded" ? KEEP_EXPLODE_DIST : 0;

  const keepPlane = useMemo(
    () =>
      new THREE.Plane(
        new THREE.Vector3(-frame.n[0], -frame.n[1], -frame.n[2]),
        frame.d - keepShift,
      ),
    [frame, keepShift],
  );
  const cutPlane = useMemo(
    () =>
      new THREE.Plane(
        new THREE.Vector3(frame.n[0], frame.n[1], frame.n[2]),
        -frame.d,
      ),
    [frame],
  );
  const explodedCutPlane = useMemo(
    () =>
      new THREE.Plane(
        new THREE.Vector3(frame.n[0], frame.n[1], frame.n[2]),
        -(frame.d + UPPER_EXPLODE_DIST),
      ),
    [frame],
  );

  const planeTransform = useMemo(() => {
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(frame.u[0], frame.u[1], frame.u[2]),
      new THREE.Vector3(frame.v[0], frame.v[1], frame.v[2]),
      new THREE.Vector3(frame.n[0], frame.n[1], frame.n[2]),
    );
    const quat = new THREE.Quaternion().setFromRotationMatrix(basis);
    const pos: [number, number, number] = [
      frame.d * frame.n[0],
      frame.d * frame.n[1],
      frame.d * frame.n[2],
    ];
    return { quat, pos };
  }, [frame]);

  const capGeo = useMemo(
    () => (isBadPreset ? null : buildCapShapeGeometry(section.loops)),
    [isBadPreset, section.loops],
  );
  useEffect(() => {
    invalidate();
    return () => {
      capGeo?.dispose();
    };
  }, [capGeo, invalidate]);

  const planeOutlinePoints = useMemo(() => {
    const half = 1.32;
    return [
      planePointTo3D(frame, -half, -half),
      planePointTo3D(frame, half, -half),
      planePointTo3D(frame, half, half),
      planePointTo3D(frame, -half, half),
      planePointTo3D(frame, -half, -half),
    ];
  }, [frame]);

  const sectionLineSets = useMemo(() => {
    if (isBadPreset) return [];
    const sets: Array<[number, number, number][]> = [];
    for (const loop of section.loops) {
      if (loop.points.length >= 3) {
        const closed = [...loop.points, loop.points[0]!].map(([u, v]) =>
          planePointTo3D(frame, u, v),
        );
        sets.push(closed);
      }
      if (loop.holes) {
        for (const hole of loop.holes) {
          if (hole.length >= 3) {
            const closed = [...hole, hole[0]!].map(([u, v]) =>
              planePointTo3D(frame, u, v),
            );
            sets.push(closed);
          }
        }
      }
    }
    return sets;
  }, [isBadPreset, section.loops, frame]);

  const keepExplodeOffset: [number, number, number] = useMemo(
    () =>
      upperMode === "exploded"
        ? [
            -frame.n[0] * KEEP_EXPLODE_DIST,
            -frame.n[1] * KEEP_EXPLODE_DIST,
            -frame.n[2] * KEEP_EXPLODE_DIST,
          ]
        : [0, 0, 0],
    [upperMode, frame],
  );

  const explodeOffset: [number, number, number] = useMemo(
    () => [
      frame.n[0] * UPPER_EXPLODE_DIST,
      frame.n[1] * UPPER_EXPLODE_DIST,
      frame.n[2] * UPPER_EXPLODE_DIST,
    ],
    [frame],
  );

  const edgeThreshold = solid === "hollow" || solid === "cylinder" || solid === "cone" ? 36 : 24;

  useEffect(() => {
    invalidate();
  }, [solid, params, upperMode, showPlaneFrame, isBadPreset, palette, invalidate]);

  useEffect(() => {
    if (resetTick === 0) return;
    camera.position.copy(DEFAULT_CAM_POS);
    controlsRef.current?.target.set(0, 0, 0);
    controlsRef.current?.update();
    invalidate();
  }, [resetTick, camera, invalidate]);

  return (
    <>
      <RisoCanvasThemeSync background={palette.canvas} />

      {/* 完整实体（反例红线模式）或保留侧被裁剪实体 */}
      {isBadPreset ? (
        <mesh geometry={solidGeo}>
          <meshBasicMaterial
            color={palette.faceAlt}
            transparent
            opacity={0.78}
            depthWrite={false}
          />
          <ClippedEdges geometry={solidGeo} threshold={edgeThreshold} color={palette.edgeSoft} />
        </mesh>
      ) : (
        <>
          <group position={keepExplodeOffset}>
            <mesh geometry={solidGeo}>
              <meshBasicMaterial
                color={palette.face}
                side={THREE.DoubleSide}
                clippingPlanes={[keepPlane]}
                clipIntersection={false}
              />
              <ClippedEdges
                geometry={solidGeo}
                threshold={edgeThreshold}
                color={palette.edge}
                clippingPlane={keepPlane}
              />
            </mesh>

            {/* 高亮截面封盖（与 2D 正视投影 100% 同步） */}
            {capGeo ? (
              <mesh
                geometry={capGeo}
                position={planeTransform.pos}
                quaternion={planeTransform.quat}
                renderOrder={3}
              >
                <meshBasicMaterial
                  color={palette.cutFill}
                  side={THREE.DoubleSide}
                  polygonOffset
                  polygonOffsetFactor={-1}
                  polygonOffsetUnits={-1}
                />
              </mesh>
            ) : null}

            {/* 粗墨线截面交线轮廓 */}
            {sectionLineSets.map((pts, idx) => (
              <Line
                key={idx}
                points={pts}
                color={palette.edge}
                lineWidth={2.8}
              />
            ))}
          </group>

          {/* 被切去的另一半（半透明幽灵 / 分离展示 / 隐藏） */}
          {upperMode === "ghost" ? (
            <mesh geometry={solidGeo}>
              <meshBasicMaterial
                color={palette.faceAlt}
                side={THREE.FrontSide}
                transparent
                opacity={0.14}
                depthWrite={false}
                clippingPlanes={[cutPlane]}
              />
              <ClippedEdges
                geometry={solidGeo}
                threshold={edgeThreshold}
                color={palette.edgeSoft}
                clippingPlane={cutPlane}
                opacity={0.45}
              />
            </mesh>
          ) : null}

          {upperMode === "exploded" ? (
            <group position={explodeOffset}>
              <mesh geometry={solidGeo}>
                <meshBasicMaterial
                  color={palette.coralSoft}
                  side={THREE.DoubleSide}
                  transparent
                  opacity={0.72}
                  clippingPlanes={[explodedCutPlane]}
                />
                <ClippedEdges
                  geometry={solidGeo}
                  threshold={edgeThreshold}
                  color={palette.edge}
                  clippingPlane={explodedCutPlane}
                />
              </mesh>
              {capGeo ? (
                <mesh
                  geometry={capGeo}
                  position={planeTransform.pos}
                  quaternion={planeTransform.quat}
                  renderOrder={2}
                >
                  <meshBasicMaterial
                    color={palette.coral}
                    side={THREE.DoubleSide}
                    transparent
                    opacity={0.82}
                    polygonOffset
                    polygonOffsetFactor={-1}
                    polygonOffsetUnits={-1}
                  />
                </mesh>
              ) : null}
              {sectionLineSets.map((pts, idx) => (
                <Line
                  key={`exp-${idx}`}
                  points={pts}
                  color={palette.edge}
                  lineWidth={2.2}
                />
              ))}
            </group>
          ) : null}

          {/* 切刀参考平面 */}
          {showPlaneFrame ? (
            <>
              <mesh
                position={planeTransform.pos}
                quaternion={planeTransform.quat}
                renderOrder={1}
              >
                <planeGeometry args={[2.64, 2.64]} />
                <meshBasicMaterial
                  color={palette.cutPlane}
                  transparent
                  opacity={0.055}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              <Line
                points={planeOutlinePoints}
                color={palette.cutPlane}
                lineWidth={1.6}
                dashed
                dashSize={0.12}
                gapSize={0.08}
              />
            </>
          ) : null}
        </>
      )}

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping={!reducedMotion}
        dampingFactor={0.12}
        minDistance={2.4}
        maxDistance={8.5}
        onChange={() => invalidate()}
      />
      <WebGLContextGuard />
    </>
  );
}

function RenderBadSectionSvg({
  kind,
  palette,
}: {
  kind: SectionSvgFallbackKind;
  palette: Riso3DPalette;
}) {
  if (kind === "heptagon-bad") {
    return (
      <>
        <polygon
          points="80,18 118,34 130,72 110,112 50,112 30,72 42,34"
          fill={palette.coralSoft}
          stroke={palette.accent}
          strokeWidth="2.5"
          strokeDasharray="6,4"
        />
        <line x1="26" y1="22" x2="134" y2="118" stroke={palette.accent} strokeWidth="3.5" />
      </>
    );
  }
  if (kind === "bend-bad") {
    return (
      <>
        <polyline
          points="26,108 72,62 132,82"
          fill="none"
          stroke={palette.accent}
          strokeWidth="4"
          strokeDasharray="6,4"
        />
        <circle cx="72" cy="62" r="7" fill={palette.accent} />
        <text x="80" y="38" textAnchor="middle" fontSize="13" fontWeight="700" fill={palette.accent}>
          刀面拐弯 ✗
        </text>
      </>
    );
  }
  return (
    <>
      <polygon
        points="40,22 40,112 124,112"
        fill={palette.coralSoft}
        stroke={palette.accent}
        strokeWidth="2.5"
        strokeDasharray="6,4"
      />
      <rect x="40" y="96" width="16" height="16" fill="none" stroke={palette.accent} strokeWidth="2" />
      <line x1="26" y1="22" x2="134" y2="118" stroke={palette.accent} strokeWidth="3.5" />
    </>
  );
}

function loopsToSvgPath(loops: Section2DLoop[]): string {
  const scale = 52;
  const cx = 80;
  const cy = 68;
  const parts: string[] = [];

  const appendRing = (ring: [number, number][]) => {
    if (ring.length < 3) return;
    parts.push(
      `M ${(cx + ring[0]![0] * scale).toFixed(2)},${(cy - ring[0]![1] * scale).toFixed(2)}`,
    );
    for (let i = 1; i < ring.length; i += 1) {
      parts.push(
        `L ${(cx + ring[i]![0] * scale).toFixed(2)},${(cy - ring[i]![1] * scale).toFixed(2)}`,
      );
    }
    parts.push("Z");
  };

  for (const loop of loops) {
    appendRing(loop.points);
    if (loop.holes) {
      for (const hole of loop.holes) appendRing(hole);
    }
  }
  return parts.join(" ");
}

export function CrossSection3DLab() {
  const webglSupported = useWebGLSupported();
  const palette = useRiso3DTheme();
  const reducedMotion = useReducedMotion();

  const [solidIdx, setSolidIdx] = useState(0);
  const [mode, setMode] = useState<"preset" | "free">("preset");
  const [presetIdx, setPresetIdx] = useState(0);
  const [params, setParams] = useState<CutPlaneParams>({
    offset: 0,
    pitchDeg: 0,
    yawDeg: 0,
  });
  const [upperMode, setUpperMode] = useState<UpperMode>("ghost");
  const [showPlaneFrame, setShowPlaneFrame] = useState(true);
  const [resetTick, setResetTick] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  if (webglSupported === false || contextLost) {
    return <CrossSectionFallback2D />;
  }

  const solid = SOLID_SECTIONS[solidIdx]!;
  const preset = solid.presets[presetIdx] ?? solid.presets[0]!;
  const isBadPreset = mode === "preset" && !preset.possible;
  const liveSection = computeCrossSection(solid.id, params);

  const selectSolid = (idx: number) => {
    const nextSolid = SOLID_SECTIONS[idx]!;
    const firstValid = nextSolid.presets[0];
    setSolidIdx(idx);
    setPresetIdx(0);
    setMode("preset");
    if (firstValid?.params) {
      setParams(firstValid.params);
    } else {
      setParams({ offset: 0, pitchDeg: 0, yawDeg: 0 });
    }
  };

  const selectPreset = (idx: number) => {
    const nextPreset = solid.presets[idx]!;
    setPresetIdx(idx);
    setMode("preset");
    if (nextPreset.params) {
      setParams(nextPreset.params);
    }
  };

  const updateParam = <K extends keyof CutPlaneParams>(
    key: K,
    value: CutPlaneParams[K],
  ) => {
    setMode("free");
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <section className="riso-card p-4 sm:p-5 space-y-4">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div className="min-w-0 space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Scissors className="size-3.5" aria-hidden />
            3D 自由切刀工作台
          </span>
          <h3 className="font-display text-base sm:text-lg font-bold text-ink">
            立体截面图 · 经典合法/非法红线 + 自由平面实时切片
          </h3>
        </div>
        <div
          className="inline-flex rounded-full border-[1.5px] border-line-strong bg-surface-2 p-0.5"
          role="group"
          aria-label="切刀模式"
        >
          <button
            type="button"
            onClick={() => setMode("preset")}
            aria-pressed={mode === "preset"}
            className={cn(
              "tap-control min-h-[44px] rounded-full px-3 text-xs font-semibold transition-colors",
              mode === "preset"
                ? "bg-surface text-ink shadow-control"
                : "text-muted hover:text-ink",
            )}
          >
            经典预设
          </button>
          <button
            type="button"
            onClick={() => setMode("free")}
            aria-pressed={mode === "free"}
            className={cn(
              "tap-control inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 text-xs font-semibold transition-colors",
              mode === "free"
                ? "bg-surface text-ink shadow-control"
                : "text-muted hover:text-ink",
            )}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            自由切刀
          </button>
        </div>
      </div>

      {/* 4 种立体切换 */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="选择立体">
        {SOLID_SECTIONS.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={idx === solidIdx}
            onClick={() => selectSolid(idx)}
            className={cn(
              "riso-pill tap-control min-h-[44px] px-3 text-xs font-semibold",
              idx === solidIdx
                ? "bg-riso-butter text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* 预设按钮组 */}
      <div className="flex flex-wrap gap-1.5">
        {solid.presets.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectPreset(idx)}
            className={cn(
              "riso-tool tap-control min-h-[44px] px-3 text-xs font-medium",
              mode === "preset" && idx === presetIdx
                ? p.possible
                  ? "border-line-strong bg-riso-mint font-semibold text-riso-ink"
                  : "border-line-strong bg-riso-coral font-semibold text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* 主体：左真 3D 切割 + 右 2D 正视投影 & 结论 */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* 左：3D 自由切刀画布 + 控制条 */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="relative">
            <Safe3DViewport
              contextLost={contextLost}
              onContextLost={() => setContextLost(true)}
              fallback2D={<CrossSectionFallback2D />}
              heightClassName="h-[300px] sm:h-[340px]"
              ariaLabel={`${solid.name} 3D 切刀预览`}
            >
              <Canvas
                flat
                frameloop="demand"
                dpr={[1, 2]}
                gl={{ localClippingEnabled: true, antialias: true }}
                camera={{ position: [3.1, 2.35, 3.25], fov: 36, near: 0.1, far: 40 }}
              >
                <CrossSectionScene
                  solid={solid.id}
                  params={params}
                  upperMode={upperMode}
                  showPlaneFrame={showPlaneFrame}
                  isBadPreset={isBadPreset}
                  resetTick={resetTick}
                  palette={palette}
                  reducedMotion={reducedMotion}
                />
              </Canvas>
            </Safe3DViewport>

            <button
              type="button"
              onClick={() => setResetTick((t) => t + 1)}
              className="riso-tool tap-control absolute right-2.5 top-2.5 min-h-[44px] px-2.5 text-2xs font-semibold"
              aria-label="重置 3D 视角"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              重置视角
            </button>

            <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full border border-line-sheet bg-surface px-2.5 py-0.5 font-mono text-2xs font-semibold text-ink num">
              {isBadPreset
                ? "反例红线锁定"
                : `偏移 ${params.offset.toFixed(2)} · 俯仰 ${params.pitchDeg.toFixed(0)}° · 偏航 ${params.yawDeg.toFixed(0)}°`}
            </span>
          </div>

          {/* 切块显隐 & 刀面参考框开关 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex rounded-full border-[1.5px] border-line-strong bg-surface-2 p-0.5 text-2xs"
              role="group"
              aria-label="上半切块显示方式"
            >
              {(
                [
                  ["ghost", "半透明轮廓"],
                  ["exploded", "分离展示"],
                  ["hidden", "隐藏切块"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setUpperMode(val)}
                  aria-pressed={upperMode === val}
                  className={cn(
                    "tap-control min-h-[44px] rounded-full px-3 text-xs font-semibold transition-colors",
                    upperMode === val
                      ? "bg-surface text-ink shadow-control"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowPlaneFrame((v) => !v)}
              aria-pressed={showPlaneFrame}
              className={cn(
                "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
                showPlaneFrame
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "bg-surface text-muted hover:text-ink",
              )}
            >
              {showPlaneFrame ? "✓ 刀面框" : "显示刀面框"}
            </button>
          </div>
        </div>

        {/* 右：2D 同步正视截面投影 + 自由切刀滑杆 */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col items-center justify-center rounded-card border-2 border-line-strong bg-surface-2 p-3 text-ink">
            <svg
              viewBox="0 0 160 136"
              className="h-[132px] w-full max-w-[180px]"
              role="img"
              aria-label={isBadPreset ? `${preset.label}非法截面示意` : `${liveSection.shapeLabel} 2D 正视截面`}
            >
              {/* 轻底格辅助线 */}
              <line x1="16" y1="68" x2="144" y2="68" stroke={palette.grid} strokeDasharray="3,3" strokeWidth="1" />
              <line x1="80" y1="12" x2="80" y2="124" stroke={palette.grid} strokeDasharray="3,3" strokeWidth="1" />
              {isBadPreset ? (
                <RenderBadSectionSvg kind={preset.sectionSvg} palette={palette} />
              ) : liveSection.isEmpty ? (
                <text x="80" y="72" textAnchor="middle" fontSize="11.5" fontWeight="600" fill={palette.edgeSoft}>
                  未切到实体
                </text>
              ) : (
                <path
                  d={loopsToSvgPath(liveSection.loops)}
                  fill={palette.cutFill}
                  fillRule="evenodd"
                  stroke={palette.edge}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
              )}
            </svg>
            <p className="mt-1 text-center text-xs font-semibold text-ink">
              {isBadPreset ? preset.shapeName : `2D 正视截面：${liveSection.shapeLabel}`}
            </p>
          </div>

          {/* 自由切刀三滑杆 */}
          <div className="riso-sheet space-y-2.5 p-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cut-offset-slider" className="font-semibold text-ink">
                  高度 / 偏移
                </label>
                <span className="num font-mono text-accent">{params.offset.toFixed(2)}</span>
              </div>
              <input
                id="cut-offset-slider"
                type="range"
                min={-1.05}
                max={1.05}
                step={0.02}
                value={params.offset}
                onChange={(e) => updateParam("offset", Number(e.target.value))}
                className="w-full cursor-pointer"
                aria-label="切面偏移距离"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cut-pitch-slider" className="font-semibold text-ink">
                  俯仰角（0° 水平 → 90° 竖直）
                </label>
                <span className="num font-mono text-accent">{params.pitchDeg.toFixed(1)}°</span>
              </div>
              <input
                id="cut-pitch-slider"
                type="range"
                min={0}
                max={90}
                step={0.5}
                value={params.pitchDeg}
                onChange={(e) => updateParam("pitchDeg", Number(e.target.value))}
                className="w-full cursor-pointer"
                aria-label="切面俯仰角"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cut-yaw-slider" className="font-semibold text-ink">
                  偏航角（绕竖轴旋转）
                </label>
                <span className="num font-mono text-accent">{params.yawDeg.toFixed(0)}°</span>
              </div>
              <input
                id="cut-yaw-slider"
                type="range"
                min={0}
                max={360}
                step={1}
                value={params.yawDeg}
                onChange={(e) => updateParam("yawDeg", Number(e.target.value))}
                className="w-full cursor-pointer"
                aria-label="切面偏航角"
              />
            </div>
          </div>

          {/* 判定 / 测量结论卡 */}
          <div
            className={cn(
              "rounded-card border-2 p-3 text-xs leading-5",
              isBadPreset
                ? "border-negative bg-negative-soft"
                : "border-positive/60 bg-positive-soft",
            )}
          >
            <p
              className={cn(
                "inline-flex items-center gap-1.5 text-sm font-bold",
                isBadPreset ? "text-negative" : "text-positive",
              )}
            >
              {isBadPreset ? (
                <>
                  <XCircle className="size-4 shrink-0" aria-hidden />
                  非法截面（考场秒排红线）
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                  {mode === "preset" ? `合法截面：${preset.shapeName}` : `实时截面：${liveSection.shapeLabel}`}
                </>
              )}
            </p>
            <p className="mt-1 text-ink">
              {mode === "preset" ? preset.rule : liveSection.detailNote}
            </p>
            {isBadPreset ? (
              <button
                type="button"
                onClick={() => setMode("free")}
                className="riso-pill tap-control mt-2 min-h-[44px] bg-surface px-3 text-xs font-semibold text-ink"
              >
                切到自由切刀亲自验证 →
              </button>
            ) : solid.id === "cube" && liveSection.anglesDeg ? (
              <p className="mt-1 font-mono text-2xs font-semibold text-ink num">
                {liveSection.detailNote}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
