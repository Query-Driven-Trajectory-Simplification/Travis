"use client";

import { useView } from "@/components/view/view-context";
import {
  alphaLabel,
  DEFAULT_ALPHA,
  datasetPatch,
  LEARNED_FAMILIES,
  methodFamily,
  methodLabel,
} from "@/lib/dataset";
import { SCORES, type ScorecardRow } from "@/lib/metrics";
import { cn, formatScore } from "@/lib/utils";

type Step = {
  key: string;
  label: string;
  adds: string;
  row: ScorecardRow;
  compare: boolean;
};

const TEACHER_STEPS = [
  ["BUDGET_RDP", "Allocation", "the teacher's budgets, RDP points"],
  ["BUDGET_CHOICE", "Recipe choice", "+ the best recipe per trajectory"],
  ["BUDGET_LOOP", "Loop", "+ recipes that fit the others' choices"],
  ["BUDGET_LOOP_REFINE", "Loop + refine", "+ knot moves and point trades"],
] as const;

export const j4Of = (row: ScorecardRow | null | undefined) =>
  row?.scores.J4 ?? null;

export const nameOf = (row: ScorecardRow) =>
  row.alpha === DEFAULT_ALPHA
    ? methodLabel(row.method)
    : `${methodLabel(row.method)} ${alphaLabel(row.alpha)}`;

export const bestBaseline = (rows: ScorecardRow[]) =>
  rows
    .filter((row) => !LEARNED_FAMILIES.includes(methodFamily(row.method)))
    .reduce<ScorecardRow | null>(
      (top, row) =>
        j4Of(row) !== null && (top === null || j4Of(row)! > j4Of(top)!)
          ? row
          : top,
      null,
    );

function buildSteps(rows: ScorecardRow[]): Step[] {
  const find = (method: string, alpha = DEFAULT_ALPHA) =>
    rows.find((row) => row.method === method && row.alpha === alpha);
  const best = bestBaseline(rows);
  const equal = find("RDP", "0");
  const steps: Step[] = [];
  if (best && best !== equal)
    steps.push({
      key: "best",
      label: nameOf(best),
      adds: "best baseline by J4",
      row: best,
      compare: false,
    });
  if (equal)
    steps.push({
      key: "equal",
      label: "RDP α 0 · equal split",
      adds: "where the teacher starts: same points for each",
      row: equal,
      compare: false,
    });
  for (const [method, label, adds] of TEACHER_STEPS) {
    const row = find(method);
    if (row) steps.push({ key: method, label, adds, row, compare: true });
  }
  const student = find("STUDENT");
  if (student)
    steps.push({
      key: "STUDENT",
      label: "Student · held out, two halves",
      adds: "learned budgets and selector, no queries",
      row: student,
      compare: true,
    });
  return steps;
}

function Delta({ value }: { value: number }) {
  if (Math.abs(value) < 5e-4) return null;
  return (
    <span
      className={cn(
        "ml-1 inline-block w-11 text-left text-[11px]",
        value > 0 ? "text-success" : "text-destructive",
      )}
    >
      {value > 0 ? "+" : "−"}
      {formatScore(Math.abs(value))}
    </span>
  );
}

export function GainTable({ rows }: { rows: ScorecardRow[] }) {
  const { view, change } = useView();
  const steps = buildSteps(rows);
  if (!steps.some((step) => step.compare)) return null;
  const columns = SCORES;
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <caption className="sr-only">
            Normalised scores of the best baseline, RDP on an equal split, each
            teacher step and the student at this budget share, with each
            step&apos;s change from the row above
          </caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 pr-2 text-left font-normal">
                Method
              </th>
              {columns.map((metric) => (
                <th
                  key={metric.key}
                  scope="col"
                  className={cn(
                    "px-1 py-1 text-left font-normal",
                    metric.key === "J4" && "font-medium text-foreground",
                  )}
                >
                  {metric.label}{" "}
                  <span className="text-[11px]">{metric.metric}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {steps.map((step, index) => {
              const before = index > 0 ? steps[index - 1].row : null;
              const active = step.row.dataset === view.trajectoryDataset;
              return (
                <tr
                  key={step.key}
                  className={cn(
                    "border-t",
                    step.key === "equal" && "border-t-2",
                    active && "bg-muted",
                  )}
                >
                  <th
                    scope="row"
                    className="py-1 pr-2 text-left align-top font-normal"
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => change(datasetPatch(step.row.dataset))}
                      className={cn(
                        "flex flex-col rounded text-left outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                        active && "font-semibold",
                      )}
                    >
                      <span>{step.label}</span>
                      <span className="text-[11px] font-normal text-muted-foreground">
                        {step.adds}
                      </span>
                    </button>
                  </th>
                  {columns.map(({ key }) => {
                    const value = step.row.scores[key];
                    const old = before?.scores[key];
                    return (
                      <td
                        key={key}
                        className={cn(
                          "px-1 py-1 text-left align-top whitespace-nowrap",
                          key === "J4" && "font-medium",
                        )}
                      >
                        {value === undefined ? "–" : formatScore(value)}
                        {step.compare &&
                          value !== undefined &&
                          old !== undefined && <Delta value={value - old} />}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
