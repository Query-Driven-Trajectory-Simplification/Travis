"use client";

import { Slider } from "@/components/ui/slider";
import { formatDay, type QueryWeek } from "@/lib/queries";
import { fileName, formatRate, shownVersions } from "@/lib/dataset";
import { useView } from "@/components/view-context";
import { RAW_COLOR } from "./constants";
import { OTHER_PIECE_COLOR } from "./use-raw-pieces";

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
          <input
            type="checkbox"
            checked={week === null}
            onChange={(event) =>
              onChange(event.target.checked ? null : shown.start)
            }
            className="size-4 accent-primary"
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

export function CompressionCard({ rates }: { rates: string[] }) {
  const { view, change } = useView();
  const { show, rate, original, raw, basemap } = view;

  const files = shownVersions(view).map(
    (version) => `${fileName(version, rate)}.pmtiles`,
  );

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <div className="flex items-baseline justify-between">
        <span className="">Compression rate</span>
        <span className="font-semibold tabular-nums">{formatRate(rate)}</span>
      </div>
      {rates.length > 1 && (
        <Slider
          min={0}
          max={rates.length - 1}
          step={1}
          value={[rate === null ? 0 : rates.indexOf(rate)]}
          onValueChange={(value) => {
            const index = Array.isArray(value) ? value[0] : value;
            if (rates[index] !== rate) change({ rate: rates[index] });
          }}
        />
      )}
      <span className="truncate font-mono text-xs text-muted-foreground">
        {files.length > 0 ? files.join(" + ") : "Nothing shown"}
      </span>

      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-3">
        {rates.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={show}
              onChange={(event) => change({ show: event.target.checked })}
              className="size-4 accent-primary"
            />
            Show compressed trajectories
          </label>
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={basemap}
            onChange={(event) => change({ basemap: event.target.checked })}
            className="size-4 accent-primary"
          />
          Show background map
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={original}
            onChange={(event) => change({ original: event.target.checked })}
            className="size-4 accent-primary"
          />
          Show filtered data
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={raw}
            onChange={(event) => change({ raw: event.target.checked })}
            className="size-4 accent-primary"
          />
          Show raw data
        </label>
        {raw && (
          <span className="flex basis-full flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            With a trajectory selected, its raw file:
            <span
              className="h-0.5 w-4"
              style={{ backgroundColor: RAW_COLOR }}
            />
            its own stretch (under the white line)
            <span
              className="h-0.5 w-4"
              style={{ backgroundColor: OTHER_PIECE_COLOR }}
            />
            other backend pieces
            <span
              className="h-0.5 w-4 border-t-2 border-dashed"
              style={{ borderColor: RAW_COLOR }}
            />
            dropped by the backend
          </span>
        )}
      </div>
    </div>
  );
}
