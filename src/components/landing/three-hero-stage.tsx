"use client";

import dynamic from "next/dynamic";

const ThreeHeroCards = dynamic(
  () =>
    import("@/components/landing/three-hero-cards").then(
      (mod) => mod.ThreeHeroCards
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[290px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-xs font-medium text-slate-500 dark:border-purple-500/30 dark:bg-[#100b1a] sm:h-[360px]">
        Loading interactive 3D cards...
      </div>
    ),
  }
);

export function ThreeHeroStage() {
  return <ThreeHeroCards />;
}
