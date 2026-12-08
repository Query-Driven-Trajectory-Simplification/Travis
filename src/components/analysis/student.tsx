"use client";

import { useState } from "react";
import {
  arrowStep,
  AXIS_TEXT,
  ChartTip,
  niceTicks,
  Heading,
  SaveSvg,
  useWidth,
} from "@/components/analysis/chart";
import {
  AnalysisSection,
  ShowOnMap,
} from "@/components/analysis/analysis-section";
import { ValueCurve } from "@/components/analysis/teacher-charts";
import { Metric, Notice, Section } from "@/components/section";
import { InfoTip, Tip } from "@/components/tip";
import { Segmented } from "@/components/ui/segmented";
import { useSelect, useView } from "@/components/view/view-context";
import { datasetPatch, joinDataset, NOT_HELD_OUT } from "@/lib/dataset";
import { NORMALISED_ABOUT, SCORES, type ScorecardRow } from "@/lib/metrics";
import type {
  BudgetFit,
  Deviation,
  HeldOut,
  SizeBin,
  StudentChoice,
  StudentCurve,
  StudentData,
  TrainingPoint,
  WeightBin,
} from "@/lib/student";
import { CLOSE, STUDENT_COLOR } from "@/lib/teacher-terms";
import { cn, formatNumber, formatPercent, formatScore } from "@/lib/utils";

const FOCUS_RING =
  "block overflow-visible rounded outline-none focus-visible:ring-2 focus-visible:ring-ring";

const SPARK = { width: 72, height: 16 };
const SETTLED = 0.05;

function TrainingLine({ points }: { points: TrainingPoint[] }) {
  if (points.length === 0) return null;
  const first = points[0];
  const last = points.at(-1)!;
  const losses = points.map((point) => Math.log(Math.max(1e-12, point.loss)));
  const lo = Math.min(...losses);
  const hi = Math.max(...losses);
  const settled =
    points.find((point) => point.loss <= last.loss * (1 + SETTLED)) ?? last;
  const x = (index: number) =>
    (index / Math.max(1, points.length - 1)) * SPARK.width;
  const y = (loss: number) =>
    hi === lo
      ? SPARK.height / 2
      : ((hi - Math.log(Math.max(1e-12, loss))) / (hi - lo)) * SPARK.height;
  return (
    <p className="flex items-center gap-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      <span className="font-medium text-foreground">Training loss</span>
      <svg
        width={SPARK.width}
        height={SPARK.height}
        role="img"
        aria-label={`Training loss per epoch, from ${formatScore(first.loss, 4)} to ${formatScore(last.loss, 4)}`}
        className="overflow-visible"
      >
        <polyline
          points={points
            .map(
              (point, index) =>
                `${x(index).toFixed(1)},${y(point.loss).toFixed(1)}`,
            )
            .join(" ")}
          fill="none"
          stroke={STUDENT_COLOR}
          strokeWidth={1.5}
        />
      </svg>
      <span>
        {formatScore(first.loss, 4)} → {formatScore(last.loss, 4)} · within{" "}
        {formatPercent(SETTLED, 0)} of the end by epoch{" "}
        {formatNumber(settled.epoch)} of {formatNumber(last.epoch)}
      </span>
    </p>
  );
}

const ERROR_MARGIN = { top: 10, right: 8, bottom: 32, left: 48 };
const ERROR_HEIGHT = 170;
const ERROR_STEP = 0.25;
const ERROR_LIMIT = 2;

const RATIO_LABELS: Record<number, string> = {
  [-2]: "¼×",
  [-1]: "½×",
  0: "1×",
  1: "2×",
  2: "4×",
};

