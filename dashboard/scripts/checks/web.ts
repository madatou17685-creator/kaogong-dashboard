import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import {
  INK_REFERENCE_WIDTH,
  migrateStroke,
  sanitizeStrokes,
} from "../../apps/web/src/lib/annotation/ink.ts";
import {
  INK_DOT_DIAMETER_PX,
  INK_DOT_STEP_PX,
  INK_DOTS_PER_PX,
  INK_HALO_ALPHA,
  paintIncremental,
  type InkContext,
} from "../../apps/web/src/lib/annotation/ink-canvas.ts";
import type { TutorialStroke } from "../../apps/web/src/lib/annotation/ink.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const WEB_DIR = path.join(PROJECT_ROOT, "apps/web");
const SRC_DIR = path.join(WEB_DIR, "src");

interface PackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function rel(absPath: string): string {
  return path.relative(PROJECT_ROOT, absPath);
}

function readPackageJson(): PackageJson {
  return JSON.parse(
    readFileSync(path.join(WEB_DIR, "package.json"), "utf8"),
  ) as PackageJson;
}

function walkSourceFiles(dir: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;

    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkSourceFiles(full));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))
    ) {
      files.push(full);
    }
  }

  return files;
}

function ok(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(detail: string, repro: string): CheckResult {
  return { ok: false, detail, repro };
}

export const webGroup: CheckGroup = {
  prefix: "WEB",
  label: "Web 本地访问边界（静态）",
  checks: [
    {
      id: "WEB-01",
      name: "dev/start 绑定 127.0.0.1 与固定端口（3107 / 3108）",
      run: async () => {
        const pkg = readPackageJson();
        const dev = pkg.scripts?.dev ?? "";
        const start = pkg.scripts?.start ?? "";
        const devOk =
          dev.includes("-H 127.0.0.1") && dev.includes("-p 3107");
        const startOk =
          start.includes("-H 127.0.0.1") && start.includes("-p 3108");

        if (devOk && startOk) {
          return ok(`dev="${dev}"；start="${start}"`);
        }
        return fail(
          `dev=${devOk ? "ok" : `"${dev}"`}；start=${startOk ? "ok" : `"${start}"`}`,
          'grep -nE \'"dev"|"start"\' apps/web/package.json',
        );
      },
    },
    {
      id: "WEB-02",
      name: "无 proxy/middleware/login/auth 残留",
      run: async () => {
        const paths = [
          "src/proxy.ts",
          "src/middleware.ts",
          "src/app/login",
          "src/app/(auth)",
        ].map((p) => path.join(WEB_DIR, p));
        const found = paths.filter(existsSync);

        if (found.length === 0) {
          return ok("proxy.ts / middleware.ts / login / (auth) 均不存在");
        }
        return fail(
          `发现：${found.map(rel).join(", ")}`,
          `ls -ld ${found.map(rel).map((p) => `'${p}'`).join(" ")}`,
        );
      },
    },
    {
      id: "WEB-03",
      name: "无 jose / next-auth / bcrypt",
      run: async () => {
        const pkg = readPackageJson();
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        const forbidden = ["jose", "next-auth", "bcrypt"];
        const found = forbidden.filter((name) =>
          Object.hasOwn(deps, name),
        );

        if (found.length === 0) {
          return ok("dependencies / devDependencies 无认证依赖");
        }
        return fail(
          `发现：${found.join(", ")}`,
          'grep -nE \'"(jose|next-auth|bcrypt)"\' apps/web/package.json',
        );
      },
    },
    {
      id: "WEB-04",
      name: "lib/db.ts 是 server-only 且使用 openReader",
      run: async () => {
        const file = path.join(SRC_DIR, "lib/db.ts");
        const text = existsSync(file) ? readFileSync(file, "utf8") : "";
        const hasServerOnly = text.includes('import "server-only"');
        const hasOpenReader = text.includes("openReader(");

        if (hasServerOnly && hasOpenReader) {
          return ok('包含 import "server-only" 与 openReader(');
        }
        return fail(
          `server-only=${hasServerOnly}；openReader=${hasOpenReader}`,
          "grep -nE 'server-only|openReader\\(' apps/web/src/lib/db.ts",
        );
      },
    },
    {
      id: "WEB-05",
      name: "openReader 只在 lib/db.ts 出现",
      run: async () => {
        const expected = path.join(SRC_DIR, "lib/db.ts");
        const hits = walkSourceFiles(SRC_DIR).filter((file) =>
          readFileSync(file, "utf8").includes("openReader("),
        );

        if (hits.length === 1 && hits[0] === expected) {
          return ok(`仅 ${rel(expected)}（1 处）`);
        }
        return fail(
          hits.length === 0
            ? "没有找到 openReader("
            : `命中：${hits.map(rel).join(", ")}`,
          'grep -rn "openReader(" apps/web/src --include=\'*.ts\' --include=\'*.tsx\'',
        );
      },
    },
    {
      id: "WEB-06",
      name: "关键页面 + health 路由存在",
      run: async () => {
        const required = [
          "src/app/(dashboard)/overview/page.tsx",
          "src/app/(dashboard)/trend/page.tsx",
          "src/app/(dashboard)/modules/page.tsx",
          "src/app/(dashboard)/modules/[module]/page.tsx",
          "src/app/(dashboard)/sessions/page.tsx",
          "src/app/(dashboard)/speed/page.tsx",
          "src/app/(dashboard)/errors/page.tsx",
          "src/app/(dashboard)/plan/page.tsx",
          "src/app/(dashboard)/settings/page.tsx",
          "src/app/api/health/route.ts",
        ];
        const missing = required.filter(
          (p) => !existsSync(path.join(WEB_DIR, p)),
        );

        if (missing.length === 0) {
          return ok(`${required.length}/${required.length} 个文件存在`);
        }
        return fail(
          `缺失：${missing.join(", ")}`,
          `ls -l ${missing.map((p) => `'apps/web/${p}'`).join(" ")}`,
        );
      },
    },
    {
      id: "WEB-07",
      name: "批注笔迹内核（1000 参考单位 / v1 迁移 / sanitize / canvas 增量）",
      run: async () => {
        const legacy = migrateStroke(
          {
            points: [
              [0.5, 0.5],
              [0.6, 0.6],
            ],
            color: "#2DD4BF",
            width: 0.004,
          },
          2,
        );
        const sanitized = sanitizeStrokes([
          {
            points: [
              [0.1, 0.2],
              [Number.NaN, 0.3],
            ],
            color: "#2DD4BF",
            width: 0.004,
          },
          { points: [], color: "#2DD4BF", width: 0.004 },
          { points: [[0.2, 0.2]], color: "#2DD4BF", width: 0 },
          {
            points: [
              [0.3, 0.4],
              [0.5, 0.6],
            ],
            pressures: [0.4],
            color: "#2DD4BF",
            width: 0.004,
          },
          {
            points: [
              [0.1, 0.1],
              [0.2, 0.2],
            ],
            color: "#2DD4BF",
            width: 0.004,
            kind: "erase",
          },
        ]);

        // 录制用假 ctx：验证「先光晕后实心」「点间距 ≥1px」「增量只留尾部 3 点」
        interface Op {
          kind: string;
          x: number;
          y: number;
          radius: number;
          alpha: number;
        }
        const ops: Op[] = [];
        const fake: InkContext = {
          strokeStyle: "",
          fillStyle: "",
          lineWidth: 1,
          lineCap: "round",
          lineJoin: "round",
          beginPath() {
            ops.push({ kind: "begin", x: 0, y: 0, radius: 0, alpha: 0 });
          },
          arc(x, y, radius) {
            const match = /,([0-9.]+)\)$/.exec(String(fake.strokeStyle));
            ops.push({
              kind: "arc",
              x,
              y,
              radius,
              alpha: match ? Number(match[1]) : Number.NaN,
            });
          },
          fill() {
            ops.push({ kind: "fill", x: 0, y: 0, radius: 0, alpha: 0 });
          },
          stroke() {
            ops.push({ kind: "stroke", x: 0, y: 0, radius: 0, alpha: 0 });
          },
          moveTo() {},
          lineTo() {},
          clearRect() {},
        };
        const live = [
          { x: 0, y: 0, pressure: 0.5 },
          { x: 5, y: 1, pressure: 0.5 },
          { x: 10, y: 4, pressure: 0.5 },
          { x: 15, y: 9, pressure: 0.5 },
          { x: 20, y: 16, pressure: 0.5 },
        ];
        paintIncremental(fake, live, { red: 1, green: 2, blue: 3 });

        // 每段曲线单独 beginPath：间距只能在同一 pass 内比较，不能跨段
        const passes: Op[][] = [];
        let current: Op[] = [];
        for (const op of ops) {
          if (op.kind === "begin") {
            current = [];
            passes.push(current);
            continue;
          }
          if (op.kind === "arc") current.push(op);
        }
        const arcs = passes.flat();
        const ghostArcs = arcs.filter((op) => Math.abs(op.alpha - 0.1) < 1e-9);
        const solidArcs = arcs.filter((op) => Math.abs(op.alpha - 1) < 1e-9);
        const ghostPassIndex = ops.findIndex(
          (op) => op.kind === "arc" && Math.abs(op.alpha - 0.1) < 1e-9,
        );
        const solidPassIndex = ops.findIndex(
          (op) => op.kind === "arc" && Math.abs(op.alpha - 1) < 1e-9,
        );
        // 同一个 pass 内相邻落点的曼哈顿间距必须 ≥1px（阈值本身就是 1）
        const spacingOk = (list: Op[]): boolean => {
          for (let index = 1; index < list.length; index += 1) {
            const prev = list[index - 1];
            const next = list[index];
            if (!prev || !next) return false;
            if (Math.abs(prev.x - next.x) + Math.abs(prev.y - next.y) < 1) {
              return false;
            }
          }
          return true;
        };
        const constOk =
          INK_DOT_DIAMETER_PX === 2 &&
          INK_HALO_ALPHA === 0.1 &&
          INK_DOTS_PER_PX === 20 &&
          INK_DOT_STEP_PX === 1;
        const engineOk =
          live.length === 3 &&
          ghostArcs.length > 0 &&
          solidArcs.length > 0 &&
          ghostPassIndex >= 0 &&
          solidPassIndex > ghostPassIndex &&
          ghostArcs.every((op) => Math.abs(op.radius - 2) < 1e-9) &&
          solidArcs.every((op) => Math.abs(op.radius - 1) < 1e-9) &&
          passes.every((pass) => spacingOk(pass));

        const canvasPath = path.join(
          SRC_DIR,
          "components/tutorial/annotation-canvas.tsx",
        );
        const toolbarPath = path.join(
          SRC_DIR,
          "components/tutorial/annotation-toolbar.tsx",
        );
        const canvas = existsSync(canvasPath)
          ? readFileSync(canvasPath, "utf8")
          : "";
        const toolbar = existsSync(toolbarPath)
          ? readFileSync(toolbarPath, "utf8")
          : "";

        const migrateOk =
          legacy.version === 2 &&
          legacy.points[0]?.[1] === 1 &&
          legacy.simulated === true;
        const sanitizeOk =
          sanitized.length === 3 &&
          sanitized[0]?.points.length === 1 &&
          sanitized[1]?.pressures === undefined &&
          sanitized[2]?.kind === "erase";
        const referenceOk = INK_REFERENCE_WIDTH === 1000;
        const noStringify =
          canvas.length > 0 &&
          !canvas.includes("savedKey") &&
          !canvas.includes("JSON.stringify(");
        // M20.9：书写时页面不能被触摸滚走
        const scrollOk =
          canvas.includes("bindScrollBlock") &&
          canvas.includes("lockPageScroll");
        // M21：实时层必须走 canvas 增量内核，不能再回到 SVG 全量重算
        const markersOk =
          canvas.includes("data-ink-canvas") &&
          canvas.includes("paintIncremental") &&
          canvas.includes("eraseAlong") &&
          !canvas.includes("buildInkPath") &&
          !canvas.includes("requestAnimationFrame");
        const toolbarOk =
          toolbar.includes('role="toolbar"') &&
          toolbar.includes('aria-label="批注工具"');

        if (
          migrateOk &&
          sanitizeOk &&
          referenceOk &&
          constOk &&
          engineOk &&
          scrollOk &&
          noStringify &&
          markersOk &&
          toolbarOk
        ) {
          return ok(
            `v1→v2 y=1；sanitize 2 笔；左侧同步 ${live.length} 点；` +
              `光晕 ${ghostArcs.length} 点 / 实心 ${solidArcs.length} 点，先晕后实；` +
              "点距 ≥1px；橡皮可重放；canvas 增量 + 无 rAF；工具栏 aria 齐全",
          );
        }
        return fail(
          `migrate=${migrateOk}；sanitize=${sanitizeOk}；` +
            `ref=${referenceOk}；const=${constOk}；engine=${engineOk}` +
            `(${live.length}/${ghostArcs.length}/${solidArcs.length})；` +
            `scroll=${scrollOk}；noStringify=${noStringify}；markers=${markersOk}；toolbar=${toolbarOk}`,
          "npm run verify -- --only=WEB-07",
        );
      },
    },
    {
      id: "WEB-08",
      name: "总览/计划/申论首页行动链顺序与 Top5 可行动",
      run: async () => {
        const overviewFile = path.join(
          SRC_DIR,
          "app/(dashboard)/overview/page.tsx",
        );
        const planFile = path.join(SRC_DIR, "app/(dashboard)/plan/page.tsx");
        const hubFile = path.join(SRC_DIR, "components/shenlun/shenlun-home-view.tsx");
        const scoreBoardFile = path.join(
          SRC_DIR,
          "components/score-board.tsx",
        );
        const files = [overviewFile, planFile, hubFile, scoreBoardFile];
        const missing = files.filter((file) => !existsSync(file));
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "ls 'apps/web/src/app/(dashboard)/overview/page.tsx'",
          );
        }

        const overview = readFileSync(overviewFile, "utf8");
        const plan = readFileSync(planFile, "utf8");
        const hub = readFileSync(hubFile, "utf8");
        const scoreBoard = readFileSync(scoreBoardFile, "utf8");

        const boardIndex = overview.indexOf("<ScoreBoard");
        const chartIndex = overview.indexOf('title="近 30 天题量与正确率"');
        const overviewOrder =
          boardIndex >= 0 &&
          boardIndex < chartIndex &&
          scoreBoard.includes("<TodayActionPanel");

        const topStart = overview.indexOf("{topRoi.map");
        const topEnd = overview.indexOf("</ol>", topStart);
        const topBlock =
          topStart >= 0 && topEnd > topStart
            ? overview.slice(topStart, topEnd)
            : "";
        const topLink =
          topBlock.includes("<Link") &&
          topBlock.includes(
            'href={`/modules/${encodeURIComponent(row.module)}?kp=${row.keypointId}`}',
          );

        const planTodayIndex = plan.indexOf("data-plan-today");
        const planSimulatorIndex = plan.indexOf('title="情景模拟器"');
        const planOrder =
          planTodayIndex >= 0 && planTodayIndex < planSimulatorIndex;

        const hubFocusIndex = hub.indexOf("href={primaryFocus.href}");
        const hubLedgerIndex = hub.indexOf("题型课节过关");
        const hubOrder =
          hubFocusIndex >= 0 &&
          hubLedgerIndex > hubFocusIndex &&
          hub.includes("primaryFocus.cta");

        const okAll = overviewOrder && topLink && planOrder && hubOrder;
        const detail =
          `overviewOrder=${overviewOrder}；topLink=${topLink}；` +
          `planOrder=${planOrder}；hubOrder=${hubOrder}`;

        if (okAll) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-08");
      },
    },
    {
      id: "WEB-09",
      name: "总览双分来源与构成使用动态数据",
      run: async () => {
        const overviewFile = path.join(
          SRC_DIR,
          "app/(dashboard)/overview/page.tsx",
        );
        const compositionFile = path.join(
          SRC_DIR,
          "components/score-composition.tsx",
        );
        const scoreBoardFile = path.join(
          SRC_DIR,
          "components/score-board.tsx",
        );
        if (
          !existsSync(overviewFile) ||
          !existsSync(compositionFile) ||
          !existsSync(scoreBoardFile)
        ) {
          return fail(
            `缺失：${[overviewFile, compositionFile, scoreBoardFile]
              .filter((file) => !existsSync(file))
              .map(rel)
              .join(", ")}`,
            "npm run verify -- --only=WEB-09",
          );
        }

        const overview = readFileSync(overviewFile, "utf8");
        const composition = readFileSync(compositionFile, "utf8");
        const scoreBoard = readFileSync(scoreBoardFile, "utf8");
        const sources = `${overview}\n${scoreBoard}`;
        const usesFormatter = scoreBoard.includes("formatReportSample");
        const usesComposition = scoreBoard.includes("<ScoreComposition");
        const boardWired = overview.includes("<ScoreBoard");
        const hardcoded = ["3,230", "2,305", "225 场", "135 题加权"].filter(
          (needle) => sources.includes(needle),
        );
        const compositionOk =
          composition.includes("data-score-composition") &&
          composition.includes("projection.lines.map") &&
          composition.includes("子项 n=");

        const detail =
          `usesFormatter=${usesFormatter}；usesComposition=${usesComposition}；` +
          `boardWired=${boardWired}；` +
          `hardcoded=${hardcoded.length === 0 ? "none" : hardcoded.join(",")}；` +
          `composition=${compositionOk}`;
        if (
          usesFormatter &&
          usesComposition &&
          boardWired &&
          hardcoded.length === 0 &&
          compositionOk
        ) {
          return ok(detail);
        }
        return fail(detail, "npm run verify -- --only=WEB-09");
      },
    },
    {
      id: "WEB-10",
      name: "无 text-[10px] 正文/控件文字",
      run: async () => {
        const offenders = walkSourceFiles(SRC_DIR).filter(
          (file) =>
            file.endsWith(".tsx") &&
            readFileSync(file, "utf8").includes("text-[10px]"),
        );
        if (offenders.length === 0) {
          return ok("全站 .tsx 无 text-[10px]");
        }
        return fail(
          `命中：${offenders.map(rel).join(", ")}`,
          "grep -rn 'text-\\[10px\\]' apps/web/src --include='*.tsx'",
        );
      },
    },
    {
      id: "WEB-11",
      name: "速度页与顶栏使用真实窗口/新鲜度数据",
      run: async () => {
        const speedFile = path.join(
          SRC_DIR,
          "app/(dashboard)/speed/page.tsx",
        );
        const topbarFile = path.join(SRC_DIR, "components/topbar-meta.tsx");
        const freshnessFile = path.join(SRC_DIR, "lib/freshness.ts");
        const missing = [speedFile, topbarFile, freshnessFile].filter(
          (file) => !existsSync(file),
        );
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-11",
          );
        }

        const speed = readFileSync(speedFile, "utf8");
        const topbar = readFileSync(topbarFile, "utf8");
        const oldCopy = ["全部 125 套", "26 场真题", "26 场真题/模考"].filter(
          (needle) => speed.includes(needle),
        );
        const speedOk = speed.includes("summary.sessionCount");
        const topbarOk =
          topbar.includes("resolveFreshness") &&
          topbar.includes("tone.statusText");

        const detail =
          `oldCopy=${oldCopy.length === 0 ? "none" : oldCopy.join(",")}；` +
          `sessionCount=${speedOk}；freshness=${topbarOk}`;
        if (oldCopy.length === 0 && speedOk && topbarOk) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-11");
      },
    },
    {
      id: "WEB-12",
      name: "设置文案与根级中文 404",
      run: async () => {
        const root404File = path.join(SRC_DIR, "app/not-found.tsx");
        const shared404File = path.join(
          SRC_DIR,
          "components/not-found-content.tsx",
        );
        const examFile = path.join(SRC_DIR, "components/exam-date-form.tsx");
        const settingsFile = path.join(
          SRC_DIR,
          "app/(dashboard)/settings/page.tsx",
        );
        const files = [root404File, shared404File, examFile, settingsFile];
        const missing = files.filter((file) => !existsSync(file));
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-12",
          );
        }

        const root404 = readFileSync(root404File, "utf8");
        const shared404 = readFileSync(shared404File, "utf8");
        const exam = readFileSync(examFile, "utf8");
        const settings = readFileSync(settingsFile, "utf8");
        const examText = exam.replace(/\s+/g, " ");
        const settingsText = settings.replace(/\s+/g, " ");

        const root404Ok =
          root404.includes("NotFoundContent") &&
          shared404.includes("页面不存在") &&
          shared404.includes('href="/overview"') &&
          shared404.includes('href="/sessions"') &&
          shared404.includes("tap-control") &&
          !shared404.includes("This page could not be found");
        const settingsOk =
          examText.includes("6 周静态计划") &&
          !examText.includes("7 周") &&
          !settingsText.includes("等 M5") &&
          !settingsText.includes("本轮不做") &&
          settingsText.includes("功能边界");

        const detail =
          `root404=${root404Ok}；settings=${settingsOk}；` +
          `exam6Weeks=${examText.includes("6 周静态计划")}；` +
          `settingsBoundary=${settingsText.includes("功能边界")}`;
        if (root404Ok && settingsOk) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-12");
      },
    },
    {
      id: "WEB-13",
      name: "子页面 metadata 不重复产品名",
      run: async () => {
        const appDir = path.join(SRC_DIR, "app");
        const layoutFile = path.join(appDir, "layout.tsx");
        const files = walkSourceFiles(appDir).filter(
          (file) => file.endsWith(".tsx") && file !== layoutFile,
        );
        const offenders: string[] = [];
        for (const file of files) {
          const source = readFileSync(file, "utf8");
          const blocks: string[] = [];

          const metaIndex = source.indexOf("export const metadata");
          if (metaIndex >= 0) {
            const end = source.indexOf("};", metaIndex);
            if (end > metaIndex) blocks.push(source.slice(metaIndex, end + 2));
          }

          const genIndex = source.indexOf("generateMetadata");
          if (genIndex >= 0) {
            const start = source.lastIndexOf("export", genIndex);
            const end = source.indexOf("export default", genIndex);
            blocks.push(
              source.slice(
                start >= 0 ? start : genIndex,
                end > genIndex ? end : source.length,
              ),
            );
          }

          if (blocks.some((block) => block.includes("考公仪表盘"))) {
            offenders.push(rel(file));
          }
        }

        if (offenders.length === 0) {
          return ok("子页面 metadata 均只保留页面级 title；产品名由根 layout 模板追加");
        }
        return fail(
          `命中：${offenders.join(", ")}`,
          "npm run verify -- --only=WEB-13",
        );
      },
    },
    {
      id: "WEB-14",
      name: "产品页不写死错题聚类瞬时值",
      run: async () => {
        const planFile = path.join(SRC_DIR, "app/(dashboard)/plan/page.tsx");
        const errorsFile = path.join(
          SRC_DIR,
          "app/(dashboard)/errors/page.tsx",
        );
        const missing = [planFile, errorsFile].filter(
          (file) => !existsSync(file),
        );
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-14",
          );
        }

        const plan = readFileSync(planFile, "utf8");
        const errors = readFileSync(errorsFile, "utf8");
        const hardcoded =
          plan.includes("前后呼应 82") || errors.includes("前后呼应 82");
        const planDynamic =
          plan.includes("pickTopCluster") &&
          plan.includes("topCluster.leafName") &&
          plan.includes("topCluster.n");
        const errorsDynamic =
          errors.includes("formatTopCluster") &&
          errors.includes("data.clusters[0]");

        const detail =
          `hardcoded=${hardcoded}；planDynamic=${planDynamic}；` +
          `errorsDynamic=${errorsDynamic}`;
        if (!hardcoded && planDynamic && errorsDynamic) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-14");
      },
    },
    {
      id: "WEB-15",
      name: "390 今日条目先于双分（单份 TodayActionPanel + order-first）/ 速算下一步先于 KPI",
      run: async () => {
        const overviewFile = path.join(
          SRC_DIR,
          "app/(dashboard)/overview/page.tsx",
        );
        const scoreBoardFile = path.join(
          SRC_DIR,
          "components/score-board.tsx",
        );
        const suansuanFile = path.join(
          SRC_DIR,
          "components/suansuan/suansuan-home.tsx",
        );
        const missing = [overviewFile, scoreBoardFile, suansuanFile].filter(
          (file) => !existsSync(file),
        );
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-15",
          );
        }

        const overview = readFileSync(overviewFile, "utf8");
        const scoreBoard = readFileSync(scoreBoardFile, "utf8");
        const suansuan = readFileSync(suansuanFile, "utf8");

        const noDuplicateCompact = !overview.includes(
          "data-today-action-compact",
        );
        const wiredBoard = overview.includes("<ScoreBoard");
        const singleMobileFirstPanel =
          scoreBoard.includes("<TodayActionPanel") &&
          /className="[^"]*\border-first\b[^"]*\blg:order-last\b[^"]*"[\s\S]*?<TodayActionPanel\b/u.test(
            scoreBoard,
          );
        const mobileFirstAction =
          noDuplicateCompact && wiredBoard && singleMobileFirstPanel;

        const detailsIndex = suansuan.indexOf("题库口径");
        const nextIndex = suansuan.indexOf('title="下一步"');
        const kpiIndex = suansuan.indexOf('label="速算关键指标"');
        const suansuanOrder =
          detailsIndex >= 0 &&
          nextIndex > detailsIndex &&
          kpiIndex > nextIndex;

        const detail =
          `singleMobileFirst=${mobileFirstAction}(noDup=${noDuplicateCompact},orderFirst=${singleMobileFirstPanel})；` +
          `details<next<kpi=${suansuanOrder}`;
        if (mobileFirstAction && suansuanOrder) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-15");
      },
    },
    {
      id: "WEB-16",
      name: "蓝图缺失走专用空态而不是数据库不可用",
      run: async () => {
        const priorityFile = path.join(
          PROJECT_ROOT,
          "packages/db/src/queries/priority.ts",
        );
        const failureFile = path.join(
          SRC_DIR,
          "lib/queries/load-failure.ts",
        );
        const pageFiles = [
          "app/(dashboard)/overview/page.tsx",
          "app/(dashboard)/plan/page.tsx",
          "app/(dashboard)/modules/page.tsx",
          "app/(dashboard)/settings/page.tsx",
        ].map((file) => path.join(SRC_DIR, file));
        const missing = [priorityFile, failureFile, ...pageFiles].filter(
          (file) => !existsSync(file),
        );
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-16",
          );
        }

        const priority = readFileSync(priorityFile, "utf8");
        const failure = readFileSync(failureFile, "utf8");
        const pages = pageFiles.map((file) => readFileSync(file, "utf8"));
        const typedError =
          priority.includes("class NoActiveBlueprintError") &&
          priority.includes("throw new NoActiveBlueprintError");
        const classified =
          failure.includes("NO_ACTIVE_BLUEPRINT") &&
          failure.includes("blueprint-missing");
        const rendered = pages.every((source) =>
          source.includes("BlueprintMissingState"),
        );

        const detail =
          `typedError=${typedError}；classified=${classified}；` +
          `pages=${rendered}`;
        if (typedError && classified && rendered) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-16");
      },
    },
    {
      id: "WEB-17",
      name: "模块考点锚点在内容挂载后主动落位",
      run: async () => {
        const revealFile = path.join(SRC_DIR, "components/hash-reveal.tsx");
        const modulesFile = path.join(
          SRC_DIR,
          "app/(dashboard)/modules/page.tsx",
        );
        const missing = [revealFile, modulesFile].filter(
          (file) => !existsSync(file),
        );
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-17",
          );
        }

        const reveal = readFileSync(revealFile, "utf8");
        const modules = readFileSync(modulesFile, "utf8");
        const component =
          reveal.includes('"use client"') &&
          reveal.includes("scrollIntoView") &&
          reveal.includes("hashchange");
        const mounted =
          modules.includes("<HashReveal") &&
          modules.includes('id="keypoints"');
        const noDoubleOffset = !modules.includes(
          'id="keypoints" className="scroll-mt-20"',
        );

        const detail =
          `component=${component}；mounted=${mounted}；` +
          `noDoubleOffset=${noDoubleOffset}`;
        if (component && mounted && noDoubleOffset) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-17");
      },
    },
    {
      id: "WEB-18",
      name: "P3 空值与语义收尾",
      run: async () => {
        const files = {
          states: path.join(SRC_DIR, "components/states.tsx"),
          drill: path.join(
            SRC_DIR,
            "app/(dashboard)/suansuan/drill/page.tsx",
          ),
          blueprint: path.join(SRC_DIR, "components/blueprint-form.tsx"),
          tutorial: path.join(
            SRC_DIR,
            "components/tutorial/workbench/workbench-home.tsx",
          ),
          session: path.join(
            SRC_DIR,
            "app/(dashboard)/sessions/[id]/page.tsx",
          ),
          touch: path.join(PROJECT_ROOT, "scripts/check-touch-targets.ts"),
        };
        const missing = Object.values(files).filter(
          (file) => !existsSync(file),
        );
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            "npm run verify -- --only=WEB-18",
          );
        }

        const states = readFileSync(files.states, "utf8");
        const drill = readFileSync(files.drill, "utf8");
        const blueprint = readFileSync(files.blueprint, "utf8");
        const tutorial = readFileSync(files.tutorial, "utf8");
        const session = readFileSync(files.session, "utf8");
        const touch = readFileSync(files.touch, "utf8");

        const errorHeading =
          states.includes("titleAs") && drill.includes('titleAs="h1"');
        const noteColumn = blueprint.includes("showNote");
        const clockRow = tutorial.includes(
          "continueTarget.lastVisitedAt !== null",
        );
        const scoreCell = session.includes("hasReportScore");
        const touchRoute = touch.includes("shenlun-q-2026-q1");

        const detail =
          `errorHeading=${errorHeading}；noteColumn=${noteColumn}；` +
          `clockRow=${clockRow}；scoreCell=${scoreCell}；` +
          `touchRoute=${touchRoute}`;
        if (
          errorHeading &&
          noteColumn &&
          clockRow &&
          scoreCell &&
          touchRoute
        ) {
          return ok(detail);
        }
        return fail(detail, "npm run verify -- --only=WEB-18");
      },
    },
    {
      id: "WEB-19",
      name: "模块卡可点 + 模块详情页入口",
      run: async () => {
        const files = {
          detail: path.join(
            WEB_DIR,
            "src/app/(dashboard)/modules/[module]/page.tsx",
          ),
          card: path.join(WEB_DIR, "src/components/module-card.tsx"),
          list: path.join(WEB_DIR, "src/app/(dashboard)/modules/page.tsx"),
        };
        const missing = Object.values(files).filter((file) => !existsSync(file));
        if (missing.length > 0) {
          return fail(
            `缺失：${missing.map(rel).join(", ")}`,
            `ls -l ${missing.map((file) => `'${rel(file)}'`).join(" ")}`,
          );
        }

        const detailSrc = readFileSync(files.detail, "utf8");
        const cardSrc = readFileSync(files.card, "utf8");
        const listSrc = readFileSync(files.list, "utf8");

        const checks: Array<[string, boolean]> = [
          ["详情页 notFound", detailSrc.includes("notFound(")],
          [
            "详情页抽屉",
            detailSrc.includes("KeypointDrawerProvider"),
          ],
          ["详情页 metadata", detailSrc.includes("generateMetadata")],
          ["详情页阻塞动态段", detailSrc.includes("instant = false")],
          [
            "整卡是链接",
            cardSrc.includes("aria-label={`查看${data.module}的考点明细`}") &&
              !cardSrc.includes("after:inset-0"),
          ],
          [
            "去学是兄弟链接",
            cardSrc.includes("absolute right-5 top-5") &&
              cardSrc.includes("z-10"),
          ],
          ["总览使用 moduleHref", listSrc.includes("moduleHref(")],
        ];
        const detail = checks
          .map(([name, pass]) => `${name}=${pass}`)
          .join("；");

        if (checks.every(([, pass]) => pass)) return ok(detail);
        return fail(detail, "npm run verify -- --only=WEB-19");
      },
    },
  ],
};
