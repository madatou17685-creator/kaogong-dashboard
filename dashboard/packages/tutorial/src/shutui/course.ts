import { CH1_LESSONS } from "./ch1-overview.ts";
import { CH2_LESSONS } from "./ch2-arithmetic.ts";
import { CH3_LESSONS } from "./ch3-gd-highfreq.ts";
import { CH4_LESSONS } from "./ch4-graphic-special.ts";
import type { ShutuiLessonPlan } from "./helpers.ts";

export const SHUTUI_LESSONS: ShutuiLessonPlan[] = [
  ...CH1_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
];
