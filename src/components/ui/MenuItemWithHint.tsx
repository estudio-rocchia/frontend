"use client";

import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { interactiveFocusClass } from "@/lib/ui/interactive-focus";

export function MenuItemWithHint({
  icon,
  label,
  disabled = false,
  hint,
  hintDetail,
  onClick,
  testId,
}: {
  icon: ReactNode;
  label: string;
  disabled?: boolean;
  hint?: string | null;
  hintDetail?: ReactNode;
  onClick?: () => void;
  testId?: string;
}) {
  const showHint = disabled && hint;

  return (
    <div
      className="group/menu-hint relative"
      tabIndex={showHint ? 0 : undefined}
    >
      <button
        type="button"
        data-testid={testId}
        className={`relative z-[1] flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-[13px] font-medium transition-colors ${interactiveFocusClass} ${
          disabled
            ? "cursor-not-allowed text-text-secondary opacity-55"
            : "text-text-primary hover:bg-bg-page"
        }`}
        onClick={disabled ? undefined : onClick}
        aria-disabled={disabled}
      >
        {icon}
        {label}
      </button>
      {showHint ? (
        <span
          className="absolute inset-0 z-[2] cursor-not-allowed rounded-sm"
          aria-hidden
        />
      ) : null}
      {showHint ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-full top-0 z-[80] ml-2 hidden w-[min(17rem,calc(100vw-12rem))] rounded-md border border-warning/30 bg-bg-card p-3 text-left shadow-[var(--shadow-card)] group-hover/menu-hint:block group-focus-within/menu-hint:block"
        >
          <div className="flex gap-2.5">
            <span
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning"
              aria-hidden
            >
              <Info className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex flex-col gap-2">
              <p className="text-[12px] leading-relaxed text-text-primary">{hint}</p>
              {hintDetail}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}