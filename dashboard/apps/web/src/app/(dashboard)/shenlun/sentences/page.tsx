import { permanentRedirect } from "next/navigation";

export const instant = false;

export default function ShenlunLegacySentencesPage() {
  permanentRedirect("/shenlun/arsenal");
}
