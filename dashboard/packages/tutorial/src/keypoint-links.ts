import { PANDUAN_KEYPOINTS } from "./panduan-keypoints.ts";
import { SHULIANG_KEYPOINTS } from "./shuliang-keypoints.ts";
import { TUXING_KEYPOINTS } from "./tuxing-keypoints.ts";
import { YANYU_KEYPOINTS } from "./yanyu-keypoints.ts";
import { KETUI_KEYPOINTS } from "./ketui-keypoints.ts";
import { SHUTUI_KEYPOINTS } from "./shutui-keypoints.ts";
import { ZILIAOFENXI_KEYPOINTS } from "./ziliaofenxi-keypoints.ts";

export interface TutorialLinkTarget {
  courseKey: string;
  pageId: string | null;
  href: string;
  label: string;
  courseTitle: string;
}

interface CourseLinkMeta {
  courseKey: string;
  courseTitle: string;
  basePath: string;
}

const COURSE_META: Record<string, CourseLinkMeta> = {
  ziliaofenxi: {
    courseKey: "ziliaofenxi",
    courseTitle: "资料分析",
    basePath: "/tutorials/ziliaofenxi",
  },
  yanyu: {
    courseKey: "yanyu",
    courseTitle: "言语十二箭",
    basePath: "/tutorials/yanyu",
  },
  panduan: {
    courseKey: "panduan",
    courseTitle: "判断推理",
    basePath: "/tutorials/panduan",
  },
  tuxing: {
    courseKey: "tuxing",
    courseTitle: "图形推理",
    basePath: "/tutorials/tuxing",
  },
  shuliang: {
    courseKey: "shuliang",
    courseTitle: "数量关系",
    basePath: "/tutorials/shuliang",
  },
  ketui: {
    courseKey: "ketui",
    courseTitle: "科学推理",
    basePath: "/tutorials/ketui",
  },
  shutui: {
    courseKey: "shutui",
    courseTitle: "数字推理",
    basePath: "/tutorials/shutui",
  },
};

function normalizePageId(_courseKey: string, rawKey: string): string {
  return rawKey;
}

interface IndexedEntry {
  courseKey: string;
  pageId: string;
  focusCount: number;
  order: number;
}

function buildReverseIndex(): {
  exact: Map<string, IndexedEntry>;
  allPaths: Array<{ path: string; entry: IndexedEntry }>;
} {
  const exact = new Map<string, IndexedEntry>();
  const allPaths: Array<{ path: string; entry: IndexedEntry }> = [];
  let order = 0;

  const tables: Array<{
    courseKey: string;
    table: Record<string, string[]>;
  }> = [
    { courseKey: "ziliaofenxi", table: ZILIAOFENXI_KEYPOINTS },
    { courseKey: "yanyu", table: YANYU_KEYPOINTS },
    { courseKey: "panduan", table: PANDUAN_KEYPOINTS },
    { courseKey: "tuxing", table: TUXING_KEYPOINTS },
    // 数字推理专项课程优先命中「数量关系 > 数字推理 > *」，再回落到小P第18讲
    { courseKey: "shutui", table: SHUTUI_KEYPOINTS },
    { courseKey: "shuliang", table: SHULIANG_KEYPOINTS },
    { courseKey: "ketui", table: KETUI_KEYPOINTS },
  ];

  for (const { courseKey, table } of tables) {
    for (const [rawKey, paths] of Object.entries(table)) {
      const pageId = normalizePageId(courseKey, rawKey);
      const entry: IndexedEntry = {
        courseKey,
        pageId,
        focusCount: paths.length,
        order: order++,
      };

      for (const p of paths) {
        allPaths.push({ path: p, entry });
        const prev = exact.get(p);
        if (!prev) {
          exact.set(p, entry);
          continue;
        }
        // 非导学(-p0)优先；同一课程内优先保留正课第一次出现的章节（而非后续课后作业讲评）
        const prevOverview = /-p0$/u.test(prev.pageId);
        const curOverview = /-p0$/u.test(entry.pageId);
        if (prevOverview && !curOverview) {
          exact.set(p, entry);
        }
      }
    }
  }

  // 资料分析核心考点直达正课讲次（避免被第 2 章速算热身或 4.1 饼图单一讲截胡）
  const ZLX_PRIMARY_OVERRIDES: Record<string, string> = {
    "资料分析 > 基期与现期 > 基期计算": "zlx-c3-p1",
    "资料分析 > 增长量 > 增长量计算": "zlx-c3-p3",
    "资料分析 > 统计图": "zlx-c6-p3",
  };
  for (const [kpPath, pageId] of Object.entries(ZLX_PRIMARY_OVERRIDES)) {
    const existing = exact.get(kpPath);
    if (existing) {
      exact.set(kpPath, { ...existing, courseKey: "ziliaofenxi", pageId });
    }
  }

  return { exact, allPaths };
}

const INDEX = buildReverseIndex();

function toTarget(
  courseKey: string,
  pageId: string | null,
  labelOverride?: string,
): TutorialLinkTarget | null {
  const meta = COURSE_META[courseKey];
  if (!meta) return null;
  const href = pageId ? `${meta.basePath}/${pageId}` : meta.basePath;
  return {
    courseKey,
    pageId,
    href,
    label: labelOverride ?? `${meta.courseTitle}方法`,
    courseTitle: meta.courseTitle,
  };
}

