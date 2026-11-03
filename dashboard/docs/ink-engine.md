# 笔迹内核（ink engine）

> M20.8 起，速算草稿与教程/题卡批注共用同一套笔迹口径。
> 参数对齐 `learn.shanganla.vip` 的 `hc-canvas`（逆向记录见
> `docs/evidence/m20-8/README.md`）。

## 1. 文件

| 文件 | 职责 |
|---|---|
| `apps/web/src/lib/annotation/ink.ts` | 纯函数内核：坐标归一化、轮廓 → SVG path、抽稀、橡皮命中、迁移 |
| `apps/web/src/lib/annotation/ink-settings.ts` | 笔触参数（类型/默认值/范围/校验/换算），不碰 DOM |
| `apps/web/src/components/ink/ink-settings.tsx` | 参数抽屉 + `useInkSettings()`（localStorage `kg:ink:settings:v1`） |
| `apps/web/src/components/suansuan/scratch-pad.tsx` | 速算草稿书写面 |
| `apps/web/src/components/tutorial/annotation-canvas.tsx` | 教程题卡批注书写面 |

两个书写面都不直接调用 `perfect-freehand`，只调 `buildInkPath(stroke)`。

## 2. 数据格式

```ts
interface TutorialStroke {
  points: [number, number][];   // x/宽、y/宽（y 可 > 1）
  pressures?: number[];         // 0–1，与 points 等长；笔才有
  color: string;
  width: number;                // 线宽 / 卡宽（落笔时 = sizePx / 卡宽）
  version?: 1 | 2;              // 2 = y/宽
  simulated?: boolean;          // true = 速度模拟压感（手指/鼠标）
  options?: InkStrokeOptions;   // M20.8 新笔才有；缺省走 LEGACY
}
```

`options` 在**落笔时**快照，改滑杆只影响之后写的笔：

```ts
{ thinning, smoothing, streamline, taperRatio }
```

- 新笔：`INK_STROKE_OPTIONS_DEFAULT` = `{ .58, .5, .5, 1.25 }`
- 旧笔（无 `options`）：`INK_STROKE_OPTIONS_LEGACY` = `{ .45, .5, .25, 0 }`，
  渲染与 M20.7 之前一致，升级不改旧批注长相。

## 3. 渲染口径

`buildInkPath` 把 0–1 坐标乘 `INK_REFERENCE_WIDTH = 1000`，`size` 同样乘 1000
（必须 ≥ 1，否则会被 perfect-freehand 内部的 `END_NOISE_THRESHOLD = 3` 当噪声裁掉）：

```
size   = stroke.width × 1000
taper  = size × options.taperRatio      // 4px 笔 → 5px 收尖
getStroke(points, { size, thinning, smoothing, streamline,
                    simulatePressure: simulated,
                    start: { cap: true, taper }, end: { cap: true, taper },
                    last: true })
```

轮廓点用二次贝塞尔中点连成 `<path d>`，`fill` 上色（不是 stroke），
所以缩放不糊、任意尺寸都锐利。

| 常量 | 值 | 说明 |
|---|---|---|
| `INK_PEN_SIZE_PX` | 4 | 笔触直径 |
| `INK_TAPER_RATIO` | 1.25 | 收尖长度 / 笔触 |
| `INK_ERASER_SIZE_PX` | 12 | 橡皮直径 |
| `INK_RULED_SPACING_PX` | 28 | 横线间距 |
| `INK_REFERENCE_WIDTH` | 1000 | 路径计算参考宽度 |
| `INK_MIN_POINT_DISTANCE` | 0.5 / 1000 | 只丢重复点 |
| `INK_DECIMATE_TOLERANCE` | 0.8 / 1000 | 抬笔 RDP，≈0.5px |

## 4. 输入管线

- **取点**：CSS 坐标 → `/卡宽` 归一化；`pointerType=pen` 时逐点存
  `clampPressure(event.pressure)`，**不做 EMA、不做预热**。
- **采样**：`[...getCoalescedEvents(), native]`，最小距离去重。
- **实时路径**：rAF 里直接 `path.setAttribute("d", …)`，不触发 React 重渲染；
  `last` 恒 true，抬笔不跳变。
- **抬笔**：RDP 抽稀后入历史栈，`data-ink-stroke` 渲染。
- **笔/掌仲裁**：笔落下时丢弃未提交的掌迹；笔书写期间忽略 touch（速算草稿）；
  批注用 `pen-mode.ts` 记住是否见过笔，见过笔后手指不落墨。
- **橡皮**：`hitTestStroke(point, stroke, radius)` 按折线**线段**距离整笔删除，
  `radius = eraserRadius(卡宽, sizePx) = (12 + sizePx) / 2 / 卡宽`。
- **滚动防护**（M20.9）：书写层常驻 `bindScrollBlock(layer)`（非 passive 的
  `touchstart` / `touchmove` / `dblclick` + `preventDefault`），一笔期间再叠加
  `lockPageScroll()` 在 document 捕获阶段挡住 `touchmove`。手形工具层是
  `pointer-events:none`，不绑监听，滚动照常。只靠 `touch-action:none` 挡不住
  落在画布外的手掌，会表现为「一边写一边屏幕跟着走」。

## 5. 参数抽屉

`InkSettingsButton` 四个滑杆（笔触大小 1–20px / 变细 / 平滑 / 流畅）+ 恢复默认，
写 `localStorage["kg:ink:settings:v1"]`，两个书写面共享。
首帧用默认值，挂载后再读，避免 SSR/CSR 不一致；读写失败（隐私模式）静默回落默认。

## 6. 兼容与边界

- 旧批注（v1 `y/height`）先 `prepareStrokes` → `migrateStroke` 迁到 v2，再渲染。
- 旧笔没有 `options`，不会被新参数重排。
- `preserveAspectRatio="none"` + `viewBox` 高度跟随 `height/width`，旋转不拉伸。
- `decimateStroke` 会带上 `options` 与 `pressures`，不会丢参数。

## 7. 验证

```bash
cd dashboard
node --test scripts/lib/annotation.test.ts   # 20 条：钳制/口径/换算/命中/路径/迁移
npm run verify -- --only=WEB-07               # 收尖口径 + 标记 + 工具栏 aria
npm run e2e:suansuan -- --base=http://127.0.0.1:3108 --out=/tmp/e2e.json
```

真机（iPad + Apple Pencil）仍需人工确认：起收笔收尖、粗细随压、抬笔不跳、
长笔画不掉帧、手掌误触、橡皮命中。
