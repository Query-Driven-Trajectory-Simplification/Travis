"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { formatDay, type QueryWeek } from "@/lib/queries";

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
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <label className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={week === null}
            onCheckedChange={(checked) =>
              onChange(checked ? null : shown.start)
            }
          />
          All weeks
        </label>
        <span className="text-xs text-muted-foreground tabular-nums">
          {week === null
            ? `${weeks.length} weeks`
            : `${formatDay(shown.start)} – ${formatDay(shown.end)} (${position + 1} of ${weeks.length})`}
        </span>
      </div>
      {week !== null && (
        <Slider
          min={0}
          max={weeks.length - 1}
          step={1}
          value={[position]}
          onValueChange={(value) => {
            const start = weeks[Array.isArray(value) ? value[0] : value].start;
            if (start !== week) onChange(start);
          }}
        />
      )}
    </div>
  );
}
