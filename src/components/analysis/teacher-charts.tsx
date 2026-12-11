"use client";

import { useState, type KeyboardEvent, type MouseEvent } from "react";
import {
  arrowStep,
  AXIS_TEXT,
  ChartTip,
  niceTicks,
  useWidth,
} from "@/components/analysis/chart";
import type { TeacherCurve, TeacherData, TeacherStep } from "@/lib/teacher";
import {
  recipeOf,
  RECIPES,
  stageLabel,
  STUDENT_COLOR,
} from "@/lib/teacher-terms";
import { formatNumber, formatScore } from "@/lib/utils";

const TEACHER_COLOR = "var(--series-1)";
const FOCUS_RING =
  "block overflow-visible rounded outline-none focus-visible:ring-2 focus-visible:ring-ring";

const signed = (value: number, digits = 4) =>
  `${value >= 0 ? "+" : "−"}${formatScore(Math.abs(value), digits)}`;

const tickText = (value: number, ticks: number[]) => {
  let digits = 0;
  while (
    digits < 8 &&
    ticks.some((tick) => Number(tick.toFixed(digits)) !== tick)
  )
    digits += 1;
  return formatScore(value, digits);
};

function nearestIndex(
  event: MouseEvent<SVGSVGElement>,
  count: number,
  x: (index: number) => number,
) {
  const box = event.currentTarget.getBoundingClientRect();
  const position = event.clientX - box.left;
  let nearest = 0;
  for (let index = 1; index < count; index++)
    if (Math.abs(x(index) - position) < Math.abs(x(nearest) - position))
      nearest = index;
  return nearest;
}

function useHover(count: number) {
  const [hover, setHover] = useState<number | null>(null);
  const keys = (event: KeyboardEvent) => {
    const step = arrowStep(event.key);
    if (step === 0) return;
    event.preventDefault();
    setHover((current) =>
      Math.min(count - 1, Math.max(0, (current ?? count - 1) + step)),
    );
  };
  return {
    hover,
    setHover,
    handlers: {
      tabIndex: 0,
      onMouseLeave: () => setHover(null),
      onFocus: () => setHover((current) => current ?? count - 1),
      onBlur: () => setHover(null),
      onKeyDown: keys,
    },
  };
}

type StagePoint = {
  step: TeacherStep;
  jT: number;
  passes: { count: number; switches: number } | null;
};

function stagePoints(steps: TeacherStep[]): StagePoint[] {
  let passes = 0;
  let switches = 0;
  return steps.flatMap((step) => {
    if (step.stage === "loop") {
      passes += 1;
      switches += step.accepted;
      return [];
    }
    if (step.jT === null) return [];
    return [
      {
        step,
        jT: step.jT,
        passes:
          step.stage === "BUDGET_LOOP" && passes > 0
            ? { count: passes, switches }
            : null,
      },
    ];
  });
}

const SHORT: Record<string, string> = {
  BUDGET_RDP: "Alloc.",
  BUDGET_CHOICE: "Choice",
  BUDGET_LOOP: "Loop",
  BUDGET_LOOP_REFINE: "Final",
};

const shortStage = (stage: string) =>
  SHORT[stage] ??
  stage.replace(/^refine(\d+)$/, "R$1").replace(/^point-trade(\d+)$/, "T$1");

const STAGE_HEIGHT = 200;
const STAGE_MARGIN = { top: 12, right: 14, bottom: 30, left: 48 };

