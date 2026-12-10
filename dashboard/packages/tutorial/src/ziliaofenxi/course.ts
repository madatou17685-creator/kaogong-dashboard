import { CH1_LESSONS } from "./ch1-basics.ts";
import { CH2_LESSONS } from "./ch2-speedcalc.ts";
import { CH3_LESSONS } from "./ch3-abrx.ts";
import { CH4_LESSONS } from "./ch4-proportion.ts";
import { CH5_LESSONS } from "./ch5-mixture.ts";
import { CH6_LESSONS } from "./ch6-compare.ts";
import { CH7_LESSONS } from "./ch7-avg-mult-cagr.ts";
import { CH8_LESSONS } from "./ch8-synthesis.ts";
import type { ZlxLessonPlan } from "./helpers.ts";

export const ZLX_LESSONS: readonly ZlxLessonPlan[] = [
  ...CH1_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5_LESSONS,
  ...CH6_LESSONS,
  ...CH7_LESSONS,
  ...CH8_LESSONS,
];
