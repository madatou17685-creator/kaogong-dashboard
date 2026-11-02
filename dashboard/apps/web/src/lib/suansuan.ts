import "server-only";

import { cache } from "react";
import {
  buildSuansuanBankIndex,
  type SuansuanBank,
  type SuansuanBankIndex,
} from "@kg/suansuan";
import { SUANS_SOURCE_LABEL, readSuansuanBank } from "@kg/suansuan/bank";

/**
 * 速算题库读取（M20 SS3，server-only）
 *
 * - 只用 `readSuansuanBank()` 读 `content/suansuan/{bank,manifest}.json`；
 *   默认根目录由包内 import.meta.url 推导，不依赖 process.cwd()。
 * - 首页只把 `index` 传给客户端；drill 才把选中题传给客户端。
 * - 任何缺失/损坏（含 bankHash 不一致）都按「题库不可用」处理，
 *   页面渲染空态 + 构建命令，不显示任何 KPI。
 * - `./bank` 子路径含 node:fs/node:crypto，禁止从 client 组件引用。
 */

export const SUANSUAN_BUILD_COMMAND =
  'npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"';

export interface SuansuanData {
  bank: SuansuanBank | null;
  index: SuansuanBankIndex | null;
  sourceLabel: string;
  generatedAt: string | null;
  error: string | null;
}

export const getSuansuanData = cache(async (): Promise<SuansuanData> => {
  const result = readSuansuanBank();
  if (result.error !== null || result.bank === null) {
    return {
      bank: null,
      index: null,
      sourceLabel: result.bank?.source.label ?? SUANS_SOURCE_LABEL,
      generatedAt: result.bank?.source.generatedAt ?? null,
      error: result.error ?? "题库读取失败：bank.json 不可用",
    };
  }

  return {
    bank: result.bank,
    index: buildSuansuanBankIndex(result.bank),
    sourceLabel: result.bank.source.label,
    generatedAt: result.bank.source.generatedAt,
    error: null,
  };
});
