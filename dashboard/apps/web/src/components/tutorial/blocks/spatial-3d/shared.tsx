"use client";

import {
  Component,
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Lock, Move3d } from "lucide-react";
import { useThree } from "@react-three/fiber";
import type { CubeArrowDir, CubeCornerMark } from "./cube-net-math";
import { getArrowAngleDeg } from "./cube-net-math";

export interface Riso3DPalette {
  isDark: boolean;
  canvas: string;
  face: string;
  faceAlt: string;
  faceBack: string;
  edge: string;
  edgeSoft: string;
  coral: string;
  coralSoft: string;
  mint: string;
  mintSoft: string;
  butter: string;
  butterSoft: string;
  accent: string;
  selectedFill: string;
  selectedStroke: string;
  selectedInk: string;
  oppFill: string;
  oppStroke: string;
  oppInk: string;
  adjFill: string;
  adjStroke: string;
  adjInk: string;
  cutPlane: string;
  cutFill: string;
  grid: string;
}

const LIGHT_PALETTE: Riso3DPalette = {
  isDark: false,
  canvas: "#faf4e8",
  face: "#fffdf7",
  faceAlt: "#f4ecdc",
  faceBack: "#e8dec8",
  edge: "#1e1b3a",
  edgeSoft: "#7b7696",
  coral: "#ff7b6b",
  coralSoft: "#ffe2dc",
  mint: "#6fd3b8",
  mintSoft: "#daf6ee",
  butter: "#ffd66b",
  butterSoft: "#fff3c9",
  accent: "#bd3c2f",
  selectedFill: "#ffd66b",
  selectedStroke: "#1e1b3a",
  selectedInk: "#1e1b3a",
  oppFill: "#ff7b6b",
  oppStroke: "#982b20",
  oppInk: "#1e1b3a",
  adjFill: "#daf6ee",
  adjStroke: "#1a6654",
  adjInk: "#124d3f",
  cutPlane: "#bd3c2f",
  cutFill: "#6fd3b8",
  grid: "#c9c0ae",
};

const DARK_PALETTE: Riso3DPalette = {
  isDark: true,
  canvas: "#151329",
  face: "#28244a",
  faceAlt: "#35305e",
  faceBack: "#1a1733",
  edge: "#faf4e8",
  edgeSoft: "#8c84a8",
  coral: "#ff8676",
  coralSoft: "#4e2a35",
  mint: "#78dcc2",
  mintSoft: "#1f4743",
  butter: "#ffe082",
  butterSoft: "#4a3f26",
  accent: "#ff9486",
  selectedFill: "#ffe082",
  selectedStroke: "#faf4e8",
  selectedInk: "#151329",
  oppFill: "#ff8676",
  oppStroke: "#ffd1cb",
  oppInk: "#151329",
  adjFill: "#204440",
  adjStroke: "#78dcc2",
  adjInk: "#e8faf4",
  cutPlane: "#ff9486",
  cutFill: "#78dcc2",
  grid: "#433d6b",
};

function subscribeDarkMode(callback: () => void): () => void {
  if (typeof document === "undefined") return () => undefined;
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getIsDarkSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

export function useRiso3DTheme(): Riso3DPalette {
  const isDark = useSyncExternalStore(
    subscribeDarkMode,
    getIsDarkSnapshot,
    () => false,
  );
  return isDark ? DARK_PALETTE : LIGHT_PALETTE;
}

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}

function subscribeCoarsePointer(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const mq = window.matchMedia("(pointer: coarse)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getCoarsePointerSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(pointer: coarse)").matches;
}

export function useIsCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribeCoarsePointer,
    getCoarsePointerSnapshot,
    () => false,
  );
}

let cachedWebGLSupport: boolean | null = null;
const noopSubscribe = () => () => undefined;

function detectWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("webgl2") || canvas.getContext("webgl");
    cachedWebGLSupport = Boolean(ctx);
    return cachedWebGLSupport;
  } catch {
    cachedWebGLSupport = false;
    return false;
  }
}

