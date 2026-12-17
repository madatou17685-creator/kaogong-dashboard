import { permanentRedirect } from "next/navigation";

export const instant = false;

export default function ShenlunLegacyTemplatePage() {
  permanentRedirect("/shenlun/arsenal?cat=yuandong-essay");
}
