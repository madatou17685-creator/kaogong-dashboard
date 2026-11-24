import { CH1_LESSONS } from "./ch1-intro.ts";
import { CH2_LESSONS } from "./ch2-queue.ts";
import { CH3_LESSONS } from "./ch3-queue-exams.ts";
import { CH4_LESSONS } from "./ch4-group.ts";
import { CH5_LESSONS } from "./ch5-group-exams.ts";
import { CH6_LESSONS } from "./ch6-hybrid.ts";
import { CH7_LESSONS } from "./ch7-sudoku.ts";
import { CH8_LESSONS } from "./ch8-drills.ts";
import type { YituowuLessonPlan } from "./helpers.ts";

export const YITUOWU_LESSONS: YituowuLessonPlan[] = [
  ...CH1_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5_LESSONS,
  ...CH6_LESSONS,
  ...CH7_LESSONS,
  ...CH8_LESSONS,
];
