"use client";

import { ChevronRight } from "lucide-react";

import { Notice } from "@/components/section";
import { Tip } from "@/components/tip";

import { useSwitchAnalysis, useView } from "@/components/view/view-context";
import {
  alphaLabel,
  compareMethods,
  keptAtRate,
  keptLabel,
  datasetPatch,
  DEFAULT_ALPHA,
  methodLabel,
  splitDataset,
  methodDescription,
} from "@/lib/dataset";
import { METRICS, type ScorecardRow } from "@/lib/metrics";
import { cn, formatScore, formatSeconds } from "@/lib/utils";

export const TIME_ABOUT =
  "Wall-clock time the backend took to make this simplification at this budget share, on the whole database. Teacher arms count from the start of the teacher's run, after its training queries are built or loaded; Student counts features, both predictions and point selection. – means the backend wrote no timing for it.";

export function Scorecard({ rows }: { rows: ScorecardRow[] }) {
  const { view, change, retention } = useView();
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
      <Notice tone="empty">
        No scores yet. Run the backend and check BACKEND_DATA_DIR in .env.local.
      </Notice>
    );

  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="text-muted-foreground">
          Raw scores of all methods at budget share{" "}
          <span className="font-medium text-foreground">s = {rate}%</span>
          {keptAtRate(retention, rate) !== null &&
            ` · ${keptLabel(keptAtRate(retention, rate)!)} of all points kept`}
        </span>
        <span className="text-muted-foreground">
          <span className="font-semibold text-success">Green</span> · best per
          metric · stronger tint is closer to it · pick a row to view it
        </span>
      </div>
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          Every method&apos;s score per query type at budget share s = {rate}%
        </caption>
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col" className="py-1 pr-2 text-left font-normal">
              Method
            </th>
            {METRICS.map((metric) => (
              <th
                key={metric.key}
                scope="col"
                className="py-1 text-right font-normal"
              >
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
            <th
              scope="col"
              className="py-1 pl-2 text-right align-bottom font-normal"
            >
              <Tip content={TIME_ABOUT}>
                <span className="inline-flex flex-col items-end px-1.5 py-0.5">
                  <span className="font-medium text-foreground">Time</span>
                  <span className="text-[11px]">to simplify</span>
                </span>
              </Tip>
            </th>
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
                <th
                  scope="row"
                  className="rounded-l-md py-1 pr-2 pl-1.5 text-left font-normal whitespace-nowrap"
                >
                  <Tip content={methodDescription(row.method)} side="left">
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
                      {row.method === "STUDENT" && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · not held out
                        </span>
                      )}
                    </button>
                  </Tip>
                </th>
                {METRICS.map(({ key }) => {
                  const value = row.values[key];
                  const { min, max } = spread[key];
                  const share =
                    max > min && value !== undefined
                      ? (value - min) / (max - min)
                      : 1;
                  return (
                    <td key={key} className="py-0.5 pl-1 text-right">
                      {value === undefined ? (
                        <span className="px-1.5 text-muted-foreground">–</span>
                      ) : (
                        <span
                          className={cn(
                            "inline-block min-w-14 rounded px-1.5 py-0.5",
                            value === max && "font-semibold text-success",
                          )}
                          style={{
                            backgroundColor: `color-mix(in oklch, var(--color-success) ${Math.round(share * share * 30)}%, transparent)`,
                          }}
                        >
                          {formatScore(value)}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="rounded-r-md py-0.5 pr-1.5 pl-2 text-right text-muted-foreground">
                  {row.seconds === null ? "–" : formatSeconds(row.seconds)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        Time is wall-clock on the whole database. Teacher arms leave out
        building their training queries; Student leaves out its training.
      </p>
    </div>
  );
}
