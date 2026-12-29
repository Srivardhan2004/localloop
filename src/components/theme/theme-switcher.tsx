"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useLocalLoopTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

/**
 * Dual-mode Theme Control:
 * 1) Click "Light" or "Dark" pills to switch immediately.
 * 2) Drag the slider thumb smoothly left/right (0..100) to switch between
 *    Light (White · Blue · Orange) and Dark (Black · Yellow · Purple).
 */
export function ThemeSwitcher({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { theme, setTheme } = useLocalLoopTheme();
  const trackRef = React.useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const [dragRatio, setDragRatio] = React.useState<number | null>(null);

  const isDark = theme === "dark";
  const effectiveRatio = dragRatio ?? (isDark ? 1 : 0);

  function updateFromClientX(clientX: number, commit: boolean) {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setDragRatio(ratio);

    const nextTheme = ratio >= 0.5 ? "dark" : "light";
    if (nextTheme !== theme) {
      setTheme(nextTheme);
    }
    if (commit) {
      setDragRatio(null);
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX, false);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    updateFromClientX(e.clientX, false);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragging(false);
    updateFromClientX(e.clientX, true);
  }

  return (
    <div
      className={cn(
        "ll-theme-switcher inline-flex items-center gap-2 rounded-full border px-2 py-1 text-xs font-semibold shadow-sm backdrop-blur-md transition-colors duration-200",
        isDark
          ? "border-purple-500/40 bg-[#0d0917]/90 text-slate-100"
          : "border-blue-200 bg-white/95 text-slate-800 shadow-blue-900/5",
        className
      )}
      role="group"
      aria-label="Theme Switcher"
    >
      {/* Light Button */}
      <button
        type="button"
        onClick={() => {
          setDragRatio(null);
          setTheme("light");
        }}
        aria-pressed={!isDark}
        title="Light Theme (White, Blue & Orange)"
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all cursor-pointer",
          !isDark
            ? "bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white shadow-sm shadow-blue-600/25"
            : "text-slate-400 hover:text-yellow-300"
        )}
      >
        <Sun className={cn("h-3.5 w-3.5", !isDark ? "text-orange-300" : "")} />
        {!compact && <span>Light</span>}
      </button>

      {/* Interactive Drag Bar */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Drag bar to switch Light or Dark theme"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(effectiveRatio * 100)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            setTheme("dark");
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            setTheme("light");
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setTheme(isDark ? "light" : "dark");
          }
        }}
        className={cn(
          "relative flex h-6 w-[56px] touch-none items-center rounded-full border p-0.5 cursor-grab active:cursor-grabbing select-none transition-colors",
          isDark
            ? "border-purple-400/50 bg-[#170f29]"
            : "border-blue-200 bg-blue-50/90"
        )}
      >
        {/* Active fill trail */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-full transition-all",
            dragging ? "duration-0" : "duration-200",
            isDark
              ? "bg-gradient-to-r from-[#7c3aed] to-[#facc15]"
              : "bg-gradient-to-r from-[#2563eb] to-[#f97316]"
          )}
          style={{
            width: `calc(${Math.round(effectiveRatio * 100)}% * 0.62 + 18px)`,
          }}
        />
        {/* Draggable Thumb Knob */}
        <span
          aria-hidden="true"
          className={cn(
            "relative z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full shadow-md transition-transform",
            dragging ? "duration-0 scale-110" : "duration-200",
            isDark
              ? "bg-[#facc15] text-black shadow-yellow-500/40"
              : "bg-[#f97316] text-white shadow-orange-500/35"
          )}
          style={{
            transform: `translateX(${effectiveRatio * 32}px)`,
          }}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              isDark ? "bg-black/80" : "bg-white"
            )}
          />
        </span>
      </div>

      {/* Dark Button */}
      <button
        type="button"
        onClick={() => {
          setDragRatio(null);
          setTheme("dark");
        }}
        aria-pressed={isDark}
        title="Dark Theme (Black, Yellow & Purple)"
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all cursor-pointer",
          isDark
            ? "bg-gradient-to-r from-[#7c3aed] to-[#9333ea] text-[#facc15] shadow-sm shadow-purple-700/35"
            : "text-slate-600 hover:text-blue-600"
        )}
      >
        <Moon className="h-3.5 w-3.5" />
        {!compact && <span>Dark</span>}
      </button>
    </div>
  );
}
