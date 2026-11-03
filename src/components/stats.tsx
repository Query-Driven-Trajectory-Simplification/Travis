"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Segmented } from "@/components/ui/segmented";
import { Section } from "@/components/section";
import { useView } from "@/components/view/view-context";
import { datasetPatch, type TrajectoryDataset } from "@/lib/dataset";
import type { VersionStats } from "@/lib/summaries";
import { cn, formatNumber } from "@/lib/utils";

const RATES = ["0.25", "0.5", "1", "2"] as const;
type Rate = (typeof RATES)[number];
type Method = "original" | "RDP" | "SED";

function parseDataset(dataset: TrajectoryDataset): {
  method: Method;
  rate: Rate;
} {
  if (dataset === "original") return { method: "original", rate: "1" };
  const [method, rest] = dataset.split("_") as ["RDP" | "SED", string];
  return { method, rate: rest.replace("pct", "") as Rate };
}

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
  const { view, change, rawAvailable } = useView();
  const { method, rate } = parseDataset(view.trajectoryDataset);
  const setDataset = (nextMethod: Method, nextRate: Rate) =>
    change(
      datasetPatch(
        nextMethod === "original"
          ? "original"
          : (`${nextMethod}_${nextRate}pct` as TrajectoryDataset),
      ),
    );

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

  const current = stats[0];
  const removedShare =
    current && current.originalPoints
      ? 1 - current.points / current.originalPoints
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
              { value: "RDP", label: "RDP" },
              { value: "SED", label: "SED" },
            ]}
            className="w-full"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">
            Points kept
            {method === "original" && " · pick RDP or SED first"}
          </span>
          <Segmented
            label="Points kept"
            value={rate}
            disabled={method === "original"}
            onChange={(next) => setDataset(method, next)}
            options={RATES.map((value) => ({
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

      {current && (
        <p className="border-t pt-3 text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">
            {formatNumber(current.trajectories)}
          </span>{" "}
          trajectories ·{" "}
          <span className="font-medium text-foreground">
            {formatNumber(current.points)}
          </span>{" "}
          points
          {method !== "original" && (
            <>
              {" "}
              of {formatNumber(current.originalPoints)} ·{" "}
              <span className="font-medium text-foreground">
                {formatNumber(removedShare * 100, 1)}%
              </span>{" "}
              removed
            </>
          )}
        </p>
      )}
    </Section>
  );
}
