"use client";

import {
  alphaLabel,
  compareMethods,
  keptAtRate,
  keptLabel,
  DEFAULT_ALPHA,
  methodLabel,
  methodDescription,
  splitDataset,
  type DatasetScore,
} from "@/lib/dataset";
import { InfoTip, Tip } from "@/components/tip";
import {
  bestOf,
  HeldOutTag,
  ScoreLegend,
  scoreMark,
} from "@/components/analysis/scorecard";
import { MetricCurve } from "@/components/analysis/score-curves";
import { Notice } from "@/components/section";
import { useView } from "@/components/view/view-context";
import {
  NORMALISED_ABOUT,
  normalise,
  SCORES,
  type QueryKey,
} from "@/lib/metrics";
import { cn, formatScore } from "@/lib/utils";

export function ScoreTable({
  metric: key,
  scores: allScores,
  current,
  pick,
}: {
  metric: QueryKey;
  scores: DatasetScore[];
  current: string;
  pick: (dataset: string) => void;
}) {
  const { view, retention, floors, outside } = useView();
  const metric = SCORES.find((entry) => entry.key === key)!;
  const floor = floors[key];
  if (floor === undefined)
    return (
      <Notice tone="empty">
        No endpoints-only floor yet, so {metric.label} can&apos;t be normalised.
        Run the backend with export_results to write
        scores_&lt;dataset&gt;.parquet.
      </Notice>
    );
  const scores = allScores
    .filter(({ stale }) => !stale)
    .map((score) => ({
      ...score,
      value: normalise(score.value, floor),
      title: `Raw ${metric.metric} ${formatScore(score.value)}${score.title ? ` · ${score.title}` : ""}`,
    }));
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
      bestOf(scores.filter((s) => s.rate === rate).map(({ value }) => value)),
    ]),
  );
  const outsideMethods = new Set(
    scores
      .filter(({ dataset }) => outside.includes(dataset))
      .map(({ method }) => method),
  );

  const wanted = splitDataset(current)?.rate ?? view.preferredRate ?? "1";
  const shown = rates.includes(wanted) ? wanted : (rates[0] ?? "");
  const curveRows = scores.map((score) => ({
    dataset: score.dataset,
    method: score.method,
    rate: score.rate,
    alpha: score.alpha,
    scores: { [key]: score.value },
    exported: !outside.includes(score.dataset),
  }));

  return (
    <div className="@container">
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-6 @4xl:grid-cols-[minmax(0,42rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-1 font-medium">
              {metric.metric}
              <span className="font-normal text-muted-foreground">
                · normalised
              </span>
              <InfoTip label={`About ${metric.metric}`}>
                {metric.about} {NORMALISED_ABOUT} The endpoints-only raw score
                is {formatScore(floor)}; hover a score for its raw value.
              </InfoTip>
            </span>
            <ScoreLegend action="pick a score to view it" />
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
                        {method === "STUDENT" && <HeldOutTag />}
                        {allocated.has(method) && (
                          <span className="text-muted-foreground">
                            {" "}
                            {alphaLabel(alpha)}
                          </span>
                        )}
                        {outsideMethods.has(method) && (
                          <span className="text-muted-foreground">
                            {" "}
                            · outside
                          </span>
                        )}
                      </span>
                    </Tip>
                  </th>
                  {rates.map((rate) => {
                    const score = scores.find(
                      (s) =>
                        s.method === method &&
                        s.rate === rate &&
                        s.alpha === alpha,
                    );
                    if (!score) return <td key={rate} />;
                    const active = score.dataset === current;
                    const mark = scoreMark(score.value, best.get(rate));
                    const isBest = score.value === best.get(rate);
                    return (
                      <td key={rate} className="px-0.5 py-0.5 text-right">
                        <Tip content={score.title}>
                          <button
                            type="button"
                            onClick={() => pick(score.dataset)}
                            style={mark.style}
                            aria-pressed={active}
                            aria-label={`${methodLabel(method)}${allocated.has(method) ? ` ${alphaLabel(alpha)}` : ""} at s = ${rate}%: ${formatScore(score.value)}${isBest ? ", best" : ""}`}
                            className={cn(
                              "w-full rounded px-1.5 py-1 text-right transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                              mark.className,
                              active &&
                                "bg-muted font-semibold ring-1 ring-foreground/60 ring-inset",
                            )}
                          >
                            {formatScore(score.value)}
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
              Left out: {staleMethods.map(methodLabel).join(", ")}. Answered on
              other queries than Original, so they can&apos;t be compared.
            </Notice>
          )}
        </div>
        <MetricCurve metric={metric} rows={curveRows} shown={shown} />
      </div>
    </div>
  );
}
