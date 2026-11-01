"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/** 材料页只接受站内申论作答路径，避免把 returnTo 当开放跳转 */
export function ShenlunReturnLink() {
  const params = useSearchParams();
  const returnTo = params.get("returnTo") ?? "";
  if (!returnTo.startsWith("/tutorials/shenlun/")) return null;

  return (
    <Link
      href={returnTo}
      prefetch={false}
      className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
    >
      <ArrowLeft className="size-3" aria-hidden />
      返回本题
    </Link>
  );
}
