"use client";

import { alphaLabel, DEFAULT_ALPHA, type DatasetScore } from "@/lib/dataset";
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
            a.method.localeCompare(b.method) ||
            Number(b.alpha) - Number(a.alpha),
        )
        .map(({ method, alpha }) => [`${method}|${alpha}`, { method, alpha }]),
    ).values(),
  ];
  const hasAlphas = rows.some(({ alpha }) => alpha !== DEFAULT_ALPHA);
  const groups = [...new Set(rows.map(({ method }) => method))].map(
    (method) => ({
      method,
      alphas: rows
        .filter((row) => row.method === method)
        .map(({ alpha }) => alpha),
    }),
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
    <div className="flex flex-col gap-2 border-b pb-4">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{metric}</span>:{" "}
        {description} From 0 to 1, higher is better.{" "}
        <span className="font-semibold text-success">Bold green</span> marks the
        best score in each rate column.
      </p>
      <table className="w-full max-w-md text-xs tabular-nums">
        <caption className="sr-only">
          {metric} by method and points kept
        </caption>
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col" className="py-1 pr-2 text-left font-normal">
              Method
            </th>
            {hasAlphas && (
              <th scope="col" className="py-1 pr-2 text-left font-normal">
                α
              </th>
            )}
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
        {groups.map(({ method, alphas }) => (
          <tbody key={method} className="border-t first:border-t-0">
            {alphas.map((alpha, index) => (
              <tr key={alpha}>
                {index === 0 && (
                  <th
                    scope={hasAlphas ? "rowgroup" : "row"}
                    rowSpan={alphas.length}
                    className="py-0.5 pr-2 text-left align-top font-normal whitespace-nowrap"
                  >
                    {method}
                  </th>
                )}
                {hasAlphas && (
                  <th
                    scope="row"
                    className="py-0.5 pr-2 text-left font-normal whitespace-nowrap text-muted-foreground"
                  >
                    {alpha}
                  </th>
                )}
                {rates.map((rate) => {
                  const score = scores.find(
                    (s) =>
                      s.method === method &&
                      s.rate === rate &&
                      s.alpha === alpha,
                  );
                  if (!score) return <td key={rate} />;
                  const active = score.dataset === current;
                  const isBest = score.value === best.get(rate);
                  return (
                    <td key={rate} className="px-0.5 py-0.5 text-right">
                      <button
                        type="button"
                        onClick={() => pick(score.dataset)}
                        aria-pressed={active}
                        aria-label={`${method}${hasAlphas ? ` ${alphaLabel(alpha)}` : ""} at ${rate}%: ${format(score.value)}${isBest ? ", best" : ""}`}
                        title={score.title}
                        className={cn(
                          "w-full rounded px-1.5 py-1 text-right transition-colors hover:bg-muted",
                          isBest && "font-semibold",
                          isBest && !active && "text-success",
                          active &&
                            "bg-foreground text-background hover:bg-foreground",
                        )}
                      >
                        {format(score.value)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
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
