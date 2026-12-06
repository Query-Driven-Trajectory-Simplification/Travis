"use client";

import { useState } from "react";
import {
  arrowStep,
  AXIS_TEXT,
  ChartTip,
  niceTicks,
  SaveSvg,
  useWidth,
} from "@/components/analysis/chart";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { Glossary } from "@/components/analysis/glossary";
import { ValueCurve } from "@/components/analysis/teacher-charts";
import { Metric, Notice, Section } from "@/components/section";
import { InfoTip, Tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useSelect, useView } from "@/components/view/view-context";
import {
  datasetLabel,
  datasetPatch,
  joinDataset,
  NOT_HELD_OUT,
} from "@/lib/dataset";
import { METRICS, type ScorecardRow } from "@/lib/metrics";
import type {
  BudgetFit,
  Deviation,
  StudentChoice,
  StudentData,
  TrainingPoint,
  WeightBin,
} from "@/lib/student";
import type { TeacherCurve } from "@/lib/teacher";
import { recipeOf, STUDENT_COLOR } from "@/lib/teacher-terms";
import {
  cn,
  formatNumber,
  formatPercent,
  formatScore,
  formatSeconds,
} from "@/lib/utils";

const FOCUS_RING =
  "block overflow-visible rounded outline-none focus-visible:ring-2 focus-visible:ring-ring";

const LOSS_HEIGHT = 148;
const LOSS_MARGIN = { top: 10, right: 10, bottom: 34, left: 44 };

