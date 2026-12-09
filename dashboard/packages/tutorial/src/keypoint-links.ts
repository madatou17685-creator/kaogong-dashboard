import { DINGYI_KEYPOINTS } from "./dingyi-keypoints.ts";
import { LUNZHENG_KEYPOINTS } from "./lunzheng-keypoints.ts";
import { SHULIANG_KEYPOINTS } from "./shuliang-keypoints.ts";
import { TUXING_KEYPOINTS } from "./tuxing-keypoints.ts";
import { XINGSHI_KEYPOINTS } from "./xingshi-keypoints.ts";
import { YANYU_KEYPOINTS } from "./yanyu-keypoints.ts";
import { YITUOWU_KEYPOINTS } from "./yituowu-keypoints.ts";
import { LEIBI_KEYPOINTS } from "./leibi-keypoints.ts";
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
  xingshi: {
    courseKey: "xingshi",
    courseTitle: "形式逻辑",
    basePath: "/tutorials/xingshi",
  },
  lunzheng: {
    courseKey: "lunzheng",
    courseTitle: "论证逻辑",
    basePath: "/tutorials/lunzheng",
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
  dingyi: {
    courseKey: "dingyi",
    courseTitle: "定义判断",
    basePath: "/tutorials/dingyi",
  },
  yituowu: {
    courseKey: "yituowu",
    courseTitle: "一拖五（薛睿）",
    basePath: "/tutorials/yituowu",
  },
  leibi: {
    courseKey: "leibi",
    courseTitle: "类比推理",
    basePath: "/tutorials/leibi",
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

/** 章节 key → 该章真实首页 pageId（避免生成不存在的 -p1 或无后缀路由） */
const ZILIAOFENXI_CHAPTER_PAGE: Record<string, string> = {
  "ziliaofenxi-c2": "ziliaofenxi-c2",
  "ziliaofenxi-c3": "ziliaofenxi-c3-p1",
  "ziliaofenxi-c4": "ziliaofenxi-c4-p1",
  "ziliaofenxi-c5": "ziliaofenxi-c5-p1",
  "ziliaofenxi-c6": "ziliaofenxi-c6",
  "ziliaofenxi-c7": "ziliaofenxi-c7-p1",
  "ziliaofenxi-c9": "ziliaofenxi-c9",
  "ziliaofenxi-c11": "ziliaofenxi-c11-p1",
  "ziliaofenxi-c14": "ziliaofenxi-c14",
  "ziliaofenxi-c15": "ziliaofenxi-c15-p1",
  "ziliaofenxi-c16": "ziliaofenxi-c16-p1",
  "ziliaofenxi-c17": "ziliaofenxi-c17",
  "ziliaofenxi-c18": "ziliaofenxi-c18",
  "ziliaofenxi-c19": "ziliaofenxi-c19-p1",
};

function normalizePageId(courseKey: string, rawKey: string): string {
  if (courseKey === "ziliaofenxi") {
    return ZILIAOFENXI_CHAPTER_PAGE[rawKey] ?? rawKey;
  }
  if (
    (courseKey === "xingshi" || courseKey === "lunzheng") &&
    !/-p\d+$/u.test(rawKey)
  ) {
    return `${rawKey}-p1`;
  }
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
    { courseKey: "yituowu", table: YITUOWU_KEYPOINTS },
    { courseKey: "xingshi", table: XINGSHI_KEYPOINTS },
    { courseKey: "lunzheng", table: LUNZHENG_KEYPOINTS },
    { courseKey: "tuxing", table: TUXING_KEYPOINTS },
    // 数字推理专项课程优先命中「数量关系 > 数字推理 > *」，再回落到小P第18讲
    { courseKey: "shutui", table: SHUTUI_KEYPOINTS },
    { courseKey: "shuliang", table: SHULIANG_KEYPOINTS },
    { courseKey: "dingyi", table: DINGYI_KEYPOINTS },
    { courseKey: "leibi", table: LEIBI_KEYPOINTS },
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
      return {
        courseKey: "tuxing",
        pageId: null,
        href: "/tutorials",
        label: "判断推理教程",
        courseTitle: "判断推理",
      };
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
    return toTarget("dingyi", "dingyi-c1-p1", "定义判断方法");
  }
  if (normalized.startsWith("判断推理 > 类比推理")) {
    return toTarget("leibi", "leibi-c1-p1", "类比推理方法");
  }
  if (normalized.startsWith("判断推理 > 科学推理")) {
    return toTarget("ketui", "ketui-c1-p1", "科学推理方法");
  }
  if (normalized.startsWith("判断推理 > 图形推理")) {
    return toTarget("tuxing", "tuxing-c1-p0", "图形推理方法");
  }
  if (normalized.startsWith("判断推理 > 逻辑判断 > 组合排列")) {
    return toTarget("yituowu", "yituowu-c1-p1", "一拖五（薛睿）· 组合排列");
  }
  if (normalized.startsWith("判断推理 > 逻辑判断")) {
    return toTarget("lunzheng", "lunzheng-c0-p1", "逻辑判断方法");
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