export function StageChart({ steps }: { steps: TeacherStep[] }) {
  const [ref, width] = useWidth();
  const points = stagePoints(steps);
  const { hover, setHover, handlers } = useHover(points.length);
  if (points.length === 0) return null;
  const plotWidth = Math.max(0, width - STAGE_MARGIN.left - STAGE_MARGIN.right);
  const plotHeight = STAGE_HEIGHT - STAGE_MARGIN.top - STAGE_MARGIN.bottom;
  const x = (index: number) =>
    STAGE_MARGIN.left +
    (points.length < 2
      ? plotWidth / 2
      : (index / (points.length - 1)) * plotWidth);
  const values = points.map((point) => point.jT);
  const { lo, hi, ticks } = niceTicks(Math.min(...values), Math.max(...values));
  const y = (value: number) =>
    STAGE_MARGIN.top + ((hi - value) / (hi - lo)) * plotHeight;

  const bands: { stage: string; from: number; to: number }[] = [];
  points.forEach((point, index) => {
    const last = bands.at(-1);
    if (last && last.stage === point.step.stage) last.to = index;
    else bands.push({ stage: point.step.stage, from: index, to: index });
  });
  const half =
    points.length < 2 ? plotWidth / 2 : plotWidth / (points.length - 1) / 2;
  const bandX = (band: (typeof bands)[number]) => ({
    left: Math.max(STAGE_MARGIN.left, x(band.from) - half),
    right: Math.min(STAGE_MARGIN.left + plotWidth, x(band.to) + half),
  });

  const first = points[0].jT;
  const last = points.at(-1)!.jT;
  const hovered = hover === null ? null : points[hover];
  const previous = hover === null || hover === 0 ? null : points[hover - 1];

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg
          width={width}
          height={STAGE_HEIGHT}
          data-chart
          role="img"
          aria-label={`The teacher's objective J_T after each step, from ${formatScore(first, 4)} to ${formatScore(last, 4)}; use the arrow keys to read each step.`}
          onMouseMove={(event) =>
            setHover(nearestIndex(event, points.length, x))
          }
          {...handlers}
          className={FOCUS_RING}
        >
          {bands.map((band, index) => {
            const { left, right } = bandX(band);
            const label = stageLabel(band.stage);
            const text =
              right - left > label.length * 6.2
                ? label
                : shortStage(band.stage);
            return (
              <g key={`${band.stage}-${band.from}`}>
                {index % 2 === 1 && (
                  <rect
                    x={left}
                    y={STAGE_MARGIN.top}
                    width={right - left}
                    height={plotHeight}
                    fill="var(--muted)"
                    opacity={0.5}
                  />
                )}
                <text
                  x={(left + right) / 2}
                  y={STAGE_HEIGHT - STAGE_MARGIN.bottom + 16}
                  textAnchor="middle"
                  className={AXIS_TEXT}
                >
                  {right - left > text.length * 6.2 ? text : ""}
                </text>
              </g>
            );
          })}
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={STAGE_MARGIN.left}
                x2={STAGE_MARGIN.left + plotWidth}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--border)"
              />
              <text
                x={STAGE_MARGIN.left - 6}
                y={y(tick)}
                dy="0.32em"
                textAnchor="end"
                className={AXIS_TEXT}
              >
                {tickText(tick, ticks)}
              </text>
            </g>
          ))}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={STAGE_MARGIN.top}
              y2={STAGE_MARGIN.top + plotHeight}
              stroke="var(--muted-foreground)"
            />
          )}
          <polyline
            points={points
              .map((point, index) => `${x(index)},${y(point.jT)}`)
              .join(" ")}
            fill="none"
            stroke={TEACHER_COLOR}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {points.map((point, index) => (
            <circle
              key={index}
              cx={x(index)}
              cy={y(point.jT)}
              r={point.step.exact ? 4.5 : 2.5}
              fill={point.step.exact ? TEACHER_COLOR : "var(--card)"}
              stroke={point.step.exact ? "var(--card)" : TEACHER_COLOR}
              strokeWidth={point.step.exact ? 2 : 1.5}
            />
          ))}
        </svg>
      )}
      {hovered && hover !== null && (
        <ChartTip x={x(hover)} width={width}>
          <div className="mb-1 font-medium">
            {stageLabel(hovered.step.stage)}
            {hovered.step.round > 0 && ` · round ${hovered.step.round}`}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">
            <dt className="text-muted-foreground">
              J_T {hovered.step.exact ? "exact" : "running"}
            </dt>
            <dd className="text-right">{formatScore(hovered.jT, 4)}</dd>
            {previous && (
              <>
                <dt className="text-muted-foreground">Change</dt>
                <dd className="text-right">
                  {signed(hovered.jT - previous.jT)}
                </dd>
              </>
            )}
            {hovered.passes && (
              <>
                <dt className="text-muted-foreground">Recipe switches</dt>
                <dd className="text-right">
                  {formatNumber(hovered.passes.switches)} in{" "}
                  {hovered.passes.count} passes
                </dd>
              </>
            )}
            {hovered.step.candidates > 0 && (
              <>
                <dt className="text-muted-foreground">Moves kept</dt>
                <dd className="text-right">
                  {formatNumber(hovered.step.accepted)} of{" "}
                  {formatNumber(hovered.step.candidates)}
                </dd>
              </>
            )}
            <dt className="text-muted-foreground">Done after</dt>
            <dd className="text-right">
              {formatNumber(hovered.step.seconds, 1)} s
            </dd>
          </dl>
        </ChartTip>
      )}
    </div>
  );
}

