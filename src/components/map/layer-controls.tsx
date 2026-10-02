"use client";

import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import {
  MLSIMP_VARIANTS,
  RATE_STEPS,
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
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="flex items-center gap-2 font-medium">
          {isOriginal ? (
            <span
              className="h-0.5 w-4 rounded-full"
              style={{ backgroundColor: DATASET_COLORS.original }}
            />
          ) : (
            <VariantDots choice={show} />
          )}
          {isOriginal ? "Original" : "MLSimp"}
        </span>

        {/* Each variant turns on and off on its own. They only exist at a compression
            rate, so the Original step greys them out (and remembers the choice). */}
        <div
          role="group"
          aria-label="Variants"
          className={cn("flex gap-1", isOriginal && "opacity-50")}
        >
          {MLSIMP_VARIANTS.map((variant) => {
            const on = shownVariants(show).includes(variant);
            return (
              <button
                key={variant}
                type="button"
                aria-pressed={on}
                disabled={isOriginal}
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
        max={RATE_STEPS.length - 1}
        step={1}
        value={[RATE_STEPS.indexOf(rate)]}
        onValueChange={(value) => {
          const index = Array.isArray(value) ? value[0] : value;
          if (RATE_STEPS[index] !== rate) change({ rate: RATE_STEPS[index] });
        }}
      />
      <span className="truncate font-mono text-xs text-muted-foreground">
        {files.length > 0 ? files.join(" + ") : "No variants shown"}
      </span>

      <label className="flex cursor-pointer items-center gap-2 border-t pt-3">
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
