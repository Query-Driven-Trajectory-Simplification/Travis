"use client";

import { alphaLabel, DEFAULT_ALPHA, type DatasetScore } from "@/lib/dataset";
import { cn } from "@/lib/utils";

// Methods down, points kept across; the best method for each rate is green.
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
        <span className="text-emerald-400">Green</span> is the best method for
        each rate.
      </p>
      <table className="w-full max-w-md text-xs tabular-nums">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 pr-2 text-left font-normal">Method</th>
            {rates.map((rate) => (
              <th key={rate} className="px-1 py-1 text-right font-normal">
                {rate}%
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ method, alpha }) => (
            <tr key={`${method}|${alpha}`}>
              <td className="py-0.5 pr-2 whitespace-nowrap">
                {method}
                {hasAlphas && (
                  <span className="text-muted-foreground">
                    {" "}
                    {alphaLabel(alpha)}
                  </span>
                )}
              </td>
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
                    <button
                      type="button"
                      onClick={() => pick(score.dataset)}
                      aria-pressed={active}
                      title={score.title}
                      className={cn(
                        "w-full rounded px-1.5 py-1 text-right transition-colors hover:bg-muted",
                        isBest && "font-semibold text-emerald-400",
                        active &&
                          "bg-foreground text-background hover:bg-foreground",
                        active && isBest && "text-emerald-700",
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
      </table>
    </div>
  );
}
