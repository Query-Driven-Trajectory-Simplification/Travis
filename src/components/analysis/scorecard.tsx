"use client";

import { ChevronRight } from "lucide-react";

import { Notice } from "@/components/section";
import { InfoTip, Tip } from "@/components/tip";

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
import {
  NORMALISED_ABOUT,
  NOT_EXPORTED,
  SCORES,
  type ScorecardRow,
} from "@/lib/metrics";
import { cn, formatScore } from "@/lib/utils";

export const bestOf = (values: number[]) =>
  values.length === 0 ? undefined : Math.max(...values);

export const scoreMark = (value: number, best: number | undefined) => {
  if (best === undefined) return {};
  if (value === best)
    return {
      className: "font-semibold text-success",
      style: {
        backgroundColor:
          "color-mix(in oklch, var(--color-success) 22%, transparent)",
      },
    };
  return {};
};

export function HeldOutTag() {
  return (
    <span className="font-normal text-muted-foreground">
      {" "}
      · held out, two halves
    </span>
  );
}

export function ScoreLegend({ action }: { action: string }) {
  return (
    <span className="text-muted-foreground">
      <span className="font-semibold text-success">Green</span> · best ·{" "}
      {action}
    </span>
  );
}

function ScoreCell({
  value,
  best,
  strong = false,
}: {
  value: number | undefined;
  best: number | undefined;
  strong?: boolean;
}) {
  const mark = value === undefined ? {} : scoreMark(value, best);
  return (
    <td className="py-0.5 pl-1 text-right">
      {value === undefined ? (
        <span className="px-1.5 text-muted-foreground">–</span>
      ) : (
        <span
          className={cn(
            "inline-block min-w-14 rounded px-1.5 py-0.5",
            strong && "font-medium",
            mark.className,
          )}
          style={mark.style}
        >
          {formatScore(value)}
        </span>
      )}
    </td>
  );
}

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
  const best = Object.fromEntries(
    SCORES.map(({ key }) => [
      key,
      bestOf(
        shown.flatMap(({ scores }) =>
          scores[key] === undefined ? [] : [scores[key]],
        ),
      ),
    ]),
  );
  const outside = shown.some((row) => !row.exported);

  if (rows.length === 0)
    return (
      <Notice tone="empty">
        No scores yet. Run the backend and check BACKEND_DATA_DIR in .env.local.
      </Notice>
    );

  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          <span className="font-medium text-foreground">s = {rate}%</span>
          {keptAtRate(retention, rate) !== null &&
            ` · ${keptLabel(keptAtRate(retention, rate)!)} kept`}
          {outside && (
            <InfoTip label="About methods made outside">{NOT_EXPORTED}</InfoTip>
          )}
        </span>
        <ScoreLegend action="pick a row to view it" />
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
            {SCORES.map((metric) => (
              <th
                key={metric.key}
                scope="col"
                className="py-1 text-right align-bottom font-normal"
              >
                <Tip
                  content={
                    <>
                      <span className="font-medium">{metric.metric}</span> ·{" "}
                      {metric.about} {NORMALISED_ABOUT}
                      {metric.tab && ` Opens the ${metric.label} tab.`}
                    </>
                  }
                >
                  {metric.tab ? (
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
                  ) : (
                    <span className="inline-flex flex-col items-end px-1.5 py-0.5">
                      <span
                        className={cn(
                          "font-medium text-foreground",
                          metric.key === "J4" && "font-semibold",
                        )}
                      >
                        {metric.label}
                      </span>
                      <span className="text-[11px]">{metric.metric}</span>
                    </span>
                  )}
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
                      {row.method === "STUDENT" && <HeldOutTag />}
                      {allocated.has(row.method) && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          {alphaLabel(row.alpha)}
                        </span>
                      )}
                      {!row.exported && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · outside
                        </span>
                      )}
                    </button>
                  </Tip>
                </th>
                {SCORES.map(({ key }) => (
                  <ScoreCell
                    key={key}
                    value={row.scores[key]}
                    best={best[key]}
                    strong={key === "J4"}
                  />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
