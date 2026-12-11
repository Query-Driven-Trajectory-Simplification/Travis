"use client";

import { useState } from "react";
import {
  AnalysisSection,
  ShowOnMap,
} from "@/components/analysis/analysis-section";
import {
  Heading,
  type LegendEntry,
  SaveSvg,
} from "@/components/analysis/chart";
import {
  bestBaseline,
  GainTable,
  j4Of,
  nameOf,
} from "@/components/analysis/gain-table";
import { glossaryText } from "@/components/analysis/glossary";
import {
  AllocationChart,
  RecipeBars,
  StageChart,
  ValueCurve,
} from "@/components/analysis/teacher-charts";
import { Metric, Notice, Section } from "@/components/section";
import { InfoTip } from "@/components/tip";
import { Segmented } from "@/components/ui/segmented";
import { useSelect, useView } from "@/components/view/view-context";
import { methodDataset, NOT_HELD_OUT, TEACHER_ARMS } from "@/lib/dataset";
import type { ScoreKey, ScorecardRow } from "@/lib/metrics";
import type {
  TeacherCurve,
  TeacherData,
  TeacherTrajectory,
} from "@/lib/teacher";
import {
  recipeOf,
  RECIPES,
  stageLabel,
  TERMS,
  type TermKey,
} from "@/lib/teacher-terms";
import { cn, formatNumber, formatPercent, formatScore } from "@/lib/utils";

function useTeacherDataset(rate: string) {
  const { datasets } = useView();
  return methodDataset("teacher", rate, datasets);
}

const signed = (value: number, digits = 4) =>
  `${value >= 0 ? "+" : "−"}${formatScore(Math.abs(value), digits)}`;

const DRIFT_WARNING = 1e-4;

function trackingDrift(steps: TeacherData["steps"]) {
  let tracked: number | null = null;
  let worst: number | null = null;
  for (const step of steps) {
    if (step.jT === null) continue;
    if (!step.exact) {
      tracked = step.jT;
      continue;
    }
    if (tracked !== null) {
      const drift = step.jT - tracked;
      if (worst === null || Math.abs(drift) > Math.abs(worst)) worst = drift;
    }
    tracked = null;
  }
  return worst;
}

function Summary({
  teacher,
  scores,
}: {
  teacher: TeacherData;
  scores: ScorecardRow[];
}) {
  const exact = teacher.steps.filter((step) => step.exact && step.jT !== null);
  const final = exact.at(-1);
  const drift = trackingDrift(teacher.steps);
  const arm = TEACHER_ARMS.map((method) =>
    scores.find((row) => row.method === method),
  ).find(Boolean);
  const equal = scores.find((row) => row.method === "RDP" && row.alpha === "0");
  const score = j4Of(arm);
  const base = j4Of(equal);
  const top = bestBaseline(scores);
  const topScore = j4Of(top);
  const known = (value: number | null): value is number =>
    value !== null && Number.isFinite(value);
  return (
    <div className="grid grid-cols-2 gap-4 @2xl:grid-cols-3">
      <Metric
        label={`J4 · test · ${arm ? stageLabel(arm.method) : "—"}`}
        value={known(score) ? formatScore(score) : "—"}
        note={[
          known(score) && known(topScore) && top
            ? `${signed(score - topScore, 3)} vs ${nameOf(top)}, best baseline`
            : null,
          known(score) && known(base) && top !== equal
            ? `${signed(score - base, 3)} vs RDP α 0, equal split`
            : null,
        ].filter((line): line is string => line !== null)}
      />
      <Metric
        label="J_T · training objective"
        value={final?.jT != null ? formatScore(final.jT, 4) : "—"}
        note={
          drift === null
            ? "normalised, not a test score"
            : Math.abs(drift) <= DRIFT_WARNING
              ? `tracked matches exact (${signed(drift, 5)})`
              : `tracked J_T off by ${signed(drift, 5)}: check the trackers`
        }
        tone={
          drift !== null && Math.abs(drift) > DRIFT_WARNING
            ? "warning"
            : undefined
        }
      />
      <Metric
        label="Knot moves"
        value={formatNumber(teacher.moves.refine)}
        note={`${formatNumber(teacher.moves.loop)} recipe switches · ${formatNumber(teacher.moves.trade)} points traded`}
      />
    </div>
  );
}

