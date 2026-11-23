import { permanentRedirect } from "next/navigation";

export default function RetiredShenlunPapersRoute(): never {
  permanentRedirect("/shenlun/practice?view=papers");
}
