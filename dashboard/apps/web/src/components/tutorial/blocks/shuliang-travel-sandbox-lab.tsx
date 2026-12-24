"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import {
  ChevronLeft,
  ChevronRight,
  Navigation,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

type TravelMode = "meet" | "chase" | "shuttle" | "ring" | "boat" | "clock";
type RingDir = "opposite" | "same";

interface MilestoneItem {
  n: number;
  label: string;
  time: number;
  caption: string;
}

interface KeyframeItem {
  time: number;
  label: string;
  caption: string;
  isMilestone: boolean;
}

function fmtNum(val: number, digits = 2): string {
  const rounded = Number(val.toFixed(digits));
  if (Object.is(rounded, -0)) return "0";
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(digits).replace(/\.?0+$/, "");
}

function pingPongPos(
  distance: number,
  trackLen: number,
): { pos: number; goingRight: boolean } {
  if (trackLen <= 0) return { pos: 0, goingRight: true };
  const period = 2 * trackLen;
  const mod = ((distance % period) + period) % period;
  if (mod <= trackLen) {
    return { pos: mod, goingRight: true };
  }
  return { pos: period - mod, goingRight: false };
}

export function ShuliangTravelSandboxLab() {
  const [mode, setMode] = useState<TravelMode>("meet");
  const [ringDir, setRingDir] = useState<RingDir>("opposite");
  const [dist, setDist] = useState(400);
  const [v1, setV1] = useState(12);
  const [v2, setV2] = useState(8);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const playheadRef = useRef<{ t: number }>({ t: 0 });
  const seekId = useId();
  const distId = useId();
  const v1Id = useId();
  const v2Id = useId();

  const safeV1 = mode === "chase" || mode === "boat" ? Math.max(v1, v2 + 2) : v1;
  const safeV2 = v2;
  const speedSum = safeV1 + safeV2;
  const speedDiff = Math.abs(safeV1 - safeV2);

  // 计算总时长、里程碑与公式说明
  const { maxT, milestones, formulaTitle, formulaText } = useMemo(() => {
    if (mode === "meet") {
      const tMeet = dist / speedSum;
      return {
        maxT: Number((tMeet * 1.15).toFixed(2)),
        milestones: [
          {
            n: 1,
            label: "相遇时刻",
            time: tMeet,
            caption: `t = ${fmtNum(tMeet, 2)} s：甲乙迎面相遇，路程和恰好等于全程 ${dist} m。`,
          },
        ] as MilestoneItem[],
        formulaTitle: "直线相向相遇",
        formulaText: `t = S ÷ (v₁ + v₂) = ${dist} ÷ (${safeV1} + ${safeV2}) = ${fmtNum(tMeet, 2)} s`,
      };
    }
    if (mode === "chase") {
      const tChase = dist / Math.max(1, safeV1 - safeV2);
      return {
        maxT: Number((tChase * 1.15).toFixed(2)),
        milestones: [
          {
            n: 1,
            label: "追上时刻",
            time: tChase,
            caption: `t = ${fmtNum(tChase, 2)} s：甲追上乙，路程差 S₁ − S₂ 等于初始间距 ${dist} m。`,
          },
        ] as MilestoneItem[],
        formulaTitle: "直线同向追及",
        formulaText: `t = S₀ ÷ (v₁ − v₂) = ${dist} ÷ (${safeV1} − ${safeV2}) = ${fmtNum(tChase, 2)} s`,
      };
    }
    if (mode === "shuttle") {
      const t1 = dist / speedSum;
      const t2 = (3 * dist) / speedSum;
      const t3 = (5 * dist) / speedSum;
      return {
        maxT: Number((t3 * 1.06).toFixed(2)),
        milestones: [
          {
            n: 1,
            label: "第1次相遇",
            time: t1,
            caption: `第 1 次相遇：合走 1 个全程（${dist} m），用时 ${fmtNum(t1, 1)} s。`,
          },
          {
            n: 2,
            label: "第2次相遇",
            time: t2,
            caption: `第 2 次相遇：合走 3 个全程（${dist * 3} m），用时 ${fmtNum(t2, 1)} s。`,
          },
          {
            n: 3,
            label: "第3次相遇",
            time: t3,
            caption: `第 3 次相遇：合走 5 个全程（${dist * 5} m），用时 ${fmtNum(t3, 1)} s。`,
          },
        ] as MilestoneItem[],
        formulaTitle: "两端出发第 n 次迎面相遇",
        formulaText: `S₁ + S₂ = (2n − 1)S ⇒ tₙ = (2n − 1)S ÷ (v₁ + v₂)（第 1/2/3 次：${fmtNum(t1, 1)} / ${fmtNum(t2, 1)} / ${fmtNum(t3, 1)} s）`,
      };
    }
    if (mode === "boat") {
      const vBoat = safeV1;
      const vWater = safeV2;
      const vDown = vBoat + vWater;
      const vUp = Math.max(1, vBoat - vWater);
      const tDown = dist / vDown;
      const tUp = dist / vUp;
      return {
        maxT: Number((tUp * 1.05).toFixed(2)),
        milestones: [
          {
            n: 1,
            label: "顺水到达",
            time: tDown,
            caption: `顺水船先行抵达终点（v顺 = ${vDown} m/s，用时 ${fmtNum(tDown, 1)} s）。`,
          },
          {
            n: 2,
            label: "逆水到达",
            time: tUp,
            caption: `逆水船抵达终点（v逆 = ${vUp} m/s，用时 ${fmtNum(tUp, 1)} s，比顺水慢 ${fmtNum(tUp - tDown, 1)} s）。`,
          },
        ] as MilestoneItem[],
        formulaTitle: "流水行船（顺水 / 逆水对比）",
        formulaText: `v顺 = ${vBoat}+${vWater} = ${vDown} m/s（用时 ${fmtNum(tDown, 1)} s）；v逆 = ${vBoat}−${vWater} = ${vUp} m/s（用时 ${fmtNum(tUp, 1)} s）`,
      };
    }
    if (mode === "clock") {
      const tOverlap = 90 / 5.5;
      const tRight = 180 / 5.5;
      const tOpp = 270 / 5.5;
      return {
        maxT: 60,
        milestones: [
          {
            n: 1,
            label: "重合(0°)",
            time: tOverlap,
            caption: `3 点 ${fmtNum(tOverlap, 1)} 分：分针追上时针 90°，两针完全重合（夹角 0°）。`,
          },
          {
            n: 2,
            label: "垂直(90°)",
            time: tRight,
            caption: `3 点 ${fmtNum(tRight, 1)} 分：分针反超 90°，两针第二次成直角（90°）。`,
          },
          {
            n: 3,
            label: "成直线(180°)",
            time: tOpp,
            caption: `3 点 ${fmtNum(tOpp, 1)} 分：分针领先 180°，两针共线反向（180°）。`,
          },
        ] as MilestoneItem[],
        formulaTitle: "钟表追及模型（3 点整出发）",
        formulaText: "分针 6°/分、时针 0.5°/分 ⇒ 追及速度差 Δv = 5.5°/分",
      };
    }
    // Ring mode
    const denom = ringDir === "opposite" ? speedSum : Math.max(1, speedDiff);
    const tUnit = dist / denom;
    const ms: MilestoneItem[] =
      ringDir === "same" && speedDiff === 0
        ? []
        : [1, 2, 3].map((n) => ({
            n,
            label: ringDir === "opposite" ? `第${n}次相遇` : `第${n}次套圈`,
            time: n * tUnit,
            caption:
              ringDir === "opposite"
                ? `第 ${n} 次背向相遇：合跑 ${n} 圈（${n * dist} m），用时 ${fmtNum(n * tUnit, 2)} s。`
                : `第 ${n} 次同向套圈：多跑 ${n} 圈（${n * dist} m），用时 ${fmtNum(n * tUnit, 2)} s。`,
          }));
    return {
      maxT: Number((tUnit * 3.15).toFixed(2)),
      milestones: ms,
      formulaTitle:
        ringDir === "opposite" ? "环形背向相遇" : "环形同向追及（套圈）",
      formulaText:
        ringDir === "opposite"
          ? `tₙ = nC ÷ (v₁ + v₂) = n × ${dist} ÷ ${speedSum}（每 ${fmtNum(tUnit, 2)} s 相遇 1 次）`
          : speedDiff === 0
            ? "甲乙速度相等（v₁ = v₂），永远保持同步，无法套圈。"
            : `tₙ = nC ÷ |v₁ − v₂| = n × ${dist} ÷ ${speedDiff}（每 ${fmtNum(tUnit, 2)} s 套圈 1 次）`,
    };
  }, [mode, ringDir, dist, safeV1, safeV2, speedSum, speedDiff]);

  const safeT = Math.min(t, maxT);

  // 已触发相遇/追上/套圈次数
  const encounterCount = useMemo(() => {
    if (mode === "meet") return safeT >= dist / speedSum - 1e-6 ? 1 : 0;
    if (mode === "chase")
      return safeT >= dist / Math.max(1, safeV1 - safeV2) - 1e-6 ? 1 : 0;
    if (mode === "shuttle") {
      const totalDist = speedSum * safeT;
      return totalDist + 1e-6 < dist
        ? 0
        : Math.floor((totalDist / dist + 1) / 2);
    }
    if (mode === "boat") {
      const tDown = dist / (safeV1 + safeV2);
      const tUp = dist / Math.max(1, safeV1 - safeV2);
      return safeT >= tUp - 1e-6 ? 2 : safeT >= tDown - 1e-6 ? 1 : 0;
    }
    if (mode === "clock") return safeT >= 90 / 5.5 - 0.1 ? 1 : 0;
    const denom = ringDir === "opposite" ? speedSum : Math.max(1, speedDiff);
    if (ringDir === "same" && speedDiff === 0) return 0;
    return Math.floor((safeT * denom + 1e-6) / dist);
  }, [mode, ringDir, dist, safeV1, safeV2, speedSum, speedDiff, safeT]);

  // 有序关键帧序列（起点 + 里程碑 + 终点）
  const keyframes = useMemo<KeyframeItem[]>(() => {
    const unit = mode === "clock" ? "分" : "s";
    const list: KeyframeItem[] = [
      {
        time: 0,
        label: "起点",
        caption:
          mode === "clock"
            ? "3 点整出发：分针指 12（0°），时针指 3（90°），初始夹角 90°。"
            : `起点就位（t = 0 ${unit}）：点击播放、拖动 seek 或一键跳转里程碑。`,
        isMilestone: false,
      },
    ];
    for (const ms of milestones) {
      if (ms.time > 0.05 && ms.time < maxT - 0.05) {
        list.push({
          time: ms.time,
          label: ms.label,
          caption: ms.caption,
          isMilestone: true,
        });
      }
    }
    list.push({
      time: maxT,
      label: "终点",
      caption: `演示结束（t = ${fmtNum(maxT, 1)} ${unit}）：可点重播或回退里程碑复盘。`,
      isMilestone: false,
    });
    return list;
  }, [mode, milestones, maxT]);

  // 当前所处的关键帧索引（用于高亮与上一/下一里程碑步进）
  const activeKeyframeIdx = useMemo(() => {
    let best = 0;
    let bestDiff = Infinity;
    keyframes.forEach((kf, idx) => {
      const diff = Math.abs(kf.time - safeT);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = idx;
      }
    });
    return best;
  }, [keyframes, safeT]);

  const currentKeyframe = keyframes[activeKeyframeIdx] ?? keyframes[0]!;

  // GSAP 时间线创建与清理（替换 requestAnimationFrame）
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const playhead = { t: 0 };
    playheadRef.current = playhead;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          setT(playhead.t);
        },
        onComplete: () => {
          setPlaying(false);
        },
      });
      tl.to(playhead, { t: maxT, duration: 8, ease: "none" }, 0);
      tlRef.current = tl;
    }, root);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [mode, ringDir, dist, safeV1, safeV2, maxT]);

  const toTlTime = (simTime: number) =>
    (Math.min(maxT, Math.max(0, simTime)) / Math.max(0.01, maxT)) * 8;

  const jumpToTime = (targetTime: number, animate: boolean) => {
    const clamped = Math.min(maxT, Math.max(0, targetTime));
    const tl = tlRef.current;
    setPlaying(false);
    if (!tl) {
      setT(clamped);
      return;
    }
    const targetTlTime = toTlTime(clamped);
    if (!animate || prefersReducedMotion()) {
      tl.pause(targetTlTime);
      playheadRef.current.t = clamped;
      setT(clamped);
    } else {
      tl.pause();
      tl.tweenTo(targetTlTime, {
        duration: 0.4,
        ease: "power2.out",
      });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      // 减动效模式：关闭连续播放，点按离散直跳下一关键帧
      const nextIdx =
        activeKeyframeIdx >= keyframes.length - 1 ? 0 : activeKeyframeIdx + 1;
      jumpToTime(keyframes[nextIdx]!.time, false);
      return;
    }
    if (playing) {
      tl.pause();
      setPlaying(false);
      return;
    }
    if (safeT >= maxT - 0.02) {
      tl.pause(0);
      playheadRef.current.t = 0;
      setT(0);
    }
    setPlaying(true);
    tl.play();
  };

  const handlePrevKeyframe = () => {
    // 若当前不在某关键帧附近且已过上一帧，回到前一个严格小于 safeT 的帧
    let targetIdx = Math.max(0, activeKeyframeIdx - 1);
    for (let i = keyframes.length - 1; i >= 0; i -= 1) {
      if (keyframes[i]!.time < safeT - 0.12) {
        targetIdx = i;
        break;
      }
    }
    jumpToTime(keyframes[targetIdx]!.time, true);
  };

  const handleNextKeyframe = () => {
    let targetIdx = Math.min(keyframes.length - 1, activeKeyframeIdx + 1);
    for (let i = 0; i < keyframes.length; i += 1) {
      if (keyframes[i]!.time > safeT + 0.12) {
        targetIdx = i;
        break;
      }
    }
    jumpToTime(keyframes[targetIdx]!.time, true);
  };

  const handleReplay = () => {
    const tl = tlRef.current;
    if (!tl) {
      setT(0);
      setPlaying(false);
      return;
    }
    if (prefersReducedMotion()) {
      jumpToTime(0, false);
      return;
    }
    tl.pause(0);
    playheadRef.current.t = 0;
    setT(0);
    setPlaying(true);
    tl.play(0);
  };

  const handleScrub = (nextVal: number) => {
    const tl = tlRef.current;
    setPlaying(false);
    playheadRef.current.t = nextVal;
    setT(nextVal);
    if (tl) tl.pause(toTlTime(nextVal));
  };

  const switchMode = (nextMode: TravelMode) => {
    setPlaying(false);
    setMode(nextMode);
    setT(0);
    if ((nextMode === "chase" || nextMode === "boat") && v1 <= v2) {
      setV1(v2 + 4);
    }
  };

  const s1 = safeV1 * safeT;
  const s2 = safeV2 * safeT;
  const unit = mode === "clock" ? "分" : "s";

  // SVG 坐标映射
  const trackLeft = 48;
  const trackRight = 512;
  const trackWidth = trackRight - trackLeft;

  let linearPosA = 0;
  let linearPosB = 0;
  let linearMaxDist = dist;

  if (mode === "meet") {
    linearPosA = Math.min(dist, s1);
    linearPosB = Math.max(0, dist - s2);
    linearMaxDist = dist;
  } else if (mode === "chase") {
    const chaseDist = safeV1 * (dist / Math.max(1, safeV1 - safeV2));
    linearMaxDist = Math.max(dist * 1.4, chaseDist * 1.12);
    linearPosA = Math.min(linearMaxDist, s1);
    linearPosB = Math.min(linearMaxDist, dist + s2);
  } else if (mode === "shuttle") {
    linearPosA = pingPongPos(s1, dist).pos;
    linearPosB = dist - pingPongPos(s2, dist).pos;
    linearMaxDist = dist;
  }

  const toTrackX = (pos: number) =>
    trackLeft + (pos / Math.max(1, linearMaxDist)) * trackWidth;

  // 环形跑道坐标
  const ringCx = 280;
  const ringCy = 92;
  const ringR = 64;
  const angleA = (s1 / Math.max(1, dist)) * 2 * Math.PI - Math.PI / 2;
  const angleB =
    ringDir === "opposite"
      ? -(s2 / Math.max(1, dist)) * 2 * Math.PI - Math.PI / 2
      : (s2 / Math.max(1, dist)) * 2 * Math.PI - Math.PI / 2;
  const ringAx = ringCx + ringR * Math.cos(angleA);
  const ringAy = ringCy + ringR * Math.sin(angleA);
  const ringBx = ringCx + ringR * Math.cos(angleB);
  const ringBy = ringCy + ringR * Math.sin(angleB);
  const ringNearMeet =
    Math.hypot(ringAx - ringBx, ringAy - ringBy) < 11 && safeT > 0.05;

  return (
    <section
      ref={rootRef}
      data-visual-lab="sl-travel-sandbox"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Navigation className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 行程 6 模型沙盒（GSAP 时间线 + 里程碑步进）
          </h3>
        </div>
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="切换行程模型"
        >
          {(
            [
              ["meet", "直线相遇"],
              ["chase", "同向追及"],
              ["shuttle", "多次往返"],
              ["ring", "环形跑道"],
              ["boat", "流水行船"],
              ["clock", "钟表追及"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => switchMode(id)}
              className={cn(
                "tap-control min-h-[44px] rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
                mode === id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Ring sub-mode */}
      {mode === "ring" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-subtle">环形出发方向：</span>
          {(
            [
              ["opposite", "背向出发（迎面相遇：路程和 = nC）"],
              ["same", "同向出发（套圈追及：路程差 = nC）"],
            ] as const
          ).map(([dir, label]) => (
            <button
              key={dir}
              type="button"
              onClick={() => {
                setPlaying(false);
                setRingDir(dir);
                setT(0);
              }}
              className={cn(
                "tap-control min-h-[44px] rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
                ringDir === dir
                  ? "border-mark bg-mark-soft font-medium text-mark"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {/* Parameter Sliders */}
      {mode !== "clock" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
            <div className="flex justify-between text-muted">
              <label htmlFor={distId}>
                {mode === "ring"
                  ? "跑道周长 C"
                  : mode === "chase"
                    ? "初始相距 S₀"
                    : mode === "boat"
                      ? "航道单程 S"
                      : "两地全程 S"}
              </label>
              <strong className="font-mono num text-ink">{dist} m</strong>
            </div>
            <input
              id={distId}
              type="range"
              min={200}
              max={800}
              step={50}
              value={dist}
              onChange={(e) => {
                setDist(Number(e.target.value));
                setT(0);
                setPlaying(false);
              }}
              aria-label="调整距离或周长"
              className="w-full accent-accent"
            />
          </div>

          <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
            <div className="flex justify-between text-muted">
              <label htmlFor={v1Id}>
                {mode === "boat" ? "静水船速 v船" : "甲速 v₁"}
              </label>
              <strong className="font-mono num text-accent">
                {safeV1} m/s
              </strong>
            </div>
            <input
              id={v1Id}
              type="range"
              min={mode === "chase" || mode === "boat" ? Math.min(20, safeV2 + 2) : 2}
              max={24}
              step={1}
              value={safeV1}
              onChange={(e) => {
                setV1(Number(e.target.value));
                setT(0);
                setPlaying(false);
              }}
              aria-label="调整甲速度 v1"
              className="w-full accent-accent"
            />
          </div>

          <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
            <div className="flex justify-between text-muted">
              <label htmlFor={v2Id}>
                {mode === "boat" ? "水流速度 v水" : "乙速 v₂"}
              </label>
              <strong className="font-mono num text-mark">{safeV2} m/s</strong>
            </div>
            <input
              id={v2Id}
              type="range"
              min={mode === "boat" ? 1 : 2}
              max={mode === "chase" || mode === "boat" ? Math.max(2, safeV1 - 2) : 20}
              step={1}
              value={safeV2}
              onChange={(e) => {
                setV2(Number(e.target.value));
                setT(0);
                setPlaying(false);
              }}
              aria-label="调整乙速度 v2"
              className="w-full accent-accent"
            />
          </div>
        </div>
      ) : null}

      {/* Live SVG Track */}
      <div className="overflow-x-auto rounded-control border border-line bg-surface-2/40 p-2">
        {mode === "clock" ? (
          (() => {
            const minAngle = ((safeT * 6 - 90) * Math.PI) / 180;
            const hrAngle = ((90 + safeT * 0.5 - 90) * Math.PI) / 180;
            const rawDiff = Math.abs(90 + safeT * 0.5 - safeT * 6);
            const theta = Math.min(rawDiff, 360 - rawDiff);
            return (
              <svg
                viewBox="0 0 560 184"
                className="mx-auto w-full max-w-[560px] touch-pan-y"
                role="img"
                aria-label="钟表追及动态表盘"
              >
                <circle
                  cx="170"
                  cy="92"
                  r="72"
                  fill="var(--surface)"
                  stroke="var(--line-strong)"
                  strokeWidth="2.5"
                />
                {Array.from({ length: 12 }, (_, idx) => {
                  const a = ((idx * 30 - 90) * Math.PI) / 180;
                  return (
                    <line
                      key={idx}
                      x1={170 + 62 * Math.cos(a)}
                      y1={92 + 62 * Math.sin(a)}
                      x2={170 + 70 * Math.cos(a)}
                      y2={92 + 70 * Math.sin(a)}
                      stroke="var(--subtle)"
                      strokeWidth={idx % 3 === 0 ? "2.2" : "1.2"}
                    />
                  );
                })}
                <text x="170" y="34" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">12</text>
                <text x="228" y="96" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">3</text>
                <text x="170" y="156" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">6</text>
                <text x="112" y="96" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">9</text>
                <line
                  x1="170"
                  y1="92"
                  x2={170 + 40 * Math.cos(hrAngle)}
                  y2={92 + 40 * Math.sin(hrAngle)}
                  stroke="var(--mark)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <line
                  x1="170"
                  y1="92"
                  x2={170 + 56 * Math.cos(minAngle)}
                  y2={92 + 56 * Math.sin(minAngle)}
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="170" cy="92" r="4.5" fill="var(--ink)" />
                <text x="395" y="54" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">
                  当前时刻：3 点 {fmtNum(safeT, 1)} 分
                </text>
                <text x="395" y="84" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                  分针已转：{fmtNum(safeT * 6, 1)}°（6°/分）
                </text>
                <text x="395" y="108" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--mark)">
                  时针位置：{fmtNum(90 + safeT * 0.5, 1)}°（0.5°/分）
                </text>
                <text x="395" y="138" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--warning)">
                  实时夹角 θ = {fmtNum(theta, 1)}°
                </text>
              </svg>
            );
          })()
        ) : mode === "boat" ? (
          (() => {
            const vDown = safeV1 + safeV2;
            const vUp = Math.max(1, safeV1 - safeV2);
            const pDown = Math.min(dist, vDown * safeT);
            const pUp = Math.min(dist, vUp * safeT);
            const toX = (pos: number) =>
              trackLeft + (pos / Math.max(1, dist)) * trackWidth;
            return (
              <svg
                viewBox="0 0 560 156"
                className="mx-auto w-full max-w-[560px] touch-pan-y"
                role="img"
                aria-label="流水行船顺水逆水对比图"
              >
                <text x="280" y="24" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
                  水流方向 →→→（v水 = {safeV2} m/s）
                </text>
                <line x1={trackLeft} y1="62" x2={trackRight} y2="62" stroke="var(--line-strong)" strokeWidth="2.5" />
                <line x1={trackLeft} y1="62" x2={toX(pDown)} y2="62" stroke="var(--accent)" strokeWidth="4.5" strokeLinecap="round" />
                <circle cx={toX(pDown)} cy="62" r="9" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
                <text x={toX(pDown)} y="66" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--accent-ink)">顺</text>
                <text x={trackLeft} y="48" fontSize="10.5" fill="var(--accent)">
                  顺水 v船+v水 = {vDown} m/s（已走 {fmtNum(pDown, 0)} m）
                </text>

                <line x1={trackLeft} y1="110" x2={trackRight} y2="110" stroke="var(--line-strong)" strokeWidth="2.5" />
                <line x1={trackRight} y1="110" x2={toX(dist - pUp)} y2="110" stroke="var(--mark)" strokeWidth="4.5" strokeLinecap="round" />
                <circle cx={toX(dist - pUp)} cy="110" r="9" fill="var(--mark)" stroke="var(--surface)" strokeWidth="2" />
                <text x={toX(dist - pUp)} y="114" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--mark-ink)">逆</text>
                <text x={trackRight} y="96" textAnchor="end" fontSize="10.5" fill="var(--mark)">
                  逆水 v船−v水 = {vUp} m/s（已走 {fmtNum(pUp, 0)} m）
                </text>
                <text x="280" y="142" textAnchor="middle" fontSize="11" fill="var(--muted)">
                  口诀：v船 = (v顺 + v逆) ÷ 2，v水 = (v顺 − v逆) ÷ 2；漂流瓶只靠水流走
                </text>
              </svg>
            );
          })()
        ) : mode !== "ring" ? (
          <svg
            viewBox="0 0 560 156"
            className="mx-auto w-full max-w-[560px] touch-pan-y"
            role="img"
            aria-label="直线行程动态轨道图"
          >
            <line
              x1={trackLeft}
              y1="84"
              x2={trackRight}
              y2="84"
              stroke="var(--line-strong)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line x1={trackLeft} y1="70" x2={trackLeft} y2="98" stroke="var(--ink)" strokeWidth="2.5" />
            <line x1={trackRight} y1="70" x2={trackRight} y2="98" stroke="var(--ink)" strokeWidth="2.5" />
            <text x={trackLeft} y="114" textAnchor="middle" fontSize="11" fill="var(--subtle)">
              0 m (A端)
            </text>
            <text x={trackRight} y="114" textAnchor="middle" fontSize="11" fill="var(--subtle)">
              {fmtNum(linearMaxDist, 0)} m {mode === "chase" ? "" : "(B端)"}
            </text>

            {mode === "chase" ? (
              <g>
                <line
                  x1={toTrackX(dist)}
                  y1="74"
                  x2={toTrackX(dist)}
                  y2="94"
                  stroke="var(--mark)"
                  strokeWidth="1.5"
                  strokeDasharray="3 2"
                />
                <text
                  x={toTrackX(dist)}
                  y="114"
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--mark)"
                >
                  乙起点 S₀={dist}m
                </text>
              </g>
            ) : null}

            {milestones.map((ms) => {
              const pA =
                mode === "shuttle"
                  ? pingPongPos(safeV1 * ms.time, dist).pos
                  : safeV1 * ms.time;
              const mx = toTrackX(pA);
              const reached = safeT >= ms.time - 0.05;
              return (
                <g key={ms.n}>
                  <line
                    x1={mx}
                    y1="38"
                    x2={mx}
                    y2="84"
                    stroke={reached ? "var(--warning)" : "var(--line)"}
                    strokeWidth={reached ? "2" : "1.2"}
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={mx}
                    cy="32"
                    r="10"
                    fill={reached ? "var(--warning)" : "var(--surface)"}
                    stroke="var(--warning)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={mx}
                    y="36"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={reached ? "var(--accent-ink)" : "var(--warning)"}
                  >
                    {ms.n}
                  </text>
                </g>
              );
            })}

            {mode === "meet" ? (
              <>
                <line
                  x1={trackLeft}
                  y1="78"
                  x2={toTrackX(linearPosA)}
                  y2="78"
                  stroke="var(--accent)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <line
                  x1={trackRight}
                  y1="90"
                  x2={toTrackX(linearPosB)}
                  y2="90"
                  stroke="var(--mark)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </>
            ) : null}

            <circle
              cx={toTrackX(linearPosA)}
              cy="76"
              r="9"
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={toTrackX(linearPosA)}
              y="80"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--accent-ink)"
            >
              甲
            </text>

            <circle
              cx={toTrackX(linearPosB)}
              cy="92"
              r="9"
              fill="var(--mark)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={toTrackX(linearPosB)}
              y="96"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--mark-ink)"
            >
              乙
            </text>

            <text x="280" y="142" textAnchor="middle" fontSize="11" fill="var(--muted)">
              当前 t = {fmtNum(safeT, 2)} s ｜ 甲走 S₁ = {fmtNum(s1, 1)} m ｜ 乙走 S₂ ={" "}
              {fmtNum(s2, 1)} m
            </text>
          </svg>
        ) : (
          <svg
            viewBox="0 0 560 184"
            className="mx-auto w-full max-w-[560px] touch-pan-y"
            role="img"
            aria-label="环形跑道相遇与套圈动态图"
          >
            <circle cx={ringCx} cy={ringCy} r={ringR} fill="none" stroke="var(--line-strong)" strokeWidth="6" />
            <circle cx={ringCx} cy={ringCy} r={ringR} fill="none" stroke="var(--surface)" strokeWidth="1.5" strokeDasharray="6 6" />
            <line
              x1={ringCx}
              y1={ringCy - ringR - 10}
              x2={ringCx}
              y2={ringCy - ringR + 10}
              stroke="var(--warning)"
              strokeWidth="3"
            />
            <text x={ringCx} y={ringCy - ringR - 14} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--warning)">
              共同起点 (0 m)
            </text>
            <text x={ringCx} y={ringCy - 6} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">
              周长 C = {dist} m
            </text>
            <text x={ringCx} y={ringCy + 12} textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              {ringDir === "opposite" ? "甲顺时针 ↻  乙逆时针 ↺" : "甲乙同向顺时针 ↻"}
            </text>

            {ringNearMeet ? (
              <circle
                cx={(ringAx + ringBx) / 2}
                cy={(ringAy + ringBy) / 2}
                r="16"
                fill="var(--warning-soft)"
                stroke="var(--warning)"
                strokeWidth="2"
              />
            ) : null}

            <circle cx={ringAx} cy={ringAy} r="10" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
            <text x={ringAx} y={ringAy + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--accent-ink)">
              甲
            </text>
            <circle cx={ringBx} cy={ringBy} r="10" fill="var(--mark)" stroke="var(--surface)" strokeWidth="2" />
            <text x={ringBx} y={ringBy + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--mark-ink)">
              乙
            </text>

            <text x="64" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
              甲已跑 {fmtNum(s1 / dist, 2)} 圈
            </text>
            <text x="64" y="102" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              S₁ = {fmtNum(s1, 1)} m
            </text>
            <text x="496" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--mark)">
              乙已跑 {fmtNum(s2 / dist, 2)} 圈
            </text>
            <text x="496" y="102" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              S₂ = {fmtNum(s2, 1)} m
            </text>
          </svg>
        )}
      </div>

      {/* 统一 GSAP 播控条：播放/暂停 + 上/下一里程碑 + 重播 + seek + 关键帧直跳 */}
      <div className="space-y-2.5 rounded-control border border-line bg-surface-2/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="tap-control inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
            >
              {playing ? (
                <Pause className="size-3.5" aria-hidden />
              ) : (
                <Play className="size-3.5" aria-hidden />
              )}
              {playing ? "暂停" : "播放"}
            </button>
            <button
              type="button"
              onClick={handlePrevKeyframe}
              disabled={safeT <= 0.05}
              className="tap-control inline-flex min-h-[44px] items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:text-ink disabled:opacity-45"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
              上一里程碑
            </button>
            <button
              type="button"
              onClick={handleNextKeyframe}
              disabled={safeT >= maxT - 0.05}
              className="tap-control inline-flex min-h-[44px] items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:text-ink disabled:opacity-45"
            >
              下一里程碑
              <ChevronRight className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={handleReplay}
              className="tap-control inline-flex min-h-[44px] items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              重播
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {milestones.map((ms) => {
              const isActive = Math.abs(safeT - ms.time) < Math.max(0.25, maxT * 0.02);
              return (
                <button
                  key={ms.n}
                  type="button"
                  onClick={() => jumpToTime(ms.time, true)}
                  className={cn(
                    "tap-control min-h-[44px] rounded-control border px-2.5 py-1 font-mono text-2xs font-medium num transition-colors motion-reduce:transition-none",
                    isActive
                      ? "border-warning bg-warning-soft text-warning"
                      : "border-mark/40 bg-mark-soft/45 text-mark hover:bg-mark-soft",
                  )}
                >
                  {ms.label} ({fmtNum(ms.time, 1)}
                  {unit})
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={seekId}>拖动时间轴 seek</label>
            <strong className="font-mono num text-ink">
              {fmtNum(safeT, 2)} {unit} / {fmtNum(maxT, 1)} {unit}
            </strong>
          </div>
          <input
            id={seekId}
            type="range"
            min={0}
            max={maxT}
            step={0.05}
            value={safeT}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="拖动行程时间轴"
            className="w-full accent-accent"
          />
        </div>

        {/* 当前步骤编号 + 一句话说明 */}
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-xs">
          <span className="inline-flex shrink-0 items-center rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
            关键帧 {activeKeyframeIdx + 1}/{keyframes.length} · {currentKeyframe.label}
          </span>
          <span className="text-muted num">{currentKeyframe.caption}</span>
        </div>
      </div>

      {/* Live Telemetry */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="text-2xs text-subtle">
            {mode === "clock" ? "分针已转" : "甲路程 S₁"}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold num text-accent">
            {mode === "clock" ? `${fmtNum(safeT * 6, 1)}°` : `${fmtNum(s1, 1)} m`}
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="text-2xs text-subtle">
            {mode === "clock" ? "时针位置" : "乙路程 S₂"}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold num text-mark">
            {mode === "clock" ? `${fmtNum(90 + safeT * 0.5, 1)}°` : `${fmtNum(s2, 1)} m`}
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="text-2xs text-subtle">
            {mode === "clock"
              ? "两针夹角 θ"
              : mode === "chase" || (mode === "ring" && ringDir === "same")
                ? "路程差 |S₁ − S₂|"
                : "路程和 S₁ + S₂"}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold num text-ink">
            {mode === "clock"
              ? `${fmtNum(Math.min(Math.abs(90 - 5.5 * safeT), 360 - Math.abs(90 - 5.5 * safeT)), 1)}°`
              : mode === "chase" || (mode === "ring" && ringDir === "same")
                ? `${fmtNum(Math.abs(s1 - s2), 1)} m`
                : `${fmtNum(s1 + s2, 1)} m`}
          </p>
        </div>
        <div className="rounded-control border border-warning/40 bg-warning-soft/35 p-2.5">
          <p className="text-2xs text-subtle">
            {mode === "chase"
              ? "追上状态"
              : mode === "ring" && ringDir === "same"
                ? "已套圈次数 n"
                : mode === "boat"
                  ? "抵达状态"
                  : mode === "clock"
                    ? "重合状态"
                    : "已相遇次数 n"}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold num text-warning">
            {mode === "chase"
              ? encounterCount > 0
                ? "已追上 ✓"
                : `还差 ${fmtNum(Math.max(0, dist - (s1 - s2)), 1)} m`
              : mode === "clock"
                ? encounterCount > 0
                  ? "已重合 ✓"
                  : "追及中"
                : mode === "boat"
                  ? encounterCount === 2
                    ? "全部到达 ✓"
                    : encounterCount === 1
                      ? "顺水已到"
                      : "航行中"
                  : `${encounterCount} 次`}
          </p>
        </div>
      </div>

      <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-xs leading-5">
        <span className="font-semibold text-ink">{formulaTitle}公式：</span>
        <span className="font-mono num text-muted">{formulaText}</span>
      </div>
    </section>
  );
}
