"use client";

import { useMemo, useState } from "react";
import rough from "roughjs";
import { Mountain } from "lucide-react";
import { cn } from "@/lib/cn";

interface RoughPathItem {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill?: string;
}

function renderRough(items: RoughPathItem[], keyPrefix: string) {
  return items.map((item, idx) => (
    <path
      key={`${keyPrefix}-${idx}`}
      d={item.d}
      stroke={item.stroke}
      strokeWidth={item.strokeWidth}
      fill={item.fill ?? "none"}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ));
}

// 统一海拔标量场（米）：
// - u = (x - 180) / 116 ∈ [-1, 1]（A 处 u=-1，M 处 u=0，B 处 u=+1）
// - 水平剖面切线 yCut = 108
// - 山脊: elev(u, y) = 300 - ((y - 108) / 28) * 100 - 200 * u^2
//   ⇒ 沿 yCut = 108：A=100m, M=300m, B=100m；等高线顶点凸向 y 增大（低海拔 100m）
// - 山谷: elev(u, y) = 100 + ((y - 108) / 28) * 100 + 200 * u^2
//   ⇒ 沿 yCut = 108：A=300m, M=100m, B=300m；等高线顶点凸向 y 增大（高海拔 300m）
const X_CENTER = 180;
const X_HALF = 116;
const Y_CUT = 108;
const DY_PER_100M = 28;
const CURVATURE_PX = 56; // 200 * (28 / 100)

function elevationAt(terrain: "ridge" | "valley", u: number, y: number): number {
  const s = (y - Y_CUT) / DY_PER_100M;
  if (terrain === "ridge") {
    return 300 - s * 100 - 200 * u * u;
  }
  return 100 + s * 100 + 200 * u * u;
}

function contourYForElevation(
  terrain: "ridge" | "valley",
  elev: number,
  u: number,
): number {
  const baseY =
    terrain === "ridge"
      ? Y_CUT + ((300 - elev) / 100) * DY_PER_100M
      : Y_CUT + ((elev - 100) / 100) * DY_PER_100M;
  return baseY - CURVATURE_PX * u * u;
}

function elevToProfileY(elev: number): number {
  // 300m -> y=46, 200m -> y=92, 100m -> y=138
  return 138 - ((elev - 100) / 200) * 92;
}