function LossChart({
  stage,
  points,
}: {
  stage: string;
  points: TrainingPoint[];
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return null;
  const plotWidth = Math.max(0, width - LOSS_MARGIN.left - LOSS_MARGIN.right);
  const plotHeight = LOSS_HEIGHT - LOSS_MARGIN.top - LOSS_MARGIN.bottom;
  const last = points.at(-1)!;
  const x = (index: number) =>
    LOSS_MARGIN.left +
    (points.length < 2
      ? plotWidth / 2
      : (index / (points.length - 1)) * plotWidth);
  const losses = points.map((point) => point.loss);
  const { lo, hi, ticks } = niceTicks(
    Math.min(...losses),
    Math.max(...losses),
    3,
  );
  const y = (value: number) =>
    LOSS_MARGIN.top + ((hi - value) / (hi - lo)) * plotHeight;
  const step = Math.max(1, Math.floor(points.length / plotWidth));
  const hovered = hover === null ? null : points[hover];
  const firstEpoch = points[0].epoch;
  const xEpoch = (epoch: number) =>
    LOSS_MARGIN.left +
    (last.epoch === firstEpoch
      ? plotWidth / 2
      : ((epoch - firstEpoch) / (last.epoch - firstEpoch)) * plotWidth);
  const epochTicks = niceTicks(firstEpoch, last.epoch, 4).ticks.filter(
    (tick) => tick >= firstEpoch && tick <= last.epoch,
  );

  return (
    <figure data-export className="flex min-w-0 flex-col gap-1">
      <figcaption className="flex items-center gap-1 text-xs">
        <span className="font-medium">Training loss</span>
        <span className="text-muted-foreground tabular-nums">
          {formatScore(last.loss, 4)} after {formatNumber(last.epoch)} epochs
        </span>
        <SaveSvg
          name={`travis-student-loss-${stage.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          title={`Student ${stage} training loss per epoch`}
        />
      </figcaption>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={LOSS_HEIGHT}
            data-chart
            role="img"
            aria-label={`${stage} training loss per epoch, from ${formatScore(points[0].loss, 4)} to ${formatScore(last.loss, 4)}; use the arrow keys to read each epoch.`}
            tabIndex={0}
            onMouseMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const position = event.clientX - box.left - LOSS_MARGIN.left;
              setHover(
                Math.min(
                  points.length - 1,
                  Math.max(
                    0,
                    Math.round((position / plotWidth) * (points.length - 1)),
                  ),
                ),
              );
            }}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover((current) => current ?? points.length - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={(event) => {
              const move = arrowStep(event.key);
              if (move === 0) return;
              event.preventDefault();
              const jump = Math.max(1, Math.round(points.length / 40));
              setHover((current) =>
                Math.min(
                  points.length - 1,
                  Math.max(0, (current ?? points.length - 1) + move * jump),
                ),
              );
            }}
            className={FOCUS_RING}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={LOSS_MARGIN.left}
                  x2={LOSS_MARGIN.left + plotWidth}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke="var(--border)"
                />
                <text
                  x={LOSS_MARGIN.left - 6}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className={AXIS_TEXT}
                >
                  {formatNumber(tick, 3)}
                </text>
              </g>
            ))}
            {epochTicks.map((tick) => (
              <text
                key={tick}
                x={xEpoch(tick)}
                y={LOSS_HEIGHT - LOSS_MARGIN.bottom + 14}
                textAnchor="middle"
                className={AXIS_TEXT}
              >
                {formatNumber(tick)}
              </text>
            ))}
            <text
              x={LOSS_MARGIN.left + plotWidth / 2}
              y={LOSS_HEIGHT - 2}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              Epoch
            </text>
            {hover !== null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={LOSS_MARGIN.top}
                y2={LOSS_MARGIN.top + plotHeight}
                stroke="var(--muted-foreground)"
              />
            )}
            <polyline
              points={points
                .flatMap((point, index) =>
                  index % step === 0 || index === points.length - 1
                    ? [`${x(index)},${y(point.loss)}`]
                    : [],
                )
                .join(" ")}
              fill="none"
              stroke={STUDENT_COLOR}
              strokeWidth={1.75}
              strokeLinejoin="round"
            />
            {hover !== null && (
              <circle
                cx={x(hover)}
                cy={y(points[hover].loss)}
                r={4}
                fill={STUDENT_COLOR}
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </svg>
        )}
        {hovered && hover !== null && (
          <ChartTip x={x(hover)} width={width}>
            <div className="font-medium tabular-nums">
              Epoch {formatNumber(hovered.epoch)}
            </div>
            <div className="text-muted-foreground tabular-nums">
              Loss {formatScore(hovered.loss, 4)}
            </div>
          </ChartTip>
        )}
      </div>
    </figure>
  );
}

const SCATTER_MARGIN = { top: 10, right: 12, bottom: 32, left: 44 };

function BudgetScatter({
  budgets,
  rate,
}: {
  budgets: NonNullable<StudentData["budgets"]>;
  rate: string;
}) {
  const [ref, width] = useWidth();
  const size = Math.min(width, 360);
  const plot = Math.max(0, size - SCATTER_MARGIN.left - SCATTER_MARGIN.right);
  const all = budgets.points.flatMap((point) => [point.teacher, point.student]);
  const top = Math.ceil(Math.log2(Math.max(4, ...all)));
  const scale = (budget: number) => Math.log2(Math.max(2, budget)) / top;
  const share = (budget: number) => (scale(budget) - 1 / top) / (1 - 1 / top);
  const x = (budget: number) => SCATTER_MARGIN.left + share(budget) * plot;
  const y = (budget: number) =>
    SCATTER_MARGIN.top + plot - share(budget) * plot;
  const ticks = Array.from(
    { length: top },
    (_, index) => 2 ** (index + 1),
  ).filter((_, index, list) => list.length <= 6 || index % 2 === 0);

  return (
    <figure data-export className="flex min-w-0 flex-col gap-1">
      <figcaption className="flex items-center gap-1 text-xs">
        <span className="font-medium">Budgets</span>
        <span className="text-muted-foreground">
          student against teacher, log scale
        </span>
        <SaveSvg
          name={`travis-student-budgets-${rate}pct`}
          title={`Student budget against the teacher's, s = ${rate}%, log scale`}
        />
      </figcaption>
      <div ref={ref}>
        {width > 0 && (
          <svg
            width={size}
            height={plot + SCATTER_MARGIN.top + SCATTER_MARGIN.bottom}
            data-chart
            role="img"
            aria-label={`Each dot is a trajectory: its teacher budget across, the student's up. ${formatPercent(budgets.fit.close / Math.max(1, budgets.fit.total))} are within 25% of the teacher.`}
            className="block overflow-visible"
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={SCATTER_MARGIN.left}
                  x2={SCATTER_MARGIN.left + plot}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke="var(--border)"
                />
                <line
                  x1={x(tick)}
                  x2={x(tick)}
                  y1={SCATTER_MARGIN.top}
                  y2={SCATTER_MARGIN.top + plot}
                  stroke="var(--border)"
                />
                <text
                  x={SCATTER_MARGIN.left - 6}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className={AXIS_TEXT}
                >
                  {formatNumber(tick)}
                </text>
                <text
                  x={x(tick)}
                  y={SCATTER_MARGIN.top + plot + 14}
                  textAnchor="middle"
                  className={AXIS_TEXT}
                >
                  {formatNumber(tick)}
                </text>
              </g>
            ))}
            <text
              x={SCATTER_MARGIN.left + plot / 2}
              y={SCATTER_MARGIN.top + plot + 28}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              Teacher&apos;s points
            </text>
            <line
              x1={x(2)}
              y1={y(2)}
              x2={x(2 ** top)}
              y2={y(2 ** top)}
              stroke="var(--muted-foreground)"
              strokeDasharray="4 3"
            />
            {budgets.points.map((point, index) => (
              <circle
                key={index}
                cx={x(point.teacher)}
                cy={y(point.student)}
                r={2}
                fill={STUDENT_COLOR}
                opacity={0.45}
              />
            ))}
          </svg>
        )}
      </div>
    </figure>
  );
}