export function useWebGLSupported(): boolean | null {
  return useSyncExternalStore<boolean | null>(
    noopSubscribe,
    detectWebGLSupport,
    () => null,
  );
}

const ContextLostHandlerContext = createContext<(() => void) | null>(null);

export function WebGLContextGuard() {
  const { gl } = useThree();
  const onLost = useContext(ContextLostHandlerContext);

  useEffect(() => {
    if (!onLost) return;
    const dom = gl.domElement;
    const handleLost = (ev: Event) => {
      ev.preventDefault();
      onLost();
    };
    dom.addEventListener("webglcontextlost", handleLost, false);
    return () => {
      dom.removeEventListener("webglcontextlost", handleLost, false);
    };
  }, [gl, onLost]);

  return null;
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export function Safe3DViewport({
  fallback2D,
  contextLost,
  onContextLost,
  heightClassName = "h-[300px] sm:h-[340px]",
  ariaLabel,
  children,
}: {
  fallback2D: ReactNode;
  contextLost: boolean;
  onContextLost: () => void;
  heightClassName?: string;
  ariaLabel: string;
  children: ReactNode;
}) {
  const supported = useWebGLSupported();
  const isCoarsePointer = useIsCoarsePointer();
  // 粗指针触控端默认允许单指纵滑翻页，点击「开启 3D 旋转」后再接管画布手势；桌面端始终直接可拖拽
  const [touchRotateEnabled, setTouchRotateEnabled] = useState(false);

  if (supported === false || contextLost) return <>{fallback2D}</>;
  if (supported === null) {
    return (
      <div
        className={`flex ${heightClassName} items-center justify-center rounded-card border-2 border-line-strong bg-surface-2 text-xs text-subtle`}
      >
        正在初始化 3D 空间画布…
      </div>
    );
  }

  const interactive = !isCoarsePointer || touchRotateEnabled;

  return (
    <CanvasErrorBoundary fallback={fallback2D}>
      <ContextLostHandlerContext.Provider value={onContextLost}>
        <div
          className={`relative ${heightClassName} w-full overflow-hidden rounded-card border-2 border-line-strong bg-canvas ${
            interactive ? "touch-none overscroll-contain" : "touch-pan-y"
          }`}
          role="region"
          aria-label={ariaLabel}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className={interactive ? "h-full w-full" : "pointer-events-none h-full w-full"}>
            {children}
          </div>
          {isCoarsePointer ? (
            <button
              type="button"
              onClick={() => setTouchRotateEnabled((v) => !v)}
              aria-pressed={touchRotateEnabled}
              className={
                touchRotateEnabled
                  ? "riso-tool tap-control absolute left-2.5 top-2.5 z-20 min-h-[44px] border-line-strong bg-surface px-3 text-xs font-semibold text-ink shadow-control"
                  : "riso-tool tap-control absolute left-2.5 top-2.5 z-20 min-h-[44px] border-line-strong bg-riso-butter px-3 text-xs font-semibold text-riso-ink shadow-control"
              }
            >
              {touchRotateEnabled ? (
                <>
                  <Lock className="size-3.5 shrink-0" aria-hidden />
                  锁定滚页
                </>
              ) : (
                <>
                  <Move3d className="size-3.5 shrink-0" aria-hidden />
                  开启 3D 旋转
                </>
              )}
            </button>
          ) : null}
        </div>
      </ContextLostHandlerContext.Provider>
    </CanvasErrorBoundary>
  );
}

/**
 * 同步 Three.js 画布背景色并触发按需重绘。
 */
export function RisoCanvasThemeSync({
  background,
}: {
  background: string;
}) {
  const { invalidate } = useThree();

  useEffect(() => {
    invalidate();
  }, [background, invalidate]);

  return <color attach="background" args={[background]} />;
}

function drawCornerMark(
  ctx: CanvasRenderingContext2D,
  mark: CubeCornerMark,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  switch (mark) {
    case "dot":
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "tri":
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.75);
      ctx.lineTo(cx + r * 0.75, cy + r * 0.65);
      ctx.lineTo(cx - r * 0.75, cy + r * 0.65);
      ctx.closePath();
      ctx.fill();
      break;
    case "bar":
      ctx.fillRect(cx - r * 0.85, cy - r * 0.28, r * 1.7, r * 0.56);
      break;
    case "ring":
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "cross":
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.65, cy - r * 0.65);
      ctx.lineTo(cx + r * 0.65, cy + r * 0.65);
      ctx.moveTo(cx + r * 0.65, cy - r * 0.65);
      ctx.lineTo(cx - r * 0.65, cy + r * 0.65);
      ctx.stroke();
      break;
    case "square":
      ctx.fillRect(cx - r * 0.58, cy - r * 0.58, r * 1.16, r * 1.16);
      break;
  }
  ctx.restore();
}