function BudgetErrors({
  budgets,
  rate,
}: {
  budgets: NonNullable<StudentData["budgets"]>;
  rate: string;
}) {
  const [ref, width] = useWidth();
  const slots = Math.round((2 * ERROR_LIMIT) / ERROR_STEP);
  const counts = Array.from({ length: slots }, () => 0);
  for (const point of budgets.points) {
    const power = Math.log2(
      Math.max(1, point.student) / Math.max(1, point.teacher),
    );
    const slot = Math.floor((power + ERROR_LIMIT) / ERROR_STEP);
    counts[Math.min(slots - 1, Math.max(0, slot))] += point.count;
  }
  const most = Math.max(1, ...counts);
  const plot = Math.max(0, width - ERROR_MARGIN.left - ERROR_MARGIN.right);
  const x = (power: number) =>
    ERROR_MARGIN.left + ((power + ERROR_LIMIT) / (2 * ERROR_LIMIT)) * plot;
  const y = (count: number) =>
    ERROR_MARGIN.top + ERROR_HEIGHT - (count / most) * ERROR_HEIGHT;
  const close = Math.log2(1 + CLOSE);
  const yTicks = [0, most / 2, most].map(Math.round);
  return (
    <figure data-export className="flex min-w-0 flex-col gap-1">
      <figcaption className="flex items-center gap-1 text-xs">
        <span className="font-medium">Budget error</span>
        <span className="text-muted-foreground">student ÷ teacher</span>
        <InfoTip label="About budget error">
          Student budget ÷ teacher budget, log scale. Shaded: {WITHIN}.
        </InfoTip>
        <SaveSvg
          name={`travis-student-budget-error-${rate}pct`}
          title={`Student budget ÷ teacher budget, s = ${rate}%`}
        />
      </figcaption>
      <div ref={ref}>
        {width > 0 && (
          <svg
            width={width}
            height={ERROR_HEIGHT + ERROR_MARGIN.top + ERROR_MARGIN.bottom}
            data-chart
            role="img"
            aria-label={`Trajectories by student budget divided by teacher budget. ${formatPercent(budgets.fit.close / Math.max(1, budgets.fit.total))} are ${WITHIN} of the teacher.`}
            className="block overflow-visible"
          >
            <rect
              x={x(-close)}
              y={ERROR_MARGIN.top}
              width={x(close) - x(-close)}
              height={ERROR_HEIGHT}
              className="fill-muted"
            />
            {yTicks.map((tick) => (
              <g key={tick}>
                <line
                  x1={ERROR_MARGIN.left}
                  x2={ERROR_MARGIN.left + plot}
                  y1={y(tick)}
                  y2={y(tick)}
                  className="stroke-border"
                />
                <text
                  x={ERROR_MARGIN.left - 6}
                  y={y(tick)}
                  dy="0.32em"
                  textAnchor="end"
                  className={AXIS_TEXT}
                >
                  {formatNumber(tick)}
                </text>
              </g>
            ))}
            {counts.map((count, slot) => {
              const lo = -ERROR_LIMIT + slot * ERROR_STEP;
              const mid = lo + ERROR_STEP / 2;
              return (
                <rect
                  key={slot}
                  x={x(lo) + 1}
                  y={y(count)}
                  width={Math.max(0, x(lo + ERROR_STEP) - x(lo) - 2)}
                  height={ERROR_HEIGHT + ERROR_MARGIN.top - y(count)}
                  className={
                    mid < -close
                      ? "fill-warning"
                      : mid > close
                        ? "fill-foreground"
                        : "fill-muted-foreground"
                  }
                >
                  <title>
                    {`${formatNumber(count)} trajectories: student ${formatNumber(2 ** lo, 2)}–${formatNumber(2 ** (lo + ERROR_STEP), 2)}× the teacher`}
                  </title>
                </rect>
              );
            })}
            <line
              x1={x(0)}
              x2={x(0)}
              y1={ERROR_MARGIN.top}
              y2={ERROR_MARGIN.top + ERROR_HEIGHT}
              strokeDasharray="3 3"
              className="stroke-foreground"
            />
            {[-2, -1, 0, 1, 2].map((power) => (
              <text
                key={power}
                x={x(power)}
                y={ERROR_MARGIN.top + ERROR_HEIGHT + 14}
                textAnchor="middle"
                className={AXIS_TEXT}
              >
                {RATIO_LABELS[power]}
              </text>
            ))}
            <text
              x={ERROR_MARGIN.left + plot / 2}
              y={ERROR_MARGIN.top + ERROR_HEIGHT + 28}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              ← too few · student ÷ teacher · too many →
            </text>
            <text
              transform={`translate(12 ${ERROR_MARGIN.top + ERROR_HEIGHT / 2}) rotate(-90)`}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              Trajectories
            </text>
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

const MIN_GAP = 0.002;

type Scores = Partial<Record<string, number>>;

type Versus = {
  rate: string;
  dataset: string | null;
  student: Scores;
  teacher: Scores | null;
  equal: Scores | null;
  lost: { budgets: number; points: number } | null;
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
        )?.scores ?? null;
      return {
        rate: student.rate,
        dataset: student.dataset,
        student: student.scores,
        teacher: at("BUDGET_LOOP_REFINE"),
        equal: at("RDP", "0"),
        lost: null,
      };
    });
}

const benchmarkAt = (heldOut: HeldOut, rate: string, method: string) =>
  heldOut.rows.find((entry) => entry.rate === rate && entry.method === method)
    ?.scores ?? null;

function benchmarkRows(heldOut: HeldOut, scores: ScorecardRow[]): Versus[] {
  return heldOut.rows
    .filter((row) => row.method === "STUDENT")
    .sort((a, b) => Number(a.rate) - Number(b.rate))
    .map((row) => {
      const at = (method: string) => benchmarkAt(heldOut, row.rate, method);
      return {
        rate: row.rate,
        dataset:
          scores.find(
            (entry) => entry.method === "STUDENT" && entry.rate === row.rate,
          )?.dataset ?? null,
        student: row.scores,
        teacher: at("TEACHER_REFINE"),
        equal: at("RDP_a0"),
        lost: lossesOf(row.scores, at("TB+SEL"), at("TEACHER_REFINE")),
      };
    });
}

const RANKED = [
  { method: "STUDENT", label: "Student" },
  { method: "TEACHER_REFINE", label: "Teacher · Loop + refine" },
  { method: "RDP_a0", label: "RDP α 0" },
  { method: "SED_a0", label: "SED α 0" },
];

function RankTable({
  heldOut,
  rate,
}: {
  heldOut: HeldOut;
  rate: string | null;
}) {
  const rates = [
    ...new Set(
      heldOut.rows
        .filter((row) => row.method === "STUDENT")
        .map((row) => row.rate),
    ),
  ].sort((a, b) => Number(a) - Number(b));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          J4 of the student and the methods run on the same halves, mean of both
          halves
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-1 pr-2 text-left font-normal">
              Method
            </th>
            {rates.map((value) => (
              <th
                key={value}
                scope="col"
                className={cn(
                  "px-1 py-1 text-right font-normal",
                  value === rate && "text-foreground",
                )}
              >
                {value}%
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {RANKED.map(({ method, label }) => (
            <tr key={method} className="border-t">
              <th
                scope="row"
                className={cn(
                  "py-1 pr-2 text-left font-normal whitespace-nowrap",
                  method === "STUDENT" && "font-medium",
                )}
              >
                {label}
              </th>
              {rates.map((value) => {
                const j4 = benchmarkAt(heldOut, value, method)?.J4;
                const best = Math.max(
                  ...RANKED.map(
                    (entry) =>
                      benchmarkAt(heldOut, value, entry.method)?.J4 ?? -1,
                  ),
                );
                return (
                  <td
                    key={value}
                    className={cn(
                      "px-1 py-1 text-right",
                      j4 === best && "font-semibold text-success",
                      value === rate && "bg-muted/50",
                    )}
                  >
                    {j4 === undefined ? "–" : formatScore(j4)}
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

function meanKept(row: Versus) {
  const [student, teacher, equal] = [row.student, row.teacher, row.equal].map(
    (entry) => entry?.J4,
  );
  if (student === undefined || teacher === undefined || equal === undefined)
    return null;
  return teacher - equal < MIN_GAP
    ? null
    : (student - equal) / (teacher - equal);
}

function lossesOf(
  studentScores: Scores | null,
  middleScores: Scores | null,
  teacherScores: Scores | null,
) {
  const student = studentScores?.J4;
  const middle = middleScores?.J4;
  const teacher = teacherScores?.J4;
  if (student === undefined || middle === undefined || teacher === undefined)
    return null;
  return { budgets: middle - student, points: teacher - middle };
}

const LOST_ABOUT =
  "Where the J4 gap to the teacher comes from: the student's budgets, or its point choice. The two add up to the gap.";

const BENCHMARK_ABOUT =
  "Each student is tested on the half it never saw, next to the teacher and baselines on that half. Mean of both halves.";

const KEPT_ABOUT =
  "Gain kept: the student's J4 gain over RDP α 0, divided by the teacher's.";

function Summary({ row }: { row: Versus | null }) {
  const mean = row ? meanKept(row) : null;
  const student = row?.student.J4;
  const teacher = row?.teacher?.J4;
  return (
    <div className="grid grid-cols-2 gap-4">
      <Metric
        label="Teacher gain kept"
        value={mean === null ? "—" : formatPercent(mean, 0)}
        note="over RDP α 0 (equal split)"
      />
      <Metric
        label="J4 · test · student"
        value={student === undefined ? "—" : formatScore(student)}
        note={
          student !== undefined && teacher !== undefined
            ? `${student >= teacher ? "+" : "−"}${formatScore(Math.abs(student - teacher))} vs the teacher, ${formatScore(teacher)}`
            : undefined
        }
      />
    </div>
  );
}

function Gap({ value }: { value: number }) {
  if (Math.abs(value) < 5e-4) return null;
  return (
    <span
      className={cn(
        "ml-1 inline-block w-11 text-left text-[11px] font-normal",
        value > 0 ? "text-success" : "text-destructive",
      )}
    >
      {value > 0 ? "+" : "−"}
      {formatScore(Math.abs(value))}
    </span>
  );
}

function VersusTable({ rows, rate }: { rows: Versus[]; rate: string | null }) {
  const { view, change } = useView();
  const split = rows.some((row) => row.lost !== null);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          The student&apos;s normalised scores at every budget share, its
          difference from the teacher and the share of the teacher&apos;s gain
          it keeps
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-1 pr-2 text-left font-normal">
              s
            </th>
            {SCORES.map((metric) => (
              <th
                key={metric.key}
                scope="col"
                className={cn(
                  "px-1 py-1 text-left font-normal",
                  metric.key === "J4" && "font-medium text-foreground",
                )}
              >
                <Tip content={`${metric.about} ${NORMALISED_ABOUT}`}>
                  <span>{metric.label}</span>
                </Tip>
              </th>
            ))}
            <th scope="col" className="py-1 pl-2 text-right font-normal">
              <Tip content={KEPT_ABOUT}>
                <span>Gain kept</span>
              </Tip>
            </th>
            {split && (
              <>
                <th scope="col" className="py-1 pl-2 text-right font-normal">
                  <Tip content={LOST_ABOUT}>
                    <span>J4 lost to budgets</span>
                  </Tip>
                </th>
                <th scope="col" className="py-1 pl-2 text-right font-normal">
                  <Tip content={LOST_ABOUT}>
                    <span>to point choice</span>
                  </Tip>
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const active = row.dataset === view.trajectoryDataset;
            const mean = meanKept(row);
            const lost = row.lost;
            return (
              <tr
                key={row.rate}
                className={cn("border-t", row.rate === rate && "bg-muted/50")}
              >
                <th scope="row" className="py-1 pr-2 text-left font-normal">
                  <button
                    type="button"
                    aria-pressed={active}
                    disabled={row.dataset === null}
                    onClick={() =>
                      row.dataset && change(datasetPatch(row.dataset))
                    }
                    className={cn(
                      "rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                      active && "font-semibold",
                    )}
                  >
                    {row.rate}%
                  </button>
                </th>
                {SCORES.map(({ key }) => {
                  const value = row.student[key];
                  const teacher = row.teacher?.[key];
                  return (
                    <td
                      key={key}
                      className={cn(
                        "px-1 py-1 text-left whitespace-nowrap",
                        key === "J4" && "font-medium",
                      )}
                    >
                      {value === undefined ? "–" : formatScore(value)}
                      {value !== undefined && teacher !== undefined && (
                        <Gap value={value - teacher} />
                      )}
                    </td>
                  );
                })}
                <td className="py-1 pl-2 text-right">
                  {mean === null ? "–" : formatPercent(mean, 0)}
                </td>
                {split && (
                  <>
                    <td className="py-1 pl-2 text-right">
                      {lost ? formatScore(lost.budgets) : "–"}
                    </td>
                    <td className="py-1 pl-2 text-right">
                      {lost ? formatScore(lost.points) : "–"}
                    </td>
                  </>
                )}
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
            Within {formatPercent(CLOSE, 0)}
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Too few
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Too many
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

const WITHIN = `within ${formatPercent(CLOSE, 0)}`;

function SizeTable({ bins }: { bins: SizeBin[] }) {
  const widest = Math.max(1e-9, ...bins.map((bin) => Math.abs(bin.change)));
  const share = (count: number, bin: SizeBin) =>
    formatPercent(count / Math.max(1, bin.count), 0);
  return (
    <table className="w-full text-xs tabular-nums">
      <caption className="sr-only">
        How close the student&apos;s budgets are to the teacher&apos;s, by
        trajectory length
      </caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 pr-2 text-left font-normal">
            Points in trajectory
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Trajectories
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Too few
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Too many
          </th>
          <th scope="col" className="py-1 pl-2 text-left font-normal">
            Student vs teacher points
          </th>
        </tr>
      </thead>
      <tbody>
        {bins.map((bin) => (
          <tr key={bin.lo} className="border-t">
            <th
              scope="row"
              className="py-1 pr-2 text-left font-normal whitespace-nowrap"
            >
              {formatNumber(2 ** bin.lo)}
              {bin.last ? "+" : `–${formatNumber(2 ** (bin.lo + 1) - 1)}`}
            </th>
            <td className="px-1 py-1 text-right">{formatNumber(bin.count)}</td>
            <td className="px-1 py-1 text-right">{share(bin.under, bin)}</td>
            <td className="px-1 py-1 text-right">{share(bin.over, bin)}</td>
            <td className="py-1 pl-2">
              <span className="flex items-center gap-2">
                <span className="relative h-2 w-24 shrink-0 rounded-full bg-muted">
                  <span
                    aria-hidden
                    className="absolute top-0 h-2 rounded-full"
                    style={{
                      width: `${(Math.abs(bin.change) / widest) * 50}%`,
                      background:
                        bin.change < 0 ? "var(--color-warning)" : STUDENT_COLOR,
                      ...(bin.change < 0 ? { right: "50%" } : { left: "50%" }),
                    }}
                  />
                  <span
                    aria-hidden
                    className="absolute -top-0.5 left-1/2 h-3 w-px bg-foreground"
                  />
                </span>
                <span className="w-12 text-right">
                  {bin.change > 0 ? "+" : bin.change < 0 ? "−" : ""}
                  {formatPercent(Math.abs(bin.change), 1)}
                </span>
                <span className="text-muted-foreground">
                  {bin.net > 0 ? "+" : bin.net < 0 ? "−" : ""}
                  {formatNumber(Math.abs(bin.net))} pts
                </span>
              </span>
            </td>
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
  const rows = student.heldOut
    ? benchmarkRows(student.heldOut, scores)
    : versusRows(scores);
  const current = rows.find((row) => row.rate === student.rate) ?? null;
  return (
    <div className="@container flex flex-col gap-6">
      <Summary row={current} />
      {rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <Heading
            title="Against the teacher"
            note={
              student.heldOut
                ? "benchmark · mean of both halves · difference from the teacher"
                : "normalised test scores · difference from the teacher"
            }
            about={`${student.heldOut ? BENCHMARK_ABOUT : "Test scores on the whole database."} Coloured: difference from the teacher. ${KEPT_ABOUT}`}
          />
          <VersusTable rows={rows} rate={student.rate} />
        </div>
      )}
      {student.heldOut && (
        <div className="flex flex-col gap-2">
          <Heading
            title="Against the other methods"
            note="benchmark · J4 · mean of both halves"
            about={`${BENCHMARK_ABOUT} MLSimp and RL4 were not run on the halves.`}
          />
          <RankTable heldOut={student.heldOut} rate={student.rate} />
        </div>
      )}
      <div className="flex flex-col gap-3">
        <Heading
          title="Stage 1 · budgets"
          note={
            student.benchmark
              ? "against the teacher on the same half"
              : undefined
          }
          about="An MLP maps 15 trajectory features to a falling value-per-point curve. A price per share sets where each curve stops, so the total budget is spent."
        />
        {student.training && <TrainingLine points={student.training.stage1} />}
        <div className="grid grid-cols-1 items-start gap-6 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)]">
          <div className="flex min-w-0 flex-col gap-6">
            {student.fits.length > 0 && (
              <FitTable fits={student.fits} rate={student.rate} />
            )}
            {student.bySize.length > 0 && (
              <div className="flex flex-col gap-2">
                <Heading
                  title="Where the budgets go wrong"
                  note={`by trajectory length, s = ${student.rate}%`}
                  about={`Student vs teacher budget by trajectory length. Too few/many: more than ${formatPercent(CLOSE, 0)} off. Last column: the group's total student points vs teacher points.`}
                />
                <SizeTable bins={student.bySize} />
              </div>
            )}
          </div>
          {student.budgets && student.rate && (
            <BudgetErrors budgets={student.budgets} rate={student.rate} />
          )}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Heading
          title="Stage 2 · selector weights"
          about="An MLP picks selector weights per trajectory from fixed presets. The selector adds points by shape + where-at + range gain; where-at is fixed at 1."
        />
        {student.training && <TrainingLine points={student.training.stage2} />}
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

const CURVE_MARGIN = { top: 18, right: 12, bottom: 32, left: 48 };
const CURVE_HEIGHT = 190;

function StudentCurveChart({
  curve,
  choice,
  rate,
}: {
  curve: StudentCurve;
  choice: StudentChoice;
  rate: string;
}) {
  const [ref, width] = useWidth();
  const last = Math.max(2, choice.points);
  const logs = curve.values.map((point) => Math.log2(point.budget));
  const valueAt = (budget: number) => {
    const at = Math.log2(budget);
    for (let index = 0; index + 1 < logs.length; index++)
      if (at <= logs[index + 1]) {
        const t = (at - logs[index]) / (logs[index + 1] - logs[index]);
        return (
          curve.values[index].value +
          t * (curve.values[index + 1].value - curve.values[index].value)
        );
      }
    return curve.values.at(-1)!.value;
  };
  const end = Math.min(last, curve.values.at(-1)!.budget);
  const line = [
    ...curve.values.filter((point) => point.budget < end),
    { budget: end, value: valueAt(end) },
  ];
  const values = [...line.map((point) => point.value), curve.price];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.08 || 1;
  const plot = Math.max(0, width - CURVE_MARGIN.left - CURVE_MARGIN.right);
  const x = (budget: number) =>
    CURVE_MARGIN.left +
    ((Math.log2(Math.max(2, budget)) - 1) /
      Math.max(1e-9, Math.log2(end) - 1)) *
      plot;
  const y = (value: number) =>
    CURVE_MARGIN.top +
    CURVE_HEIGHT -
    ((value - lo + pad) / (hi - lo + 2 * pad)) * CURVE_HEIGHT;
  const xTicks = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024].filter(
    (tick) => tick <= end,
  );
  const marks = [
    { budget: choice.budget, label: `Student ${choice.budget}`, dashed: false },
    ...(choice.teacher === null
      ? []
      : [
          {
            budget: choice.teacher,
            label: `Teacher ${choice.teacher}`,
            dashed: true,
          },
        ]),
  ];
  return (
    <div ref={ref}>
      {width > 0 && (
        <svg
          width={width}
          height={CURVE_HEIGHT + CURVE_MARGIN.top + CURVE_MARGIN.bottom}
          data-chart
          role="img"
          aria-label={`The student's value of one more point for #${curve.id}, falling with the points it keeps; it stops at ${choice.budget} points, where the curve meets the price for s = ${rate}%.`}
          className="block overflow-visible"
        >
          {xTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={x(tick)}
                x2={x(tick)}
                y1={CURVE_MARGIN.top}
                y2={CURVE_MARGIN.top + CURVE_HEIGHT}
                className="stroke-border"
              />
              <text
                x={x(tick)}
                y={CURVE_MARGIN.top + CURVE_HEIGHT + 14}
                textAnchor="middle"
                className={AXIS_TEXT}
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}
          <line
            x1={CURVE_MARGIN.left}
            x2={CURVE_MARGIN.left + plot}
            y1={y(curve.price)}
            y2={y(curve.price)}
            strokeDasharray="4 3"
            className="stroke-warning"
          />
          <text
            x={CURVE_MARGIN.left + plot}
            y={y(curve.price) - 4}
            textAnchor="end"
            className="fill-warning text-[11px]"
          >
            price at s = {rate}%
          </text>
          <polyline
            points={line
              .map(
                (point) =>
                  `${x(point.budget).toFixed(1)},${y(point.value).toFixed(1)}`,
              )
              .join(" ")}
            fill="none"
            stroke={STUDENT_COLOR}
            strokeWidth={2}
          />
          {curve.values
            .filter((point) => point.budget <= end)
            .map((point) => (
              <circle
                key={point.budget}
                cx={x(point.budget)}
                cy={y(point.value)}
                r={2.5}
                fill={STUDENT_COLOR}
              >
                <title>{`${formatNumber(point.budget, 0)} points: ${formatScore(point.value, 3)}`}</title>
              </circle>
            ))}
          {marks.map((mark) => (
            <g key={mark.label}>
              <line
                x1={x(Math.min(end, mark.budget))}
                x2={x(Math.min(end, mark.budget))}
                y1={CURVE_MARGIN.top}
                y2={CURVE_MARGIN.top + CURVE_HEIGHT}
                strokeDasharray={mark.dashed ? "3 3" : undefined}
                className="stroke-foreground"
              />
              <text
                x={x(Math.min(end, mark.budget))}
                y={CURVE_MARGIN.top - 5}
                textAnchor="middle"
                className="fill-foreground text-[11px]"
              >
                {mark.label}
              </text>
            </g>
          ))}
          <text
            x={CURVE_MARGIN.left + plot / 2}
            y={CURVE_MARGIN.top + CURVE_HEIGHT + 28}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            Points kept
          </text>
          <text
            transform={`translate(12 ${CURVE_MARGIN.top + CURVE_HEIGHT / 2}) rotate(-90)`}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            Value of one more point
          </text>
        </svg>
      )}
    </div>
  );
}

type Listed = "over" | "under" | "match";

const LISTED_TITLES: Record<Listed, string> = {
  over: "Largest budget errors against the teacher",
  under: "Largest budget errors against the teacher",
  match: "Closest to the teacher, longest first",
};

function FindTrajectory() {
  const select = useSelect();
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const id = Number(text.replace("#", "").trim());
        if (Number.isInteger(id) && id >= 0) select(id);
      }}
      className="flex items-center gap-1"
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        inputMode="numeric"
        placeholder="Find trajectory #"
        aria-label="Find a trajectory by number"
        className="h-7 w-36 rounded-md border bg-transparent px-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
    </form>
  );
}

function Explore({
  student,
  selected,
}: {
  student: StudentData;
  selected: number | null;
}) {
  const [listed, setListed] = useState<Listed>("over");
  const rows = student[listed];
  const copies = rows.filter((row) => row.twin !== null).length;
  const { curve, choice } = student;
  return (
    <div className="flex flex-col gap-4">
      {curve && choice?.id === curve.id && student.rate ? (
        <div data-export className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2 text-xs">
            <span className="flex items-center gap-1 font-medium">
              #{curve.id} · the student&apos;s value curve
              <InfoTip label="About the student's value curve">
                What one more point is worth, predicted from features alone. The
                student keeps adding points while the curve is above the price;
                the dashed line is the teacher&apos;s budget.
              </InfoTip>
            </span>
            <span className="ml-auto text-muted-foreground tabular-nums">
              {formatNumber(choice.points)} points in the trajectory
            </span>
            <SaveSvg
              name={`travis-student-curve-${curve.id}-${student.rate}pct`}
              title={`The student's value curve for #${curve.id}, s = ${student.rate}%`}
            />
          </div>
          <StudentCurveChart
            curve={curve}
            choice={choice}
            rate={student.rate}
          />
          <p className="text-xs text-muted-foreground tabular-nums">
            Teacher{" "}
            <span className="text-foreground">
              {choice.teacher === null ? "–" : formatNumber(choice.teacher)}
            </span>{" "}
            · student{" "}
            <span className="text-foreground">
              {formatNumber(choice.budget)}
            </span>
            {choice.teacher !== null &&
              ` · ${formatNumber(choice.budget / Math.max(1, choice.teacher), 2)}×`}{" "}
            · selector weights shape {formatScore(choice.geo, 2)}, where-at{" "}
            {formatScore(choice.whereAt, 2)}, range{" "}
            {formatScore(choice.range, 2)}
          </p>
          {student.teacherCurve && (
            <>
              <span className="mt-2 flex items-center gap-1 text-xs font-medium">
                #{curve.id} · the teacher&apos;s value curve
                <InfoTip label="About the teacher's value curve">
                  The teacher on the same half: total value at each number of
                  points, against RDP on an equal split.
                </InfoTip>
              </span>
              <ValueCurve
                curve={student.teacherCurve}
                student={choice.budget}
              />
            </>
          )}
        </div>
      ) : (
        <Notice tone="empty">
          {selected === null
            ? "Pick a trajectory below or on the map to see the student's value curve and where it stops."
            : `#${selected} has no student curve at s = ${student.rate}%.`}
        </Notice>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {LISTED_TITLES[listed]}
        </span>
        <div className="flex items-center gap-2">
          <FindTrajectory />
          <Segmented
            label="Trajectories listed"
            value={listed}
            options={[
              { value: "over", label: "Too many" },
              { value: "under", label: "Too few" },
              { value: "match", label: "Spot on" },
            ]}
            onChange={setListed}
          />
        </div>
      </div>
      {copies > 0 && listed !== "match" && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {copies} of these {rows.length} are exact copies of another trajectory
          <InfoTip label="About copies">
            The teacher gives copies few points; the student still gives them a
            normal budget.
          </InfoTip>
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

export function StudentCard({
  student,
  scores,
  selected,
}: {
  student: StudentData | null;
  scores: ScorecardRow[] | null;
  selected: number | null;
}) {
  const { studentHeldOut } = useView();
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
          ? `Learned from the teacher, from trajectory features only · s = ${student.rate}%${studentHeldOut ? " · held out" : ""}`
          : "Learned from the teacher, from trajectory features only"
      }
      compareLabel="Stages"
      exploreLabel="Trajectories"
      focus={selected}
      notice={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {student.rate && (
            <ShowOnMap
              dataset={joinDataset({
                method: "STUDENT",
                rate: student.rate,
                alpha: "1",
              })}
            />
          )}
          {!studentHeldOut && (
            <Notice tone="stale" className="basis-full">
              {NOT_HELD_OUT} Its scores are an upper bound on what it does on
              unseen trajectories.
            </Notice>
          )}
        </div>
      }
      compare={<Compare student={student} scores={scores ?? []} />}
      explore={<Explore student={student} selected={selected} />}
    />
  );
}
