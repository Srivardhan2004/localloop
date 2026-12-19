import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "default" | "success" | "warning" | "danger" | "info";

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  default:
    "bg-fuchsia-950/60 text-purple-200 border-purple-500/30",
  success:
    "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
  warning:
    "bg-amber-500/15 text-amber-300 border-amber-400/35",
  danger:
    "bg-rose-500/15 text-rose-300 border-rose-400/35",
  info:
    "bg-pink-500/15 text-pink-300 border-pink-400/35",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        BADGE_CLASSES[variant],
        className
      )}
      {...props}
    />
  );
}
