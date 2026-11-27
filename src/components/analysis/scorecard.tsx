"use client";

import { ChevronRight } from "lucide-react";

import { Tip } from "@/components/tip";

import { useSwitchAnalysis, useView } from "@/components/view/view-context";
import {
  alphaLabel,
  compareMethods,
  datasetPatch,
  DEFAULT_ALPHA,
  methodLabel,
  splitDataset,
  variantOf,
} from "@/lib/dataset";
import { METRICS, type ScorecardRow } from "@/lib/metrics";
import { cn, formatScore } from "@/lib/utils";

export function Scorecard({ rows }: { rows: ScorecardRow[] }) {
  const { view, change } = useView();
  const switchTo = useSwitchAnalysis();
  const rates = [...new Set(rows.map(({ rate }) => rate))].sort(
    (a, b) => Number(a) - Number(b),
  );
  const wanted =
    splitDataset(view.trajectoryDataset)?.rate ?? view.preferredRate ?? "1";
  const rate = rates.includes(wanted) ? wanted : (rates[0] ?? "");

  const shown = rows
    .filter((row) => row.rate === rate)
    .sort(
      (a, b) =>
        compareMethods(a.method, b.method) || Number(b.alpha) - Number(a.alpha),
    );
  const allocated = new Set(
    shown
      .filter(({ alpha }) => alpha !== DEFAULT_ALPHA)
      .map(({ method }) => method),
  );
  const spread = Object.fromEntries(
    METRICS.map(({ key }) => {
      const values = shown.flatMap(({ values }) =>
        values[key] === undefined ? [] : [values[key]],
      );
      return [key, { min: Math.min(...values), max: Math.max(...values) }];
    }),
  );

  if (rows.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        No scores yet. Run the backend and check BACKEND_DATA_DIR.
      </p>
    );

  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="text-muted-foreground">
          All methods at{" "}
          <span className="font-medium text-foreground">{rate}%</span> points
          kept
        </span>
        <span className="text-muted-foreground">
          Greener is better ·{" "}
          <span className="font-semibold text-emerald-400">bold</span> is the
          best · pick a row to view it
        </span>
      </div>
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 pr-2 text-left font-normal">Method</th>
            {METRICS.map((metric) => (
              <th key={metric.key} className="py-1 text-right font-normal">
                <Tip
                  content={
                    <>
                      <span className="font-medium">{metric.metric}</span> ·{" "}
                      {metric.about} From 0 to 1, higher is better. Opens the{" "}
                      {metric.label} tab.
                    </>
                  }
                >
                  <button
                    type="button"
                    onClick={() => switchTo(metric.tab)}
                    className="inline-flex flex-col items-end rounded px-1.5 py-0.5 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
                      {metric.label}
                      <ChevronRight className="size-3" aria-hidden />
                    </span>
                    <span className="text-[11px]">{metric.metric}</span>
                  </button>
                </Tip>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => {
            const active = row.dataset === view.trajectoryDataset;
            return (
              <tr
                key={row.dataset}
                onClick={() => change(datasetPatch(row.dataset))}
                className={cn(
                  "cursor-pointer",
                  active ? "bg-muted" : "hover:bg-muted/40",
                )}
              >
                <td className="rounded-l-md py-1 pr-2 pl-1.5 whitespace-nowrap">
                  <Tip content={variantOf(row.method)?.description} side="left">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={(event) => {
                        event.stopPropagation();
                        change(datasetPatch(row.dataset));
                      }}
                      className={cn(
                        "rounded outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active && "font-semibold",
                      )}
                    >
                      {methodLabel(row.method)}
                      {allocated.has(row.method) && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          {alphaLabel(row.alpha)}
                        </span>
                      )}
                    </button>
                  </Tip>
                </td>
                {METRICS.map(({ key }, index) => {
                  const value = row.values[key];
                  const { min, max } = spread[key];
                  const share =
                    max > min && value !== undefined
                      ? (value - min) / (max - min)
                      : 1;
                  return (
                    <td
                      key={key}
                      className={cn(
                        "py-0.5 pl-1 text-right",
                        index === METRICS.length - 1 && "rounded-r-md pr-0.5",
                      )}
                    >
                      {value === undefined ? (
                        <span className="px-1.5 text-muted-foreground">–</span>
                      ) : (
                        <span
                          className={cn(
                            "inline-block min-w-14 rounded px-1.5 py-0.5",
                            value === max && "font-semibold text-emerald-400",
                          )}
                          style={{
                            backgroundColor: `color-mix(in oklch, var(--color-emerald-400) ${Math.round(share * share * 30)}%, transparent)`,
                          }}
                        >
                          {formatScore(value)}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
