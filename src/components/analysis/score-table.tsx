"use client";

import {
  alphaLabel,
  compareMethods,
  keptAtRate,
  keptLabel,
  DEFAULT_ALPHA,
  methodLabel,
  methodDescription,
  type DatasetScore,
} from "@/lib/dataset";
import { InfoTip, Tip } from "@/components/tip";
import { Notice } from "@/components/section";
import { useView } from "@/components/view/view-context";
import { METRICS, type MetricKey } from "@/lib/metrics";
import { cn } from "@/lib/utils";

// Methods down (alphas grouped under each), budget shares across; the best
// score for each rate is green.
// Click a score to switch to that dataset. Datasets from an older backend
// run are left out, since their numbers can't be compared.
export function ScoreTable({
  metric: key,
  scores: allScores,
  format,
  current,
  pick,
}: {
  metric: MetricKey;
  scores: DatasetScore[];
  format: (value: number) => string;
  current: string;
  pick: (dataset: string) => void;
}) {
  const { retention } = useView();
  const metric = METRICS.find((entry) => entry.key === key)!;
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
          {metric.metric}
          <span className="font-normal text-muted-foreground">· raw</span>
          <InfoTip label={`About ${metric.metric}`}>
            {metric.about} From 0 to 1, higher is better. Raw, not normalised
            against keeping only endpoints as in the paper.
          </InfoTip>
        </span>
        <span className="text-muted-foreground">
          <span className="font-semibold text-success">Green</span> · best per
          rate · pick a score to view it
        </span>
      </div>
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          {metric.label} {metric.metric} by method and budget share s
        </caption>
        <thead>
          <tr className="text-muted-foreground">
            <th
              scope="col"
              className="py-1 pr-2 text-left align-bottom font-normal"
            >
              Method
            </th>
            {rates.map((rate) => (
              <th
                key={rate}
                scope="col"
                className="px-1 py-1 text-right font-normal"
              >
                <span className="block text-foreground">s = {rate}%</span>
                {keptAtRate(retention, rate) !== null && (
                  <span className="block text-[11px]">
                    {keptLabel(keptAtRate(retention, rate)!)} kept
                  </span>
                )}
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
                <Tip content={methodDescription(method)} side="left">
                  <span>
                    {methodLabel(method)}
                    {allocated.has(method) && (
                      <span className="text-muted-foreground">
                        {" "}
                        {alphaLabel(alpha)}
                      </span>
                    )}
                    {method === "STUDENT" && (
                      <span className="text-muted-foreground">
                        {" "}
                        · not held out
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
                        aria-label={`${methodLabel(method)}${allocated.has(method) ? ` ${alphaLabel(alpha)}` : ""} at s = ${rate}%: ${format(score.value)}${isBest ? ", best" : ""}`}
                        className={cn(
                          "w-full rounded px-1.5 py-1 text-right transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                          isBest && "font-semibold text-success",
                          active &&
                            "bg-muted font-semibold ring-1 ring-foreground/60 ring-inset",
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
        <Notice tone="stale">
          Left out: {staleMethods.map(methodLabel).join(", ")}. From an older
          backend run, so they can&apos;t be compared with Original.
        </Notice>
      )}
    </div>
  );
}