export interface FaceTextureParams {
  faceId: number;
  role: "selected" | "opposite" | "adjacent";
  displayMode: "number" | "arrow";
  arrowDir: CubeArrowDir;
  cornerMark: CubeCornerMark;
  palette: Riso3DPalette;
}

/**
 * 纯本地离屏 Canvas 绘制立方体面贴图（零外部字体 / CDN 请求）。
 */
export function drawCubeFaceCanvas(
  canvas: HTMLCanvasElement,
  params: FaceTextureParams,
): void {
  const { faceId, role, displayMode, arrowDir, cornerMark, palette } = params;
  const size = 256;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const fill =
    role === "selected"
      ? palette.selectedFill
      : role === "opposite"
        ? palette.oppFill
        : palette.adjFill;
  const stroke =
    role === "selected"
      ? palette.selectedStroke
      : role === "opposite"
        ? palette.oppStroke
        : palette.adjStroke;
  const ink =
    role === "selected"
      ? palette.selectedInk
      : role === "opposite"
        ? palette.oppInk
        : palette.adjInk;

  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, size, size);

  // Subtle Risograph halftone corner dots for paper tactile feel
  ctx.fillStyle = palette.isDark
    ? "rgba(250, 244, 232, 0.08)"
    : "rgba(30, 27, 58, 0.07)";
  for (let gx = 20; gx < size; gx += 28) {
    for (let gy = 20; gy < size; gy += 28) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Inner ink frame
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  if (displayMode === "number") {
    // Small top bar orientation cue so learners can spot 90°/180° rotation
    ctx.fillStyle = stroke;
    ctx.fillRect(92, 24, 72, 6);

    ctx.fillStyle = ink;
    ctx.font = '700 112px "Plus Jakarta Sans", "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(faceId), size / 2, size / 2 - 4);

    ctx.font = '700 24px "Plus Jakarta Sans", "PingFang SC", system-ui, sans-serif';
    const badge =
      role === "selected" ? "当前面" : role === "opposite" ? "相对面" : "相邻面";
    ctx.fillText(badge, size / 2, size - 40);
  } else {
    // Distinct directional arrow + asymmetric corner mark for exam arrow/clockwise checks
    const rad = (getArrowAngleDeg(arrowDir) * Math.PI) / 180;
    ctx.save();
    ctx.translate(size / 2, size / 2 - 4);
    ctx.rotate(rad);
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Shaft
    ctx.beginPath();
    ctx.moveTo(-66, 0);
    ctx.lineTo(36, 0);
    ctx.stroke();

    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(72, 0);
    ctx.lineTo(22, -40);
    ctx.lineTo(22, 40);
    ctx.closePath();
    ctx.fill();

    // Asymmetric tail tick on arrow's left side to verify handedness (no mirroring!)
    ctx.fillStyle = role === "opposite" ? palette.canvas : palette.coral;
    ctx.beginPath();
    ctx.arc(-48, -28, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Top-left face index
    ctx.fillStyle = ink;
    ctx.font = '700 32px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(String(faceId), 26, 22);

    // Bottom-right asymmetric corner mark
    drawCornerMark(ctx, cornerMark, size - 44, size - 44, 16, ink);
  }
}
