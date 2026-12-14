"use client";

import { useState } from "react";
import { Activity, Mountain, Triangle, Zap } from "lucide-react";
import { cn } from "@/lib/cn";

export type KetuiVisualLabKind = "kt-physics-lab" | "kt-circuit-contour";

// ════════════════════════════════════════════════════════════════════════════
// 1. 运动学 s-t / v-t 联动图像 + 斜面受力分解器（kt-physics-lab）
// ════════════════════════════════════════════════════════════════════════════

function PhysicsMotionSlopeLab() {
  const [tab, setTab] = useState<"motion" | "slope">("motion");
  const [v0, setV0] = useState(8); // m/s
  const [acc, setAcc] = useState(-2); // m/s^2
  const [thetaDeg, setThetaDeg] = useState(30); // degrees

  // 采样 t = 0..6 s
  const times = [0, 1, 2, 3, 4, 5, 6];
  const vPoints = times.map((t) => ({ t, v: v0 + acc * t }));
  const sPoints = times.map((t) => ({ t, s: v0 * t + 0.5 * acc * t * t }));
  const turnT = acc < 0 && v0 > 0 ? v0 / -acc : null;

  // 斜面受力分解（设 mg = 100 N）
  const rad = (thetaDeg * Math.PI) / 180;
  const gParallel = 100 * Math.sin(rad);
  const gNormal = 100 * Math.cos(rad);

  const mapX = (t: number) => 28 + (t / 6) * 164;
  const mapV = (v: number) => 75 - Math.max(-14, Math.min(14, v)) * 4.2;
  const mapS = (s: number) => 112 - Math.max(-10, Math.min(45, s)) * 2.1;

  const vPath = vPoints
    .map((p, i) => `${i === 0 ? "M" : "L"} ${mapX(p.t).toFixed(1)} ${mapV(p.v).toFixed(1)}`)
    .join(" ");
  const sPath = sPoints
    .map((p, i) => `${i === 0 ? "M" : "L"} ${mapX(p.t).toFixed(1)} ${mapS(p.s).toFixed(1)}`)
    .join(" ");

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "motion" ? (
              <Activity className="size-3.5" aria-hidden />
            ) : (
              <Triangle className="size-3.5" aria-hidden />
            )}
            交互教具 · 运动图像联动 & 斜面受力分解台
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "motion"
              ? "v-t 过零点 ＝ s-t 最高拐点（最远折返时刻）"
              : "斜面倾角极值检验：θ→0° 与 θ→90° 秒判力大小"}
          </h3>
        </div>
        <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("motion")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "motion"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            s-t / v-t 联动
          </button>
          <button
            type="button"
            onClick={() => setTab("slope")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "slope"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            斜面受力分解
          </button>
        </div>
      </div>

      {tab === "motion" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">初速度 v₀</span>
                <span className="font-mono font-bold num text-ink">{v0} m/s</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={v0}
                onChange={(e) => setV0(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">加速度 a（负值＝减速）</span>
                <span className="font-mono font-bold num text-accent">{acc} m/s²</span>
              </div>
              <input
                type="range"
                min={-4}
                max={3}
                step={1}
                value={acc}
                onChange={(e) => setAcc(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="font-mono text-2xs font-bold text-ink">
                v-t 图像（斜率＝a，面积＝位移）
              </p>
              <svg viewBox="0 0 210 140" className="mt-1 w-full" role="img" aria-label="v-t 图像">
                <line x1="28" y1="15" x2="28" y2="128" stroke="var(--line-strong)" strokeWidth="1.5" />
                <line x1="28" y1="75" x2="196" y2="75" stroke="var(--line-strong)" strokeWidth="1.5" />
                <path d={vPath} fill="none" stroke="var(--accent)" strokeWidth="3" />
                {turnT !== null && turnT <= 6 ? (
                  <circle cx={mapX(turnT)} cy="75" r="5" fill="var(--riso-coral)" stroke="var(--line-strong)" strokeWidth="1.5" />
                ) : null}
                <text x="192" y="70" textAnchor="end" fontSize="9" fill="var(--subtle)">t(s)</text>
                <text x="32" y="22" fontSize="9" fill="var(--subtle)">v</text>
              </svg>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="font-mono text-2xs font-bold text-ink">
                s-t 图像（斜率＝速度 v，拐点＝折返）
              </p>
              <svg viewBox="0 0 210 140" className="mt-1 w-full" role="img" aria-label="s-t 图像">
                <line x1="28" y1="15" x2="28" y2="128" stroke="var(--line-strong)" strokeWidth="1.5" />
                <line x1="28" y1="112" x2="196" y2="112" stroke="var(--line-strong)" strokeWidth="1.5" />
                <path d={sPath} fill="none" stroke="var(--mark)" strokeWidth="3" />
                {turnT !== null && turnT <= 6 ? (
                  <circle
                    cx={mapX(turnT)}
                    cy={mapS(v0 * turnT + 0.5 * acc * turnT * turnT)}
                    r="5"
                    fill="var(--riso-butter)"
                    stroke="var(--line-strong)"
                    strokeWidth="1.5"
                  />
                ) : null}
                <text x="192" y="107" textAnchor="end" fontSize="9" fill="var(--subtle)">t(s)</text>
                <text x="32" y="22" fontSize="9" fill="var(--subtle)">s</text>
              </svg>
            </div>
          </div>

          <p className="rounded-control border border-line-strong bg-surface p-3 text-xs text-ink">
            {turnT !== null && turnT <= 6 ? (
              <>
                <strong>折返时刻 t₀ = {turnT.toFixed(1)} s：</strong>
                此时 v-t 图穿过横轴（v = 0），对应 s-t 图达到最高顶点 s_max ={" "}
                {(v0 * turnT + 0.5 * acc * turnT * turnT).toFixed(1)} m，之后开始反向折返！
              </>
            ) : acc === 0 ? (
              "a = 0 时为匀速直线运动：v-t 呈水平直线，s-t 呈倾斜直线。"
            ) : (
              "全过程速度方向未发生反转：物体持续朝正方向前进，位移 s 不断增大。"
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <label className="riso-card-sm block space-y-1.5 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-subtle">斜面倾角 θ（物重 G = 100 N）</span>
              <span className="font-mono font-bold num text-ink">{thetaDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={thetaDeg}
              onChange={(e) => setThetaDeg(Number(e.target.value))}
              className="w-full accent-accent"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="riso-card-sm bg-surface-2 p-3.5">
              <p className="text-2xs text-subtle">下滑分力 G∥ = G·sinθ</p>
              <p className="mt-1 font-mono text-xl font-bold num text-accent">
                {gParallel.toFixed(1)} N
              </p>
              <p className="mt-1 text-2xs text-muted">
                θ 越大下滑趋势越强（θ=0° 时 0 N，θ=90° 时 100 N）。
              </p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3.5">
              <p className="text-2xs text-subtle">斜面支持力 N = G·cosθ</p>
              <p className="mt-1 font-mono text-xl font-bold num text-mark">
                {gNormal.toFixed(1)} N
              </p>
              <p className="mt-1 text-2xs text-muted">
                θ 越大正压力越小（θ=0° 时 100 N，θ=90° 时 0 N）。
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2. 动态电路滑变模拟 + 等高线山脊山谷切换器（kt-circuit-contour）
// ════════════════════════════════════════════════════════════════════════════

function CircuitContourLab() {
  const [tab, setTab] = useState<"circuit" | "contour">("circuit");
  const [rVar, setRVar] = useState(6); // 滑动变阻器阻值 (Ω)
  const [terrain, setTerrain] = useState<"ridge" | "valley">("ridge");

  const uTotal = 12;
  const rFixed = 6;
  const rTotal = rFixed + rVar;
  const current = uTotal / rTotal;
  const uFixed = current * rFixed;
  const uVar = current * rVar;

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "circuit" ? (
              <Zap className="size-3.5" aria-hidden />
            ) : (
              <Mountain className="size-3.5" aria-hidden />
            )}
            交互教具 · 动态电路模拟 & 等高线山脊山谷辨析
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "circuit"
              ? "串联动态电路：R₂ 增大 ⇒ I总 减小、U₁ 减小、U₂ 增大"
              : "等高线四字铁律：凸低为脊（分水岭）· 凸高为谷（易成河）"}
          </h3>
        </div>
        <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("circuit")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "circuit"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            动态串联电路
          </button>
          <button
            type="button"
            onClick={() => setTab("contour")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "contour"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            等高线脊/谷
          </button>
        </div>
      </div>

      {tab === "circuit" ? (
        <div className="space-y-4">
          <label className="riso-card-sm block space-y-1.5 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-subtle">
                电源 U = 12V · 定值 R₁ = 6Ω · 滑动变阻器 R₂
              </span>
              <span className="font-mono font-bold num text-accent">{rVar} Ω</span>
            </div>
            <input
              type="range"
              min={2}
              max={24}
              step={2}
              value={rVar}
              onChange={(e) => setRVar(Number(e.target.value))}
              className="w-full accent-accent"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-4 text-xs font-mono num">
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="text-2xs text-subtle">总电阻 R总</p>
              <p className="mt-1 text-lg font-bold text-ink">{rTotal} Ω</p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="text-2xs text-subtle">总电流 I总</p>
              <p className="mt-1 text-lg font-bold text-accent">
                {current.toFixed(2)} A
              </p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="text-2xs text-subtle">定值分压 U₁</p>
              <p className="mt-1 text-lg font-bold text-mark">
                {uFixed.toFixed(2)} V
              </p>
            </div>
            <div className="riso-card-active p-3 text-today-ink">
              <p className="text-2xs text-today-muted">滑变分压 U₂</p>
              <p className="mt-1 text-lg font-bold text-today-ink">
                {uVar.toFixed(2)} V
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTerrain("ridge")}
              className={cn(
                "riso-pill tap-control px-3.5 py-1.5 text-xs font-bold",
                terrain === "ridge"
                  ? "bg-riso-butter text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              山脊（等高线凸向低海拔）
            </button>
            <button
              type="button"
              onClick={() => setTerrain("valley")}
              className={cn(
                "riso-pill tap-control px-3.5 py-1.5 text-xs font-bold",
                terrain === "valley"
                  ? "bg-riso-mint text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              山谷（等高线凸向高海拔）
            </button>
          </div>

          <div className="riso-card-sm bg-surface-2 p-4">
            <svg
              viewBox="0 0 360 150"
              className="mx-auto w-full max-w-[360px]"
              role="img"
              aria-label={terrain === "ridge" ? "山脊等高线示意图" : "山谷等高线示意图"}
            >
              {[0, 1, 2].map((i) => {
                const elev = terrain === "ridge" ? 300 - i * 100 : 100 + i * 100;
                const y = 32 + i * 36;
                return (
                  <g key={i}>
                    <path
                      d={`M 40 ${y} Q 180 ${y + 38} 320 ${y}`}
                      fill="none"
                      stroke="var(--line-strong)"
                      strokeWidth="2.2"
                    />
                    <text x="52" y={y - 5} fontSize="11" fontWeight="700" fill="var(--ink)">
                      {elev}m
                    </text>
                  </g>
                );
              })}
              <line
                x1="180"
                y1="24"
                x2="180"
                y2="132"
                stroke={terrain === "ridge" ? "var(--accent)" : "var(--mark)"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              <text
                x="192"
                y="138"
                fontSize="11"
                fontWeight="700"
                fill={terrain === "ridge" ? "var(--accent)" : "var(--mark)"}
              >
                {terrain === "ridge" ? "山脊线（凸向低处 100m）" : "山谷线（凸向高处 300m · 河流）"}
              </text>
            </svg>
          </div>
          <p className="text-xs text-muted">
            {terrain === "ridge"
              ? "中心海拔高于两侧 ⇒ 凸低为脊，属于分水岭，不能发育河流，视野开阔。"
              : "中心海拔低于两侧 ⇒ 凸高为谷，水流由两侧高处向谷底汇集，易发育河流且雨季忌宿营。"}
          </p>
        </div>
      )}
    </section>
  );
}

export function KetuiVisualLab({ labKind }: { labKind: KetuiVisualLabKind }) {
  if (labKind === "kt-circuit-contour") {
    return <CircuitContourLab />;
  }
  return <PhysicsMotionSlopeLab />;
}
