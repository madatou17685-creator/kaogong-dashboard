/**
 * /shenlun/essay 的服务端 → 客户端视图（M26）
 *
 * 只带题干、字数、分值、采分点标签；不带完整范文，避免写作前泄题。
 * 参考提纲来自 @kg/tutorial/shenlun-essay-drills，按 questionKey 在客户端配对。
 */
export interface ShenlunEssayQuestionView {
  paperId: string;
  questionId: string;
  questionKey: string;
  year: number;
  title: string;
  prompt: string;
  requirements: string[];
  wordLimitLabel: string;
  maxScore: number;
  pointLabels: string[];
}

export interface ShenlunEssayTrainMaterialView {
  materialId: string;
  ordinal: number;
  label: string;
  title: string | null;
  paragraphs: Array<{ paragraphId: string; text: string }>;
}

/** 方法训练页额外带给定资料；仍不带完整范文。 */
export interface ShenlunEssayTrainQuestionView
  extends ShenlunEssayQuestionView {
  materials: ShenlunEssayTrainMaterialView[];
}
