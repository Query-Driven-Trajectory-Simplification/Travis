"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Segmented } from "@/components/ui/segmented";
import { Section } from "@/components/section";
import { useView } from "@/components/view/view-context";
import { datasetPatch, splitDataset } from "@/lib/dataset";
import type { VersionStats } from "@/lib/summaries";
import { cn, formatNumber } from "@/lib/utils";

function LayerToggle({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex items-center gap-2 text-xs",
        disabled
          ? "cursor-not-allowed text-muted-foreground"
          : "cursor-pointer",
      )}
    >
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
      />
      {label}
    </label>
  );
}

export function Stats({ stats }: { stats: VersionStats[] }) {
  const { view, change, rawAvailable, datasets } = useView();
  const parsed = datasets.flatMap((dataset) => {
    const parts = splitDataset(dataset);
    return parts ? [parts] : [];
  });
  const methods = [...new Set(parsed.map((parts) => parts.method))];
  const current = splitDataset(view.trajectoryDataset);
  const method = current?.method ?? "original";
  const ratesOf = (name: string) =>
    parsed.filter((parts) => parts.method === name).map(({ rate }) => rate);
  const rates = ratesOf(method === "original" ? (methods[0] ?? "") : method);
  const rate = current?.rate ?? rates[0] ?? "";
  const setDataset = (nextMethod: string, nextRate: string) => {
    if (nextMethod === "original") return change(datasetPatch("original"));
    const available = ratesOf(nextMethod);
    const pick = available.includes(nextRate) ? nextRate : available[0];
    change(datasetPatch(`${nextMethod}_${pick}pct`));
  };

  const showRoutes =
    view.trajectoryDisplay === "routes" || view.trajectoryDisplay === "both";
  const showPoints =
    view.trajectoryDisplay === "points" || view.trajectoryDisplay === "both";
  const setDisplay = (routes: boolean, points: boolean) =>
    change({
      trajectoryDisplay:
        routes && points
          ? "both"
          : routes
            ? "routes"
            : points
              ? "points"
              : "none",
    });

  const shown = stats[0];
  const removedShare =
    shown && shown.originalPoints ? 1 - shown.points / shown.originalPoints : 0;
  const notSimplified = shown
    ? shown.originalTrajectories - shown.trajectories
    : 0;

  return (
    <Section
      title={
        <>
          Data{" "}
          <span className="font-normal text-muted-foreground">
            · applies to every tab
          </span>
        </>
      }
      className="gap-3"
    >
      <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Method</span>
          <Segmented
            label="Simplification method"
            value={method}
            onChange={(next) => setDataset(next, rate)}
            options={[
              { value: "original", label: "Original" },
              ...methods.map((value) => ({ value, label: value })),
            ]}
            className="w-full"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">
            Points kept
            {method === "original" && " · pick a method first"}
          </span>
          <Segmented
            label="Points kept"
            value={rate}
            disabled={method === "original"}
            onChange={(next) => setDataset(method, next)}
            options={rates.map((value) => ({
              value,
              label: `${value}%`,
            }))}
            className="w-full"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="text-xs text-muted-foreground">Map</span>
        <LayerToggle
          label="Routes"
          checked={showRoutes}
          onChange={(checked) => setDisplay(checked, showPoints)}
        />
        <LayerToggle
          label="Points"
          checked={showPoints}
          onChange={(checked) => setDisplay(showRoutes, checked)}
        />
        <LayerToggle
          label="Raw GPS"
          checked={view.raw}
          disabled={!rawAvailable}
          onChange={(checked) => change({ raw: checked })}
        />
        <LayerToggle
          label="Basemap"
          checked={view.basemap}
          onChange={(checked) => change({ basemap: checked })}
        />
      </div>
      {!rawAvailable && (
        <p className="-mt-1 text-xs text-muted-foreground">
          Raw GPS isn&apos;t imported yet. Run{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
            bun run import:geolife
          </code>{" "}
          to add it.
        </p>
      )}
      {showPoints && method === "original" && (
        <p className="-mt-1 text-xs text-muted-foreground">
          Points only show for RDP or SED. The original data is too large to
          draw as points.
        </p>
      )}

      {methods.length === 0 && (
        <p className="-mt-1 text-xs text-muted-foreground">
          No simplified data found. Run the backend and check BACKEND_DATA_DIR.
        </p>
      )}

      {shown && (
        <p className="border-t pt-3 text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">
            {formatNumber(shown.trajectories)}
          </span>{" "}
          trajectories ·{" "}
          <span className="font-medium text-foreground">
            {formatNumber(shown.points)}
          </span>{" "}
          points
          {method !== "original" && (
            <>
              {" "}
              of {formatNumber(shown.originalPoints)} ·{" "}
              <span className="font-medium text-foreground">
                {formatNumber(removedShare * 100, 1)}%
              </span>{" "}
              removed
              {notSimplified > 0 && (
                <>
                  {" "}
                  · the other {formatNumber(notSimplified)} trajectories are the
                  backend&apos;s query pool and aren&apos;t simplified
                </>
              )}
            </>
          )}
        </p>
      )}
    </Section>
  );
}
