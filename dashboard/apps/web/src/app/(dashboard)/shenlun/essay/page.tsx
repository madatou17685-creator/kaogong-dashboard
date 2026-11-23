import { permanentRedirect } from "next/navigation";

export default function RetiredShenlunEssayRoute(): never {
  permanentRedirect(
    `/shenlun/practice?view=questions&type=${encodeURIComponent("综合写作")}`,
  );
}
