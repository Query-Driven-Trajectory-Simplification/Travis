"use client";

import { useEffect, useState } from "react";
import { Slider } from "@/components/ui/slider";
import {
  countQueries,
  fetchBoxSeeds,
  fetchHeatmap,
  formatDay,
  heatmapWeeks,
  PRINT_SETS,
  weekAt,
  type BoxSeed,
  type HeatmapWeek,
} from "@/lib/backend-print";
import {
  DATASET,
  fileName,
  formatRate,
  shownDatasets,
  type MlsimpView,
} from "@/lib/mlsimp";
import {
  BOX_COLOR,
  DATASET_COLORS,
  HEATMAP_COLORS,
  RAW_COLOR,
} from "./constants";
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
    urlView.basemap !== prevUrlView.basemap ||
    urlView.heatmap !== prevUrlView.heatmap ||
    urlView.boxes !== prevUrlView.boxes ||
    urlView.printSet !== prevUrlView.printSet ||
    urlView.week !== prevUrlView.week
  ) {
    setPrevUrlView(urlView);
    setView(urlView);
  }

  const change = (patch: Partial<MlsimpView>) => {
    const next = { ...view, ...patch };
    setView(next);
    setUrlView(next);
  };

  const { show, rate, original, raw, basemap, heatmap, boxes, printSet, week } =
    view;

  // The chosen set's weeks (from its heatmap, which places the queries in weeks too) and
  // range queries, from their files once shown
  const printShown = heatmap || boxes;
  const [weeks, setWeeks] = useState<HeatmapWeek[] | null>(null);
  const [seeds, setSeeds] = useState<BoxSeed[] | null>(null);
  useEffect(() => {
    if (!printShown) return;
    let current = true;
    fetchHeatmap(printSet)
      .then((cells) => current && setWeeks(heatmapWeeks(cells)))
      .catch(() => {}); // the map logs it
    return () => {
      current = false;
    };
  }, [printShown, printSet]);
  useEffect(() => {
    if (!boxes) return;
    let current = true;
    fetchBoxSeeds(printSet)
      .then((file) => current && setSeeds(file))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [boxes, printSet]);

  // The slider's place: the chosen week, or the next one with cells when it has none
  // (e.g. after switching sets)
  let weekPosition = 0;
  if (weeks && week !== null) {
    const next = weeks.findIndex(({ index }) => index >= week);
    weekPosition = next === -1 ? weeks.length - 1 : next;
  }
  const shownWeek = weeks && (week === null ? weeks[0] : weekAt(weeks, week));
  const weekHasCells = weeks?.[weekPosition]?.index === week;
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
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={heatmap}
            onChange={(event) => change({ heatmap: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="h-2 w-4 rounded-full"
            style={{
              background: `linear-gradient(to right, ${HEATMAP_COLORS.join(", ")})`,
            }}
          />
          Show heatmap (backend)
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={boxes}
            onChange={(event) => change({ boxes: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span className="size-2 border" style={{ borderColor: BOX_COLOR }} />
          Show range queries (backend)
        </label>

        {/* Shared by the heatmap and the range queries */}
        {printShown && (
          <div className="flex basis-full flex-col gap-3 rounded-md border px-3 py-2.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Set</span>
              <div className="flex gap-1">
                {PRINT_SETS.map((set) => (
                  <button
                    key={set}
                    type="button"
                    onClick={() => change({ printSet: set })}
                    className={`rounded-md border px-2 py-0.5 capitalize ${
                      printSet === set
                        ? "border-primary bg-primary text-primary-foreground"
                        : "hover:bg-muted"
                    }`}
                  >
                    {set}
                  </button>
                ))}
              </div>
            </div>

            {weeks && weeks.length > 0 && shownWeek && (
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-4">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={week === null}
                      onChange={(event) =>
                        change({
                          week: event.target.checked ? null : shownWeek.index,
                        })
                      }
                      className="size-4 accent-primary"
                    />
                    All weeks
                  </label>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {week === null
                      ? `${weeks.length} weeks`
                      : `${formatDay(shownWeek.start)} – ${formatDay(shownWeek.end)}`}
                  </span>
                </div>
                {week !== null && (
                  <>
                    <Slider
                      min={0}
                      max={weeks.length - 1}
                      step={1}
                      value={[weekPosition]}
                      onValueChange={(value) => {
                        const position = Array.isArray(value)
                          ? value[0]
                          : value;
                        const index = weeks[position].index;
                        if (index !== week) change({ week: index });
                      }}
                    />
                    <span className="text-xs text-muted-foreground">
                      {weekHasCells
                        ? `Week ${weekPosition + 1} of ${weeks.length} with heatmap cells`
                        : `No heatmap cells this week in the ${printSet} set`}
                    </span>
                  </>
                )}
              </div>
            )}

            {boxes && seeds && weeks && (
              <span className="border-t pt-2.5 text-xs text-muted-foreground">
                {countQueries(seeds, weeks, week)} of{" "}
                {countQueries(seeds, weeks, null)} range queries shown
                {week !== null && " (asked this week)"}
              </span>
            )}
          </div>
        )}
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
