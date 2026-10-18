"use client";

import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import {
  DATASET,
  fileName,
  formatRate,
  shownDatasets,
  type MlsimpView,
} from "@/lib/mlsimp";
import { DATASET_COLORS, RAW_COLOR } from "./constants";
import { useSetView } from "./use-selection";
import { OTHER_PIECE_COLOR } from "./use-raw-pieces";

export function LayerControls({
  view: urlView,
  rates,
}: {
  view: MlsimpView;
  // The folder's compression rates, smallest first (see listRates)
  rates: string[];
}) {
  const setUrlView = useSetView();

  // Follows the controls immediately while the URL (and the table) catch up
  const [view, setView] = useState(urlView);
  const [prevUrlView, setPrevUrlView] = useState(urlView);
  if (
    urlView.show !== prevUrlView.show ||
    urlView.rate !== prevUrlView.rate ||
    urlView.original !== prevUrlView.original ||
    urlView.raw !== prevUrlView.raw ||
    urlView.basemap !== prevUrlView.basemap
  ) {
    setPrevUrlView(urlView);
    setView(urlView);
  }

  const change = (patch: Partial<MlsimpView>) => {
    const next = { ...view, ...patch };
    setView(next);
    setUrlView(next);
  };

  const { show, rate, original, raw, basemap } = view;
  const files = shownDatasets(view).map(
    (dataset) => `${fileName(dataset, rate)}.pmtiles`,
  );

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <span className="flex items-center gap-2 font-medium">
        {show && (
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: DATASET_COLORS.data }}
          />
        )}
        {DATASET}
      </span>

      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">Compression rate</span>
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
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: DATASET_COLORS.original }}
          />
          Show filtered data (backend)
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={raw}
            onChange={(event) => change({ raw: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: RAW_COLOR }}
          />
          Show raw GeoLife (before backend filtering)
        </label>
        {/* REVERT: raw-pieces (see raw-pieces-note.md) */}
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
