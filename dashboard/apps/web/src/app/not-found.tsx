import type { Metadata } from "next";
import { NotFoundContent } from "@/components/not-found-content";

export const metadata: Metadata = {
  title: "页面不存在",
};

export default function RootNotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-5 py-10">
      <NotFoundContent />
    </div>
  );
}
