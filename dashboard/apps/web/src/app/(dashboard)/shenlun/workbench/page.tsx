import { permanentRedirect } from "next/navigation";

export default function RetiredShenlunWorkbenchIndexRoute(): never {
  permanentRedirect("/shenlun/practice?view=questions");
}
