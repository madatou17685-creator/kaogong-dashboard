import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/page-header";
import {
  ShenlunNav,
  type ShenlunNavKey,
} from "@/components/shenlun/shenlun-nav";
import { cn } from "@/lib/cn";

export function ShenlunPage({
  active,
  eyebrow,
  title,
  description,
  catalog,
  actions,
  children,
  className,
}: {
  active: ShenlunNavKey;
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
        actions={actions}
      />
      <ShenlunNav active={active} />
      <div className="space-y-6">{children}</div>
    </div>
  );
}