const BAR_HEIGHT = 170;
const BAR_MARGIN = { top: 10, right: 8, bottom: 44, left: 58 };
const BAR_TARGET = 30;

export function AllocationChart({
  counts,
  equal,
}: {
  counts: TeacherData["allocation"]["counts"];
  equal: number;
}) {
  const [ref, width] = useWidth();
  const low = Math.min(equal, ...counts.map((entry) => entry.points));
  const high = Math.max(equal, ...counts.map((entry) => entry.points));
  const size = Math.max(1, Math.ceil((high - low + 1) / BAR_TARGET));
  const bins = Array.from(
    { length: Math.floor((high - low) / size) + 1 },
    (_, index) => {
      const from = low + index * size;
      const to = from + size - 1;
      return {
        from,
        to,
        count: counts
          .filter((entry) => entry.points >= from && entry.points <= to)
          .reduce((sum, entry) => sum + entry.count, 0),
      };
    },
  );
  const { hover, setHover, handlers } = useHover(bins.length);
  const plotWidth = Math.max(0, width - BAR_MARGIN.left - BAR_MARGIN.right);
  const plotHeight = BAR_HEIGHT - BAR_MARGIN.top - BAR_MARGIN.bottom;
  const slot = plotWidth / bins.length;
  const x = (index: number) => BAR_MARGIN.left + (index + 0.5) * slot;
  const xOf = (points: number) =>
    BAR_MARGIN.left + ((points - low + 0.5) / size) * slot;
  const { hi, ticks } = niceTicks(
    0,
    Math.max(1, ...bins.map((bin) => bin.count)),
    3,
  );
  const y = (value: number) =>
    BAR_MARGIN.top + ((hi - value) / hi) * plotHeight;
  const hovered = hover === null ? null : bins[hover];
  const xTicks = niceTicks(low, high, 5).ticks.filter(
    (tick) => tick >= low && tick <= high,
  );
  const range = (bin: (typeof bins)[number]) =>
    bin.from === bin.to ? `${bin.from}` : `${bin.from}–${bin.to}`;

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg
          width={width}
          height={BAR_HEIGHT}
          data-chart
          role="img"
          aria-label={`How many trajectories kept each number of points; the equal split is ${equal} points each. Use the arrow keys to read each bar.`}
          onMouseMove={(event) => setHover(nearestIndex(event, bins.length, x))}
          {...handlers}
          className={FOCUS_RING}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={BAR_MARGIN.left}
                x2={BAR_MARGIN.left + plotWidth}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--border)"
              />
              <text
                x={BAR_MARGIN.left - 6}
                y={y(tick)}
                dy="0.32em"
                textAnchor="end"
                className={AXIS_TEXT}
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}
          {bins.map((bin, index) => (
            <rect
              key={bin.from}
              x={BAR_MARGIN.left + index * slot + 1}
              y={y(bin.count)}
              width={Math.max(0, slot - 2)}
              height={Math.max(0, y(0) - y(bin.count))}
              rx={2}
              fill={TEACHER_COLOR}
              opacity={hover === null || hover === index ? 1 : 0.55}
            />
          ))}
          <line
            x1={xOf(equal)}
            x2={xOf(equal)}
            y1={BAR_MARGIN.top}
            y2={BAR_MARGIN.top + plotHeight}
            stroke="var(--foreground)"
            strokeDasharray="3 3"
          />
          <text
            x={xOf(equal) + 4}
            y={BAR_MARGIN.top + 8}
            className="fill-foreground text-[11px]"
          >
            equal split · {equal}
          </text>
          {xTicks.map((tick) => (
            <text
              key={tick}
              x={xOf(tick)}
              y={BAR_HEIGHT - BAR_MARGIN.bottom + 16}
              textAnchor="middle"
              className={AXIS_TEXT}
            >
              {tick}
            </text>
          ))}
          <text
            transform={`translate(10 ${BAR_MARGIN.top + plotHeight / 2}) rotate(-90)`}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            Trajectories
          </text>
          <text
            x={BAR_MARGIN.left + plotWidth / 2}
            y={BAR_HEIGHT - 2}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            Points kept per trajectory
          </text>
        </svg>
      )}
      {hovered && hover !== null && (
        <ChartTip x={x(hover)} width={width}>
          <div className="font-medium tabular-nums">
            {formatNumber(hovered.count)} trajectories
          </div>
          <div className="text-muted-foreground tabular-nums">
            kept {range(hovered)} points each
          </div>
        </ChartTip>
      )}
    </div>
  );
}

