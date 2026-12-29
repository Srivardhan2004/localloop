"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "ll-cta-primary font-semibold disabled:opacity-50",
  secondary:
    "ll-cta-accent font-semibold disabled:opacity-50",
  outline:
    "border border-slate-300 bg-white text-slate-900 hover:border-blue-500 hover:bg-blue-50/70 dark:border-purple-500/45 dark:bg-[#100b1a] dark:text-slate-100 dark:hover:border-yellow-400/70 dark:hover:bg-purple-500/15",
  ghost:
    "text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-[#d8ceeb] dark:hover:bg-purple-500/15 dark:hover:text-yellow-300",
  danger:
    "bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-sm hover:brightness-110",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-6 text-base",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Enables desktop magnetic cursor pull (Design #5) */
  magnetic?: boolean;
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  magnetic,
  onMouseMove,
  onMouseLeave,
  ...props
}: ButtonProps) {
  const enableMagnetic =
    magnetic ?? (variant === "primary" || variant === "secondary");

  function handleMouseMove(e: React.MouseEvent<HTMLButtonElement>) {
    if (enableMagnetic && !props.disabled) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 6;
      const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 4;
      e.currentTarget.style.setProperty("--ll-mx", `${dx.toFixed(1)}px`);
      e.currentTarget.style.setProperty("--ll-my", `${dy.toFixed(1)}px`);
    }
    onMouseMove?.(e);
  }

  function handleMouseLeave(e: React.MouseEvent<HTMLButtonElement>) {
    if (enableMagnetic) {
      e.currentTarget.style.setProperty("--ll-mx", "0px");
      e.currentTarget.style.setProperty("--ll-my", "0px");
    }
    onMouseLeave?.(e);
  }

  return (
    <button
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        "ll-btn-motion inline-flex items-center justify-center gap-2 rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-yellow-400 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    />
  );
}
