"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Segmented } from "@/components/ui/segmented";
import { Section } from "@/components/section";
import { useView } from "@/components/view/view-context";
import {
  activeAnalysis,
  alphaLabel,
  datasetPatch,
  DEFAULT_ALPHA,
  joinDataset,
  splitDataset,
} from "@/lib/dataset";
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
  const { view, change, rawAvailable, datasets, staleDatasets } = useView();
  const parsed = datasets.flatMap((dataset) => {
    const parts = splitDataset(dataset);
    return parts ? [parts] : [];
  });
  const methods = [...new Set(parsed.map((parts) => parts.method))];
  const current = splitDataset(view.trajectoryDataset);
  const method = current?.method ?? "original";
  const unique = (values: string[]) => [...new Set(values)];
  const ratesOf = (name: string) =>
    unique(
      parsed.filter((parts) => parts.method === name).map(({ rate }) => rate),
    );
  const alphasOf = (name: string, r: string) =>
    parsed
      .filter((parts) => parts.method === name && parts.rate === r)
      .map(({ alpha }) => alpha);
  const rates = ratesOf(method === "original" ? (methods[0] ?? "") : method);
  const rate = current?.rate ?? rates[0] ?? "";
  const alphas = alphasOf(
    method === "original" ? (methods[0] ?? "") : method,
    rate,
  );
  const alpha = current?.alpha ?? DEFAULT_ALPHA;
  const hasAlphas = parsed.some((parts) => parts.alpha !== DEFAULT_ALPHA);
  const setDataset = (
    nextMethod: string,
    nextRate: string,
    nextAlpha: string,
  ) => {
    if (nextMethod === "original") return change(datasetPatch("original"));
    const rateOptions = ratesOf(nextMethod);
    const pickRate = rateOptions.includes(nextRate) ? nextRate : rateOptions[0];
    const alphaOptions = alphasOf(nextMethod, pickRate);
    const pickAlpha = alphaOptions.includes(nextAlpha)
      ? nextAlpha
      : alphaOptions.includes(DEFAULT_ALPHA)
        ? DEFAULT_ALPHA
        : alphaOptions[0];
    change(
      datasetPatch(
        joinDataset({ method: nextMethod, rate: pickRate, alpha: pickAlpha }),
      ),
    );
  };

  // kNN only draws the query and its neighbours, so their original points are fine
  const pointsBlocked = method === "original" && activeAnalysis(view) !== "knn";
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

  const stale = staleDatasets.includes(view.trajectoryDataset);
  const staleMethods = methods.filter((name) =>
    datasets
      .filter((dataset) => splitDataset(dataset)?.method === name)
      .every((dataset) => staleDatasets.includes(dataset)),
  );

  const shown = stats[0];
  const removedShare =
    shown && shown.originalPoints ? 1 - shown.points / shown.originalPoints : 0;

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
            onChange={(next) => setDataset(next, rate, alpha)}
            options={[
              { value: "original", label: "Original" },
              ...methods.map((value) => ({
                value,
                label: staleMethods.includes(value)
                  ? `${value} · stale`
                  : value,
              })),
            ]}
            className="w-full"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">
            Points kept · simplification rate
            {method === "original" && " · pick a method first"}
          </span>
          <Segmented
            label="Points kept"
            value={rate}
            disabled={method === "original"}
            onChange={(next) => setDataset(method, next, alpha)}
            options={rates.map((value) => ({
              value,
              label: `${value}%`,
            }))}
            className="w-full"
          />
        </div>
        {hasAlphas && (
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-xs text-muted-foreground">
              How the points are shared out · α
              {method === "original" && " · pick a method first"}
            </span>
            <Segmented
              label="Allocation alpha"
              value={alpha}
              disabled={method === "original"}
              onChange={(next) => setDataset(method, rate, next)}
              options={alphas.map((value) => ({
                value,
                label:
                  value === DEFAULT_ALPHA
                    ? `${alphaLabel(value)} · by size`
                    : value === "0"
                      ? `${alphaLabel(value)} · equal`
                      : alphaLabel(value),
              }))}
              className="w-full"
            />
          </div>
        )}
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
          checked={showPoints && !pointsBlocked}
          disabled={pointsBlocked}
          onChange={(checked) => setDisplay(showRoutes, checked)}
        />
        <LayerToggle
          label="Raw GPS"
          checked={view.raw}
          disabled={!rawAvailable}
          onChange={(checked) => change({ raw: checked })}
        />
      </div>
      {pointsBlocked && (
        <p className="-mt-1 text-xs text-muted-foreground">
          Points need a simplified dataset or the kNN tab. All of Original is
          too large to draw as points.
        </p>
      )}
      {!rawAvailable && (
        <p className="-mt-1 text-xs text-muted-foreground">
          Raw GPS isn&apos;t imported yet. Run{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
            bun run import:geolife
          </code>{" "}
          to add it.
        </p>
      )}

      {stale && (
        <p className="-mt-1 text-xs text-warning">
          This dataset is from an older backend run, so its trajectory IDs may
          not match Original. Points kept and the kNN, range, join and cluster
          scores are left out. Run the backend again to compare it.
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
          {method !== "original" && !stale && (
            <>
              {" "}
              of {formatNumber(shown.originalPoints)} ·{" "}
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
