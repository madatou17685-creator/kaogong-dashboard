import { permanentRedirect } from "next/navigation";

export default function RetiredShenlunBankRoute(): never {
  permanentRedirect("/shenlun/practice?view=questions");
}
