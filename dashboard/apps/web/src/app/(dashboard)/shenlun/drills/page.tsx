import { redirect } from "next/navigation";

export const instant = false;

/**
 * 旧「专项微训 (/shenlun/drills)」统一平滑重定向（零 404）：
 * 所有选择题式伪快训已彻底下线；有价值的主动输出训练已分别归并到
 * 题型精学课节带练、真题考场（10 分钟大作文立意）与素材与速查（公文 5 档格纸 / 压字 SRS）。
 */
export default async function ShenlunDrillsRedirectRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "";

  switch (tab) {
    case "essay-outline":
      redirect("/shenlun/practice?view=outline");
    case "compress":
      redirect("/shenlun/arsenal?mode=flashcard&cat=paragraph-compress");
    case "gongwen-format":
      redirect("/shenlun/arsenal?view=gongwen");
    case "point-hunt":
    case "audit-speed":
      redirect("/shenlun/learn/sl-01-audit-reading?tab=practice");
    case "bad-essay":
      redirect("/shenlun/learn/sl-15-essay-ending-diagnosis?tab=practice");
    default:
      redirect("/shenlun");
  }
}
