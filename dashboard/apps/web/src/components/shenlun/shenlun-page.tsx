import type { ReactNode } from "react";
import type { ShenlunBankProvince } from "@kg/tutorial";
import { PageHeader } from "@/components/ui/page-header";
import { ShenlunNav, type ShenlunNavKey } from "@/components/shenlun/shenlun-nav";
import { ShenlunProvinceSwitch } from "@/components/shenlun/province-switch";
import type { ShenlunProvinceSwitchOption } from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

/**
 * 申论页面外壳（M64.1）
 *
 * PageHeader（省份切换固定在 actions 里）+ 一级导航 + 24px 内容节奏。
 * 阅读器与作答页是专注模式，不使用本外壳，但必须提供明确的上一级返回。
 */
export function ShenlunPage({
  active,
  province,
  provinceOptions,
  eyebrow,
  title,
  description,
  catalog,
  actions,
  children,
  className,
}: {
  active: ShenlunNavKey;
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  catalog?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-6", className)}>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        catalog={catalog}
        actions={
          <>
            <ShenlunProvinceSwitch
              province={province}
              options={provinceOptions}
              variant="inline"
            />
            {actions}
          </>
        }
      />
      <ShenlunNav active={active} province={province} />
      <div className="space-y-6">{children}</div>
    </div>
  );
}