/**
 * 考公一级模块 → 教程入口（用于 /modules 与 /modules/[module] 与 /errors）。
 */
export function resolveModuleTutorialLink(
  moduleName: string,
): TutorialLinkTarget | null {
  switch (moduleName.trim()) {
    case "资料分析":
      return toTarget("ziliaofenxi", null, "资料分析教程");
    case "言语理解与表达":
      return toTarget("yanyu", null, "言语十二箭教程");
    case "数量关系":
      return toTarget("shuliang", null, "数量关系教程");
    case "判断推理":
      return toTarget("panduan", null, "判断推理教程");
    case "申论":
      return {
        courseKey: "shenlun",
        pageId: null,
        href: "/shenlun",
        label: "申论攻略与方法",
        courseTitle: "申论",
      };
    default:
      return null;
  }
}

/**
 * 考公一级模块 → 主教程 + 当前考情预设子科快捷入口（用于 /modules 与 /modules/[module] 与 /errors）。
 * - 广东：数量关系补「数字推理」，判断推理补「图形推理」「科学推理」；
 * - 江苏 A：数量关系补「数字推理」，判断推理补「图形推理」；
 * - 浙江 A / 国考 / 未指定：判断推理补「图形推理」。
 */
export function resolveModuleTutorialLinks(
  moduleName: string,
  presetId?: string | null,
): TutorialLinkTarget[] {
  const primary = resolveModuleTutorialLink(moduleName);
  if (!primary) return [];
  const links: TutorialLinkTarget[] = [primary];
  const normalized = moduleName.trim();

  if (normalized === "数量关系") {
    if (presetId === "guangdong" || presetId === "jiangsu-a") {
      const shutui = toTarget("shutui", null, "数字推理");
      if (shutui) links.push(shutui);
    }
  } else if (normalized === "判断推理") {
    const tuxing = toTarget("tuxing", null, "图形推理");
    if (tuxing) links.push(tuxing);
    if (presetId === "guangdong") {
      const ketui = toTarget("ketui", null, "科学推理");
      if (ketui) links.push(ketui);
    }
  }

  return links;
}

/**
 * 考点路径（来自 keypoint_catalog.path）→ 最匹配的方法教程页。
 *
 * 匹配策略（宁可返回 null 也不误导去无关课程）：
 * 1. 精确命中页面考点映射表；
 * 2. 沿层级向上回退（保持至少 2 级深度，避免「判断推理 > 定义判断/类比推理」误落到图形/逻辑）；
 * 3. 若命中 3 级以上专题前缀（如「逻辑判断 > 削弱题型 > *」），匹配该专题；
 * 4. 仅对「资料分析 / 言语理解与表达 / 数量关系」允许落回模块首页。
 */
export function resolveKeypointTutorialLink(
  keypointPath: string | null | undefined,
): TutorialLinkTarget | null {
  if (!keypointPath) return null;
  const normalized = keypointPath.trim();
  if (normalized.length === 0) return null;

  const parts = normalized.split(/\s*>\s*/u).filter((s) => s.length > 0);
  if (parts.length === 0) return null;

  // 1 & 2. 精确与逐级祖先匹配（至少保留 2 级，防止大模块覆盖子科）
  const minDepth = parts.length >= 2 ? 2 : 1;
  for (let len = parts.length; len >= minDepth; len -= 1) {
    const candidate = parts.slice(0, len).join(" > ");
    const hit = INDEX.exact.get(candidate);
    if (hit) {
      return toTarget(hit.courseKey, hit.pageId);
    }

    // 3. 当某 3 级分支（如「逻辑判断 > 削弱题型」）本身未直接挂在映射表但叶子都在同一个课时
    if (len >= 3) {
      const prefix = `${candidate} > `;
      const prefixMatch = INDEX.allPaths.find((item) =>
        item.path.startsWith(prefix),
      );
      if (prefixMatch) {
        return toTarget(
          prefixMatch.entry.courseKey,
          prefixMatch.entry.pageId,
        );
      }
    }
  }

  // 4. 分支兜底
  if (normalized.startsWith("判断推理 > 定义判断")) {
    return toTarget("panduan", "panduan-c4-p1", "定义判断方法");
  }
  if (normalized.startsWith("判断推理 > 类比推理")) {
    return toTarget("panduan", "panduan-c5-p1", "类比推理方法");
  }
  if (normalized.startsWith("判断推理 > 科学推理")) {
    return toTarget("ketui", "ketui-c1-p1", "科学推理方法");
  }
  if (normalized.startsWith("判断推理 > 图形推理")) {
    return toTarget("tuxing", "tuxing-c1-p0", "图形推理方法");
  }
  if (normalized.startsWith("判断推理 > 逻辑判断 > 组合排列")) {
    return toTarget("panduan", "panduan-c6-p1", "判断推理 · 一拖五与组合排列");
  }
  if (normalized.startsWith("判断推理 > 逻辑判断")) {
    return toTarget("panduan", "panduan-c1-p1", "逻辑判断方法");
  }
  if (normalized.startsWith("数量关系 > 数字推理")) {
    return toTarget("shutui", "shutui-c1-p1", "数字推理方法");
  }

  if (
    parts[0] === "资料分析" ||
    parts[0] === "言语理解与表达" ||
    parts[0] === "数量关系"
  ) {
    return resolveModuleTutorialLink(parts[0]);
  }

  return null;
}
