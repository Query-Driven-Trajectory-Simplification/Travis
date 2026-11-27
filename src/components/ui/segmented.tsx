"use client";

import type { ReactNode } from "react";
import { Tip } from "@/components/tip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  hint?: ReactNode;
  disabled?: boolean;
};

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className,
}: {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={disabled ? [] : [value]}
      onValueChange={(next) => {
        if (next[0] !== undefined) onChange(next[0] as T);
      }}
      disabled={disabled}
      onFocus={(event) => {
        const group = event.currentTarget;
        if (group.contains(event.relatedTarget as Node | null)) return;
        const pressed = group.querySelector<HTMLElement>(
          '[aria-pressed="true"]',
        );
        if (pressed && pressed !== event.target) pressed.focus();
      }}
      className={cn(
        "gap-0 rounded-lg bg-muted p-0.5 text-xs font-medium",

        className,
      )}
    >
      {options.map((option) => (
        <Tip key={option.value} content={option.hint} side="bottom">
          <ToggleGroupItem
            value={option.value}
            disabled={option.disabled}
            className="h-auto min-w-0 flex-1 rounded-md px-3 py-1.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums hover:bg-transparent hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-[0_1px_2px_rgb(0_0_0/0.4)] disabled:opacity-40"
          >
            {option.label}
          </ToggleGroupItem>
        </Tip>
      ))}
    </ToggleGroup>
  );
}
