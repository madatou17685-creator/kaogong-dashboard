import { CH1A_LESSONS } from "./ch1-thinking-a.ts";
import { CH1B_LESSONS } from "./ch1-thinking-b.ts";
import { CH2_LESSONS } from "./ch2-seq-extreme-incl.ts";
import { CH3_LESSONS } from "./ch3-work-profit-mix.ts";
import { CH4_LESSONS } from "./ch4-travel-cycle.ts";
import { CH5A_LESSONS } from "./ch5-perm-prob-a.ts";
import { CH5B_LESSONS } from "./ch5-perm-prob-b.ts";
import { CH6_LESSONS } from "./ch6-geometry.ts";
import { CH7_LESSONS } from "./ch7-special-review.ts";
import type { ShuliangLessonPlan } from "./helpers.ts";

export const SHULIANG_LESSONS: readonly ShuliangLessonPlan[] = [
  ...CH1A_LESSONS,
  ...CH1B_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5A_LESSONS,
  ...CH5B_LESSONS,
  ...CH6_LESSONS,
  ...CH7_LESSONS,
];
