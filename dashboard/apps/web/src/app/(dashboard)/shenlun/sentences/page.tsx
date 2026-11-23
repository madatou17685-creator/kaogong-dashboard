import { permanentRedirect } from "next/navigation";

export default function RetiredShenlunSentencesRoute(): never {
  permanentRedirect("/shenlun/review?tab=notebook");
}
