import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  DASHBOARD_ROOT,
  loadTutorialIndex,
  loadTutorialPage,
} from "../loader.ts";
import type { RawTocNode } from "../raw-types.ts";
import {
  getTutorialDefinition,
  listTutorialDefinitions,
  resolveTutorialKeypointPaths,
} from "../registry.ts";
import { compileCourseIR, type CompilePageInput } from "./compile.ts";
import { loadTuxingOptionNotes } from "./tuxing-option-notes.ts";
import {
  IR_SCHEMA_VERSION,
  type CourseCapabilitiesIR,
  type CourseManifestIR,
  type LessonIR,
} from "./types.ts";

interface TocLabels {
  chapterTitle: string | null;
  groupTitle: string | null;
}

const DEFAULT_CAPABILITIES: Record<string, CourseCapabilitiesIR> = {
  ziliaofenxi: {
    hasPdfSources: false,
    hasVisualOptions: false,
    supportsCalcEstimate: true,
    hasFiveOptionExt: false,
    externalDrillHref: "/suansuan",
    externalDrillLabel: "去速算专项练肌肉记忆",
  },
  yanyu: {
    hasPdfSources: true,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: null,
    externalDrillLabel: null,
  },
  xingshi: {
    hasPdfSources: true,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: true,
    externalDrillHref: null,
    externalDrillLabel: null,
  },
  lunzheng: {
    hasPdfSources: true,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: true,
    externalDrillHref: null,
    externalDrillLabel: null,
  },
  tuxing: {
    hasPdfSources: false,
    hasVisualOptions: true,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: "/tutorials/practice?mode=recognize&course=tuxing",
    externalDrillLabel: "题型秒判专项",
  },
  shuliang: {
    hasPdfSources: true,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: "/tutorials/practice?mode=recognize&course=shuliang",
    externalDrillLabel: "题型秒判专项",
  },
  dingyi: {
    hasPdfSources: false,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: null,
    externalDrillLabel: null,
  },
  yituowu: {
    hasPdfSources: false,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: true,
    externalDrillHref: null,
    externalDrillLabel: null,
  },
  leibi: {
    hasPdfSources: false,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: "/tutorials/practice?mode=recognize&course=leibi",
    externalDrillLabel: "类比题型秒判专项",
  },
  ketui: {
    hasPdfSources: false,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: "/tutorials/practice?mode=recognize&course=ketui",
    externalDrillLabel: "科推题型秒判专项",
  },
  shutui: {
    hasPdfSources: false,
    hasVisualOptions: false,
    supportsCalcEstimate: false,
    hasFiveOptionExt: false,
    externalDrillHref: "/tutorials/practice?mode=recognize&course=shutui",
    externalDrillLabel: "数推题型秒判专项",
  },
};

function collectTocLabels(
  nodes: readonly RawTocNode[],
  ancestors: readonly string[] = [],
  into = new Map<string, TocLabels>(),
): Map<string, TocLabels> {
  for (const node of nodes) {
    const chain = [...ancestors, node.title];
    if (node.pageId) {
      into.set(node.pageId, {
        chapterTitle: chain[0] ?? null,
        groupTitle: chain.length > 1 ? (chain[chain.length - 1] ?? null) : null,
      });
    }
    if (node.children && node.children.length > 0) {
      collectTocLabels(node.children, chain, into);
    }
  }
  return into;
}

export function listXingceCourseKeys(): string[] {
  return listTutorialDefinitions()
    .filter((def) => def.moduleName !== null)
    .map((def) => def.key);
}

export function getCourseCapabilitiesIR(courseKey: string): CourseCapabilitiesIR {
  return (
    DEFAULT_CAPABILITIES[courseKey] ?? {
      hasPdfSources: false,
      hasVisualOptions: false,
      supportsCalcEstimate: false,
      hasFiveOptionExt: false,
      externalDrillHref: null,
      externalDrillLabel: null,
    }
  );
}

export function irCourseDir(
  courseKey: string,
  dashboardRoot: string = DASHBOARD_ROOT,
): string {
  return path.join(dashboardRoot, "content", ".ir", courseKey);
}

export function compileCourseFromDisk(
  courseKey: string,
  dashboardRoot: string = DASHBOARD_ROOT,
): { manifest: CourseManifestIR; lessons: LessonIR[] } | null {
  const def = getTutorialDefinition(courseKey);
  if (!def || def.moduleName === null) return null;

  const contentDir = path.join(dashboardRoot, "content", def.contentDirName);
  const index = loadTutorialIndex(contentDir);
  if (!index || index.pages.length === 0) return null;

  const tocMap = collectTocLabels(index.toc);
  const pages: CompilePageInput[] = [];

  for (const [position, pageMeta] of index.pages.entries()) {
    const rawPage = loadTutorialPage(pageMeta.id, contentDir);
    if (!rawPage) continue;
    const labels = tocMap.get(pageMeta.id);
    pages.push({
      page: rawPage,
      order: position + 1,
      chapterTitle: labels?.chapterTitle ?? null,
      groupTitle: labels?.groupTitle ?? null,
      keypoints: resolveTutorialKeypointPaths(courseKey, pageMeta.id),
    });
  }

  if (pages.length === 0) return null;

  const tuxingOptionNotes =
    courseKey === "tuxing" ? loadTuxingOptionNotes(dashboardRoot) : undefined;

  return compileCourseIR({
    courseKey: def.key,
    title: def.title,
    subtitle: def.subtitle,
    moduleName: def.moduleName,
    basePath: def.basePath,
    sourceLabel: def.sourceLabel,
    ...(def.sourceNote ? { sourceNote: def.sourceNote } : {}),
    capabilities: getCourseCapabilitiesIR(courseKey),
    pages,
    tuxingOptionNotes,
    generatedAt: index.fetchedAt ?? new Date().toISOString(),
  });
}