export function KetuiContourLab() {
  const [terrain, setTerrain] = useState<"ridge" | "valley">("ridge");

  const contourLevels = terrain === "ridge" ? [300, 200, 100] : [100, 200, 300];
  const elevA = Math.round(elevationAt(terrain, -1, Y_CUT));
  const elevM = Math.round(elevationAt(terrain, 0, Y_CUT));
  const elevB = Math.round(elevationAt(terrain, 1, Y_CUT));

  const contourArt = useMemo(() => {
    const gen = rough.generator();
    const topDown: RoughPathItem[] = [];
    const profile: RoughPathItem[] = [];

    const isRidge = terrain === "ridge";
    const lineColor = isRidge ? "var(--accent)" : "var(--mark)";
    const levels = isRidge ? [300, 200, 100] : [100, 200, 300];

    // 三条由同一海拔函数生成的精确等高线
    levels.forEach((elev, idx) => {
      const pts: string[] = [];
      for (let i = 0; i <= 24; i += 1) {
        const u = -1 + (2 * i) / 24;
        const x = X_CENTER + u * X_HALF;
        const y = contourYForElevation(terrain, elev, u);
        pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      topDown.push(
        ...gen.toPaths(
          gen.path(pts.join(" "), {
            seed: 100 + idx * 7,
            roughness: 0.75,
            stroke: "var(--line-strong)",
            strokeWidth: 2,
          }),
        ),
      );
    });

    // 纵轴山脊/山谷线（沿 u=0）
    topDown.push(
      ...gen.toPaths(
        gen.line(X_CENTER, 30, X_CENTER, 174, {
          seed: 130,
          roughness: 0.8,
          stroke: lineColor,
          strokeWidth: 2.2,
        }),
      ),
    );

    // 水平剖面切线 A — M — B（固定在 y = Y_CUT = 108）
    topDown.push(
      ...gen.toPaths(
        gen.line(X_CENTER - X_HALF, Y_CUT, X_CENTER + X_HALF, Y_CUT, {
          seed: 135,
          roughness: 0.55,
          stroke: "var(--ink)",
          strokeWidth: 1.6,
        }),
      ),
    );

    // 剖面图坐标轴
    profile.push(
      ...gen.toPaths(
        gen.line(54, 158, 324, 158, {
          seed: 201,
          roughness: 0.65,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
        }),
      ),
    );
    profile.push(
      ...gen.toPaths(
        gen.line(54, 28, 54, 158, {
          seed: 202,
          roughness: 0.65,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
        }),
      ),
    );

    // 剖面闭合填充直接采样同一海拔函数 elevationAt(terrain, u, Y_CUT)
    const polyPts: [number, number][] = [[64, 158]];
    for (let i = 0; i <= 32; i += 1) {
      const u = -1 + (2 * i) / 32;
      const x = 64 + ((u + 1) / 2) * 244;
      const y = elevToProfileY(elevationAt(terrain, u, Y_CUT));
      polyPts.push([x, y]);
    }
    polyPts.push([308, 158]);

    profile.push(
      ...gen.toPaths(
        gen.polygon(polyPts, {
          seed: isRidge ? 210 : 220,
          roughness: 0.75,
          stroke: lineColor,
          strokeWidth: 2.3,
          fill: isRidge ? "var(--riso-butter)" : "var(--riso-mint)",
          fillStyle: "hachure",
          fillWeight: 0.85,
          hachureGap: 6,
        }),
      ),
    );

    return { topDown, profile, lineColor };
  }, [terrain]);

  return (
    <section
      data-visual-lab="kt-contour-lab"
      className="riso-card min-w-0 max-w-full space-y-4 overflow-hidden p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Mountain className="size-3.5" aria-hidden />
            交互教具 · 等高线山脊与山谷剖面联动
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            等高线四字铁律：凸低为脊（分水岭）· 凸高为谷（易成河）
          </h3>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTerrain("ridge")}
            className={cn(
              "riso-pill tap-control min-h-[44px] px-3.5 py-1.5 text-xs font-bold",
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
              "riso-pill tap-control min-h-[44px] px-3.5 py-1.5 text-xs font-bold",
              terrain === "valley"
                ? "bg-riso-mint text-riso-ink"
                : "bg-surface text-ink hover:bg-surface-2",
            )}
          >
            山谷（等高线凸向高海拔）
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* ① 俯视图 */}
          <div className="riso-card-sm bg-surface-2 p-3">
            <p className="mb-1 text-2xs font-bold text-subtle">
              ① 等高线俯视图（沿实线 A—M—B 横切）
            </p>
            <svg
              viewBox="0 0 360 212"
              className="mx-auto w-full max-w-[360px] touch-pan-y"
              role="img"
              aria-label={terrain === "ridge" ? "山脊等高线俯视图" : "山谷等高线俯视图"}
            >
              {renderRough(contourArt.topDown, "td")}

              {/* 等高线高程标签放在左侧 u=-1 端点上方（白底胶囊防压线） */}
              {contourLevels.map((elev) => {
                const labelY = contourYForElevation(terrain, elev, -1);
                return (
                  <g key={elev} transform={`translate(36, ${labelY.toFixed(1)})`}>
                    <rect
                      x="-24"
                      y="-9"
                      width="44"
                      height="17"
                      rx="4"
                      fill="var(--surface-2)"
                      stroke="var(--line)"
                      strokeWidth="1"
                    />
                    <text
                      x="-2"
                      y="3.5"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--ink)"
                    >
                      {elev}m
                    </text>
                  </g>
                );
              })}

              {/* 切面线端点 A / M / B（标签均避开线体与等高线） */}
              <circle cx={X_CENTER - X_HALF} cy={Y_CUT} r="4" fill="var(--ink)" />
              <circle cx={X_CENTER} cy={Y_CUT} r="4.5" fill={contourArt.lineColor} />
              <circle cx={X_CENTER + X_HALF} cy={Y_CUT} r="4" fill="var(--ink)" />

              <text
                x={X_CENTER - X_HALF}
                y={Y_CUT + 18}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--ink)"
              >
                A({elevA}m)
              </text>
              <g transform={`translate(${X_CENTER}, ${Y_CUT - 20})`}>
                <rect
                  x="-30"
                  y="-9"
                  width="60"
                  height="16"
                  rx="4"
                  fill="var(--surface-2)"
                  stroke={contourArt.lineColor}
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={contourArt.lineColor}
                >
                  M({elevM}m)
                </text>
              </g>
              <text
                x={X_CENTER + X_HALF}
                y={Y_CUT + 18}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--ink)"
              >
                B({elevB}m)
              </text>

              {/* 分流 / 汇水箭头 */}
              {terrain === "ridge" ? (
                <g stroke="var(--accent)" strokeWidth="1.8" fill="var(--accent)">
                  <line x1="168" y1="68" x2="128" y2="80" />
                  <polygon points="124,81 133,75 135,82" />
                  <line x1="192" y1="68" x2="232" y2="80" />
                  <polygon points="236,81 225,82 227,75" />
                </g>
              ) : (
                <g stroke="var(--mark)" strokeWidth="1.8" fill="var(--mark)">
                  <line x1="124" y1="80" x2="164" y2="68" />
                  <polygon points="168,67 159,66 161,73" />
                  <line x1="236" y1="80" x2="196" y2="68" />
                  <polygon points="192,67 199,73 201,66" />
                </g>
              )}

              <text
                x="180"
                y="196"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={contourArt.lineColor}
              >
                {terrain === "ridge"
                  ? "山脊线（凸向低处 100m · 水往两侧分流）"
                  : "山谷线（凸向高处 300m · 水向谷底汇集）"}
              </text>
            </svg>
          </div>

          {/* ② 海拔剖面图（由同一海拔函数实时采样） */}
          <div className="riso-card-sm bg-surface-2 p-3">
            <p className="mb-1 text-2xs font-bold text-subtle">
              ② 对应切面 A—M—B 海拔剖面曲线（与左图同函数）
            </p>
            <svg
              viewBox="0 0 360 212"
              className="mx-auto w-full max-w-[360px] touch-pan-y"
              role="img"
              aria-label={terrain === "ridge" ? "山脊海拔剖面图" : "山谷海拔剖面图"}
            >
              {[300, 200, 100].map((elev) => {
                const y = elevToProfileY(elev);
                return (
                  <g key={elev}>
                    <line
                      x1="54"
                      y1={y}
                      x2="320"
                      y2={y}
                      stroke="var(--line)"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <text
                      x="48"
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--subtle)"
                    >
                      {elev}m
                    </text>
                  </g>
                );
              })}

              {renderRough(contourArt.profile, "pf")}

              {/* A / M / B 实测点标记 */}
              <circle cx="64" cy={elevToProfileY(elevA)} r="4" fill="var(--ink)" />
              <circle cx="186" cy={elevToProfileY(elevM)} r="4.5" fill={contourArt.lineColor} />
              <circle cx="308" cy={elevToProfileY(elevB)} r="4" fill="var(--ink)" />

              {terrain === "valley" ? (
                <g>
                  <ellipse
                    cx="186"
                    cy={elevToProfileY(100)}
                    rx="18"
                    ry="6"
                    fill="var(--mark-soft)"
                    stroke="var(--mark)"
                    strokeWidth="1.6"
                  />
                  <text
                    x="186"
                    y={elevToProfileY(100) - 14}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--mark)"
                  >
                    汇水成河（M={elevM}m）
                  </text>
                </g>
              ) : (
                <text
                  x="186"
                  y={elevToProfileY(300) - 12}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--accent)"
                >
                  分水岭（M={elevM}m）
                </text>
              )}

              <text x="64" y="178" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
                A({elevA}m)
              </text>
              <text x="186" y="178" textAnchor="middle" fontSize="11" fontWeight="700" fill={contourArt.lineColor}>
                M({elevM}m)
              </text>
              <text x="308" y="178" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
                B({elevB}m)
              </text>
            </svg>
          </div>
        </div>

        <p className="text-xs leading-5 text-muted">
          {terrain === "ridge"
            ? `沿切线 A—M—B：两侧 A/B 为 ${elevA}m，中心 M 为 ${elevM}m（高出两侧）⇒ 凸低为脊，剖面呈拱背状，属于分水岭，不能发育河流。`
            : `沿切线 A—M—B：两侧 A/B 为 ${elevA}m，中心 M 为 ${elevM}m（低于两侧）⇒ 凸高为谷，剖面呈凹槽状，水流由两侧向谷底汇集，易发育河流且雨季忌宿营。`}
        </p>
      </div>
    </section>
  );
}
