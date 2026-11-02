import { CalendarCheck } from "lucide-react";
import { EmptyState } from "@/components/states";
import { ShenlunPlanChecklist } from "@/components/shenlun/shenlun-plan-checklist";
import { SHENLUN_PLAN_WEEKS } from "@kg/tutorial/shenlun-fangfa/checklists";

/**
 * hub 4 周计划区（M19.6）
 *
 * 与 slm-17 共用 SHENLUN_PLAN_WEEKS 与 kg:shenlun-hub:v1:plan；
 * 组件本身不复制计划项，也不显示虚构百分比。
 */
export function HubPlanChecklist({
  methodAvailable,
  basePath,
}: {
  methodAvailable: boolean;
  basePath: string;
}) {
  if (!methodAvailable) {
    return (
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          icon={<CalendarCheck className="size-5" aria-hidden />}
          title="4 周计划还没有可用内容"
          description={
            <span>
              先运行{" "}
              <code className="text-muted">
                npm run tutorial:build:shenlun-fangfa
              </code>
              ；计划项来自 slm-17，不在此处另造一套。
            </span>
          }
        />
      </section>
    );
  }

  return (
    <ShenlunPlanChecklist
      weeks={SHENLUN_PLAN_WEEKS}
      basePath={basePath}
      title="四周训练计划"
      compact
    />
  );
}
