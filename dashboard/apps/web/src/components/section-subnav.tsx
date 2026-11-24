"use client";

import { usePathname } from "next/navigation";
import { TabLink, Tabs } from "@/components/ui/tabs";

function matchesPrefix(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function WeaknessSubnav() {
  const pathname = usePathname();
  return (
    <Tabs label="薄弱与错题子导航">
      <TabLink href="/modules" active={matchesPrefix(pathname, "/modules")}>
        模块考点
      </TabLink>
      <TabLink href="/errors" active={matchesPrefix(pathname, "/errors")}>
        错题聚类
      </TabLink>
      <TabLink href="/plan" active={matchesPrefix(pathname, "/plan")}>
        冲刺计划
      </TabLink>
    </Tabs>
  );
}

export function PracticeSubnav() {
  const pathname = usePathname();
  return (
    <Tabs label="套卷与配速子导航">
      <TabLink href="/sessions" active={matchesPrefix(pathname, "/sessions")}>
        套卷列表
      </TabLink>
      <TabLink href="/speed" active={matchesPrefix(pathname, "/speed")}>
        速度与习惯
      </TabLink>
      <TabLink href="/trend" active={matchesPrefix(pathname, "/trend")}>
        刷题趋势
      </TabLink>
    </Tabs>
  );
}