export function RecipeBars({ recipes }: { recipes: TeacherData["recipes"] }) {
  const shown = RECIPES.flatMap((recipe) => {
    const row = recipes.find((entry) => entry.recipe === recipe.key);
    return row && (row.choice > 0 || row.loop > 0) ? [{ recipe, row }] : [];
  });
  return (
    <table className="w-full text-xs tabular-nums">
      <caption className="sr-only">
        Trajectories using each recipe after Recipe choice and after the loop
      </caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 text-left font-normal">
            Recipe
          </th>
          <th scope="col" className="py-1 text-right font-normal">
            Recipe choice
          </th>
          <th scope="col" className="py-1 text-right font-normal">
            After the loop
          </th>
          <th scope="col" className="py-1 pl-2 text-right font-normal">
            Change
          </th>
        </tr>
      </thead>
      <tbody>
        {shown.map(({ recipe, row }) => {
          const change = row.loop - row.choice;
          return (
            <tr key={recipe.key} className="border-t">
              <th scope="row" className="py-1 text-left font-normal">
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ background: recipe.color }}
                  />
                  {recipe.label}
                </span>
              </th>
              <td className="py-1 text-right">{formatNumber(row.choice)}</td>
              <td className="py-1 text-right">{formatNumber(row.loop)}</td>
              <td className="py-1 pl-2 text-right text-muted-foreground">
                {change > 0 ? "+" : change < 0 ? "−" : ""}
                {formatNumber(Math.abs(change))}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const CURVE_HEIGHT = 220;
const CURVE_MARGIN = { top: 22, right: 14, bottom: 32, left: 58 };

export function ValueCurve({
  curve,
  student,
}: {
  curve: TeacherCurve;
  student: number | null;
}) {
  const [ref, width] = useWidth();
  const points = curve.values;
  const { hover, setHover, handlers } = useHover(points.length);
  if (points.length === 0) return null;
  const plotWidth = Math.max(0, width - CURVE_MARGIN.left - CURVE_MARGIN.right);
  const plotHeight = CURVE_HEIGHT - CURVE_MARGIN.top - CURVE_MARGIN.bottom;
  const minBudget = points[0].budget;
  const maxBudget = points.at(-1)!.budget;
  const xOf = (budget: number) =>
    CURVE_MARGIN.left +
    (maxBudget === minBudget
      ? plotWidth / 2
      : ((budget - minBudget) / (maxBudget - minBudget)) * plotWidth);
  const x = (index: number) => xOf(points[index].budget);
  const base =
    points.find((point) => point.budget === Math.min(curve.equal, maxBudget))
      ?.rdp ?? null;
  const relative = base !== null && base > 0;
  const scale = (value: number) => (relative ? value / base : value);
  const values = points.flatMap((point) =>
    point.rdp === null
      ? [scale(point.value)]
      : [scale(point.value), scale(point.rdp)],
  );
  const low = Math.min(...values);
  const nice = niceTicks(low, Math.max(...values));
  const lo = low >= -0.1 * Math.max(...values) ? Math.min(0, low) : nice.lo;
  const { hi } = nice;
  const ticks = nice.ticks.filter((tick) => tick >= lo);
  const unit = (value: number, digits: number) =>
    relative ? `${formatScore(value, digits)}×` : formatScore(value, 5);
  const y = (value: number) =>
    CURVE_MARGIN.top + ((hi - value) / (hi - lo)) * plotHeight;
  const budgetTicks = niceTicks(minBudget, maxBudget, 5).ticks.filter(
    (tick) => tick >= minBudget && tick <= maxBudget,
  );
  const markers = [
    { label: "Equal", budget: curve.equal, dash: "3 3", color: undefined },
    { label: "Allocated", budget: curve.budget, dash: "1 3", color: undefined },
    { label: "Final", budget: curve.final, dash: undefined, color: undefined },
    ...(student === null
      ? []
      : [
          {
            label: "Student",
            budget: student,
            dash: "6 3",
            color: STUDENT_COLOR,
          },
        ]),
  ]
    .map((marker) => ({
      ...marker,
      actual: marker.budget,
      budget: Math.min(Math.max(marker.budget, minBudget), maxBudget),
    }))
    .sort((a, b) => a.budget - b.budget);
  const clipped = markers.filter((marker) => marker.actual !== marker.budget);
  const hovered = hover === null ? null : points[hover];
  const before = hover === null || hover === 0 ? null : points[hover - 1];
  const dots = points.length <= 80;

  return (
    <div className="flex flex-col gap-2">
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={CURVE_HEIGHT}
            data-chart
            role="img"
            aria-label={`Value curve of trajectory ${curve.id}${relative ? ", as a multiple of RDP at the equal split" : ""}: its value at each budget from ${minBudget} to ${maxBudget} points, best recipe and RDP alone. Equal split ${curve.equal}, allocated ${curve.budget}, final ${curve.final} points. Use the arrow keys to read each budget.`}
            onMouseMove={(event) =>
              setHover(nearestIndex(event, points.length, x))
            }
            {...handlers}
            className={FOCUS_RING}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={CURVE_MARGIN.left}
                  x2={CURVE_MARGIN.left + plotWidth}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke="var(--border)"
                />
                <text
                  x={CURVE_MARGIN.left - 6}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className={AXIS_TEXT}
                >
                  {tickText(tick, ticks)}
                  {relative && "×"}
                </text>
              </g>
            ))}
            <text
              transform={`translate(10 ${CURVE_MARGIN.top + plotHeight / 2}) rotate(-90)`}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {relative ? "× RDP at equal split" : "Value"}
            </text>
            {budgetTicks.map((tick) => (
              <text
                key={tick}
                x={xOf(tick)}
                y={CURVE_HEIGHT - CURVE_MARGIN.bottom + 16}
                textAnchor="middle"
                className={AXIS_TEXT}
              >
                {formatNumber(tick)}
              </text>
            ))}
            <text
              x={CURVE_MARGIN.left + plotWidth / 2}
              y={CURVE_HEIGHT - 2}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              Points kept
            </text>
            {markers.map((marker, index) => (
              <g key={marker.label}>
                <line
                  x1={xOf(marker.budget)}
                  x2={xOf(marker.budget)}
                  y1={CURVE_MARGIN.top}
                  y2={CURVE_MARGIN.top + plotHeight}
                  stroke={marker.color ?? "var(--foreground)"}
                  strokeDasharray={marker.dash}
                  opacity={0.8}
                />
                <text
                  x={xOf(marker.budget)}
                  y={
                    CURVE_MARGIN.top +
                    (staggered(markers, index, xOf) ? 12 : -6)
                  }
                  textAnchor={
                    xOf(marker.budget) > CURVE_MARGIN.left + plotWidth - 30
                      ? "end"
                      : xOf(marker.budget) < CURVE_MARGIN.left + 30
                        ? "start"
                        : "middle"
                  }
                  paintOrder="stroke"
                  stroke="var(--card)"
                  strokeWidth={4}
                  className="fill-foreground text-[11px]"
                >
                  {markerLabel(markers, index)}
                </text>
              </g>
            ))}
            {hover !== null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={CURVE_MARGIN.top}
                y2={CURVE_MARGIN.top + plotHeight}
                stroke="var(--muted-foreground)"
              />
            )}
            <polyline
              points={points
                .flatMap((point) =>
                  point.rdp === null
                    ? []
                    : [`${xOf(point.budget)},${y(scale(point.rdp))}`],
                )
                .join(" ")}
              fill="none"
              stroke="var(--muted-foreground)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            <polyline
              points={points
                .map((point) => `${xOf(point.budget)},${y(scale(point.value))}`)
                .join(" ")}
              fill="none"
              stroke="var(--foreground)"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            {points.map((point, index) =>
              dots || hover === index ? (
                <circle
                  key={point.budget}
                  cx={xOf(point.budget)}
                  cy={y(scale(point.value))}
                  r={hover === index ? 4.5 : 3}
                  fill={recipeOf(point.recipe)?.color ?? "var(--foreground)"}
                  stroke="var(--card)"
                  strokeWidth={1}
                />
              ) : null,
            )}
          </svg>
        )}
        {hovered && hover !== null && (
          <ChartTip x={x(hover)} width={width}>
            <div className="mb-1 font-medium tabular-nums">
              {formatNumber(hovered.budget)} points kept
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">
              <dt className="text-muted-foreground">
                Best · {recipeOf(hovered.recipe)?.label ?? "—"}
              </dt>
              <dd className="text-right">{unit(scale(hovered.value), 2)}</dd>
              {hovered.rdp !== null && (
                <>
                  <dt className="text-muted-foreground">RDP</dt>
                  <dd className="text-right">{unit(scale(hovered.rdp), 2)}</dd>
                </>
              )}
              {before && (
                <>
                  <dt className="text-muted-foreground">Last point added</dt>
                  <dd className="text-right">
                    {relative
                      ? `${signed(scale(hovered.value - before.value), 3)}×`
                      : signed(hovered.value - before.value, 5)}
                  </dd>
                </>
              )}
            </dl>
          </ChartTip>
        )}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {RECIPES.filter((recipe) =>
          points.some((point) => point.recipe === recipe.key),
        ).map((recipe) => (
          <li key={recipe.key} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: recipe.color }}
            />
            Best is {recipe.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <svg width="14" height="2" aria-hidden className="overflow-visible">
            <line
              x2="14"
              stroke="var(--muted-foreground)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          </svg>
          RDP alone
        </li>
        {clipped.length > 0 && (
          <li className="text-warning">
            The curve stops at {formatNumber(maxBudget)} points;{" "}
            {clipped
              .map((marker) => `${marker.label} ${formatNumber(marker.actual)}`)
              .join(", ")}{" "}
            {clipped.length === 1 ? "is" : "are"} drawn at its edge.
          </li>
        )}
      </ul>
    </div>
  );
}

function staggered(
  markers: { label: string; budget: number; actual: number }[],
  index: number,
  xOf: (budget: number) => number,
): boolean {
  if (index === 0) return false;
  const previous = markers[index - 1];
  if (previous.budget === markers[index].budget)
    return staggered(markers, index - 1, xOf);
  const first = markers.findIndex(
    (marker) => marker.budget === previous.budget,
  );
  const room =
    (markerLabel(markers, first).length + markerLabel(markers, index).length) *
      4.5 +
    8;
  return (
    Math.abs(xOf(markers[index].budget) - xOf(previous.budget)) < room &&
    !staggered(markers, first, xOf)
  );
}

function markerLabel(
  markers: { label: string; budget: number; actual: number }[],
  index: number,
) {
  const marker = markers[index];
  const same = markers.filter((other) => other.budget === marker.budget);
  if (same[0] !== marker) return "";
  if (same.every((other) => other.actual === other.budget))
    return `${same.map((other) => other.label).join(" = ")} ${formatNumber(marker.budget)}`;
  return same
    .map(
      (other) =>
        `${other.label} ${formatNumber(other.actual)}${other.actual > other.budget ? " →" : other.actual < other.budget ? " ←" : ""}`,
    )
    .join(", ");
}
