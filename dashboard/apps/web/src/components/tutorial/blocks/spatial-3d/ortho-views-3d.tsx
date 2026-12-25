"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, OrbitControls, OrthographicCamera } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { Box, Eye, Layers, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  ORTHO_PRESETS,
  computeOrthoProjection,
  cycleColumnHeight,
  getColumnHeight,
  voxelKey,
  type OrthoProjectionResult,
  type OrthoViewMode,
  type ProjectionView,
  type VoxelCoord,
} from "./ortho-views-math";
import {
  RisoCanvasThemeSync,
  Safe3DViewport,
  WebGLContextGuard,
  useReducedMotion,
  useRiso3DTheme,
  useWebGLSupported,
  type Riso3DPalette,
} from "./shared";

const CAMERA_TARGETS: Record<
  OrthoViewMode,
  { pos: [number, number, number]; up: [number, number, number]; label: string }
> = {
  iso: { pos: [5.6, 4.7, 5.9], up: [0, 1, 0], label: "立体 3D" },
  front: { pos: [0, 0, 8], up: [0, 1, 0], label: "主视图（正前）" },
  top: { pos: [0, 8, 0.001], up: [0, 0, -1], label: "俯视图（头顶）" },
  left: { pos: [-8, 0, 0], up: [0, 1, 0], label: "左视图（正左）" },
};

