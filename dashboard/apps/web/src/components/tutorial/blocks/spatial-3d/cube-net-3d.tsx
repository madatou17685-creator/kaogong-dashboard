"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { Box, Eye, FoldVertical, RotateCcw, UnfoldVertical } from "lucide-react";
import { cn } from "@/lib/cn";
import { CubeNetFallback2D } from "@/components/tutorial/blocks/tuxing-visual-lab";
import {
  CUBE_NETS,
  buildHingeTree,
  computeGroupShift,
  getArrowAngleDeg,
  mapPublicEdgesByFace,
  staggeredFoldRatio,
  type CubeFaceSide,
  type HingeFaceNode,
  type LocalEdgeHighlight,
  type NetFaceCell,
} from "./cube-net-math";
import {
  RisoCanvasThemeSync,
  Safe3DViewport,
  WebGLContextGuard,
  drawCubeFaceCanvas,
  useReducedMotion,
  useRiso3DTheme,
  useWebGLSupported,
  type Riso3DPalette,
} from "./shared";

const CARD_THICKNESS = 0.024;
const DEFAULT_CAM_POS = new THREE.Vector3(3.15, 2.75, 3.45);
const NARROW_CAM_POS = new THREE.Vector3(3.85, 3.25, 4.25);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, -0.18, 0);

function edgeCoords2D(
  row: number,
  col: number,
  side: CubeFaceSide,
  cellSize: number,
  padX: number,
  padY: number,
): [number, number, number, number] {
  const x = padX + col * cellSize;
  const y = padY + row * cellSize;
  if (side === "top") return [x + 2, y, x + cellSize - 2, y];
  if (side === "bottom") return [x + 2, y + cellSize, x + cellSize - 2, y + cellSize];
  if (side === "left") return [x, y + 2, x, y + cellSize - 2];
  return [x + cellSize, y + 2, x + cellSize, y + cellSize - 2];
}

function EdgeHighlightBar3D({
  edge,
  xray,
}: {
  edge: LocalEdgeHighlight;
  xray: boolean;
}) {
  const posAndRot = useMemo((): {
    position: [number, number, number];
    rotation: [number, number, number];
  } => {
    switch (edge.side) {
      case "top":
        return { position: [0, 0, -0.5], rotation: [0, 0, Math.PI / 2] };
      case "bottom":
        return { position: [0, 0, 0.5], rotation: [0, 0, Math.PI / 2] };
      case "left":
        return { position: [-0.5, 0, 0], rotation: [Math.PI / 2, 0, 0] };
      case "right":
        return { position: [0.5, 0, 0], rotation: [Math.PI / 2, 0, 0] };
    }
  }, [edge.side]);

  return (
    <mesh position={posAndRot.position} rotation={posAndRot.rotation}>
      <cylinderGeometry args={[0.026, 0.026, 0.96, 10]} />
      <meshBasicMaterial
        key={`edge-${xray}`}
        color={edge.color}
        transparent={xray}
        opacity={xray ? 0.85 : 1}
      />
    </mesh>
  );
}

