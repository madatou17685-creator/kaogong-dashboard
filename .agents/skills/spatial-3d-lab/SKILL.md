---
name: spatial-3d-lab
description: >-
  Builds or upgrades 3D spatial-reasoning interactive labs for the `tuxing`
  Chapter 6 lessons (6.1 cube-net folding, 6.4 orthographic three-views,
  6.5 free-plane cross-sections, 6.6 3D assembly) using Three.js, React Three
  Fiber v9, drei, and optional `three-bvh-csg`. Use this skill when adding or
  refactoring 3D visual labs under `dashboard/apps/web/src/components/tutorial/blocks/`.
---

# Spatial 3D Lab（图形推理第 6 讲空间 3D 教具）

> `dashboard/apps/web` 已安装 `three`、`@react-three/fiber` 与 `@react-three/drei`（若需引入 `three-bvh-csg` 等其他新依赖，先向用户确认）。所有重型 3D 组件必须严格懒加载以守住 `UI-05`（阅读器首屏未压缩 JS `≤ 900KB`）。

## 1. 目标课节与教具映射

对应 [outline.json](../../../dashboard/content/tuxing/outline.json) 与 [tuxing-drills.ts](../../../dashboard/packages/tutorial/src/ir/tuxing-drills.ts)：

| 课节 ID | 课节 | 现有 / 扩展 `VisualLabKind` | 核心交互 |
|---|---|---|---|
| `tuxing-c6-p1` / `tuxing-c6-p2` | 6.1 六面体相对面与箭头法 / 6.2 公共边与公共点 | 升级 `cube-net` | 1-4-1、2-3-1、2-2-2、3-3 展开图渐进折叠（`t ∈ [0, 1]`）；高亮相对面、公共边/公共点与随面同步旋转的箭头基准面 |
| `tuxing-c6-p4` | 6.4 三视图 | `ortho-views` | 正交相机一键切主/俯/左视图；演示「可见画实线、遮挡不画线」与「曲面正侧投影变直线」 |
| `tuxing-c6-p5` | 6.5 截面图 | 升级 `cross-section` | 正方体 / 圆柱 / 圆锥 / 棱柱 / 组合体自由切刀平面（俯仰/旋转/平移）；实时 2D 截面轮廓投影 + 合法/非法截面判定 |
| `tuxing-c6-p6` | 6.6 立体拼合 | 新增 `solid-assembly` | 多体素 / 模块 3D 旋转拼接、分离爆炸视图滑杆、凹凸咬合与占位冲突校验 |

**教研红线**：教具内置预设与几何模型不得复用同课计分盲测池原题图形与答案（零剧透）。

## 2. 技术栈与代码分割接入

- **推荐栈**：`three` + `@react-three/fiber@^9`（对齐 React 19.3）+ `@react-three/drei`；自由截面布尔切割按需配 `three-bvh-csg`。**严禁**加载外部 HDRI / 贴图 / CDN 资源（离线本机闭环）。
- **4 步接入流程**：
  1. 在 [raw-types.ts](../../../dashboard/packages/tutorial/src/raw-types.ts) 的 `VisualLabKind` 联合类型中声明新 `labKind`（升级现有 `cube-net` / `cross-section` 可跳过）。
  2. 在 [tuxing-drills.ts](../../../dashboard/packages/tutorial/src/ir/tuxing-drills.ts) 对应课节挂载 `makeVisualLab(...)`。
  3. 在 `dashboard/` 运行 `npm run tutorial:ir` 重新生成 `content/.ir/`。
  4. 在 [visual-lab-block.tsx](../../../dashboard/apps/web/src/components/tutorial/blocks/visual-lab-block.tsx) 通过 `next/dynamic(() => import(...), { ssr: false, loading: ... })` 懒加载 3D 组件，**严禁**在阅读器主链路或共享桶文件静态 import `three` / `@react-three/*`。

## 3. Risograph 3D 美学、渐进折叠与降级兜底

具体代码模板见 [references/risograph-3d-recipes.md](./references/risograph-3d-recipes.md)。

- **扁平纯色 + 墨线框**：使用 `meshBasicMaterial`（或扁平无高光材质）+ `@react-three/drei` `<Edges>` 绘制深靛（浅色 `#1e1b3a`）/ 象牙（深色 `#faf4e8`）轮廓墨线，避免塑料反光与玻璃拟态。
- **双主题实时同步**：监听 `<html class="dark">` 变更（`MutationObserver` 或 `next-themes` `resolvedTheme`），切换画布底色、面色与墨线色；外层容器遵守 `dashboard/apps/web/DESIGN.md` 与 `check:visual-tokens`（禁 `bg-[#...]`、裸 `bg-white`、`shadow-lg`、`backdrop-blur-*`）。
- **Mathigon 式渐进折叠**：参考 `mathigon/textbooks` 的 `polyhedra` 铰链树思路，以父面→子面嵌套 `<group>` 沿公共边放置 pivot，用单一折叠进度 `t ∈ [0, 1]` 驱动绕铰链轴旋转 `t * Math.PI / 2`，确保面内箭头/斜线刚体随面同步旋转且无穿模；同时提供滑杆与离散档位按钮（展开 / 半折 / 闭合）。
- **减动效与 WebGL 兜底**：
  - 调用 `prefersReducedMotion()`（[motion.ts](../../../dashboard/apps/web/src/lib/motion.ts)）：为 `true` 时关闭自动旋转与弹性补间，所有角度/视角切换改为离散直跳。
  - 在挂载 `<Canvas>` 前探测 WebGL 可用性，并包裹 ErrorBoundary + `webglcontextlost` 监听；不可用或上下文丢失时平滑回退到 2D SVG 兜底视图（沿用 `tuxing-visual-lab.tsx` 风格）。

## 4. iPad 触控、响应式与显存管理

- **触控隔离**：画布容器设置 `touch-action: none` 与 `overscroll-behavior: contain`，画布四周保留可纵向滚动的安全留白；视角/折叠/切刀按钮提供等效点按控制，避免手机与 iPad 端锁死页面滚动。
- **触控热区与焦点**：独立按钮、切换 Tab 与滑杆在粗指针下保持 `≥ 44×44px`（必要时用 `.tap-expand`），零 `outline-none`（`UI-01`），所有角度/坐标/计数数字加 `.num`。
- **按需渲染与清理**：优先 `frameloop="demand"` 配合 `invalidate()`；组件卸载及每次 `three-bvh-csg` 重算后显式调用 `.dispose()` 释放 `BufferGeometry` / `Material` / `Texture`。

## 5. 验收清单

在 `dashboard/` 下执行：

```bash
npm run lint
npm run typecheck
npm run check:visual-tokens
npm run build
npm run verify -- --only=UI
```

附加检查：
1. 核查 `dashboard/apps/web/.next/diagnostics/route-bundle-stats.json` 中 `/tutorials/[tutorialKey]/[pageId]` 的 `firstLoadUncompressedJsBytes` `≤ 900KB`，确认 Three.js 仅在动态分片中按需加载。
2. 响应式与触控（起好服务后执行）：
   ```bash
   npm run check:tutorial-responsive -- --tutorial tuxing --pages tuxing-c6-p1,tuxing-c6-p4,tuxing-c6-p5,tuxing-c6-p6 --viewports 390,768,1440
   npm run a11y:touch
   ```
3. 人工切换浅色/深色主题、模拟 `prefers-reduced-motion: reduce` 与 WebGL 不可用兜底态，确认画布无闪烁、无报错、2D 兜底可用。
