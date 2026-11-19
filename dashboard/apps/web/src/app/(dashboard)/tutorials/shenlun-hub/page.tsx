import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

export const metadata: Metadata = {
  title: "申论学习中心",
};

/** 旧入口只保留 308 兼容；申论主入口已统一到 /shenlun（M64）。 */
export default function ShenlunHubRoute(): never {
  permanentRedirect("/shenlun");
}