export function writeCourseIRToDisk(
  courseKey: string,
  dashboardRoot: string = DASHBOARD_ROOT,
): CourseManifestIR | null {
  const compiled = compileCourseFromDisk(courseKey, dashboardRoot);
  if (!compiled) return null;

  const outDir = irCourseDir(courseKey, dashboardRoot);
  const lessonsDir = path.join(outDir, "lessons");
  rmSync(lessonsDir, { recursive: true, force: true });
  mkdirSync(lessonsDir, { recursive: true });

  const prefix = `${outDir}${path.sep}`;
  for (const key of prebuiltJsonCache.keys()) {
    if (key.startsWith(prefix)) {
      prebuiltJsonCache.delete(key);
    }
  }

  writeFileSync(
    path.join(outDir, "manifest.json"),
    `${JSON.stringify(compiled.manifest, null, 2)}\n`,
    "utf8",
  );

  for (const lesson of compiled.lessons) {
    writeFileSync(
      path.join(lessonsDir, `${lesson.lessonId}.json`),
      `${JSON.stringify(lesson, null, 2)}\n`,
      "utf8",
    );
  }

  return compiled.manifest;
}

const memoryCompiledCache = new Map<
  string,
  { manifest: CourseManifestIR; lessonMap: Map<string, LessonIR> }
>();

const prebuiltJsonCache = new Map<
  string,
  { mtimeMs: number; size: number; value: unknown }
>();

function readJsonIfExists<T>(filePath: string): T | null {
  const stat = statSync(filePath, { throwIfNoEntry: false });
  if (!stat) {
    prebuiltJsonCache.delete(filePath);
    return null;
  }

  const cached = prebuiltJsonCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.value as T;
  }

  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as T;
    prebuiltJsonCache.set(filePath, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      value: parsed,
    });
    return parsed;
  } catch {
    prebuiltJsonCache.delete(filePath);
    return null;
  }
}

export function loadCourseManifestIR(
  courseKey: string,
  dashboardRoot: string = DASHBOARD_ROOT,
): CourseManifestIR | null {
  const manifestFile = path.join(
    irCourseDir(courseKey, dashboardRoot),
    "manifest.json",
  );
  const prebuilt = readJsonIfExists<CourseManifestIR>(manifestFile);
  if (prebuilt && prebuilt.irVersion === IR_SCHEMA_VERSION) {
    return prebuilt;
  }

  const cacheKey = `${dashboardRoot}::${courseKey}`;
  let cached = memoryCompiledCache.get(cacheKey);
  if (!cached) {
    const compiled = compileCourseFromDisk(courseKey, dashboardRoot);
    if (!compiled) return null;
    cached = {
      manifest: compiled.manifest,
      lessonMap: new Map(compiled.lessons.map((l) => [l.lessonId, l])),
    };
    memoryCompiledCache.set(cacheKey, cached);
  }
  return cached.manifest;
}

export function loadLessonIR(
  courseKey: string,
  lessonId: string,
  dashboardRoot: string = DASHBOARD_ROOT,
): LessonIR | null {
  if (!/^[a-z0-9][a-z0-9-]*$/iu.test(lessonId)) return null;

  const lessonFile = path.join(
    irCourseDir(courseKey, dashboardRoot),
    "lessons",
    `${lessonId}.json`,
  );
  const prebuilt = readJsonIfExists<LessonIR>(lessonFile);
  if (prebuilt && prebuilt.irVersion === IR_SCHEMA_VERSION) {
    return prebuilt;
  }

  const cacheKey = `${dashboardRoot}::${courseKey}`;
  if (!memoryCompiledCache.has(cacheKey)) {
    loadCourseManifestIR(courseKey, dashboardRoot);
  }
  return memoryCompiledCache.get(cacheKey)?.lessonMap.get(lessonId) ?? null;
}

export function loadAllXingceCourseManifestsIR(
  dashboardRoot: string = DASHBOARD_ROOT,
): CourseManifestIR[] {
  const result: CourseManifestIR[] = [];
  for (const key of listXingceCourseKeys()) {
    const manifest = loadCourseManifestIR(key, dashboardRoot);
    if (manifest) result.push(manifest);
  }
  return result;
}

export function invalidateIRMemoryCache(): void {
  memoryCompiledCache.clear();
  prebuiltJsonCache.clear();
}
