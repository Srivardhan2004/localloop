"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-[#8e11ba] via-[#e11d74] to-[#ff5447] text-white shadow-md shadow-pink-600/25 hover:brightness-110 disabled:opacity-50",
  secondary:
    "bg-gradient-to-r from-[#e11d74] to-[#ff5845] text-white shadow-md shadow-rose-600/20 hover:brightness-110",
  outline:
    "border border-pink-500/50 bg-[#170629]/80 text-pink-100 hover:bg-pink-500/15 hover:border-pink-400",
  ghost:
    "text-[#dfd2f2] hover:bg-fuchsia-500/15 hover:text-white",
  danger:
    "bg-gradient-to-r from-rose-600 to-red-500 text-white hover:brightness-110",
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
        "ll-btn-motion inline-flex items-center justify-center gap-2 rounded-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    />
  );
}
