# ADR 0002：手写内核换成 canvas 圆点链（M21）

- 状态：已采纳（2026-11-04）
- 影响范围：`/suansuan/drill` 手写草稿、教程逐题批注
- 取代：M20.8 的 perfect-freehand + SVG 方案

## 背景

iPad + Apple Pencil 上书写有三个症状：**笔尖滞后、笔画抖动、长笔画卡顿**。
M20.7/M20.8 在 perfect-freehand 上调了两轮参数（thinning / streamline / 抽稀 / 压感），
症状只是变轻，没有消失。

## 决定

把实时渲染层换成 **Canvas2D 圆点链增量内核**，逐行移植粉笔题库
`spa.fenbi.com/ti` 的 `draftDirective`。

## 依据（静态取证）

题库是 Angular 应用，入口 `/ti/` → `main-EQSGLSNZ.js` → `exam` 路由 →
`chunk-N2V7E7Y7.js` → 懒加载 `chunk-FWKDECJ2.js`（604,352 B）。
手柄在 `draftDirective` / `app-draft`：

| 项 | 取值 |
|---|---|
| 画布 | `canvas.width = getBoundingClientRect().width`（**1x，不乘 DPR**） |
| 事件 | `pointerdown/move/out/up/cancel`；`touchstart/contextmenu/selectstart` 全部 preventDefault |
| 多指 | 记 `pointerEventId`；换来路不同的 pointerId 即重置当前笔 |
| 坐标 | `(clientX - rect.left) * canvas.width / rect.width`，**不裁剪** |
| 曲线 | uniform Catmull-Rom（tension 0），每次只画 `p1→p2` 一段 |
| 采样 | `step = 1 / (ceil(|dx|+|dy|) * 20)`；曼哈顿位移 ≥1px 才落点 |
| 点 | `arc(x-r, y-r, r)`；r=1 实心 + r=2 的 10% 光晕，先晕后实 |
| 线宽 | `clamp(pressure*0.4, 2, 4)`，压感恒 0–1 → **恒等于 2px** |
| 收尾 | 一段内 ≤2 点 → `fill()`，否则 `stroke()`（慢写实、快划细） |
| 端点 | 起笔 unshift、收笔 push 一个外推点（`getExtraPoint`） |
| 橡皮 | `clearRect` 圆骨架，半径 `0.016*1024/2 = 8.192px`，沿折线每 10px 采样 |
| 抽稀 | **无** |
| 位置滤波 | **无** |

REA 静态分析：`analyze_javascript_application`（evidence `ev_ba977bad…`）解析该 chunk
106,441 个 AST 节点、0 parse failure。

## 为什么这样就不抖/不卡

1. **增量绘制**：每个 `pointermove` 只画新到达的一段，已画部分永不重绘。
   perfect-freehand 是「每帧重算整条轮廓 + 重建整条 `<path d>`」，成本随笔画长度线性增长。
2. **零位置滤波**：没有 streamline/EMA，笔尖不滞后。
3. **零抽稀**：落笔即所见，抬笔不改形状（旧方案 RDP 会在抬笔瞬间改形状）。
4. **同步绘制**：在 pointermove 里直接画，不排 rAF，少一帧延迟。
5. **1x 画布**：位图被浏览器放大，边缘天然柔和——这是「像钢笔」的一半观感。

## 与旧方案的差异（有意保留）

- **数据契约不变**：仍是 `x/宽、y/宽` 归一化 + `width`，所以换宽/旋转不拉伸，
  旧笔迹照常渲染（旧笔 `width=4px` 会按 4px 画，不做静默改样式）。
- **橡皮从「整笔删除」改成「像素擦除」**：橡皮笔以 `kind:"erase"` 进历史栈，
  undo/redo 通过「清屏 + 从头重放」还原擦除顺序（粉笔同款）。
- **参数面板只留「笔触大小」**：粉笔的线宽与压感无关，`变细/平滑/流畅` 是
  perfect-freehand 时代的参数，留着只会误导。`kg:ink:settings:v2` 只存 `sizePx`，
  读 v1 时多余字段直接忽略。

## 已知偏差

1. **单笔点数安全阀 6000**：粉笔无上限。我们的批注落 localStorage（约 5MB），
   一串超长涂鸦会让写入静默失败。只在超过上限时等距抽样，正常书写不触发。
2. **`ctx.lineWidth` 固定 0.4**：粉笔里这个值由 `drawLine` 顺手写入并一直沿用
   （首笔之前是默认 1）。我们显式写成 0.4，让首笔和后续笔一致。
3. **`pointerup` 丢失的自愈**：粉笔靠「换 pointerId 即重置」；我们保留「第二根手指
   不抢笔」的掌迹策略，额外加 1200ms 僵死超时，避免一次丢失的 pointerup 把
   草稿板永久锁死。
4. **`requestAnimationFrame` 仍用于「展开时滚到视口」**，不在绘制路径上。

## 后续

- `perfect-freehand` 依赖已不再被引用，待依赖整理时移除（本轮不动 lockfile）。
- `annotation-canvas` 的橡皮仍是整笔删除？否——已同为像素擦除。
- 若真机仍觉「笔画偏细」，只需调 `INK_DOT_DIAMETER_PX`；不要改回轮廓方案。
