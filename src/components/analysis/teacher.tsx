"use client";

import { useState } from "react";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { type LegendEntry, SaveSvg } from "@/components/analysis/chart";
import { GainTable, meanScore } from "@/components/analysis/gain-table";
import { Glossary } from "@/components/analysis/glossary";
import {
  AllocationChart,
  RecipeBars,
  StageChart,
  ValueCurve,
} from "@/components/analysis/teacher-charts";
import { Metric, Notice, Section } from "@/components/section";
import { InfoTip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useSelect, useView } from "@/components/view/view-context";
import { datasetLabel, datasetPatch, joinDataset } from "@/lib/dataset";
import type { ScorecardRow } from "@/lib/metrics";
import type {
  TeacherCurve,
  TeacherData,
  TeacherTrajectory,
} from "@/lib/teacher";
import { recipeOf, RECIPES, stageLabel, TERMS } from "@/lib/teacher-terms";
import {
  cn,
  formatNumber,
  formatPercent,
  formatScore,
  formatSeconds,
} from "@/lib/utils";

const ARMS = [
  "BUDGET_LOOP_REFINE",
  "BUDGET_LOOP",
  "BUDGET_CHOICE",
  "BUDGET_RDP",
];

function useTeacherDataset(rate: string) {
  const { datasets } = useView();
  return (
    ARMS.map((method) => joinDataset({ method, rate, alpha: "1" })).find(
      (dataset) => datasets.includes(dataset),
    ) ?? null
  );
}

const signed = (value: number, digits = 4) =>
  `${value >= 0 ? "+" : "−"}${formatScore(Math.abs(value), digits)}`;

function Summary({
  teacher,
  scores,
}: {
  teacher: TeacherData;
  scores: ScorecardRow[];
}) {
  const exact = teacher.steps.filter((step) => step.exact && step.jT !== null);
  const final = exact.at(-1);
  const arm = ARMS.map((method) =>
    scores.find((row) => row.method === method),
  ).find(Boolean);
  const equal = scores.find((row) => row.method === "RDP" && row.alpha === "0");
  const score = arm ? meanScore(arm) : null;
  const base = equal ? meanScore(equal) : null;
  const known = (value: number | null): value is number =>
    value !== null && Number.isFinite(value);
  return (
    <div className="grid grid-cols-2 gap-4 @2xl:grid-cols-4">
      <Metric
        label={`Mean test score · ${arm ? stageLabel(arm.method) : "—"}`}
        value={known(score) ? formatScore(score) : "—"}
        note={
          known(score) && known(base)
            ? `${signed(score - base, 3)} over RDP α 0`
            : undefined
        }
      />
      <Metric
        label="Time"
        value={arm?.seconds != null ? formatSeconds(arm.seconds) : "—"}
        note={
          equal?.seconds != null
            ? `RDP α 0: ${formatSeconds(equal.seconds)}`
            : undefined
        }
      />
      <Metric
        label="J_T · training objective"
        value={final?.jT != null ? formatScore(final.jT, 4) : "—"}
        note="normalised, not a test score"
      />
      <Metric
        label="Knot moves"
        value={formatNumber(teacher.moves.refine)}
        note={`${formatNumber(teacher.moves.loop)} recipe switches · ${formatNumber(teacher.moves.trade)} points traded`}
      />
    </div>
  );
}