const SHARED_TERMS = [
  { key: "knn", label: "kNN" },
  { key: "range", label: "Range" },
  { key: "where_at", label: "Where-at" },
  { key: "join", label: "Join · all distances" },
] as const satisfies { key: TermKey & ScoreKey; label: string }[];

const TRAIN_ONLY = TERMS.filter(
  (term) => !SHARED_TERMS.some((shared) => shared.key === term.key),
);

const CHANGE = 5e-4;

type TransferRow = {
  stage: string;
  train: Record<TermKey, number | null>;
  jT: number | null;
  test: Partial<Record<ScoreKey, number>>;
};

function transferRows(
  teacher: TeacherData,
  scores: ScorecardRow[],
): TransferRow[] {
  const rowOf = (stage: string) =>
    scores.find((entry) => entry.method === stage && entry.alpha === "1");
  return teacher.steps.flatMap((step) => {
    if (!step.exact || !step.terms) return [];
    const row = rowOf(step.stage);
    const test: Partial<Record<ScoreKey, number>> = {};
    for (const { key } of [...SHARED_TERMS, { key: "J4" as const }]) {
      const value = row?.scores[key === "join" ? "join_grid" : key];
      if (value !== undefined) test[key] = value;
    }
    return [{ stage: step.stage, train: step.terms, jT: step.jT, test }];
  });
}

const direction = (change: number | null) =>
  change === null || Math.abs(change) <= CHANGE ? 0 : Math.sign(change);

function Arrow({ change }: { change: number | null }) {
  const sign = direction(change);
  return (
    <span
      aria-hidden
      className={cn(
        "ml-0.5 inline-block w-2 text-[10px]",
        sign > 0 && "text-success",
        sign < 0 && "text-destructive",
      )}
    >
      {sign > 0 ? "▲" : sign < 0 ? "▼" : ""}
    </span>
  );
}