const BAR_HEIGHT = 120;
const BAR_MARGIN = { top: 8, right: 8, bottom: 30, left: 36 };

function WeightBars({
  title,
  bins,
  name,
}: {
  title: string;
  bins: WeightBin[];
  name: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  if (bins.length === 0) return null;
  const plotWidth = Math.max(0, width - BAR_MARGIN.left - BAR_MARGIN.right);
  const plotHeight = BAR_HEIGHT - BAR_MARGIN.top - BAR_MARGIN.bottom;
  const { hi, ticks } = niceTicks(
    0,
    Math.max(...bins.map((bin) => bin.count)),
    2,
  );
  const slot = plotWidth / bins.length;
  const y = (count: number) =>
    BAR_MARGIN.top + plotHeight - (count / hi) * plotHeight;
  const label = (lo: number) => formatNumber(2 ** lo, lo < 0 ? 2 : 1);
  const hovered = hover === null ? null : bins[hover];
  const total = bins.reduce((sum, bin) => sum + bin.count, 0);

  return (
    <figure data-export className="flex min-w-0 flex-col gap-1">
      <figcaption className="flex items-center gap-1 text-xs">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground">log scale</span>
        <SaveSvg
          name={name}
          title={`Student ${title.toLowerCase()} per trajectory`}
        />
      </figcaption>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={BAR_HEIGHT}
            data-chart
            role="img"
            aria-label={`${title} per trajectory in bins of a factor ${formatNumber(2 ** 0.5, 2)}, from ${label(bins[0].lo)} to ${label(bins.at(-1)!.lo + 0.5)}; use the arrow keys to read each bin.`}
            tabIndex={0}
            onKeyDown={(event) => {
              const step = arrowStep(event.key);
              if (step === 0) return;
              event.preventDefault();
              setHover((current) =>
                Math.min(
                  bins.length - 1,
                  Math.max(
                    0,
                    (current ?? (step > 0 ? -1 : bins.length)) + step,
                  ),
                ),
              );
            }}
            onBlur={() => setHover(null)}
            onMouseLeave={() => setHover(null)}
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
              <g key={bin.lo} onMouseEnter={() => setHover(index)}>
                <rect
                  x={BAR_MARGIN.left + index * slot}
                  y={BAR_MARGIN.top}
                  width={slot}
                  height={plotHeight}
                  fill="transparent"
                />
                <rect
                  x={BAR_MARGIN.left + index * slot + 1}
                  y={y(bin.count)}
                  width={Math.max(1, slot - 2)}
                  height={BAR_MARGIN.top + plotHeight - y(bin.count)}
                  rx={1.5}
                  fill={STUDENT_COLOR}
                  opacity={hover === null || hover === index ? 1 : 0.5}
                />
                {(bins.length <= 8 || index % 2 === 0) && (
                  <text
                    x={BAR_MARGIN.left + index * slot}
                    y={BAR_MARGIN.top + plotHeight + 14}
                    textAnchor="middle"
                    className={AXIS_TEXT}
                  >
                    {label(bin.lo)}
                  </text>
                )}
              </g>
            ))}
          </svg>
        )}
        {hovered && (
          <ChartTip x={BAR_MARGIN.left + (hover! + 0.5) * slot} width={width}>
            <div className="font-medium tabular-nums">
              {label(hovered.lo)}–{label(hovered.lo + 0.5)}
            </div>
            <div className="text-muted-foreground tabular-nums">
              {formatNumber(hovered.count)} trajectories ·{" "}
              {formatPercent(hovered.count / Math.max(1, total))}
            </div>
          </ChartTip>
        )}
      </div>
    </figure>
  );
}