function OrthoCameraRig({
  viewMode,
  transitionTick,
  reducedMotion,
  onUserDrag,
}: {
  viewMode: OrthoViewMode;
  transitionTick: number;
  reducedMotion: boolean;
  onUserDrag: () => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const animatingRef = useRef(false);
  const initializedCameraRef = useRef<THREE.Camera | null>(null);
  const lastHandledTickRef = useRef(0);
  const { camera, invalidate } = useThree();

  const targetPos = useMemo(
    () => new THREE.Vector3(...CAMERA_TARGETS[viewMode].pos),
    [viewMode],
  );
  const targetUp = useMemo(
    () => new THREE.Vector3(...CAMERA_TARGETS[viewMode].up),
    [viewMode],
  );

  useLayoutEffect(() => {
    if (initializedCameraRef.current === camera) return;
    initializedCameraRef.current = camera;
    camera.position.set(...CAMERA_TARGETS.iso.pos);
    camera.up.set(...CAMERA_TARGETS.iso.up);
    camera.lookAt(0, 0, 0);
    controlsRef.current?.target.set(0, 0, 0);
    controlsRef.current?.update();
    invalidate();
  }, [camera, invalidate]);

  useEffect(() => {
    if (transitionTick === 0 || transitionTick === lastHandledTickRef.current) {
      return;
    }
    lastHandledTickRef.current = transitionTick;
    if (reducedMotion) {
      camera.position.copy(targetPos);
      camera.up.copy(targetUp);
      camera.lookAt(0, 0, 0);
      controlsRef.current?.target.set(0, 0, 0);
      controlsRef.current?.update();
      animatingRef.current = false;
    } else {
      animatingRef.current = true;
    }
    invalidate();
  }, [transitionTick, targetPos, targetUp, reducedMotion, camera, invalidate]);

  useFrame((_, rawDelta) => {
    if (!animatingRef.current) return;
    const delta = Math.min(rawDelta, 0.05);
    const t = Math.min(1, delta * 7.5);
    camera.position.lerp(targetPos, t);
    camera.up.lerp(targetUp, t).normalize();
    camera.lookAt(0, 0, 0);
    controlsRef.current?.target.set(0, 0, 0);
    controlsRef.current?.update();
    if (
      camera.position.distanceTo(targetPos) < 0.025 &&
      camera.up.distanceTo(targetUp) < 0.015
    ) {
      camera.position.copy(targetPos);
      camera.up.copy(targetUp);
      camera.lookAt(0, 0, 0);
      controlsRef.current?.update();
      animatingRef.current = false;
    }
    invalidate();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.12}
      onStart={() => {
        animatingRef.current = false;
        if (viewMode !== "iso") onUserDrag();
      }}
      onChange={() => invalidate()}
    />
  );
}

function OrthoScene({
  voxels,
  viewMode,
  transitionTick,
  highlightStepsAndHidden,
  xrayOccluded,
  palette,
  reducedMotion,
  onUserDrag,
}: {
  voxels: readonly VoxelCoord[];
  viewMode: OrthoViewMode;
  transitionTick: number;
  highlightStepsAndHidden: boolean;
  xrayOccluded: boolean;
  palette: Riso3DPalette;
  reducedMotion: boolean;
  onUserDrag: () => void;
}) {
  const { size, invalidate } = useThree();
  const orthoZoom = Math.max(
    40,
    Math.min(72, Math.min(size.width, size.height) / 5.2),
  );

  const occludedKeys = useMemo(() => {
    if (viewMode === "iso") return new Set<string>();
    return computeOrthoProjection(voxels, viewMode).occludedKeys;
  }, [voxels, viewMode]);

  useEffect(() => {
    invalidate();
  }, [voxels, viewMode, highlightStepsAndHidden, xrayOccluded, orthoZoom, palette, invalidate]);

  return (
    <>
      <RisoCanvasThemeSync background={palette.canvas} />
      <OrthographicCamera
        makeDefault
        zoom={orthoZoom}
        near={-40}
        far={40}
      />

      {/* Baseplate grid (only shown in 3D iso mode so orthographic views stay clean) */}
      {viewMode === "iso" ? (
        <mesh position={[0, -1.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.2, 3.2]} />
          <meshBasicMaterial color={palette.faceAlt} side={THREE.DoubleSide} />
          <Edges threshold={1} color={palette.grid} />
        </mesh>
      ) : null}

      {voxels.map((coord) => {
        const key = voxelKey(coord);
        const isOccluded = occludedKeys.has(key);
        const inXray = viewMode !== "iso" && xrayOccluded && occludedKeys.size > 0;
        const topTint = highlightStepsAndHidden && coord[1] === 2;
        const shadeTop = topTint ? palette.butterSoft : palette.face;
        const shadeFront = topTint ? palette.butter : palette.faceAlt;
        const shadeSide = topTint
          ? palette.isDark
            ? "#3f351e"
            : "#f2d88f"
          : palette.faceBack;
        const shadeBottom = palette.isDark ? "#18152e" : "#ddd2bc";

        if (inXray && isOccluded) {
          return (
            <mesh
              key={key}
              position={[coord[0] - 1, coord[1] - 1, coord[2] - 1]}
              renderOrder={3}
            >
              <boxGeometry args={[0.92, 0.92, 0.92]} />
              <meshBasicMaterial
                key="xray-occ"
                color={palette.coral}
                transparent
                opacity={0.78}
                depthTest={false}
                depthWrite={false}
              />
              <Edges threshold={20} color={palette.oppStroke} />
            </mesh>
          );
        }

        const opacity = inXray ? 0.36 : 1;
        const transparent = inXray;
        return (
          <mesh
            key={key}
            position={[coord[0] - 1, coord[1] - 1, coord[2] - 1]}
            renderOrder={1}
          >
            <boxGeometry args={[0.996, 0.996, 0.996]} />
            {/* 0:+X, 1:-X, 2:+Y(top), 3:-Y(bottom), 4:+Z(front), 5:-Z(back) */}
            <meshBasicMaterial
              key={`f0-${transparent}-${topTint}`}
              attach="material-0"
              color={shadeSide}
              transparent={transparent}
              opacity={opacity}
              depthWrite={!transparent}
            />
            <meshBasicMaterial
              key={`f1-${transparent}-${topTint}`}
              attach="material-1"
              color={shadeSide}
              transparent={transparent}
              opacity={opacity}
              depthWrite={!transparent}
            />
            <meshBasicMaterial
              key={`f2-${transparent}-${topTint}`}
              attach="material-2"
              color={shadeTop}
              transparent={transparent}
              opacity={opacity}
              depthWrite={!transparent}
            />
            <meshBasicMaterial
              key={`f3-${transparent}-${topTint}`}
              attach="material-3"
              color={shadeBottom}
              transparent={transparent}
              opacity={opacity}
              depthWrite={!transparent}
            />
            <meshBasicMaterial
              key={`f4-${transparent}-${topTint}`}
              attach="material-4"
              color={shadeFront}
              transparent={transparent}
              opacity={opacity}
              depthWrite={!transparent}
            />
            <meshBasicMaterial
              key={`f5-${transparent}-${topTint}`}
              attach="material-5"
              color={shadeFront}
              transparent={transparent}
              opacity={opacity}
              depthWrite={!transparent}
            />
            <Edges threshold={20} color={palette.edge} />
          </mesh>
        );
      })}

      <OrthoCameraRig
        viewMode={viewMode}
        transitionTick={transitionTick}
        reducedMotion={reducedMotion}
        onUserDrag={onUserDrag}
      />
      <WebGLContextGuard />
    </>
  );
}

function ProjectionMiniCard({
  label,
  projection,
  active,
  highlightStepsAndHidden,
  onClick,
}: {
  label: string;
  projection: OrthoProjectionResult;
  active: boolean;
  highlightStepsAndHidden: boolean;
  onClick: () => void;
}) {
  const cell = 28;
  const pad = 10;
  const size = cell * 3 + pad * 2;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex flex-col items-center rounded-card border-2 p-2 text-center transition-colors min-h-[44px]",
        active
          ? "border-line-strong bg-riso-butter/35 shadow-control"
          : "border-line bg-surface hover:border-line-strong",
      )}
    >
      <div className="mb-1 flex w-full items-center justify-between gap-1 px-0.5 text-2xs">
        <span className="font-bold text-ink">{label}</span>
        {projection.occludedCount > 0 ? (
          <span className="num shrink-0 whitespace-nowrap rounded-full bg-riso-coral/30 px-1.5 font-mono text-2xs font-semibold text-ink">
            挡{projection.occludedCount}
          </span>
        ) : (
          <span className="num shrink-0 whitespace-nowrap font-mono text-2xs text-subtle">
            {projection.visibleCount}格
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-[88px] w-[88px] rounded-control border border-line bg-canvas [--depth-0:var(--surface)] [--depth-1:var(--surface-3)] [--depth-2:color-mix(in_srgb,var(--surface-3)_72%,var(--ink))] dark:[--depth-0:color-mix(in_srgb,var(--surface-3)_76%,var(--ink))] dark:[--depth-1:var(--surface-2)] dark:[--depth-2:var(--surface)]"
        role="img"
        aria-label={`${label} 2D 正交投影`}
      >
        {/* Light/Dark 自适应深度分层填充（拉大 0/1 层区分度） */}
        {projection.cells.map((c) => {
          if (!c.occupied) return null;
          const x = pad + c.u * cell;
          const y = pad + c.v * cell;
          const shade =
            c.frontDepth === 0
              ? "var(--depth-0)"
              : c.frontDepth === 1
                ? "var(--depth-1)"
                : "var(--depth-2)";
          return (
            <rect
              key={`${c.u}-${c.v}`}
              x={x}
              y={y}
              width={cell}
              height={cell}
              fill={shade}
            />
          );
        })}

        {/* Hidden occluded hint dashed lines (never drawn on real exam answers!) */}
        {highlightStepsAndHidden
          ? projection.hiddenEdges.map((e, idx) => (
              <line
                key={`h-${idx}`}
                x1={pad + e.x1 * cell}
                y1={pad + e.y1 * cell}
                x2={pad + e.x2 * cell}
                y2={pad + e.y2 * cell}
                stroke="var(--accent)"
                strokeWidth="1.6"
                strokeDasharray="3,2.5"
              />
            ))
          : null}

        {/* Internal depth-step solid lines (most easily missed!) */}
        {projection.depthStepEdges.map((e, idx) => (
          <line
            key={`d-${idx}`}
            x1={pad + e.x1 * cell}
            y1={pad + e.y1 * cell}
            x2={pad + e.x2 * cell}
            y2={pad + e.y2 * cell}
            stroke={highlightStepsAndHidden ? "var(--mark)" : "var(--ink)"}
            strokeWidth={highlightStepsAndHidden ? 2.8 : 2.1}
            strokeLinecap="round"
          />
        ))}

        {/* Outer silhouette solid lines */}
        {projection.outerEdges.map((e, idx) => (
          <line
            key={`o-${idx}`}
            x1={pad + e.x1 * cell}
            y1={pad + e.y1 * cell}
            x2={pad + e.x2 * cell}
            y2={pad + e.y2 * cell}
            stroke="var(--ink)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        ))}
      </svg>
    </button>
  );
}

export function OrthoViews3DLab() {
  const webglSupported = useWebGLSupported();
  const palette = useRiso3DTheme();
  const reducedMotion = useReducedMotion();

  const [presetIdx, setPresetIdx] = useState(0);
  const [voxels, setVoxels] = useState<VoxelCoord[]>(ORTHO_PRESETS[0]!.voxels);
  const [viewMode, setViewMode] = useState<OrthoViewMode>("iso");
  const [transitionTick, setTransitionTick] = useState(0);
  const [highlightStepsAndHidden, setHighlightStepsAndHidden] = useState(true);
  const [xrayOccluded, setXrayOccluded] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const preset = ORTHO_PRESETS[presetIdx]!;
  const frontProj = useMemo(() => computeOrthoProjection(voxels, "front"), [voxels]);
  const topProj = useMemo(() => computeOrthoProjection(voxels, "top"), [voxels]);
  const leftProj = useMemo(() => computeOrthoProjection(voxels, "left"), [voxels]);

  const switchView = (next: OrthoViewMode) => {
    setViewMode(next);
    setTransitionTick((t) => t + 1);
  };

  const selectPreset = (idx: number) => {
    setPresetIdx(idx);
    setVoxels(ORTHO_PRESETS[idx]!.voxels);
  };

  const showFallback2D = webglSupported === false || contextLost;

  return (
    <section className="riso-card p-4 sm:p-5 space-y-4">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div className="min-w-0 space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Box className="size-3.5" aria-hidden />
            正交三视图工作台
          </span>
          <h3 className="font-display text-base sm:text-lg font-bold text-ink">
            三视图正交投影器 · 一键压扁成主 / 俯 / 左视图 + 遮挡透视
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setHighlightStepsAndHidden((v) => !v)}
            aria-pressed={highlightStepsAndHidden}
            className={cn(
              "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
              highlightStepsAndHidden
                ? "border-line-strong bg-riso-mint text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            <Layers className="size-3.5" aria-hidden />
            {highlightStepsAndHidden ? "✓ 标出深度差/遮挡线" : "标出深度差/遮挡线"}
          </button>
          <button
            type="button"
            onClick={() => setXrayOccluded((v) => !v)}
            aria-pressed={xrayOccluded}
            className={cn(
              "riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold",
              xrayOccluded
                ? "border-line-strong bg-riso-coral text-riso-ink"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            <Eye className="size-3.5" aria-hidden />
            {xrayOccluded ? "✓ 透视被遮挡块" : "透视被遮挡块"}
          </button>
        </div>
      </div>

      {/* 5 套高频不规则积木预设 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="积木组合预设">
          {ORTHO_PRESETS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={idx === presetIdx}
              onClick={() => selectPreset(idx)}
              className={cn(
                "riso-pill tap-control min-h-[44px] px-3 text-xs font-semibold",
                idx === presetIdx
                  ? "bg-riso-butter text-riso-ink"
                  : "bg-surface text-muted hover:text-ink",
              )}
            >
              {item.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setVoxels(preset.voxels)}
          className="riso-tool tap-control min-h-[44px] px-3 text-xs font-semibold"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          重置积木（<span className="num">{voxels.length}</span>块）
        </button>
      </div>

      {/* 视角切换条 */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="正交投影视角切换">
        {(["iso", "front", "top", "left"] as const).map((vm) => (
          <button
            key={vm}
            type="button"
            onClick={() => switchView(vm)}
            aria-pressed={viewMode === vm}
            className={cn(
              "riso-tool tap-control min-h-[44px] px-3.5 text-xs font-semibold",
              viewMode === vm
                ? "border-line-strong bg-riso-butter text-riso-ink shadow-control"
                : "bg-surface text-muted hover:text-ink",
            )}
          >
            {CAMERA_TARGETS[vm].label}
          </button>
        ))}
      </div>

      {/* 主体：左正交 3D 画布 + 右三视图同步面板 & 积木增删 */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-2.5">
          {showFallback2D ? (
            <div className="riso-sheet flex flex-col items-center justify-center gap-1.5 px-4 py-5 text-center text-xs text-muted">
              <p className="font-semibold text-ink">当前环境未启用 WebGL，已切换 2D 三视图互动模式</p>
              <p>配套三张正交投影图与 3×3 层高编辑器仍完全实时联动，可继续点选视图与增删积木。</p>
            </div>
          ) : (
            <div className="relative">
              <Safe3DViewport
                contextLost={contextLost}
                onContextLost={() => setContextLost(true)}
                fallback2D={
                  <div className="riso-sheet flex items-center justify-center px-4 py-5 text-center text-xs text-muted">
                    WebGL 上下文已回退，请使用配套 2D 三视图与 3×3 层高面板继续交互。
                  </div>
                }
                heightClassName="h-[300px] sm:h-[340px]"
                ariaLabel={`${preset.name} 正交投影 3D 画布`}
              >
                <Canvas flat frameloop="demand" dpr={[1, 2]}>
                  <OrthoScene
                    voxels={voxels}
                    viewMode={viewMode}
                    transitionTick={transitionTick}
                    highlightStepsAndHidden={highlightStepsAndHidden}
                    xrayOccluded={xrayOccluded}
                    palette={palette}
                    reducedMotion={reducedMotion}
                    onUserDrag={() => setViewMode("iso")}
                  />
                </Canvas>
              </Safe3DViewport>

              <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full border border-line-sheet bg-surface px-2.5 py-0.5 font-mono text-2xs font-semibold text-ink num">
                {CAMERA_TARGETS[viewMode].label} · 共 {voxels.length} 块
              </span>
            </div>
          )}

          <p className="riso-sheet p-3 text-xs leading-5 text-muted">
            <strong className="text-ink">{preset.name}：</strong>
            {preset.tip}
          </p>
        </div>

        {/* 右：三张同步投影图 + 3×3 简易增删编辑器 */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["front", "主视图", frontProj],
                ["top", "俯视图", topProj],
                ["left", "左视图", leftProj],
              ] as Array<[ProjectionView, string, OrthoProjectionResult]>
            ).map(([viewKey, label, proj]) => (
              <ProjectionMiniCard
                key={viewKey}
                label={label}
                projection={proj}
                active={viewMode === viewKey}
                highlightStepsAndHidden={highlightStepsAndHidden}
                onClick={() => switchView(viewKey)}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-4 bg-ink" /> 外轮廓实线
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-1 w-4 bg-mark" /> 内部深度差实线
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0 w-4 border-t-2 border-dashed border-accent" /> 遮挡参考（考场不画）
            </span>
          </div>

          {/* 简易 3×3 俯视层高增删器 */}
          <div className="riso-sheet space-y-2 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">
                点击增删积木（俯视 3×3 柱高）
              </span>
              <span className="num font-mono text-2xs text-subtle">
                0 → 1 → 2 → 3 → 0
              </span>
            </div>
            <div className="mx-auto grid max-w-[228px] grid-cols-3 gap-1.5">
              {[0, 1, 2].map((z) =>
                [0, 1, 2].map((x) => {
                  const h = getColumnHeight(voxels, x, z);
                  return (
                    <button
                      key={`${x}-${z}`}
                      type="button"
                      onClick={() => setVoxels((prev) => cycleColumnHeight(prev, x, z))}
                      aria-label={`列 (${x + 1}, ${z + 1}) 当前高度 ${h} 层，点击切换`}
                      className={cn(
                        "tap-control flex min-h-[44px] flex-col items-center justify-center rounded-control border-[1.5px] font-mono text-xs font-bold num transition-colors",
                        h === 0
                          ? "border-line bg-surface-2 text-subtle hover:border-line-strong"
                          : h === 1
                            ? "border-line-strong bg-riso-mint/45 text-ink"
                            : h === 2
                              ? "border-line-strong bg-riso-butter/60 text-ink"
                              : "border-line-strong bg-riso-coral/65 text-ink",
                      )}
                    >
                      <span>{h}层</span>
                      <span className="text-2xs leading-tight font-normal text-muted">
                        {z === 0 ? "后" : z === 1 ? "中" : "前"}
                        {x + 1}
                      </span>
                    </button>
                  );
                }),
              )}
            </div>
            <p className="text-center text-2xs text-subtle">
              长对正（主/俯同宽 <span className="num">{frontProj.boundingWidth}</span>）· 高平齐（主/左同高{" "}
              <span className="num">{frontProj.boundingHeight}</span>）· 宽相等（俯/左同深{" "}
              <span className="num">{leftProj.boundingWidth}</span>）
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
