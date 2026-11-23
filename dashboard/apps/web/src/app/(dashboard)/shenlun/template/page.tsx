import { permanentRedirect } from "next/navigation";

export default function RetiredShenlunTemplateRoute(): never {
  permanentRedirect("/shenlun/essay?step=template");
}