function TransferTable({
  teacher,
  scores,
}: {
  teacher: TeacherData;
  scores: ScorecardRow[];
}) {
  const rows = transferRows(teacher, scores);
  if (rows.length === 0) return null;
  const missing = rows
    .filter((row) => row.test.J4 === undefined)
    .map((row) => stageLabel(row.stage));
  const misses = rows.flatMap((row, index) => {
    const before = rows[index - 1];
    if (!before) return [];
    return SHARED_TERMS.flatMap(({ key, label }) => {
      const train = row.train[key];
      const oldTrain = before.train[key];
      const test = row.test[key];
      const oldTest = before.test[key];
      if (
        train === null ||
        oldTrain === null ||
        test === undefined ||
        oldTest === undefined
      )
        return [];
      const trainSign = direction(train - oldTrain);
      const testSign = direction(test - oldTest);
      return trainSign !== 0 && testSign !== 0 && trainSign !== testSign
        ? [`${label} at ${stageLabel(row.stage)}`]
        : [];
    });
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full max-w-4xl text-xs tabular-nums">
          <caption className="sr-only">
            Each finished teacher step: every term on the training queries next
            to the same term on the test queries
          </caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 pr-2 text-left font-normal">
                Step
              </th>
              {SHARED_TERMS.map((term) => (
                <th
                  key={term.key}
                  scope="col"
                  className="px-1 py-1 text-right font-normal"
                >
                  {term.label}
                  <span className="block text-[11px]">train · test</span>
                </th>
              ))}
              {TRAIN_ONLY.map((term) => (
                <th
                  key={term.key}
                  scope="col"
                  className="px-1 py-1 text-right font-normal"
                >
                  {term.label}
                  <span className="block text-[11px]">train</span>
                </th>
              ))}
              <th
                scope="col"
                className="py-1 pl-2 text-right font-medium text-foreground"
              >
                J_T · J4
                <span className="block text-[11px] font-normal text-muted-foreground">
                  train · test
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const before = index > 0 ? rows[index - 1] : null;
              const change = (
                now: number | null | undefined,
                old: number | null | undefined,
              ) => (now == null || old == null ? null : now - old);
              return (
                <tr key={row.stage} className="border-t">
                  <th scope="row" className="py-1 pr-2 text-left font-normal">
                    {stageLabel(row.stage)}
                  </th>
                  {SHARED_TERMS.map(({ key, label }) => {
                    const train = row.train[key];
                    const test = row.test[key];
                    const trainChange = change(train, before?.train[key]);
                    const testChange = change(test, before?.test[key]);
                    const miss =
                      direction(trainChange) !== 0 &&
                      direction(testChange) !== 0 &&
                      direction(trainChange) !== direction(testChange);
                    return (
                      <td
                        key={key}
                        className={cn(
                          "px-1 py-1 text-right whitespace-nowrap",
                          miss && "bg-destructive/10",
                        )}
                        title={
                          miss
                            ? `${label}: ${signed(trainChange!, 3)} on training, ${signed(testChange!, 3)} on test`
                            : undefined
                        }
                      >
                        {train === null ? "—" : formatScore(train)}
                        <Arrow change={trainChange} />
                        <span className="ml-1 text-muted-foreground">
                          {test === undefined ? "–" : formatScore(test)}
                        </span>
                        <Arrow change={testChange} />
                      </td>
                    );
                  })}
                  {TRAIN_ONLY.map((term) => (
                    <td key={term.key} className="px-1 py-1 text-right">
                      {row.train[term.key] === null
                        ? "—"
                        : formatScore(row.train[term.key]!)}
                      <Arrow
                        change={change(
                          row.train[term.key],
                          before?.train[term.key],
                        )}
                      />
                    </td>
                  ))}
                  <td className="py-1 pl-2 text-right font-medium whitespace-nowrap">
                    {row.jT === null ? "—" : formatScore(row.jT, 4)}
                    <span className="ml-1 font-normal text-muted-foreground">
                      {row.test.J4 === undefined
                        ? "–"
                        : formatScore(row.test.J4, 4)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {misses.length > 0 && (
        <p className="text-xs text-warning">
          Training and test disagree on {misses.join(", ")}: the step moved the
          training term one way and the test score the other.
        </p>
      )}
      {missing.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {missing.join(", ")} has no scores file: rerun the backend with it in
          teacher.arms.
        </p>
      )}
    </div>
  );
}

function Compare({
  teacher,
  scores,
}: {
  teacher: TeacherData;
  scores: ScorecardRow[];
}) {
  const { allocation } = teacher;
  const { studentHeldOut } = useView();
  const share = (count: number) =>
    formatPercent(count / Math.max(1, allocation.total), 0);
  return (
    <div className="@container flex flex-col gap-6">
      <Summary teacher={teacher} scores={scores} />
      {scores.length > 0 && (
        <div className="flex flex-col gap-2">
          <Heading
            title="Where the gain comes from"
            note="test queries, normalised · change from the row above"
            about={`Test scores as the teacher adds one decision at a time. The coloured number is the change from the row above. Pick a row to show it on the map.${studentHeldOut ? "" : ` ${NOT_HELD_OUT}`}`}
          />
          <GainTable rows={scores} />
        </div>
      )}
      <div data-export className="flex flex-col gap-2">
        <Heading
          title="Objective J_T by step"
          note="training queries, normalised"
          about="J_T after each step. Filled dots are exact, hollow dots are tracked during refinement and trades. Bands mark the stages."
          save={{
            name: `travis-teacher-objective-${teacher.rate}pct`,
            title: `Teacher objective J_T by step, s = ${teacher.rate}%`,
          }}
        />
        <StageChart steps={teacher.steps} />
      </div>
      <div className="flex flex-col gap-2">
        <Heading
          title="Does training carry over to test?"
          note="each term on the teacher's training queries, then on the test queries"
          about="Each objective term on the teacher's training queries, then on the held-out test queries, both normalised. Red: a step raised one and lowered the other. ▲▼: change over 0.0005."
        />
        <TransferTable teacher={teacher} scores={scores} />
      </div>
      <div className="grid grid-cols-1 gap-6 @lg:grid-cols-2">
        <div data-export className="flex flex-col gap-2">
          <Heading
            title="Budget allocation"
            note="points each trajectory keeps"
            about="Points each trajectory keeps, endpoints included. The dashed line is the equal split (α 0)."
            save={{
              name: `travis-teacher-allocation-${teacher.rate}pct`,
              title: `Points kept per trajectory, s = ${teacher.rate}%`,
            }}
          />
          <AllocationChart
            counts={allocation.counts}
            equal={allocation.equal}
          />
          <p className="text-xs text-muted-foreground tabular-nums">
            {share(allocation.more)} got more points than an equal split,{" "}
            {share(allocation.fewer)} fewer
            {allocation.atCap > 0 &&
              ` · ${formatNumber(allocation.atCap)} stopped at the cap`}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Heading
            title="Recipes"
            note="trajectories per recipe"
            about="Which candidate simplification each trajectory uses at its budget: first the best one on its value curve, then after the best-response loop."
          />
          <RecipeBars recipes={teacher.recipes} />
        </div>
      </div>
    </div>
  );
}

const ratio = (row: TeacherTrajectory) => row.final / Math.max(1, row.equal);

function TrajectoryRow({
  row,
  current,
}: {
  row: TeacherTrajectory;
  current: boolean;
}) {
  const select = useSelect();
  const recipe = (key: string | null) =>
    key === null ? "—" : (recipeOf(key)?.label ?? key);
  return (
    <tr
      onClick={() => select(row.id)}
      className={cn(
        "cursor-pointer border-t",
        current ? "bg-muted" : "hover:bg-muted/40",
      )}
    >
      <th scope="row" className="py-1 pr-2 pl-1 text-left font-normal">
        <button
          type="button"
          aria-pressed={current}
          onClick={(event) => {
            event.stopPropagation();
            select(row.id);
          }}
          className={cn(
            "rounded outline-none focus-visible:ring-2 focus-visible:ring-ring",
            current && "font-semibold",
          )}
        >
          #{row.id}
        </button>
      </th>
      <td className="px-1 py-1 text-right text-muted-foreground">
        {formatNumber(row.points)}
      </td>
      <td className="px-1 py-1 text-right text-muted-foreground">
        {formatNumber(row.equal)}
      </td>
      <td className="px-1 py-1 text-right font-medium">
        {formatNumber(row.final)}
      </td>
      <td className="px-1 py-1 text-right text-muted-foreground">
        {formatNumber(ratio(row), 1)}×
      </td>
      <td className="px-2 py-1">
        {recipe(row.choice)}
        {row.loop && row.loop !== row.choice && ` → ${recipe(row.loop)}`}
      </td>
      <td className="px-1 py-1 text-right text-muted-foreground">
        {row.refined > 0 ? formatNumber(row.refined) : "–"}
      </td>
      <td className="py-1 pr-1 pl-2 text-right text-muted-foreground">
        {row.bought + row.sold > 0 ? `+${row.bought} −${row.sold}` : "–"}
      </td>
    </tr>
  );
}

const GAIN_SCALE = 1e6;

function Journey({ curve }: { curve: TeacherCurve }) {
  const at = (budget: number | null) =>
    budget === null
      ? undefined
      : curve.values.find((point) => point.budget === budget);
  const base = at(curve.equal)?.rdp ?? null;
  const relative = (value: number | null | undefined) =>
    value == null || base === null || base <= 0
      ? "–"
      : `${formatNumber(value / base, 2)}×`;
  const recipe = (key: string | null) =>
    key === null ? "—" : (recipeOf(key)?.label ?? key);
  const switched = curve.loop !== null && curve.loop !== curve.choice;
  const loop = curve.rounds.find((round) => round.stage === "loop");
  const rows: {
    key: string;
    step: string;
    points: number;
    what: string;
    value: string;
    gain: number | null;
  }[] = [
    {
      key: "equal",
      step: "Equal split",
      points: curve.equal,
      what: "RDP",
      value: relative(base),
      gain: null,
    },
    ...(curve.rdpBudget === null
      ? []
      : [
          {
            key: "allocation",
            step: "Allocation",
            points: curve.rdpBudget,
            what: "RDP",
            value: relative(at(curve.rdpBudget)?.rdp),
            gain: null,
          },
        ]),
    {
      key: "choice",
      step: "Recipe choice",
      points: curve.budget,
      what: recipe(curve.choice),
      value: relative(at(curve.budget)?.value),
      gain: null,
    },
    {
      key: "loop",
      step: "Loop",
      points: curve.budget,
      what: switched
        ? `${recipe(curve.choice)} → ${recipe(curve.loop)}`
        : `kept ${recipe(curve.choice)}`,
      value: switched ? "–" : relative(at(curve.budget)?.value),
      gain: loop?.gain ?? null,
    },
    ...curve.rounds
      .filter((round) => round.stage !== "loop")
      .map((round, index, list) => {
        const points = list
          .slice(0, index + 1)
          .reduce(
            (sum, earlier) => sum + earlier.bought - earlier.sold,
            curve.budget,
          );
        return {
          key: round.stage,
          step: stageLabel(round.stage),
          points,
          what: round.stage.startsWith("point-trade")
            ? [
                round.bought > 0 && `bought ${round.bought}`,
                round.sold > 0 && `sold ${round.sold}`,
              ]
                .filter(Boolean)
                .join(", ")
            : `${formatNumber(round.moves)} knot moves`,
          value: "",
          gain: round.gain,
        };
      }),
  ];
  return (
    <table className="w-full text-xs tabular-nums">
      <caption className="sr-only">
        How the teacher changed #{curve.id} at each step of its run
      </caption>
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className="py-1 pr-2 text-left font-normal">
            Step
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            Points
          </th>
          <th scope="col" className="px-1 py-1 text-left font-normal">
            Recipe or moves
          </th>
          <th scope="col" className="px-1 py-1 text-right font-normal">
            <span className="inline-flex items-center gap-1">
              Value
              <InfoTip label="About the value column">
                Value on the trajectory&apos;s curve, against RDP on an equal
                split. Moves after the loop show their gain instead.
              </InfoTip>
            </span>
          </th>
          <th scope="col" className="py-1 pl-2 text-right font-normal">
            <span className="inline-flex items-center gap-1">
              J_T gain ×10⁻⁶
              <InfoTip label="About the J_T gain">
                What this trajectory&apos;s accepted moves in that step added to
                the teacher&apos;s objective J_T. A trade counts for both the
                buyer and the seller.
              </InfoTip>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-t">
            <th scope="row" className="py-1 pr-2 text-left font-normal">
              {row.step}
            </th>
            <td className="px-1 py-1 text-right">{formatNumber(row.points)}</td>
            <td className="px-1 py-1 text-muted-foreground">{row.what}</td>
            <td className="px-1 py-1 text-right">{row.value}</td>
            <td className="py-1 pl-2 text-right">
              {row.gain === null
                ? ""
                : row.gain * GAIN_SCALE < 0.005
                  ? "<0.01"
                  : `+${formatNumber(row.gain * GAIN_SCALE, 2)}`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const curveLegend = (curve: TeacherCurve): LegendEntry[] => [
  ...RECIPES.filter((recipe) =>
    curve.values.some((point) => point.recipe === recipe.key),
  ).map((recipe) => ({
    label: `Best is ${recipe.label}`,
    color: recipe.color,
  })),
  { label: "RDP alone", color: "var(--muted-foreground)", dashed: true },
];

type Listed = "gained" | "gave";

function Explore({
  teacher,
  selected,
}: {
  teacher: TeacherData;
  selected: number | null;
}) {
  const [listed, setListed] = useState<Listed>("gained");
  const rows = listed === "gained" ? teacher.gainers : teacher.givers;
  const curve = teacher.curve;
  return (
    <div className="flex flex-col gap-4">
      {curve ? (
        <div data-export className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="flex items-center gap-1 font-medium">
              Value curve of #{curve.id}
              <InfoTip label="About the value curve">
                The trajectory&apos;s value to the teacher&apos;s objective at
                each number of kept points, with the others fixed at RDP on an
                equal split, as a multiple of RDP&apos;s value at the equal
                split (1×). Dots show which recipe is best there. The teacher
                hands out points where the curve still climbs most.
              </InfoTip>
            </span>
            <span className="ml-auto text-muted-foreground tabular-nums">
              2 to {formatNumber(curve.values.at(-1)?.budget ?? curve.cap)}{" "}
              points of {formatNumber(curve.points)}
            </span>
            <SaveSvg
              name={`travis-value-curve-${curve.id}-${teacher.rate}pct`}
              title={`Value curve of #${curve.id}, s = ${teacher.rate}%`}
              legend={curveLegend(curve)}
            />
          </div>
          <ValueCurve curve={curve} student={null} />
          <h3 className="flex items-center gap-1 pt-2 text-xs font-medium">
            How the teacher changed #{curve.id}
            <InfoTip label="About these terms">
              {glossaryText(["recipe", "knot", "trade"])}
            </InfoTip>
          </h3>
          <Journey curve={curve} />
        </div>
      ) : (
        <Notice tone="empty">
          {selected === null
            ? "Pick a trajectory below or on the map to see why the teacher gave it the points it did."
            : `#${selected} has no value curve at s = ${teacher.rate}%.`}
        </Notice>
      )}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium">
          {listed === "gained"
            ? "Trajectories that got the most extra points"
            : "Trajectories that gave up the most points"}
        </h3>
        <Segmented
          label="Trajectories listed"
          value={listed}
          options={[
            { value: "gained", label: "Gained" },
            { value: "gave", label: "Gave up" },
          ]}
          onChange={setListed}
        />
      </div>
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          The {rows.length} trajectories whose points changed most from an equal
          split; pick one to see its value curve
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-1 pr-2 pl-1 text-left font-normal">
              Trajectory
            </th>
            <th scope="col" className="px-1 py-1 text-right font-normal">
              Length
            </th>
            <th scope="col" className="px-1 py-1 text-right font-normal">
              Equal split
            </th>
            <th scope="col" className="px-1 py-1 text-right font-normal">
              Teacher
            </th>
            <th scope="col" className="px-1 py-1 text-right font-normal">
              Change
            </th>
            <th scope="col" className="px-2 py-1 text-left font-normal">
              Recipe
            </th>
            <th scope="col" className="px-1 py-1 text-right font-normal">
              Knot moves
            </th>
            <th scope="col" className="py-1 pr-1 pl-2 text-right font-normal">
              Traded
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <TrajectoryRow
              key={row.id}
              row={row}
              current={row.id === selected}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TeacherOnMap({ rate }: { rate: string }) {
  return <ShowOnMap dataset={useTeacherDataset(rate)} />;
}

export function TeacherCard({
  teacher,
  scores,
  selected,
}: {
  teacher: TeacherData | null;
  scores: ScorecardRow[] | null;
  selected: number | null;
}) {
  return (
    <>
      {teacher ? (
        <AnalysisSection
          title="Teacher"
          description={`How the teacher built its simplification at s = ${teacher.rate}%`}
          compareLabel="Steps"
          exploreLabel="Trajectories"
          focus={selected}
          notice={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TeacherOnMap rate={teacher.rate} />
              {teacher.stale && (
                <Notice tone="stale" className="basis-full">
                  The teacher arms at this share were answered on other queries
                  than Original. Run the backend again to match them.
                </Notice>
              )}
            </div>
          }
          compare={
            <Compare
              teacher={teacher}
              scores={(scores ?? []).filter((row) => row.rate === teacher.rate)}
            />
          }
          explore={<Explore teacher={teacher} selected={selected} />}
        />
      ) : (
        <Section title="Teacher">
          <Notice tone="empty">
            No teacher trace. Set teacher.enabled and export_results in the
            backend config and run it: it writes teacher_trajectories_,
            teacher_curves_, teacher_steps_ and
            teacher_moves_&lt;s&gt;pct.parquet.
          </Notice>
        </Section>
      )}
    </>
  );
}
