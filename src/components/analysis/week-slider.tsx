"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import { formatDay, type QueryWeek } from "@/lib/queries";

const DAY = 24 * 60 * 60;

export function WeekSlider({
  weeks,
  week,
  onChange,
}: {
  weeks: QueryWeek[];
  week: number | null;
  onChange: (week: number | null) => void;
}) {
  const position =
    week === null
      ? 0
      : Math.max(
          0,
          weeks.findIndex(({ start }) => start === week),
        );
  const shown = weeks[position];
  const go = (index: number) => {
    const next = weeks[Math.min(weeks.length - 1, Math.max(0, index))];
    if (next.start !== week) onChange(next.start);
  };

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label="Time period"
        value={week === null ? "all" : "one"}
        onChange={(mode) => onChange(mode === "all" ? null : shown.start)}
        options={[
          { value: "all", label: `All weeks (${weeks.length})` },
          { value: "one", label: "One week" },
        ]}
        className="w-full"
      />
      {week !== null && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous week"
              disabled={position === 0}
              onClick={() => go(position - 1)}
            >
              <ChevronLeft />
            </Button>
            <div className="flex-1 text-center text-xs tabular-nums">
              <div className="font-medium">
                {formatDay(shown.start)} – {formatDay(shown.end - DAY)}
              </div>
              <div className="text-muted-foreground">
                Week {position + 1} of {weeks.length}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Next week"
              disabled={position === weeks.length - 1}
              onClick={() => go(position + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <Slider
            min={0}
            max={weeks.length - 1}
            step={1}
            value={[position]}
            onValueChange={(value) =>
              go(Array.isArray(value) ? value[0] : value)
            }
            aria-label="Week"
          />
        </div>
      )}
    </div>
  );
}
