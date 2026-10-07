"use client";

import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import { RATE_STEPS, fileName, formatRate, shownDatasets, type MlsimpView } from "@/lib/mlsimp";
import { DATASET_COLORS } from "./constants";
import { useSetView } from "./use-selection";

export function LayerControls({ view: urlView }: { view: MlsimpView }) {
  const setUrlView = useSetView();

  // Follows the controls immediately while the URL (and the table) catch up
  const [view, setView] = useState(urlView);
  const [prevUrlView, setPrevUrlView] = useState(urlView);
  if (
    urlView.show !== prevUrlView.show ||
    urlView.rate !== prevUrlView.rate ||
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

  const { show, rate, basemap } = view;
  const isOriginal = rate === "original";
  const files = shownDatasets(view).map((dataset) => `${fileName(dataset, rate)}.pmtiles`);

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <span className="flex items-center gap-2 font-medium">
        {isOriginal ? (
          <span
            className="h-0.5 w-4 rounded-full"
            style={{ backgroundColor: DATASET_COLORS.original }}
          />
        ) : (
          show && (
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: DATASET_COLORS.data }}
            />
          )
        )}
        {isOriginal ? "Original" : "MLSimp"}
      </span>

      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">Compression rate</span>
        <span className="font-semibold tabular-nums">{formatRate(rate)}</span>
      </div>
      <Slider
        min={0}
        max={RATE_STEPS.length - 1}
        step={1}
        value={[RATE_STEPS.indexOf(rate)]}
        onValueChange={(value) => {
          const index = Array.isArray(value) ? value[0] : value;
          if (RATE_STEPS[index] !== rate) change({ rate: RATE_STEPS[index] });
        }}
      />
      <span className="truncate font-mono text-xs text-muted-foreground">
        {files.length > 0 ? files.join(" + ") : "Simplification hidden"}
      </span>

      {/* Only exists at a compression rate, so the Original step disables it (and
          remembers the choice) */}
      <label className="flex cursor-pointer items-center gap-2 border-t pt-3 has-disabled:opacity-50">
        <input
          type="checkbox"
          checked={show}
          disabled={isOriginal}
          onChange={(event) => change({ show: event.target.checked })}
          className="size-4 accent-primary"
        />
        Show compressed trajectories
      </label>
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={basemap}
          onChange={(event) => change({ basemap: event.target.checked })}
          className="size-4 accent-primary"
        />
        Show background map
      </label>
    </div>
  );
}