function Heading({
  title,
  about,
  note,
}: {
  title: string;
  about: string;
  note?: string;
}) {
  return (
    <h3 className="flex flex-wrap items-center gap-x-1 text-xs font-medium">
      {title}
      {note && (
        <span className="font-normal text-muted-foreground">{note}</span>
      )}
      <InfoTip label={`About ${title.toLowerCase()}`}>{about}</InfoTip>
    </h3>
  );
}

const MIN_GAP = 0.002;

type Versus = {
  rate: string;
  student: ScorecardRow;
  teacher: ScorecardRow | null;
  equal: ScorecardRow | null;
};

function versusRows(scores: ScorecardRow[]): Versus[] {
  return scores
    .filter((row) => row.method === "STUDENT")
    .sort((a, b) => Number(a.rate) - Number(b.rate))
    .map((student) => {
      const at = (method: string, alpha = "1") =>
        scores.find(
          (row) =>
            row.method === method &&
            row.rate === student.rate &&
            row.alpha === alpha,
        ) ?? null;
      return {
        rate: student.rate,
        student,
        teacher: at("BUDGET_LOOP_REFINE"),
        equal: at("RDP", "0"),
      };
    });
}

function meanKept(row: Versus) {
  let student = 0;
  let teacher = 0;
  for (const { key } of METRICS) {
    const value = row.student.values[key];
    const best = row.teacher?.values[key];
    const equal = row.equal?.values[key];
    if (value === undefined || best === undefined || equal === undefined)
      return null;
    student += value - equal;
    teacher += best - equal;
  }
  return teacher < MIN_GAP ? null : student / teacher;
}

const KEPT_ABOUT =
  "How much of the teacher's gain over RDP α 0 (equal split) the student keeps: the student's gain over RDP α 0 summed over kNN, Range and Join, divided by the teacher's (Loop + refine), on the raw test scores. Left out where the teacher gains less than 0.002 in total.";

