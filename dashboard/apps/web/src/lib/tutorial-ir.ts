import "server-only";

import { cache } from "react";
import {
  loadAllXingceCourseManifestsIR,
  loadCourseManifestIR,
  loadLessonIR,
} from "@kg/tutorial/ir";
import type { CourseManifestIR, LessonIR } from "@kg/tutorial/ir-types";
import { getDashboardRoot } from "@/lib/db";

export type { CourseManifestIR, LessonIR };

export const getCourseManifestIR = cache(
  (courseKey: string): CourseManifestIR | null =>
    loadCourseManifestIR(courseKey, getDashboardRoot()),
);

export const getLessonIR = cache(
  (courseKey: string, lessonId: string): LessonIR | null =>
    loadLessonIR(courseKey, lessonId, getDashboardRoot()),
);

export const getAllXingceCourseManifestsIR = cache(
  (): CourseManifestIR[] => loadAllXingceCourseManifestsIR(getDashboardRoot()),
);
