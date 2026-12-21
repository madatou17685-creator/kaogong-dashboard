import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import type { ShenlunWorkedExampleConfig } from "@kg/tutorial/shenlun-curriculum";

export interface GuidedMaterialParagraph {
  paragraphId: string;
  text: string;
}

export interface GuidedMaterial {
  materialId: string;
  label: string;
  title: string | null;
  paragraphs: readonly GuidedMaterialParagraph[];
}

export interface GuidedReferenceAnswer {
  referenceId: string;
  label: string;
  answerText: string;
}

export interface GuidedPointEvidence {
  materialId?: string;
  paragraphId: string;
  quote: string;
}

export interface GuidedScoringPoint {
  pointId: string;
  label: string;
  materialEvidence: readonly GuidedPointEvidence[];
}

export interface SmallGuidedExampleData {
  kind: "small";
  questionKey: string;
  paperId: string;
  questionId: string;
  year: number;
  provinceDisplay: string;
  questionType: string;
  isShortReview: boolean;
  title: string;
  prompt: string;
  requirements: readonly string[];
  wordLimit: { min: number | null; max: number | null; label: string } | null;
  materials: readonly GuidedMaterial[];
  points: readonly GuidedScoringPoint[];
  references: readonly GuidedReferenceAnswer[];
  model: ShenlunMethodModel;
}

export interface EssayGuidedExampleData {
  kind: "essay";
  questionKey: string;
  paperId: string;
  questionId: string;
  year: number;
  provinceDisplay: string;
  title: string;
  prompt: string;
  requirements: readonly string[];
  wordLimit: { min: number | null; max: number | null; label: string } | null;
  materials: readonly GuidedMaterial[];
  references: readonly GuidedReferenceAnswer[];
  drill: ShenlunEssayDrill;
}

export type GuidedExampleData = SmallGuidedExampleData | EssayGuidedExampleData;

export interface WorkedExampleLoadedItem {
  config: ShenlunWorkedExampleConfig;
  data: GuidedExampleData;
}
