"use client";

import { useEffect, useRef, useState } from "react";
import { InfoTip } from "@/components/tip";
import { useView } from "@/components/view/view-context";
import {
  alphaLabel,
  keptAtRate,
  keptLabel,
  methodFamily,
  methodLabel,
  splitDataset,
} from "@/lib/dataset";
import { METRICS, type MetricKey, type ScorecardRow } from "@/lib/metrics";
import { cn, formatScore } from "@/lib/utils";

const FAMILY_COLORS: Record<string, string> = {
  TEACHER: "var(--series-1)",
  RDP: "var(--series-2)",
  SED: "var(--series-3)",
  MLSimp: "var(--series-4)",
  UNIFORM: "var(--series-5)",
  RL4: "var(--series-6)",
  RDP_GLOBAL: "var(--series-7)",
  STUDENT: "var(--series-8)",
};
const FAMILY_ORDER = Object.keys(FAMILY_COLORS);

const HEIGHT = 220;
const MARGIN = { top: 18, right: 10, bottom: 34, left: 30 };

type Series = {
  key: string;
  selected: boolean;
  label: string;
  color: string;
  points: Partial<
    Record<string, { dataset: string; values: ScorecardRow["values"] }>
  >;
};

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const mean = (rows: ScorecardRow[]) => {
  const values = rows.flatMap((row) => Object.values(row.values));
  return values.length === 0
    ? -Infinity
    : values.reduce((sum, value) => sum + value, 0) / values.length;
};

function buildSeries(rows: ScorecardRow[], current: string): Series[] {
  const selected = splitDataset(current);
  return FAMILY_ORDER.flatMap((family) => {
    const own = rows.filter((row) => methodFamily(row.method) === family);
    if (own.length === 0) return [];
    const groups = Map.groupBy(own, (row) => `${row.method}|${row.alpha}`);
    const picked =
      selected && methodFamily(selected.method) === family
        ? `${selected.method}|${selected.alpha}`
        : null;
    const key =
      picked && groups.has(picked)
        ? picked
        : [...groups.keys()].reduce((best, next) =>
            mean(groups.get(next)!) > mean(groups.get(best)!) ? next : best,
          );
    const chosen = groups.get(key)!;
    const { method, alpha } = chosen[0];
    const alphas = new Set(
      own.filter((row) => row.method === method).map((row) => row.alpha),
    );
    return [
      {
        key,
        selected: key === picked,
        label:
          alphas.size > 1
            ? `${methodLabel(method)} ${alphaLabel(alpha)}`
            : methodLabel(method),
        color: FAMILY_COLORS[family],
        points: Object.fromEntries(
          chosen.map((row) => [
            row.rate,
            { dataset: row.dataset, values: row.values },
          ]),
        ),
      },
    ];
  });
}

