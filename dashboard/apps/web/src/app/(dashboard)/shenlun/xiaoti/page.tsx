import { redirect } from "next/navigation";

export const instant = false;

export default function ShenlunLegacyXiaotiPage() {
  redirect("/shenlun/practice?view=questions");
}
