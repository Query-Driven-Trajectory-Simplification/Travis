"use client";

import {
  alphaLabel,
  compareMethods,
  DEFAULT_ALPHA,
  methodLabel,
  variantOf,
  type DatasetScore,
} from "@/lib/dataset";
import { InfoTip, Tip } from "@/components/tip";
import { cn } from "@/lib/utils";

// Methods down (alphas grouped under each), points kept across; the best
// score for each rate is green.
// Click a score to switch to that dataset. Datasets from an older backend
// run are left out, since their numbers can't be compared.
export function ScoreTable({
  metric,
  description,
  scores: allScores,
  format,
  current,
  pick,
}: {
  metric: string;
  description: string;
  scores: DatasetScore[];
  format: (value: number) => string;
  current: string;
  pick: (dataset: string) => void;
}) {
  // Datasets from an older backend run can't be compared, so they're left out
  const scores = allScores.filter(({ stale }) => !stale);
  const staleMethods = [
    ...new Set(
      allScores.filter(({ stale }) => stale).map(({ method }) => method),
    ),
  ];
  // One row per method and allocation alpha, the default alpha first
  const rows = [
    ...new Map(
      [...scores]
        .sort(
          (a, b) =>
            compareMethods(a.method, b.method) ||
            Number(b.alpha) - Number(a.alpha),
        )
        .map(({ method, alpha }) => [`${method}|${alpha}`, { method, alpha }]),
    ).values(),
  ];
  const allocated = new Set(
    rows
      .filter(({ alpha }) => alpha !== DEFAULT_ALPHA)
      .map(({ method }) => method),
  );
  const rates = [...new Set(scores.map(({ rate }) => rate))].sort(
    (a, b) => Number(a) - Number(b),
  );
  const best = new Map(
    rates.map((rate) => [
      rate,
      Math.max(
        ...scores.filter((s) => s.rate === rate).map(({ value }) => value),
      ),
    ]),
  );

  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-1 font-medium">
          {metric}
          <InfoTip label={`About ${metric}`}>
            {description} From 0 to 1, higher is better.
          </InfoTip>
        </span>
        <span className="text-muted-foreground">
          <span className="font-semibold text-success">Green</span> · best per
          rate · pick a score to view it
        </span>
      </div>
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          {metric} by method and points kept
        </caption>
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col" className="py-1 pr-2 text-left font-normal">
              Method
            </th>
            {rates.map((rate) => (
              <th
                key={rate}
                scope="col"
                className="px-1 py-1 text-right font-normal"
              >
                {rate}%
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ method, alpha }) => (
            <tr key={`${method}|${alpha}`} className="hover:bg-muted/40">
              <th
                scope="row"
                className="py-0.5 pr-2 text-left font-normal whitespace-nowrap"
              >
                <Tip content={variantOf(method)?.description} side="left">
                  <span>
                    {methodLabel(method)}
                    {allocated.has(method) && (
                      <span className="text-muted-foreground">
                        {" "}
                        {alphaLabel(alpha)}
                      </span>
                    )}
                  </span>
                </Tip>
              </th>
              {rates.map((rate) => {
                const score = scores.find(
                  (s) =>
                    s.method === method && s.rate === rate && s.alpha === alpha,
                );
                if (!score) return <td key={rate} />;
                const active = score.dataset === current;
                const isBest = score.value === best.get(rate);
                return (
                  <td key={rate} className="px-0.5 py-0.5 text-right">
                    <Tip content={score.title}>
                      <button
                        type="button"
                        onClick={() => pick(score.dataset)}
                        aria-pressed={active}
                        aria-label={`${methodLabel(method)}${allocated.has(method) ? ` ${alphaLabel(alpha)}` : ""} at ${rate}%: ${format(score.value)}${isBest ? ", best" : ""}`}
                        className={cn(
                          "w-full rounded px-1.5 py-1 text-right transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                          isBest && "font-semibold",
                          isBest && !active && "text-success",
                          active &&
                            "bg-foreground text-background hover:bg-foreground",
                        )}
                      >
                        {format(score.value)}
                      </button>
                    </Tip>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {staleMethods.length > 0 && (
        <p className="text-xs text-warning">
          Left out: {staleMethods.join(", ")}. From an older backend run, so
          they can&apos;t be compared with Original.
        </p>
      )}
    </div>
  );
}
