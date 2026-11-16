import { cn } from "@/lib/cn";
import {
  TUTORIAL_COURSE_STATUS_LABEL,
  type TutorialCourseStatus,
} from "@/lib/tutorial-course-status";

const STATUS_CLASS: Record<TutorialCourseStatus, string> = {
  unimported: "border-line bg-surface-2 text-subtle",
  "not-started": "border-line bg-surface-2 text-muted",
  "in-progress": "border-accent/30 bg-accent-soft text-accent",
  "review-due": "border-warning/30 bg-warning-soft text-warning",
  completed: "border-positive/30 bg-positive-soft text-positive",
};

/** 教程首页与详情页共用的课程状态标记。 */
export function CourseStatusBadge({
  status,
}: {
  status: TutorialCourseStatus;
}) {
  return (
    <span
      data-course-status={status}
      className={cn(
        "inline-flex shrink-0 items-center rounded-[2px] border px-1.5 py-0.5 text-2xs font-medium leading-4",
        STATUS_CLASS[status],
      )}
    >
      {TUTORIAL_COURSE_STATUS_LABEL[status]}
    </span>
  );
}
