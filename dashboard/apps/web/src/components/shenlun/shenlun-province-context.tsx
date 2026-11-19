"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ShenlunBankProvince } from "@kg/tutorial";

/**
 * 申论共享方法页的省份上下文（M62.3）
 *
 * 方法论 17 节两省共用；`slm-16` 错题本与 `slm-17` 计划只覆盖江苏，
 * 需要在浙江视图下切到只读待补，而不是写入江苏数据。
 */
const ShenlunProvinceContext = createContext<ShenlunBankProvince>("jiangsu-a");

export function ShenlunProvinceProvider({
  province,
  children,
}: {
  province: ShenlunBankProvince;
  children: ReactNode;
}) {
  return (
    <ShenlunProvinceContext.Provider value={province}>
      {children}
    </ShenlunProvinceContext.Provider>
  );
}

export function useShenlunProvince(): ShenlunBankProvince {
  return useContext(ShenlunProvinceContext);
}
