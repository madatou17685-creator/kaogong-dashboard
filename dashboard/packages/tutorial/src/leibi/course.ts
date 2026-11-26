import { CH1_LESSONS } from "./ch1-intro.ts";
import { CH2_LESSONS } from "./ch2-logic-scope.ts";
import { CH3_LESSONS } from "./ch3-logic-event.ts";
import { CH4_LESSONS } from "./ch4-experience.ts";
import { CH5_LESSONS } from "./ch5-verbal.ts";
import { CH6_LESSONS } from "./ch6-sprint.ts";
import type { LeibiLessonPlan } from "./helpers.ts";

export const LEIBI_LESSONS: LeibiLessonPlan[] = [
  ...CH1_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5_LESSONS,
  ...CH6_LESSONS,
];
