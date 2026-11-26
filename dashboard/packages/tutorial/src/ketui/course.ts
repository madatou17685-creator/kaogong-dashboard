import { CH1_LESSONS } from "./ch1-intro.ts";
import { CH2_LESSONS } from "./ch2-mechanics.ts";
import { CH3_LESSONS } from "./ch3-waves-elec.ts";
import { CH4_LESSONS } from "./ch4-chemistry.ts";
import { CH5_LESSONS } from "./ch5-biology.ts";
import { CH6_LESSONS } from "./ch6-geography.ts";
import type { KetuiLessonPlan } from "./helpers.ts";

export const KETUI_LESSONS: KetuiLessonPlan[] = [
  ...CH1_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5_LESSONS,
  ...CH6_LESSONS,
];
