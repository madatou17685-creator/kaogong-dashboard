---
name: interactive-math-motion-lab
description: >-
  Builds or upgrades 2D interactive math coordinate planes, vector step-by-step
  SVG animations, and interactive logic/decision trees for Xingce and Shenlun
  tutorials using Mafs, GSAP (or Motion + Anime.js as MIT fallback), React Flow,
  and Rough.js. Use this skill when creating or refactoring 2D visual labs under
  `dashboard/apps/web/src/components/tutorial/blocks/`.
---

# Interactive Math & Motion Lab（2D 数学坐标、矢量步进动画与逻辑树）

> `dashboard/apps/web` 已安装 `mafs`、`gsap` 与 `roughjs`；如需新增其他第三方包（如 `@xyflow/react`）先向用户确认，且务必确认未打破 `UI-05`（阅读器首屏未压缩 JS `≤ 900KB`）与零外部 CDN 约束。

## 1. 技术选型分工矩阵

| 场景 | 首选库 | 典型教具示例 |
|---|---|---|
| 数学坐标系、几何构型、函数/运动学曲线、杠杆数轴 | `mafs` | 行程相遇追及曲线（`sl-travel-sandbox`）、几何模型（`sl-geo-models`）、盐水杠杆（`zlx-saltwater-lever`）、力学与电路（`kt-physics-lab`） |
| SVG 一笔画走线、旋转/翻转、16 宫格分层位移、多步推演时间线 | `gsap`（DrawSVG / MorphSVG / Flip）；纯 MIT 备选 `motion` + `animejs` | 一笔画奇点与 16 宫格（`tx-stroke-grid-lab`）、几何变换步骤推演 |
| 交互式判定树、思维导图、论证逻辑链、分论点骨架 | `@xyflow/react`（React Flow） | `decision-tree-3x3`、`pd-logic-chain`、`pd-argument-causal` |
| 手绘纸感辅助图形（按需） | `roughjs` | 线稿示意、草图风坐标辅助线 |

**必须提供的播控条（GSAP / Motion 时间线）**：播放 / 暂停 / 上一步 / 下一步 / 可拖动 `seek` 进度条 / 重播，并同步显示当前步骤编号与一句话说明（数字加 `.num`）。

## 2. 明确禁用与架构红线

- **禁止引入**：Proton（粒子烟花）、Lottie、Two.js。
- **禁止替换笔迹内核**：手写批注与速算草稿必须继续沿用原生 `ink-engine`（[ink-engine.md](../../../dashboard/docs/ink-engine.md) / [ink.ts](../../../dashboard/apps/web/src/lib/annotation/ink.ts)）。
- **禁止剧透盲测池**：教具示例数据、滑杆预设与步骤演示不得复用同课计分盲测池原题或精确答案。

## 3. React 19 Compiler、双主题、减动效与前端门禁

具体代码模板见 [references/library-integration-patterns.md](./references/library-integration-patterns.md)。

1. **React 19 Compiler 规则**：
   - 禁止在 render 函数体内读写 `ref.current` 或原地 mutate props / state。
   - GSAP 时间线必须在 `useEffect` 内通过 `gsap.context()` 创建并在 cleanup 调用 `ctx.revert()`；通过 `npm run lint`（0 error / 0 warning）。
2. **声明式双主题令牌**：
   - Mafs、SVG、React Flow 与 Rough.js 配色全部引用 `globals.css` CSS 变量（`--canvas`、`--surface`、`--surface-2`、`--ink`、`--muted`、`--line-strong`、`--accent`、`--mark`、`--riso-coral`、`--riso-mint`、`--riso-butter`）。
   - 禁止 `bg-[#...]`、裸 `bg-white`、`shadow-lg`、`backdrop-blur-*`、`rounded-xl`、`rounded-[8px]`；数字统一 `.num`。
3. **`prefersReducedMotion()` 离散步进降级**：
   - 统一调用 [motion.ts](../../../dashboard/apps/web/src/lib/motion.ts) 的 `prefersReducedMotion()`。
   - 开启减动效时关闭连续补间与自动播放循环；「播放 / 上一步 / 下一步 / `seek`」改为直接跳至对应关键帧静态状态；CSS 过渡附加 `motion-reduce:transition-none`。
4. **门禁与窄屏触控**：
   - `UI-01`：全站 `0` 处 `outline-none`（特别排查 `@xyflow/react` 自定义节点、边、手柄及 `<input type="range">`）。
   - `UI-05`：所有教具组件必须经 [visual-lab-block.tsx](../../../dashboard/apps/web/src/components/tutorial/blocks/visual-lab-block.tsx) 使用 `next/dynamic(..., { ssr: false })` 懒加载。
   - `UI-06`：`behavior: "smooth"` 仅限 `lib/motion.ts`。
   - 粗指针触控目标 `≥ 44×44px`（必要时加 `.tap-expand`）；`390px` 窄屏下避免 React Flow 滚轮/拖拽劫持整页纵滑（默认锁画布平移或提供垂直折叠步骤列表降级视图）。

## 4. 接入与验收命令

1. 接入流程：[raw-types.ts](../../../dashboard/packages/tutorial/src/raw-types.ts)（扩展 `VisualLabKind`）→ 对应课程 `*-enrichments.ts` / `*-drills.ts` → `npm run tutorial:ir` → [visual-lab-block.tsx](../../../dashboard/apps/web/src/components/tutorial/blocks/visual-lab-block.tsx) 动态导入。
2. 验收命令（在 `dashboard/` 下运行）：

```bash
npm run lint
npm run typecheck
npm run check:visual-tokens
npm run build
npm run verify -- --only=UI,IR,WB
npm run check:tutorial-responsive -- --tutorial <key> --pages <pageIds> --viewports 390,768,1440
npm run a11y:touch
```

3. 核查 `dashboard/apps/web/.next/diagnostics/route-bundle-stats.json` 中阅读器路由首屏 JS `≤ 900KB`。
