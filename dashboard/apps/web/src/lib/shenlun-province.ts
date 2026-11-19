/**
 * 申论省份视图（M31，客户端安全纯函数）
 *
 * 口径：
 *  - 只认 `SHENLUN_BANK_PROVINCES`；不带 / 非法 / 数组 / 重复参数一律回退江苏；
 *  - 所有题库统计必须先 `sliceShenlunBankManifest` 再 `buildShenlunBankStats`；
 *  - 江苏链接省略 `province`，保持 M30 之前的 URL 逐字不变；浙江显式带
 *    `?province=zhejiang-a`；
 *  - 切省时只保留目标省真实存在的题型 / 年份，避免落到误导性的空题库。
 *
 * 本文件不读写 localStorage、不 import node:fs。
 */
import {
  SHENLUN_BANK_PROVINCES,
  SHENLUN_BANK_PROVINCE_META,
  sliceShenlunBankManifest,
} from "@kg/tutorial/shenlun-bank-meta";
import type {
  ShenlunBankManifest,
  ShenlunBankProvince,
} from "@kg/tutorial/shenlun-bank";

export const DEFAULT_SHENLUN_PROVINCE: ShenlunBankProvince = "jiangsu-a";

export function isShenlunProvince(value: unknown): value is ShenlunBankProvince {
  return (
    typeof value === "string" &&
    (SHENLUN_BANK_PROVINCES as readonly string[]).includes(value)
  );
}

/**
 * 解析 `?province=`。只接受单个合法字符串；数组（重复参数）与非法值回退江苏。
 */
export function readShenlunProvince(
  value: string | string[] | undefined | null,
): ShenlunBankProvince {
  if (typeof value !== "string") return DEFAULT_SHENLUN_PROVINCE;
  return isShenlunProvince(value) ? value : DEFAULT_SHENLUN_PROVINCE;
}

export function shenlunProvinceLabel(province: ShenlunBankProvince): string {
  return SHENLUN_BANK_PROVINCE_META[province].label;
}

export function shenlunProvinceShortLabel(
  province: ShenlunBankProvince,
): string {
  return SHENLUN_BANK_PROVINCE_META[province].shortLabel;
}

export function shenlunProvinceDefaultPaperId(
  province: ShenlunBankProvince,
): string {
  return SHENLUN_BANK_PROVINCE_META[province].defaultPaperId;
}

/** 当前省切片；所有页面统计的唯一入口。 */
export function sliceManifestForProvince(
  manifest: ShenlunBankManifest,
  province: ShenlunBankProvince,
): ShenlunBankManifest {
  return sliceShenlunBankManifest(manifest, province);
}

/** 当前省完整卷 ID，来自切片 manifest，不依赖纸面常量。 */
export function completePaperIdsOf(
  manifest: ShenlunBankManifest,
  province: ShenlunBankProvince,
): string[] {
  return sliceManifestForProvince(manifest, province).papers
    .filter((paper) => paper.complete)
    .map((paper) => paper.paperId);
}

export interface ShenlunProvinceOption {
  province: ShenlunBankProvince;
  label: string;
  shortLabel: string;
  questions: number;
  papers: number;
  completePapers: number;
}

/** 切省控件展示的各省真实题量 / 卷数；逐省切片后计数。 */
export function buildShenlunProvinceOptions(
  manifest: ShenlunBankManifest,
): ShenlunProvinceOption[] {
  return SHENLUN_BANK_PROVINCES.map((province) => {
    const sliced = sliceManifestForProvince(manifest, province);
    return {
      province,
      label: shenlunProvinceLabel(province),
      shortLabel: shenlunProvinceShortLabel(province),
      questions: sliced.counts.questions,
      papers: sliced.counts.papers,
      completePapers: sliced.counts.completePapers,
    };
  });
}

export interface ShenlunProvinceHrefQuery {
  type?: string | null;
  year?: number | null;
  /** 大作文训练/模板深链；必须由调用方保证是当前省合法 questionKey。 */
  question?: string | null;
  /** 题库状态筛选（M64.2）；其他页面忽略。 */
  state?: string | null;
  /** 题库排序（M64.2）；其他页面忽略。 */
  sort?: string | null;
}

/**
 * 生成保留省份的站内链接。
 * 江苏省略 province（旧 URL 不变）；浙江显式带上。
 */
export function buildProvinceHref(
  path: string,
  province: ShenlunBankProvince,
  query: ShenlunProvinceHrefQuery = {},
): string {
  const params = new URLSearchParams();
  if (province !== DEFAULT_SHENLUN_PROVINCE) {
    params.set("province", province);
  }
  if (query.type) params.set("type", query.type);
  if (query.year !== null && query.year !== undefined) {
    params.set("year", String(query.year));
  }
  if (query.question) params.set("question", query.question);
  if (query.state) params.set("state", query.state);
  if (query.sort) params.set("sort", query.sort);
  const search = params.toString();
  return search.length > 0 ? `${path}?${search}` : path;
}

/**
 * 切省链接：目标省不存在当前题型 / 年份时丢弃该筛选。
 * 例如江苏 `?year=2022` → 浙江不带 year。
 */
export function buildProvinceSwitchHref(
  manifest: ShenlunBankManifest,
  path: string,
  targetProvince: ShenlunBankProvince,
  current: ShenlunProvinceHrefQuery = {},
): string {
  const sliced = sliceManifestForProvince(manifest, targetProvince);
  const type =
    current.type && sliced.questions.some((q) => q.questionType === current.type)
      ? current.type
      : null;
  const year =
    current.year !== null &&
    current.year !== undefined &&
    sliced.papers.some((paper) => paper.year === current.year)
      ? current.year
      : null;
  return buildProvinceHref(path, targetProvince, {
    type,
    year,
    state: current.state,
    sort: current.sort,
  });
}

export interface ShenlunProvinceSwitchOption extends ShenlunProvinceOption {
  href: string;
  active: boolean;
}

/** 服务端一次算好切省链接，客户端只渲染；筛选按目标省裁剪。 */
export function buildShenlunProvinceSwitchOptions(
  manifest: ShenlunBankManifest,
  currentProvince: ShenlunBankProvince,
  path: string,
  query: ShenlunProvinceHrefQuery = {},
): ShenlunProvinceSwitchOption[] {
  return buildShenlunProvinceOptions(manifest).map((option) => ({
    ...option,
    active: option.province === currentProvince,
    href: buildProvinceSwitchHref(manifest, path, option.province, query),
  }));
}
