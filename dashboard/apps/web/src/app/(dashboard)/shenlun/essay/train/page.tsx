import { permanentRedirect } from "next/navigation";

export const instant = false;

export default function ShenlunLegacyEssayTrainPage() {
  permanentRedirect("/shenlun/practice?view=questions&type=%E7%BB%BC%E5%90%88%E5%86%99%E4%BD%9C");
}
