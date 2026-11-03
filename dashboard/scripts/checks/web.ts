import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import {
  INK_REFERENCE_WIDTH,
  INK_STROKE_OPTIONS_DEFAULT,
  INK_TAPER_RATIO,
  buildInkPath,
  migrateStroke,
  sanitizeStrokes,
} from "../../apps/web/src/lib/annotation/ink.ts";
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
      name: "9 个页面 + health 路由存在",
      run: async () => {
        const required = [
          "src/app/(dashboard)/overview/page.tsx",
          "src/app/(dashboard)/trend/page.tsx",
          "src/app/(dashboard)/modules/page.tsx",
          "src/app/(dashboard)/sessions/page.tsx",
          "src/app/(dashboard)/speed/page.tsx",
          "src/app/(dashboard)/errors/page.tsx",
          "src/app/(dashboard)/plan/page.tsx",
          "src/app/(dashboard)/settings/page.tsx",
          "src/app/(dashboard)/settings/preview/page.tsx",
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
      name: "批注笔迹内核（1000 参考单位 / v1 迁移 / sanitize）",
      run: async () => {
        const stroke: TutorialStroke = {
          points: [
            [0.1, 0.1],
            [0.2, 0.2],
            [0.3, 0.1],
          ],
          color: "#2DD4BF",
          width: 0.004,
          version: 2,
          simulated: true,
        };
        const pathData = buildInkPath(stroke);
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
        ]);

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

        const pathOk =
          pathData.length > 0 &&
          pathData.startsWith("M") &&
          pathData.endsWith("Z");
        const migrateOk =
          legacy.version === 2 &&
          legacy.points[0]?.[1] === 1 &&
          legacy.simulated === true;
        const sanitizeOk =
          sanitized.length === 2 &&
          sanitized[0]?.points.length === 1 &&
          sanitized[1]?.pressures === undefined;
        const referenceOk = INK_REFERENCE_WIDTH === 1000;
        // M20.8：对齐上岸啦口径——thinning .58、两端收尖、参数落笔时快照
        const taperOk =
          INK_TAPER_RATIO === 1.25 &&
          INK_STROKE_OPTIONS_DEFAULT.thinning === 0.58 &&
          INK_STROKE_OPTIONS_DEFAULT.taperRatio > 0 &&
          buildInkPath({
            ...stroke,
            options: INK_STROKE_OPTIONS_DEFAULT,
          }) !== pathData &&
          canvas.includes("inkOptionsFromSettings");
        const noStringify =
          canvas.length > 0 &&
          !canvas.includes("savedKey") &&
          !canvas.includes("JSON.stringify(");
        // M20.9：书写时页面不能被触摸滚走
        const scrollOk =
          canvas.includes("bindScrollBlock") &&
          canvas.includes("lockPageScroll");
        const markersOk =
          canvas.includes("data-ink-stroke") &&
          canvas.includes("data-ink-live");
        const toolbarOk =
          toolbar.includes('role="toolbar"') &&
          toolbar.includes('aria-label="批注工具"');

        if (
          pathOk &&
          migrateOk &&
          sanitizeOk &&
          referenceOk &&
          taperOk &&
          scrollOk &&
          noStringify &&
          markersOk &&
          toolbarOk
        ) {
          return ok(
            `path ${pathData.length} 字符；v1→v2 y=1；sanitize 2 笔；` +
              "收尖口径 .58/1.25；书写禁滚；无 JSON.stringify；data-ink 标记齐全；工具栏 aria 齐全",
          );
        }
        return fail(
          `path=${pathOk}(${pathData.length})；migrate=${migrateOk}；` +
            `sanitize=${sanitizeOk}；ref=${referenceOk}；taper=${taperOk}；` +
            `scroll=${scrollOk}；noStringify=${noStringify}；markers=${markersOk}；toolbar=${toolbarOk}`,
          "npm run verify -- --only=WEB-07",
        );
      },
    },
  ],
};
