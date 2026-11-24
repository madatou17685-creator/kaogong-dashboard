import { CH8_QUEUE_DRILLS } from "./ch8-queue-drills.ts";
import { CH8_GROUP_HYBRID_DRILLS } from "./ch8-group-hybrid-drills.ts";
import type { YituowuLessonPlan } from "./helpers.ts";

export const CH8_LESSONS: YituowuLessonPlan[] = [
  ...CH8_QUEUE_DRILLS,
  ...CH8_GROUP_HYBRID_DRILLS,
];
