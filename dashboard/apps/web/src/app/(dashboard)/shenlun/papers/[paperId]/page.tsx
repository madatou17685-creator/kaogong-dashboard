import { io } from "next/cache";
import { permanentRedirect } from "next/navigation";

export const instant = false;

export default async function RetiredShenlunPaperDetailRoute(): Promise<never> {
  await io();
  permanentRedirect("/shenlun/practice?view=papers");
}