function yScale(values: number[]) {
  if (values.length === 0)
    return { lo: 0, hi: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = max - min <= 0.2 ? 0.05 : max - min <= 0.5 ? 0.1 : 0.25;
  let lo = Math.max(0, Math.floor(min / step - 1e-9) * step);
  const hi = Math.min(1, Math.ceil(max / step - 1e-9) * step);
  if (hi - lo < 2 * step) lo = Math.max(0, hi - 2 * step);
  const ticks: number[] = [];
  for (let tick = lo; tick <= hi + 1e-9; tick += step)
    ticks.push(Math.round(tick * 100) / 100);
  return { lo, hi, ticks };
}

const tickLabel = (tick: number) =>
  tick === 0 || tick === 1 ? String(tick) : tick.toFixed(2).slice(1);

function Panel({
  metric,
  series,
  rates,
  current,
  focused,
  side,
}: {
  metric: (typeof METRICS)[number];
  series: Series[];
  rates: string[];
  current: string;
  focused: string | null;
  side: "left" | "right" | "auto";
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (index: number) =>
    MARGIN.left +
    (rates.length < 2
      ? plotWidth / 2
      : (index / (rates.length - 1)) * plotWidth);
  const valueOf = (entry: Series, rate: string) =>
    entry.points[rate]?.values[metric.key as MetricKey];
  const { lo, hi, ticks } = yScale(
    series.flatMap((entry) =>
      rates.flatMap((rate) => valueOf(entry, rate) ?? []),
    ),
  );
  const y = (value: number) =>
    MARGIN.top + ((hi - value) / (hi - lo)) * plotHeight;

  const hovered = hover === null ? null : rates[hover];
  const listed =
    hovered === null
      ? []
      : series
          .flatMap((entry) => {
            const value = valueOf(entry, hovered);
            return value === undefined ? [] : [{ entry, value }];
          })
          .sort((a, b) => b.value - a.value);

  return (
    <figure className="flex min-w-0 flex-col gap-1">
      <figcaption className="text-xs">
        <span className="font-medium">{metric.label}</span>{" "}
        <span className="text-muted-foreground">{metric.metric}</span>
      </figcaption>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${metric.label} ${metric.metric} for each method by budget share; use the arrow keys to read the values. Y-axis from ${tickLabel(lo)} to ${tickLabel(hi)}. The table below has the same numbers.`}
            onMouseMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const position = event.clientX - box.left;
              let nearest = 0;
              rates.forEach((_, index) => {
                if (
                  Math.abs(x(index) - position) <
                  Math.abs(x(nearest) - position)
                )
                  nearest = index;
              });
              setHover(nearest);
            }}
            onMouseLeave={() => setHover(null)}
            tabIndex={0}
            onFocus={() => setHover((current) => current ?? rates.length - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={(event) => {
              const step =
                event.key === "ArrowRight"
                  ? 1
                  : event.key === "ArrowLeft"
                    ? -1
                    : 0;
              if (step === 0) return;
              event.preventDefault();
              setHover((current) =>
                Math.min(
                  rates.length - 1,
                  Math.max(0, (current ?? rates.length - 1) + step),
                ),
              );
            }}
            className="block overflow-visible rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotWidth}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke="var(--border)"
                  strokeWidth={1}
                />
                <text
                  x={MARGIN.left - 6}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground text-[11px] tabular-nums"
                >
                  {tickLabel(tick)}
                </text>
              </g>
            ))}
            {rates.map((rate, index) => (
              <text
                key={rate}
                x={x(index)}
                y={HEIGHT - MARGIN.bottom + 16}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {rate}%
              </text>
            ))}
            <text
              x={MARGIN.left + plotWidth / 2}
              y={HEIGHT - 2}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              Budget share s
            </text>
            {hover !== null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke="var(--muted-foreground)"
                strokeWidth={1}
              />
            )}
            {series.map((entry) => {
              const points = rates.flatMap((rate, index) => {
                const value = valueOf(entry, rate);
                return value === undefined
                  ? []
                  : [
                      {
                        rate,
                        x: x(index),
                        y: y(value),
                        dataset: entry.points[rate]!.dataset,
                      },
                    ];
              });
              const dim = focused !== null && focused !== entry.key;
              return (
                <g
                  key={entry.key}
                  opacity={dim ? 0.2 : 1}
                  className="transition-opacity duration-150"
                >
                  <polyline
                    points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke={entry.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {points.map((p) => (
                    <circle
                      key={p.rate}
                      cx={p.x}
                      cy={p.y}
                      r={p.dataset === current ? 5.5 : 4}
                      fill={entry.color}
                      stroke={
                        p.dataset === current
                          ? "var(--foreground)"
                          : "var(--card)"
                      }
                      strokeWidth={2}
                    />
                  ))}
                </g>
              );
            })}
            {series.map((entry) => {
              const labelled =
                focused === null ? entry.selected : focused === entry.key;
              const index = rates.findLastIndex(
                (rate) => valueOf(entry, rate) !== undefined,
              );
              if (!labelled || index < 0) return null;
              const at = y(valueOf(entry, rates[index])!);
              const crowded = series.some((other) => {
                const value = valueOf(other, rates[index]);
                return (
                  other.key !== entry.key &&
                  value !== undefined &&
                  y(value) < at &&
                  at - y(value) < 16
                );
              });
              return (
                <text
                  key={entry.key}
                  x={x(index) - 8}
                  y={crowded ? at + 16 : at - 9}
                  textAnchor="end"
                  paintOrder="stroke"
                  stroke="var(--card)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  className="fill-foreground text-[11px] font-medium"
                >
                  {entry.label}
                </text>
              );
            })}
          </svg>
        )}
        {hover !== null && listed.length > 0 && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 min-w-44 rounded-md border bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-popover"
            style={
              side === "left" || (side === "auto" && x(hover) > width / 2)
                ? { right: width - x(hover) + 10 }
                : { left: x(hover) + 10 }
            }
          >
            <div className="mb-1 font-medium tabular-nums">s = {hovered}%</div>
            <ul className="flex flex-col gap-0.5">
              {listed.map(({ entry, value }) => (
                <li key={entry.key} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="h-0.5 w-3 shrink-0 rounded-full"
                    style={{ background: entry.color }}
                  />
                  <span className="flex-1 truncate">{entry.label}</span>
                  <span className="tabular-nums">{formatScore(value)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </figure>
  );
}

export function ScoreCurves({ rows }: { rows: ScorecardRow[] }) {
  const { view, retention } = useView();
  const [focused, setFocused] = useState<string | null>(null);
  const series = buildSeries(rows, view.trajectoryDataset);
  const rates = [...new Set(rows.map(({ rate }) => rate))].sort(
    (a, b) => Number(a) - Number(b),
  );
  if (series.length === 0 || rates.length === 0) return null;
  const kept = rates
    .map((rate) => {
      const share = keptAtRate(retention, rate);
      return share === null ? null : `${rate}% → ${keptLabel(share)}`;
    })
    .filter(Boolean);

  return (
    <div className="@container flex flex-col gap-3">
      <p className="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground tabular-nums">
        <span className="font-medium text-foreground">Raw scores</span>
        <InfoTip label="About these charts">
          Not normalised yet: the paper scales each score so 0 is endpoints
          only, which needs endpoint scores the backend doesn&apos;t export.
          Each panel&apos;s y-axis is zoomed to its data. Each family shows its
          best variant and α, or the one you picked.
        </InfoTip>
        {kept.length > 0 && (
          <span>
            Points kept:{" "}
            {kept.map((item, index) => (
              <span key={item} className="whitespace-nowrap">
                {index > 0 && " · "}
                {item}
              </span>
            ))}
          </span>
        )}
      </p>
      <ul className="flex flex-wrap gap-x-1 gap-y-1 text-xs">
        {series.map((entry) => (
          <li key={entry.key}>
            <button
              type="button"
              onMouseEnter={() => setFocused(entry.key)}
              onMouseLeave={() => setFocused(null)}
              onFocus={() => setFocused(entry.key)}
              onBlur={() => setFocused(null)}
              aria-label={`Highlight ${entry.label}`}
              className={cn(
                "flex items-center gap-1.5 rounded px-1.5 py-0.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                focused === entry.key && "bg-muted",
              )}
            >
              <span
                aria-hidden
                className="h-0.5 w-3.5 rounded-full"
                style={{ background: entry.color }}
              />
              {entry.label}
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-1 gap-x-4 gap-y-6 @lg:grid-cols-3">
        {METRICS.map((metric, index) => (
          <Panel
            key={metric.key}
            metric={metric}
            series={series}
            rates={rates}
            current={view.trajectoryDataset}
            focused={focused}
            side={
              index === 0
                ? "right"
                : index === METRICS.length - 1
                  ? "left"
                  : "auto"
            }
          />
        ))}
      </div>
    </div>
  );
}