function Summary({
  student,
  row,
}: {
  student: StudentData;
  row: Versus | null;
}) {
  const fit = student.budgets?.fit ?? null;
  const mean = row ? meanKept(row) : null;
  const studentTime = row?.student.seconds ?? null;
  const teacherTime = row?.teacher?.seconds ?? null;
  return (
    <div className="grid grid-cols-2 gap-4 @2xl:grid-cols-4">
      <Metric
        label="Teacher gain kept"
        value={mean === null ? "—" : formatPercent(mean, 0)}
        note="over RDP α 0 (equal split)"
      />
      <Metric
        label="Time"
        value={studentTime === null ? "—" : formatSeconds(studentTime)}
        note={
          studentTime !== null && teacherTime !== null && studentTime > 0
            ? `${formatNumber(teacherTime / studentTime, 0)}× faster than the teacher${row?.equal?.seconds != null ? ` · RDP α 0: ${formatSeconds(row.equal.seconds)}` : ""}; training not counted`
            : undefined
        }
      />
      <Metric
        label="Budgets within 25%"
        value={fit ? formatPercent(fit.close / Math.max(1, fit.total), 0) : "—"}
        note="of teacher budgets"
      />
      <Metric
        label="Budget correlation"
        value={fit?.correlation == null ? "—" : formatScore(fit.correlation, 2)}
        note="of log budgets"
      />
    </div>
  );
}

