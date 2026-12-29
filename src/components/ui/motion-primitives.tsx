"use client";

import * as React from "react";
import { ChevronDown, GripVertical, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * 03. Number Counter — Interruptible ease-out numerical roll (respects reduced motion)
 */
export function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  durationMs = 520,
  className,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  durationMs?: number;
  className?: string;
}) {
  const [display, setDisplay] = React.useState(value);
  const currentRef = React.useRef(value);

  React.useEffect(() => {
    const startVal = currentRef.current;
    const endVal = Number.isFinite(value) ? value : 0;
    if (startVal === endVal) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    if (reduced) {
      raf = requestAnimationFrame(() => {
        currentRef.current = endVal;
        setDisplay(endVal);
      });
      return () => cancelAnimationFrame(raf);
    }

    const startTs = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (endVal - startVal) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentRef.current = endVal;
        setDisplay(endVal);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);

  const formatted = display.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className={cn("tabular-nums", className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * 02. Tab Indicator + 09. Slide Direction + 12. Interruptible Tab Bar
 */
export interface TabOption<T extends string> {
  id: T;
  label: string;
  badge?: string | number;
}

export function AnimatedTabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  className,
}: {
  tabs: ReadonlyArray<TabOption<T>>;
  activeTab: T;
  onChange: (next: T, direction: "left" | "right") => void;
  className?: string;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const btnRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = React.useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  React.useLayoutEffect(() => {
    const btn = btnRefs.current[activeTab];
    const container = containerRef.current;
    if (!btn || !container) return;
    setIndicator({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [activeTab, tabs]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-purple-500/30 dark:bg-[#0a0712]",
        className
      )}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 rounded-lg bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] shadow-md shadow-blue-600/25 transition-all duration-300 dark:from-[#7c3aed] dark:to-[#9333ea] dark:shadow-purple-700/35"
          style={{
            left: `${indicator.left}px`,
            width: `${indicator.width}px`,
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      )}
      {tabs.map((tab, idx) => {
        const isActive = tab.id === activeTab;
        const prevIdx = tabs.findIndex((t) => t.id === activeTab);
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[tab.id] = el;
            }}
            type="button"
            onClick={() => {
              const dir = idx >= prevIdx ? "right" : "left";
              onChange(tab.id, dir);
            }}
            className={cn(
              "relative z-10 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer",
              isActive
                ? "text-white dark:text-yellow-300"
                : "text-slate-600 hover:text-blue-700 dark:text-[#cbb8e6] dark:hover:text-yellow-200"
            )}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px]">
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 09. Direction-Aware Slide Container
 */
export function DirectionalSlide({
  slideKey,
  direction = "right",
  children,
  className,
}: {
  slideKey: string;
  direction?: "left" | "right";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      key={slideKey}
      className={cn(
        direction === "left" ? "ll-slide-left" : "ll-slide-right",
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * 07. Morphing Icon — smooth crossfade/rotate between two states
 */
export function MorphIcon({
  morphed,
  idleIcon,
  activeIcon,
  className,
}: {
  morphed: boolean;
  idleIcon: React.ReactNode;
  activeIcon: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex h-4 w-4 items-center justify-center", className)}>
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center transition-all duration-200",
          morphed
            ? "scale-50 rotate-45 opacity-0"
            : "scale-100 rotate-0 opacity-100"
        )}
      >
        {idleIcon}
      </span>
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center transition-all duration-200",
          morphed
            ? "scale-100 rotate-0 opacity-100"
            : "scale-50 -rotate-45 opacity-0"
        )}
      >
        {activeIcon}
      </span>
    </span>
  );
}

/**
 * 04. Expanding Card — smooth grid-template-rows reveal + icon morphing
 */
export function ExpandingCard({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <div
      className={cn(
        "ll-spotlight-card ll-card-surface rounded-2xl border",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 p-4 text-left cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-white">
            {title}
            {badge}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#cbb8e6]">
              {subtitle}
            </p>
          )}
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-blue-600 dark:text-yellow-300 transition-transform duration-300",
            open ? "rotate-180" : "rotate-0"
          )}
          style={{ transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </button>
      <div className="ll-expand-grid" data-open={open}>
        <div className="ll-expand-inner">
          <div className="border-t border-slate-200 p-4 pt-3 dark:border-purple-500/20">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 08. Expanding Action Button — pill reveals text smoothly on hover/focus
 */
export function ExpandingActionButton({
  icon,
  label,
  expanded,
  onClick,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  expanded?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-expanded={expanded ? "true" : "false"}
      onClick={onClick}
      className={cn(
        "ll-expand-btn ll-btn-motion inline-flex h-8 items-center rounded-full border border-blue-200 bg-white px-2.5 text-xs font-semibold text-blue-700 hover:border-orange-400 hover:bg-orange-50 hover:text-orange-700 dark:border-purple-500/45 dark:bg-[#100b1a] dark:text-yellow-300 dark:hover:border-yellow-400 dark:hover:bg-purple-500/20 cursor-pointer",
        className
      )}
    >
      {icon}
      <span className="ll-expand-btn-label">
        <span>{label}</span>
      </span>
    </button>
  );
}

/**
 * 10. Animated Sorting + 11. Drag and Drop Reorderable List (FLIP animation)
 */
export interface DraggableItem {
  id: string;
}

export function DragDropSortableList<T extends DraggableItem>({
  items,
  onReorder,
  renderItem,
  className,
}: {
  items: T[];
  onReorder: (nextItems: T[]) => void;
  renderItem: (
    item: T,
    index: number,
    dragHandleProps: {
      draggable: true;
      onDragStart: () => void;
    }
  ) => React.ReactNode;
  className?: string;
}) {
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const nodeMap = React.useRef<Map<string, HTMLDivElement>>(new Map());
  const prevTops = React.useRef<Map<string, number>>(new Map());

  React.useLayoutEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nextTops = new Map<string, number>();

    for (const item of items) {
      const el = nodeMap.current.get(item.id);
      if (!el) continue;
      const top = el.getBoundingClientRect().top;
      nextTops.set(item.id, top);

      if (!reduced) {
        const oldTop = prevTops.current.get(item.id);
        if (oldTop !== undefined && oldTop !== top) {
          const dy = oldTop - top;
          el.animate(
            [
              { transform: `translate3d(0, ${dy}px, 0)` },
              { transform: "translate3d(0, 0, 0)" },
            ],
            {
              duration: 240,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            }
          );
        }
      }
    }

    prevTops.current = nextTops;
  }, [items]);

  function moveItem(from: number, to: number) {
    if (from === to || from < 0 || to < 0) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    onReorder(next);
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      {items.map((item, idx) => (
        <div
          key={item.id}
          ref={(el) => {
            if (el) nodeMap.current.set(item.id, el);
            else nodeMap.current.delete(item.id);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (dragIndex !== null && dragIndex !== idx) {
              moveItem(dragIndex, idx);
              setDragIndex(idx);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragIndex(null);
          }}
          onDragEnd={() => setDragIndex(null)}
          className={cn(
            "flex items-center gap-2 rounded-lg transition-colors",
            dragIndex === idx
              ? "ring-1 ring-blue-500 bg-blue-50 dark:ring-yellow-400/70 dark:bg-purple-500/20"
              : ""
          )}
        >
          <span
            draggable
            onDragStart={() => setDragIndex(idx)}
            className="cursor-grab text-slate-400 hover:text-orange-600 dark:text-[#9c84be] dark:hover:text-yellow-300 active:cursor-grabbing pl-1"
            title="Drag to reorder"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            {renderItem(item, idx, {
              draggable: true,
              onDragStart: () => setDragIndex(idx),
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * 13. Animated Undo Toast with live countdown bar
 */
export function AnimatedUndoBanner({
  open,
  label,
  durationMs = 5000,
  onUndo,
  onDismiss,
}: {
  open: boolean;
  label: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(t);
  }, [open, label, durationMs, onDismiss]);

  if (!open) return null;

  return (
    <div
      key={label}
      className="ll-undo-toast fixed bottom-5 left-1/2 z-50 w-[min(92vw,380px)] -translate-x-1/2 overflow-hidden rounded-xl border border-blue-200 bg-white/95 shadow-2xl shadow-slate-900/15 backdrop-blur-md dark:border-purple-500/40 dark:bg-[#100b1a]/95 dark:shadow-black/70"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
        <span className="truncate font-medium text-slate-900 dark:text-white">
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            className="ll-cta-primary ll-btn-motion inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss undo"
            className="rounded p-1 text-slate-400 hover:text-slate-800 dark:text-[#cbb8e6] dark:hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div
        className="ll-undo-bar h-1 w-full bg-gradient-to-r from-[#2563eb] to-[#f97316] dark:from-[#8b5cf6] dark:to-[#facc15]"
        style={{ "--ll-undo-ms": `${durationMs}ms` } as React.CSSProperties}
      />
    </div>
  );
}
