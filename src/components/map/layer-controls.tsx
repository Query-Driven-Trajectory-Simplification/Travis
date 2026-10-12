"use client";

import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import {
  MLSIMP_RATES,
  MLSIMP_VARIANTS,
  fileName,
  formatRate,
  shownDatasets,
  shownVariants,
  toggleVariant,
  type MlsimpView,
  type VariantChoice,
} from "@/lib/mlsimp";
import { cn } from "@/lib/utils";
import { DATASET_COLORS } from "./constants";
import { useSetView } from "./use-selection";

// Colour dots for the variants a choice shows
function VariantDots({ choice }: { choice: VariantChoice }) {
  return shownVariants(choice).map((variant) => (
    <span
      key={variant}
      className="size-2 rounded-full"
      style={{ backgroundColor: DATASET_COLORS[variant] }}
    />
  ));
}

export function LayerControls({ view: urlView }: { view: MlsimpView }) {
  const setUrlView = useSetView();

  // Follows the controls immediately while the URL (and the table) catch up
  const [view, setView] = useState(urlView);
  const [prevUrlView, setPrevUrlView] = useState(urlView);
  if (
    urlView.show !== prevUrlView.show ||
    urlView.rate !== prevUrlView.rate ||
    urlView.original !== prevUrlView.original ||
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

  const { show, rate, original, basemap } = view;
  const files = shownDatasets(view).map(
    (dataset) => `${fileName(dataset, rate)}.pmtiles`,
  );

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="flex items-center gap-2 font-medium">
          <VariantDots choice={show} />
          MLSimp
        </span>

        {/* Each variant turns on and off on its own */}
        <div role="group" aria-label="Variants" className="flex gap-1">
          {MLSIMP_VARIANTS.map((variant) => {
            const on = shownVariants(show).includes(variant);
            return (
              <button
                key={variant}
                type="button"
                aria-pressed={on}
                onClick={() => change({ show: toggleVariant(show, variant) })}
                className={cn(
                  "flex items-center gap-1.5 rounded-md border px-3 py-0.5",
                  on
                    ? "bg-muted font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn("size-2 rounded-full", !on && "opacity-30")}
                  style={{ backgroundColor: DATASET_COLORS[variant] }}
                />
                {variant}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">Compression rate</span>
        <span className="font-semibold tabular-nums">{formatRate(rate)}</span>
      </div>
      <Slider
        min={0}
        max={MLSIMP_RATES.length - 1}
        step={1}
        value={[MLSIMP_RATES.indexOf(rate)]}
        onValueChange={(value) => {
          const index = Array.isArray(value) ? value[0] : value;
          if (MLSIMP_RATES[index] !== rate) change({ rate: MLSIMP_RATES[index] });
        }}
      />
      <span className="truncate font-mono text-xs text-muted-foreground">
        {files.length > 0 ? files.join(" + ") : "Nothing shown"}
      </span>

      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-3">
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
          Show original data
        </label>
      </div>
    </div>
  );
}