function TermTable({ teacher }: { teacher: TeacherData }) {
  const rows = teacher.steps.filter((step) => step.exact && step.terms);
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <caption className="sr-only">
          The teacher&apos;s normalised terms after each finished step
        </caption>
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-1 pr-2 text-left font-normal">Step</th>
            {TERMS.map((term) => (
              <th key={term.key} className="px-1 py-1 text-right font-normal">
                {term.label}
              </th>
            ))}
            <th className="py-1 pl-2 text-right font-medium text-foreground">
              J_T
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const before = index > 0 ? rows[index - 1] : null;
            return (
              <tr key={row.stage} className="border-t">
                <th scope="row" className="py-1 pr-2 text-left font-normal">
                  {stageLabel(row.stage)}
                </th>
                {TERMS.map((term) => {
                  const value = row.terms![term.key];
                  const old = before?.terms?.[term.key] ?? null;
                  const change =
                    value !== null && old !== null ? value - old : 0;
                  return (
                    <td key={term.key} className="px-1 py-1 text-right">
                      {value === null ? "—" : formatScore(value)}
                      <span
                        className={cn(
                          "ml-0.5 inline-block w-2 text-[10px]",
                          change > 5e-4 && "text-success",
                          change < -5e-4 && "text-destructive",
                        )}
                        aria-label={
                          Math.abs(change) > 5e-4
                            ? `${signed(change, 3)} from ${stageLabel(before!.stage)}`
                            : undefined
                        }
                      >
                        {change > 5e-4 ? "▲" : change < -5e-4 ? "▼" : ""}
                      </span>
                    </td>
                  );
                })}
                <td className="py-1 pl-2 text-right font-medium">
                  {row.jT === null ? "—" : formatScore(row.jT, 4)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Heading({
  title,
  about,
  note,
  save,
}: {
  title: string;
  about: string;
  note?: string;
  save?: { name: string; title: string; legend?: LegendEntry[] };
}) {
  return (
    <div className="flex items-center gap-1">
      <h3 className="flex flex-wrap items-center gap-x-1 text-xs font-medium">
        {title}
        {note && (
          <span className="font-normal text-muted-foreground">{note}</span>
        )}
        <InfoTip label={`About ${title.toLowerCase()}`}>{about}</InfoTip>
      </h3>
      {save && <SaveSvg {...save} />}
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
  const share = (count: number) =>
    formatPercent(count / Math.max(1, allocation.total), 0);
  return (
    <div className="@container flex flex-col gap-6">
      <Summary teacher={teacher} scores={scores} />
      {scores.length > 0 && (
        <div className="flex flex-col gap-2">
          <Heading
            title="Where the gain comes from"
            about="Scores on the test queries as the teacher adds one decision at a time, next to RDP on an equal split, the best baseline and the student. The change in each row is what that step adds; Time is what it costs."
          />
          <GainTable rows={scores} />
          <Glossary terms={["recipe", "knot", "trade"]} />
        </div>
      )}
      <div data-export className="flex flex-col gap-2">
        <Heading
          title="Objective J_T by step"
          note="training queries, normalised"
          about="J_T after each step of the teacher at this budget share. Filled dots are exact; hollow dots are the running value refinement and trades track. Shaded bands mark the stages."
          save={{
            name: `travis-teacher-objective-${teacher.rate}pct`,
            title: `Teacher objective J_T by step, s = ${teacher.rate}%`,
          }}
        />
        <StageChart steps={teacher.steps} />
      </div>
      <div className="flex flex-col gap-2">
        <Heading
          title="Terms of J_T"
          note="training queries, normalised: 0 is endpoints only, 1 is Original; not comparable with the test scores above"
          about="Each term of the teacher's objective on its own training queries, normalised as in the paper: 0 is endpoints only, 1 is Original. J_T is their weighted mean. ▲ and ▼ mark a change of more than 0.0005 from the row above."
        />
        <TermTable teacher={teacher} />
      </div>
      <div className="grid grid-cols-1 gap-6 @lg:grid-cols-2">
        <div data-export className="flex flex-col gap-2">
          <Heading
            title="Budget allocation"
            about="Each trajectory's final points as a multiple of an equal split (α 0: the same number of points for every trajectory). The dashed line is the equal split."
            save={{
              name: `travis-teacher-allocation-${teacher.rate}pct`,
              title: `Teacher budget against an equal split, s = ${teacher.rate}%`,
            }}
          />
          <AllocationChart bins={allocation.bins} />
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
            about="Which candidate simplification each trajectory uses at its budget: first the best one on its value curve, then after the best-response loop."
          />
          <RecipeBars recipes={teacher.recipes} />
          {teacher.switches.length > 0 && (
            <ul className="flex flex-col gap-0.5 text-xs">
              {teacher.switches.slice(0, 4).map((change) => (
                <li
                  key={`${change.from}-${change.to}`}
                  className="flex justify-between gap-2 tabular-nums"
                >
                  <span>
                    {recipeOf(change.from)?.label ?? change.from} →{" "}
                    {recipeOf(change.to)?.label ?? change.to}
                  </span>
                  <span className="text-muted-foreground">
                    {formatNumber(change.count)}
                  </span>
                </li>
              ))}
            </ul>
          )}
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
  const traded = row.bought + row.sold;
  return (
    <li>
      <button
        type="button"
        aria-current={current || undefined}
        onClick={() => select(row.id)}
        className={cn(
          "flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
          current && "bg-muted",
        )}
      >
        <span className="flex justify-between gap-2 tabular-nums">
          <span className="font-medium">#{row.id}</span>
          <span>
            {formatNumber(row.equal)} → {formatNumber(row.final)} points ·{" "}
            {formatNumber(ratio(row), 1)}×
          </span>
        </span>
        <span className="flex justify-between gap-2 text-muted-foreground tabular-nums">
          <span>
            {recipeOf(row.choice)?.label ?? "—"}
            {row.loop && row.loop !== row.choice
              ? ` → ${recipeOf(row.loop)?.label ?? row.loop}`
              : ""}
          </span>
          <span>
            {formatNumber(row.points)} pts
            {row.refined > 0 && ` · ${row.refined} knot moves`}
            {traded > 0 && ` · +${row.bought}/−${row.sold} traded`}
          </span>
        </span>
      </button>
    </li>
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
                The trajectory&apos;s value on its curve against RDP on an equal
                split: RDP&apos;s value for the RDP steps, the best
                recipe&apos;s after the recipe choice. Moves after the loop
                change points the curve doesn&apos;t cover, so they show their
                gain instead.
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
          <h4 className="pt-2 text-xs font-medium">
            How the teacher changed #{curve.id}
          </h4>
          <Journey curve={curve} />
          <Glossary terms={["recipe", "knot", "trade"]} />
        </div>
      ) : (
        <Notice tone="empty">
          {selected === null
            ? "Pick a trajectory below or on the map to see its value curve and why the teacher gave it the points it did."
            : `#${selected} has no value curve at s = ${teacher.rate}%.`}
        </Notice>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Largest changes from an equal split
        </span>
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
      <ol className="flex flex-col">
        {rows.map((row) => (
          <TrajectoryRow key={row.id} row={row} current={row.id === selected} />
        ))}
      </ol>
    </div>
  );
}

function ShowOnMap({ rate }: { rate: string }) {
  const { view, change } = useView();
  const dataset = useTeacherDataset(rate);
  if (!dataset || dataset === view.trajectoryDataset) return null;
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
              <ShowOnMap rate={teacher.rate} />
              {teacher.stale && (
                <Notice tone="stale" className="basis-full">
                  This teacher trace is from an older backend run than the query
                  results. Run the backend again to match them.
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
