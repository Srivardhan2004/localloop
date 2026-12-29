import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "default" | "success" | "warning" | "danger" | "info";

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  default:
    "border-blue-200 bg-blue-50 text-blue-800 dark:border-purple-500/35 dark:bg-purple-950/60 dark:text-purple-200",
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  warning:
    "border-orange-200 bg-orange-50 text-orange-800 dark:border-yellow-400/40 dark:bg-yellow-500/15 dark:text-yellow-300",
  danger:
    "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300",
  info:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-purple-400/40 dark:bg-purple-500/20 dark:text-yellow-300",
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