function CubeCardFaceMesh({
  face,
  isSelected,
  isOpposite,
  displayMode,
  showPublicEdges,
  xray,
  edges,
  palette,
  onSelectFace,
}: {
  face: NetFaceCell;
  isSelected: boolean;
  isOpposite: boolean;
  displayMode: "number" | "arrow";
  showPublicEdges: boolean;
  xray: boolean;
  edges: LocalEdgeHighlight[];
  palette: Riso3DPalette;
  onSelectFace: (id: number) => void;
}) {
  const { invalidate } = useThree();
  const role: "selected" | "opposite" | "adjacent" = isSelected
    ? "selected"
    : isOpposite
      ? "opposite"
      : "adjacent";

  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    drawCubeFaceCanvas(canvas, {
      faceId: face.id,
      role,
      displayMode,
      arrowDir: face.arrowDir,
      cornerMark: face.cornerMark,
      palette,
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, [face.id, face.arrowDir, face.cornerMark, role, displayMode, palette]);

  useEffect(() => {
    invalidate();
    return () => {
      texture.dispose();
    };
  }, [texture, invalidate]);

  const opacity = xray ? (isSelected || isOpposite ? 0.64 : 0.28) : 1;
  const sideColor = isSelected
    ? palette.selectedStroke
    : isOpposite
      ? palette.oppStroke
      : palette.edge;
  const backColor =
    role === "selected"
      ? palette.selectedFill
      : role === "opposite"
        ? palette.oppFill
        : palette.faceBack;

  return (
    <>
      <mesh
        onClick={(ev) => {
          ev.stopPropagation();
          onSelectFace(face.id);
        }}
      >
        <boxGeometry args={[1, CARD_THICKNESS, 1]} />
        {/* 0:+X, 1:-X, 2:+Y (outer), 3:-Y (inner), 4:+Z, 5:-Z */}
        <meshBasicMaterial
          key={`f0-${xray}`}
          attach="material-0"
          color={sideColor}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
        />
        <meshBasicMaterial
          key={`f1-${xray}`}
          attach="material-1"
          color={sideColor}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
        />
        <meshBasicMaterial
          key={`f2-${xray}`}
          attach="material-2"
          map={texture}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
        />
        <meshBasicMaterial
          key={`f3-${xray}`}
          attach="material-3"
          color={backColor}
          transparent={xray}
          opacity={xray ? 0.22 : 1}
          depthWrite={!xray}
        />
        <meshBasicMaterial
          key={`f4-${xray}`}
          attach="material-4"
          color={sideColor}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
        />
        <meshBasicMaterial
          key={`f5-${xray}`}
          attach="material-5"
          color={sideColor}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
        />
        <Edges threshold={15} color={palette.edge} />
      </mesh>

      {showPublicEdges
        ? edges.map((edge, idx) => (
            <EdgeHighlightBar3D key={`${face.id}-${edge.side}-${idx}`} edge={edge} xray={xray} />
          ))
        : null}
    </>
  );
}

function HingeFaceBranch({
  node,
  maxDepth,
  progress,
  selectedFaceId,
  oppositeFaceId,
  displayMode,
  showPublicEdges,
  xray,
  edgesByFace,
  palette,
  onSelectFace,
}: {
  node: HingeFaceNode;
  maxDepth: number;
  progress: number;
  selectedFaceId: number;
  oppositeFaceId: number;
  displayMode: "number" | "arrow";
  showPublicEdges: boolean;
  xray: boolean;
  edgesByFace: Map<number, LocalEdgeHighlight[]>;
  palette: Riso3DPalette;
  onSelectFace: (id: number) => void;
}) {
  const localT = staggeredFoldRatio(progress, node.depth, maxDepth);
  const angle = node.depth === 0 ? 0 : node.sign * localT * (Math.PI / 2);
  const rotation: [number, number, number] =
    node.axis === "x" ? [angle, 0, 0] : [0, 0, angle];

  return (
    <group position={node.pivot} rotation={rotation}>
      <group position={node.offset}>
        <CubeCardFaceMesh
          face={node.face}
          isSelected={node.face.id === selectedFaceId}
          isOpposite={node.face.id === oppositeFaceId}
          displayMode={displayMode}
          showPublicEdges={showPublicEdges}
          xray={xray}
          edges={edgesByFace.get(node.face.id) ?? []}
          palette={palette}
          onSelectFace={onSelectFace}
        />
        {node.children.map((child) => (
          <HingeFaceBranch
            key={child.face.id}
            node={child}
            maxDepth={maxDepth}
            progress={progress}
            selectedFaceId={selectedFaceId}
            oppositeFaceId={oppositeFaceId}
            displayMode={displayMode}
            showPublicEdges={showPublicEdges}
            xray={xray}
            edgesByFace={edgesByFace}
            palette={palette}
            onSelectFace={onSelectFace}
          />
        ))}
      </group>
    </group>
  );
}

function CubeNetScene({
  netIdx,
  progress,
  targetProgress,
  isAnimating,
  selectedFaceId,
  displayMode,
  showPublicEdges,
  xray,
  resetTick,
  palette,
  reducedMotion,
  onProgressTick,
  onAnimationDone,
  onSelectFace,
}: {
  netIdx: number;
  progress: number;
  targetProgress: number | null;
  isAnimating: boolean;
  selectedFaceId: number;
  displayMode: "number" | "arrow";
  showPublicEdges: boolean;
  xray: boolean;
  resetTick: number;
  palette: Riso3DPalette;
  reducedMotion: boolean;
  onProgressTick: (next: number) => void;
  onAnimationDone: (finalValue: number) => void;
  onSelectFace: (id: number) => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size, invalidate } = useThree();
  const isNarrowCanvas = size.width < 360;
  const net = CUBE_NETS[netIdx]!;
  const selectedFace =
    net.faces.find((f) => f.id === selectedFaceId) ?? net.faces[0]!;
  const hingeTree = useMemo(() => buildHingeTree(net), [net]);
  const edgesByFace = useMemo(() => mapPublicEdgesByFace(net), [net]);
  const groupShift = useMemo(
    () => computeGroupShift(net, progress),
    [net, progress],
  );

  useEffect(() => {
    invalidate();
  }, [progress, netIdx, selectedFaceId, displayMode, showPublicEdges, xray, palette, invalidate]);

  useEffect(() => {
    const camPos = isNarrowCanvas ? NARROW_CAM_POS : DEFAULT_CAM_POS;
    camera.position.copy(camPos);
    controlsRef.current?.target.copy(DEFAULT_CAM_TARGET);
    controlsRef.current?.update();
    invalidate();
  }, [isNarrowCanvas, resetTick, camera, invalidate]);

  useFrame((_, rawDelta) => {
    if (!isAnimating || targetProgress === null) return;
    const delta = Math.min(rawDelta, 0.05);
    const diff = targetProgress - progress;
    if (reducedMotion || Math.abs(diff) <= 0.012) {
      onAnimationDone(targetProgress);
      invalidate();
      return;
    }
    const step = Math.sign(diff) * Math.min(Math.abs(diff), delta * 1.45);
    onProgressTick(progress + step);
    invalidate();
  });

  return (
    <>
      <RisoCanvasThemeSync background={palette.canvas} />
      <group position={groupShift}>
        <HingeFaceBranch
          node={hingeTree.root}
          maxDepth={hingeTree.maxDepth}
          progress={progress}
          selectedFaceId={selectedFace.id}
          oppositeFaceId={selectedFace.opposite}
          displayMode={displayMode}
          showPublicEdges={showPublicEdges}
          xray={xray}
          edgesByFace={edgesByFace}
          palette={palette}
          onSelectFace={onSelectFace}
        />
      </group>
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping={!reducedMotion}
        dampingFactor={0.12}
        minDistance={2.2}
        maxDistance={9.5}
        onChange={() => invalidate()}
      />
      <WebGLContextGuard />
    </>
  );
}

export function CubeNet3DLab() {
  const webglSupported = useWebGLSupported();
  const palette = useRiso3DTheme();
  const reducedMotion = useReducedMotion();

  const [netIdx, setNetIdx] = useState(0);
  const [selectedFaceId, setSelectedFaceId] = useState(1);
  const [showPublicEdges, setShowPublicEdges] = useState(true);
  const [xray, setXray] = useState(false);
  const [displayMode, setDisplayMode] = useState<"number" | "arrow">("number");
  const [progress, setProgress] = useState(0.58);
  const [targetProgress, setTargetProgress] = useState<number | null>(null);
  const [resetTick, setResetTick] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  if (webglSupported === false || contextLost) {
    return <CubeNetFallback2D />;
  }

  const net = CUBE_NETS[netIdx]!;
  const selectedFace =
    net.faces.find((f) => f.id === selectedFaceId) ?? net.faces[0]!;
  const isAnimating = targetProgress !== null;
  const pct = Math.round(progress * 100);

  const cellSize = 56;
  const padX = 22;
  const padY = 18;
  const svgW = net.cols * cellSize + padX * 2;
  const svgH = net.rows * cellSize + padY * 2;

  const animateTo = (goal: number) => {
    if (reducedMotion) {
      setTargetProgress(null);
      setProgress(goal);
    } else {
      setTargetProgress(goal);
    }
  };

  return (
    <section className="riso-card p-4 sm:p-5 space-y-4">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div className="min-w-0 space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Box className="size-3.5" aria-hidden />
            3D 折叠工作台
          </span>
          <h3 className="font-display text-base sm:text-lg font-bold text-ink">
            六面体展开图 · 真 3D 渐进折叠 / 相对面透视 / 公共边联动
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPublicEdges((v) => !v)}
            aria-pressed={showPublicEdges}
            className={cn(
              "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
              showPublicEdges
                ? "border-line-strong bg-riso-butter text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            {showPublicEdges ? "✓ 公共边高亮" : "显示公共边"}
          </button>
          <button
            type="button"
            onClick={() => setXray((v) => !v)}
            aria-pressed={xray}
            className={cn(
              "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
              xray
                ? "border-line-strong bg-riso-coral text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            <Eye className="size-3.5" aria-hidden />
            {xray ? "透视已开" : "半透明透视"}
          </button>
          <div
            className="inline-flex rounded-full border-[1.5px] border-line-strong bg-surface-2 p-0.5"
            role="group"
            aria-label="面图案切换"
          >
            <button
              type="button"
              onClick={() => setDisplayMode("number")}
              aria-pressed={displayMode === "number"}
              className={cn(
                "tap-control min-h-[44px] rounded-full px-3 text-xs font-semibold transition-colors",
                displayMode === "number"
                  ? "bg-surface text-ink shadow-control"
                  : "text-muted hover:text-ink",
              )}
            >
              数字编号
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode("arrow")}
              aria-pressed={displayMode === "arrow"}
              className={cn(
                "tap-control min-h-[44px] rounded-full px-3 text-xs font-semibold transition-colors",
                displayMode === "arrow"
                  ? "bg-surface text-ink shadow-control"
                  : "text-muted hover:text-ink",
              )}
            >
              方向箭头
            </button>
          </div>
        </div>
      </div>

      {/* 4 种展开型切换 */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="展开图类型">
        {CUBE_NETS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === netIdx}
            onClick={() => {
              setNetIdx(idx);
              setSelectedFaceId(1);
            }}
            className={cn(
              "riso-pill tap-control min-h-[44px] px-3 text-xs font-semibold",
              idx === netIdx
                ? "bg-riso-butter text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            {item.name}
          </button>
        ))}
      </div>

      <p className="text-xs leading-5 text-muted">
        {net.desc} <strong>点击 2D 展开图或 3D 任意面</strong> 锁定当前面（黄）与相对面（珊瑚红）；拖滑杆从{" "}
        <span className="num font-semibold text-ink">0%</span> 折到{" "}
        <span className="num font-semibold text-ink">100%</span>，单指/鼠标可 360° 拖动观察。
      </p>

      {/* 主体：左 2D 展开图 + 右真 3D 折叠画布 */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* 左：2D 交互展开图 + 判定卡片 */}
        <div className="flex min-w-0 flex-col justify-between gap-3">
          <div className="flex flex-col items-center justify-center rounded-card border-2 border-line-strong bg-surface-2 p-3 text-ink">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="h-auto w-full max-w-[340px] select-none"
              role="img"
              aria-label={`${net.name}交互展开图`}
            >
              {net.faces.map((face) => {
                const x = padX + face.col * cellSize;
                const y = padY + face.row * cellSize;
                const isSelected = face.id === selectedFace.id;
                const isOpp = face.id === selectedFace.opposite;
                const fill = isSelected
                  ? palette.selectedFill
                  : isOpp
                    ? palette.oppFill
                    : palette.adjFill;
                const stroke = isSelected
                  ? palette.selectedStroke
                  : isOpp
                    ? palette.oppStroke
                    : palette.adjStroke;
                const textColor = isSelected
                  ? palette.selectedInk
                  : isOpp
                    ? palette.oppInk
                    : palette.adjInk;
                const arrowAngle = getArrowAngleDeg(face.arrowDir);

                return (
                  <g
                    key={face.id}
                    onClick={() => setSelectedFaceId(face.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`选择面 ${face.id}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedFaceId(face.id);
                      }
                    }}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={cellSize}
                      height={cellSize}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected || isOpp ? 2.4 : 1.5}
                    />
                    {displayMode === "number" ? (
                      <>
                        <rect
                          x={x + cellSize / 2 - 9}
                          y={y + 6}
                          width={18}
                          height={2.5}
                          fill={stroke}
                        />
                        <text
                          x={x + cellSize / 2}
                          y={y + cellSize / 2 - 1}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize="16"
                          fontWeight="700"
                          fill={textColor}
                        >
                          {face.id}
                        </text>
                        <text
                          x={x + cellSize / 2}
                          y={y + cellSize - 9}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill={textColor}
                        >
                          {isSelected ? "当前" : isOpp ? "相对" : "相邻"}
                        </text>
                      </>
                    ) : (
                      <>
                        <text
                          x={x + 6}
                          y={y + 12}
                          fontSize="9.5"
                          fontWeight="700"
                          fill={textColor}
                        >
                          {face.id}
                        </text>
                        <g
                          transform={`translate(${x + cellSize / 2}, ${y + cellSize / 2}) rotate(${arrowAngle})`}
                        >
                          <line
                            x1={-13}
                            y1={0}
                            x2={6}
                            y2={0}
                            stroke={textColor}
                            strokeWidth={3.2}
                            strokeLinecap="round"
                          />
                          <polygon points="15,0 4,-8 4,8" fill={textColor} />
                          <circle
                            cx={-10}
                            cy={-6}
                            r={2.8}
                            fill={isOpp ? palette.canvas : palette.coral}
                          />
                        </g>
                      </>
                    )}
                  </g>
                );
              })}

              {showPublicEdges
                ? net.publicEdges.map((edge, eIdx) => {
                    const [ax1, ay1, ax2, ay2] = edgeCoords2D(
                      edge.a[0],
                      edge.a[1],
                      edge.a[2],
                      cellSize,
                      padX,
                      padY,
                    );
                    const [bx1, by1, bx2, by2] = edgeCoords2D(
                      edge.b[0],
                      edge.b[1],
                      edge.b[2],
                      cellSize,
                      padX,
                      padY,
                    );
                    return (
                      <g key={eIdx} pointerEvents="none">
                        <line
                          x1={ax1}
                          y1={ay1}
                          x2={ax2}
                          y2={ay2}
                          stroke={edge.color}
                          strokeWidth={4.5}
                          strokeLinecap="round"
                        />
                        <line
                          x1={bx1}
                          y1={by1}
                          x2={bx2}
                          y2={by2}
                          stroke={edge.color}
                          strokeWidth={4.5}
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })
                : null}
            </svg>

            {showPublicEdges ? (
              <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-2xs text-ink">
                {net.publicEdges.map((edge, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1">
                    <span
                      className="inline-block h-1.5 w-3.5 rounded-full"
                      style={{ backgroundColor: edge.color }}
                    />
                    {edge.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="riso-sheet space-y-1.5 p-3 text-xs leading-5">
            <p className="font-semibold text-ink">
              当前选中：<span className="text-accent">面 {selectedFace.id}</span>
              {" · "}
              相对面：<span className="font-bold text-negative">面 {selectedFace.opposite}</span>
            </p>
            <p className="text-muted">判定口诀：{selectedFace.oppRule}</p>
            <p className="text-muted">
              折起至 100% 并开启「半透明透视」旋转观察：面 {selectedFace.id} 与面{" "}
              {selectedFace.opposite} 始终背靠背，绝不可能同时出现在正常视角三面图中。
            </p>
          </div>
        </div>

        {/* 右：真 3D 折叠工作台 */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="relative">
            <Safe3DViewport
              contextLost={contextLost}
              onContextLost={() => setContextLost(true)}
              fallback2D={<CubeNetFallback2D />}
              heightClassName="h-[290px] sm:h-[340px]"
              ariaLabel={`${net.name}真 3D 折叠视图，当前折叠进度 ${pct}%`}
            >
              <Canvas
                flat
                frameloop="demand"
                dpr={[1, 2]}
                camera={{ position: [3.15, 2.75, 3.45], fov: 36, near: 0.1, far: 40 }}
              >
                <CubeNetScene
                  netIdx={netIdx}
                  progress={progress}
                  targetProgress={targetProgress}
                  isAnimating={isAnimating}
                  selectedFaceId={selectedFace.id}
                  displayMode={displayMode}
                  showPublicEdges={showPublicEdges}
                  xray={xray}
                  resetTick={resetTick}
                  palette={palette}
                  reducedMotion={reducedMotion}
                  onProgressTick={setProgress}
                  onAnimationDone={(finalVal) => {
                    setProgress(finalVal);
                    setTargetProgress(null);
                  }}
                  onSelectFace={setSelectedFaceId}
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
              折叠 {pct}% · 拖拽旋转
            </span>
          </div>

          {/* 折叠滑杆与一键动画按钮 */}
          <div className="riso-sheet space-y-2.5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="cube-net-fold-slider"
                className="text-xs font-semibold text-ink"
              >
                折叠进度：<span className="num font-mono text-accent">{pct}%</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => animateTo(0)}
                  className={cn(
                    "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
                    pct === 0 && !isAnimating && "border-line-strong bg-riso-butter text-riso-ink",
                  )}
                >
                  <UnfoldVertical className="size-3.5" aria-hidden />
                  展开
                </button>
                <button
                  type="button"
                  onClick={() => animateTo(0.5)}
                  className={cn(
                    "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
                    pct === 50 && !isAnimating && "border-line-strong bg-riso-butter text-riso-ink",
                  )}
                >
                  半折 50%
                </button>
                <button
                  type="button"
                  onClick={() => animateTo(1)}
                  className={cn(
                    "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
                    pct === 100 && !isAnimating && "border-line-strong bg-riso-mint text-riso-ink",
                  )}
                >
                  <FoldVertical className="size-3.5" aria-hidden />
                  折起
                </button>
              </div>
            </div>
            <input
              id="cube-net-fold-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              onChange={(e) => {
                setTargetProgress(null);
                setProgress(Number(e.target.value) / 100);
              }}
              className="w-full cursor-pointer"
              aria-label="正方体折叠百分比"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
