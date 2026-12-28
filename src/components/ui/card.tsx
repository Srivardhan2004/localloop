"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  onMouseMove,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty(
      "--spot-x",
      `${Math.round(e.clientX - rect.left)}px`
    );
    e.currentTarget.style.setProperty(
      "--spot-y",
      `${Math.round(e.clientY - rect.top)}px`
    );
    onMouseMove?.(e);
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      className={cn(
        "ll-spotlight-card rounded-2xl border border-pink-500/20 bg-[#19082d]/90 shadow-lg shadow-black/40 backdrop-blur-sm",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-6 pb-3", className)} {...props} />;
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-6 pt-2", className)} {...props} />;
}
