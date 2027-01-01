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
        "ll-spotlight-card ll-card-surface rounded-2xl border backdrop-blur-sm",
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
  return <div className={cn("p-4 pb-2 sm:p-6 sm:pb-3", className)} {...props} />;
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-4 pt-2 sm:p-6 sm:pt-2", className)} {...props} />;
}
