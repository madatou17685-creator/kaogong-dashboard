import { CH1A_LESSONS } from "./ch1-biran-a.ts";
import { CH1B_LESSONS } from "./ch1-biran-b.ts";
import { CH2A_LESSONS } from "./ch2-lunzheng-a.ts";
import { CH2B_LESSONS } from "./ch2-lunzheng-b.ts";
import { CH3_LESSONS } from "./ch3-sanduanlun.ts";
import { CH4_LESSONS } from "./ch4-dingyi.ts";
import { CH5A_LESSONS } from "./ch5-leibi-a.ts";
import { CH5B_LESSONS } from "./ch5-leibi-b.ts";
import { CH6A_LESSONS } from "./ch6-yituowu-a.ts";
import { CH6B_LESSONS } from "./ch6-yituowu-b.ts";
import type { PanduanLessonPlan } from "./helpers.ts";

export const PANDUAN_LESSONS: readonly PanduanLessonPlan[] = [
  ...CH1A_LESSONS,
  ...CH1B_LESSONS,
  ...CH2A_LESSONS,
  ...CH2B_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5A_LESSONS,
  ...CH5B_LESSONS,
  ...CH6A_LESSONS,
  ...CH6B_LESSONS,
];