function VersusTable({ rows, rate }: { rows: Versus[]; rate: string | null }) {
  const { view, change } = useView();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          The student&apos;s raw scores at every budget share, the share of the
          teacher&apos;s gain it keeps, and both times
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-1 pr-2 text-left font-normal">
              s
            </th>
            {METRICS.map((metric) => (
              <th
                key={metric.key}
                scope="col"
                className="px-1 py-1 text-right font-normal"
              >
                {metric.label}{" "}
                <span className="text-[11px]">{metric.metric}</span>
              </th>
            ))}
            <th scope="col" className="px-1 py-1 text-right font-normal">
              <Tip content={KEPT_ABOUT}>
                <span>Gain kept</span>
              </Tip>
            </th>
            <th scope="col" className="py-1 pl-2 text-right font-normal">
              Student · Teacher time
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const active = row.student.dataset === view.trajectoryDataset;
            const mean = meanKept(row);
            return (
              <tr
                key={row.rate}
                className={cn("border-t", row.rate === rate && "bg-muted/50")}
              >
                <th scope="row" className="py-1 pr-2 text-left font-normal">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => change(datasetPatch(row.student.dataset))}
                    className={cn(
                      "rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                      active && "font-semibold",
                    )}
                  >
                    {row.rate}%
                  </button>
                </th>
                {METRICS.map(({ key }) => {
                  const value = row.student.values[key];
                  const teacher = row.teacher?.values[key];
                  return (
                    <td key={key} className="px-1 py-1 text-right">
                      {value === undefined ? "–" : formatScore(value)}
                      {teacher !== undefined && (
                        <span className="text-muted-foreground">
                          {" "}
                          / {formatScore(teacher)}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="px-1 py-1 text-right">
                  {mean === null ? "–" : formatPercent(mean, 0)}
                </td>
                <td className="py-1 pl-2 text-right text-muted-foreground">
                  {row.student.seconds === null
                    ? "–"
                    : formatSeconds(row.student.seconds)}{" "}
                  ·{" "}
                  {row.teacher?.seconds == null
                    ? "–"
                    : formatSeconds(row.teacher.seconds)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FitTable({ fits, rate }: { fits: BudgetFit[]; rate: string | null }) {
  const share = (count: number, fit: BudgetFit) =>
    formatPercent(count / Math.max(1, fit.total), 0);
  return (
    <table className="w-full text-xs tabular-nums">
      <caption className="sr-only">
        How close the student&apos;s budgets are to the teacher&apos;s at each
        budget share
      </caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 pr-2 text-left font-normal">
            s
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Within 25%
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Fewer
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            More
          </th>
          <th scope="col" className="py-1 pl-2 text-right font-normal">
            Correlation
          </th>
        </tr>
      </thead>
      <tbody>
        {fits.map((fit) => (
          <tr
            key={fit.rate}
            className={cn("border-t", fit.rate === rate && "bg-muted/50")}
          >
            <th scope="row" className="py-1 pr-2 text-left font-normal">
              {fit.rate}%
            </th>
            <td className="px-1 py-1 text-right">{share(fit.close, fit)}</td>
            <td className="px-1 py-1 text-right">{share(fit.under, fit)}</td>
            <td className="px-1 py-1 text-right">{share(fit.over, fit)}</td>
            <td className="py-1 pl-2 text-right">
              {fit.correlation === null ? "–" : formatScore(fit.correlation, 2)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WeightTable({ student }: { student: StudentData }) {
  return (
    <table className="w-full text-xs tabular-nums">
      <caption className="sr-only">
        Most common selector weights at s = {student.rate}%
      </caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 text-left font-normal">
            Shape
          </th>
          <th scope="col" className="py-1 text-left font-normal">
            Where-at
          </th>
          <th scope="col" className="py-1 text-left font-normal">
            Range
          </th>
          <th scope="col" className="py-1 text-right font-normal">
            Trajectories
          </th>
        </tr>
      </thead>
      <tbody>
        {student.weights.map((weight) => (
          <tr
            key={`${weight.geo}-${weight.whereAt}-${weight.range}`}
            className="border-t"
          >
            <td className="py-1">{formatNumber(weight.geo, 3)}</td>
            <td className="py-1">{formatNumber(weight.whereAt, 3)}</td>
            <td className="py-1">{formatNumber(weight.range, 3)}</td>
            <td className="py-1 text-right">{formatNumber(weight.count)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Compare({
  student,
  scores,
}: {
  student: StudentData;
  scores: ScorecardRow[];
}) {
  const rows = versusRows(scores);
  const current = rows.find((row) => row.rate === student.rate) ?? null;
  return (
    <div className="@container flex flex-col gap-6">
      <Summary student={student} row={current} />
      {rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <Heading
            title="Against the teacher"
            note="raw test scores, student / teacher"
            about={`Raw test scores of the student, then the teacher's (Loop + refine) after the slash, at every budget share. ${KEPT_ABOUT} Pick a share to show the student on the map. ${NOT_HELD_OUT}`}
          />
          <VersusTable rows={rows} rate={student.rate} />
        </div>
      )}
      <div className="flex flex-col gap-3">
        <Heading
          title="Stage 1 · budgets"
          about="An MLP maps 15 trajectory features to a decreasing marginal-value curve; one price per share is learned so that water-filling reproduces the teacher's budgets (Huber loss on log budgets). At inference a binary search finds the price that spends the budget exactly."
        />
        <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
          {student.training && student.training.stage1.length > 0 && (
            <LossChart
              stage="Stage 1 · budgets"
              points={student.training.stage1}
            />
          )}
          {student.budgets && student.rate && (
            <BudgetScatter budgets={student.budgets} rate={student.rate} />
          )}
        </div>
        {student.fits.length > 0 && (
          <FitTable fits={student.fits} rate={student.rate} />
        )}
      </div>
      <div className="flex flex-col gap-3">
        <Heading
          title="Stage 2 · selector weights"
          about="A second MLP mixes fixed presets of selector weights per trajectory, trained with cross-entropy on the preset that scores best on the teacher's own objective. The selector then inserts points greedily by shape (kNN and join) + where-at + range, with where-at fixed at 1."
        />
        <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
          {student.training && student.training.stage2.length > 0 && (
            <LossChart
              stage="Stage 2 · weights"
              points={student.training.stage2}
            />
          )}
          {student.weights.length > 0 && <WeightTable student={student} />}
        </div>
        <Glossary terms={["selector", "whereAt"]} />
        {student.rate && (
          <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
            <WeightBars
              title="Shape weight"
              bins={student.histograms.geo}
              name={`travis-student-shape-weight-${student.rate}pct`}
            />
            <WeightBars
              title="Range weight"
              bins={student.histograms.range}
              name={`travis-student-range-weight-${student.rate}pct`}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Choices({
  curve,
  student,
}: {
  curve: TeacherCurve;
  student: StudentChoice | null;
}) {
  const last = curve.values.at(-1)?.budget ?? 0;
  const pointAt = (budget: number) =>
    curve.values.find((point) => point.budget === Math.min(budget, last));
  const base = pointAt(curve.equal)?.rdp ?? null;
  const recipe = curve.loop ?? curve.choice;
  const rows = [
    { key: "equal", label: "Equal split", points: curve.equal, how: "RDP" },
    {
      key: "teacher",
      label: "Teacher",
      points: curve.final,
      how: [
        recipe ? (recipeOf(recipe)?.label ?? recipe) : "—",
        curve.refined > 0 && `${curve.refined} knot moves`,
        curve.bought + curve.sold > 0 &&
          `+${curve.bought}/−${curve.sold} traded`,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    ...(student
      ? [
          {
            key: "student",
            label: "Student",
            points: student.budget,
            how: `selector · shape ${formatScore(student.geo, 2)}, where-at ${formatScore(student.whereAt, 2)}, range ${formatScore(student.range, 2)}`,
          },
        ]
      : []),
  ];
  return (
    <table className="w-full text-xs tabular-nums">
      <caption className="sr-only">
        Points, value and choice for #{curve.id} on an equal split, from the
        teacher and from the student
      </caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 pr-2 text-left font-normal">
            #{curve.id}
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Points
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            <span className="inline-flex items-center gap-1">
              Value
              <InfoTip label="About the value column">
                The best recipe&apos;s value on the teacher&apos;s curve at that
                many points, against RDP on the equal split; past the
                curve&apos;s end it is read at its last point. For the student
                it is what its budget is worth to the teacher; its own points
                can score differently. A higher value than the teacher&apos;s
                means more points here, which come from other trajectories, not
                a better choice.
              </InfoTip>
            </span>
          </th>
          <th scope="col" className="py-1 pl-2 text-left font-normal">
            Choice
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const point = pointAt(row.points);
          const value = row.key === "equal" ? base : (point?.value ?? null);
          return (
            <tr key={row.key} className="border-t">
              <th scope="row" className="py-1 pr-2 text-left font-normal">
                {row.label}
              </th>
              <td className="px-1 py-1 text-right">
                {formatNumber(row.points)}
              </td>
              <td className="px-1 py-1 text-right">
                {value === null || base === null || base <= 0
                  ? "–"
                  : row.key === "equal"
                    ? "1×"
                    : `${formatNumber(value / base, 2)}×${row.points > last ? ` at ${formatNumber(last)}` : ""}`}
              </td>
              <td className="py-1 pl-2 text-muted-foreground">{row.how}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function DeviationRow({ row, current }: { row: Deviation; current: boolean }) {
  const select = useSelect();
  return (
    <li>
      <button
        type="button"
        aria-current={current || undefined}
        onClick={() => select(row.id)}
        className={cn(
          "flex w-full justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
          current && "bg-muted",
        )}
      >
        <span>
          <span className="font-medium">#{row.id}</span>{" "}
          <span className="text-muted-foreground">
            {formatNumber(row.points)} pts
            {row.twin !== null && ` · copy of #${row.twin}`}
          </span>
        </span>
        <span>
          teacher {formatNumber(row.teacher)} · student{" "}
          {formatNumber(row.student)} ·{" "}
          {formatNumber(row.student / Math.max(1, row.teacher), 2)}×
        </span>
      </button>
    </li>
  );
}

type Listed = "over" | "under";

function Explore({
  student,
  selected,
}: {
  student: StudentData;
  selected: number | null;
}) {
  const [listed, setListed] = useState<Listed>("over");
  const rows = listed === "over" ? student.over : student.under;
  const copies = rows.filter((row) => row.twin !== null).length;
  const { curve, choice } = student;
  return (
    <div className="flex flex-col gap-4">
      {curve ? (
        <div data-export className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2 text-xs">
            <span className="flex items-center gap-1 font-medium">
              #{curve.id} on the teacher&apos;s value curve
              <InfoTip label="About this value curve">
                The teacher&apos;s value curve for this trajectory, with the
                student&apos;s budget marked. Where the student lands on it
                shows what its budget is worth to the teacher.
              </InfoTip>
            </span>
            <span className="ml-auto text-muted-foreground tabular-nums">
              2 to {formatNumber(curve.values.at(-1)?.budget ?? curve.cap)}{" "}
              points of {formatNumber(curve.points)}
            </span>
            <SaveSvg
              name={`travis-student-curve-${curve.id}-${student.rate}pct`}
              title={`Value curve of #${curve.id} with the student's budget, s = ${student.rate}%`}
            />
          </div>
          <ValueCurve
            curve={curve}
            student={choice?.id === curve.id ? choice.budget : null}
          />
          <Choices
            curve={curve}
            student={choice?.id === curve.id ? choice : null}
          />
          <Glossary terms={["recipe", "selector", "whereAt"]} />
        </div>
      ) : (
        <Notice tone="empty">
          {selected === null
            ? "Pick a trajectory below or on the map to compare the student's budget and weights with the teacher's choice."
            : `#${selected} has no teacher curve or student budget at s = ${student.rate}%.`}
        </Notice>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Largest budget errors against the teacher
        </span>
        <Segmented
          label="Trajectories listed"
          value={listed}
          options={[
            { value: "over", label: "Too many" },
            { value: "under", label: "Too few" },
          ]}
          onChange={setListed}
        />
      </div>
      {copies > 0 && (
        <p className="text-xs text-muted-foreground">
          {copies} of these {rows.length} are exact copies of another trajectory
          in GeoLife. The teacher gives such copies few points, likely because
          copies stay each other&apos;s nearest neighbour and join partner
          however they are simplified; the student only sees each
          trajectory&apos;s own features, so it gives them a normal budget.
        </p>
      )}
      <ol className="flex flex-col">
        {rows.map((row) => (
          <DeviationRow key={row.id} row={row} current={row.id === selected} />
        ))}
      </ol>
    </div>
  );
}

function ShowOnMap({ rate }: { rate: string }) {
  const { view, datasets, change } = useView();
  const dataset = joinDataset({ method: "STUDENT", rate, alpha: "1" });
  if (!datasets.includes(dataset) || dataset === view.trajectoryDataset)
    return null;
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => change(datasetPatch(dataset))}
    >
      Show {datasetLabel(dataset)} on the map
    </Button>
  );
}

export function StudentCard({
  student,
  scores,
  selected,
}: {
  student: StudentData | null;
  scores: ScorecardRow[] | null;
  selected: number | null;
}) {
  if (!student)
    return (
      <Section title="Student">
        <Notice tone="empty">
          No student yet. Train one with student/train_student.py, set
          student.model in the backend config and run the backend: it scores
          STUDENT at every budget share and writes student_trajectories_
          &lt;s&gt;pct.parquet and student_training.csv.
        </Notice>
      </Section>
    );
  return (
    <AnalysisSection
      title="Student"
      description={
        student.rate
          ? `How the student imitates the teacher at s = ${student.rate}%, from trajectory features only`
          : "How the student imitates the teacher from trajectory features only"
      }
      compareLabel="Stages"
      exploreLabel="Trajectories"
      focus={selected}
      notice={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {student.rate && <ShowOnMap rate={student.rate} />}
          <Notice tone="stale" className="basis-full">
            {NOT_HELD_OUT} Its scores are an upper bound on what it does on
            unseen trajectories.
          </Notice>
        </div>
      }
      compare={<Compare student={student} scores={scores ?? []} />}
      explore={<Explore student={student} selected={selected} />}
    />
  );
}
