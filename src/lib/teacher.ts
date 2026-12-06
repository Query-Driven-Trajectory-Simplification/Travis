import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { BACKEND_DATA_DIR } from "./backend-data";
import { splitDataset, type View } from "./dataset";
import { query } from "./parquet";
import { RECIPES, TERMS, type TermKey } from "./teacher-terms";

export type TeacherStep = {
  stage: string;
  round: number;
  jT: number | null;
  exact: boolean;
  candidates: number;
  accepted: number;
  seconds: number;
  terms: Record<TermKey, number | null> | null;
};

export type TeacherTrajectory = {
  id: number;
  points: number;
  cap: number;
  equal: number;
  budget: number;
  final: number;
  choice: string | null;
  loop: string | null;
  refined: number;
  bought: number;
  sold: number;
};

type CurvePoint = {
  budget: number;
  value: number;
  recipe: string | null;
  rdp: number | null;
};

type TeacherRound = {
  stage: string;
  moves: number;
  bought: number;
  sold: number;
  gain: number;
};

export type TeacherCurve = TeacherTrajectory & {
  rdpBudget: number | null;
  values: CurvePoint[];
  rounds: TeacherRound[];
};

const stageOrder = (stage: string) => {
  if (stage === "loop") return 0;
  const match = /^(refine|point-trade)(\d+)$/.exec(stage);
  return match ? Number(match[2]) * 2 + (match[1] === "refine" ? 0 : 1) : 99;
};

export type TeacherData = {
  rate: string;
  rates: string[];
  stale: boolean;
  steps: TeacherStep[];
  recipes: { recipe: string; choice: number; loop: number }[];
  switches: { from: string; to: string; count: number }[];
  moves: { loop: number; refine: number; trade: number };
  allocation: {
    bins: { lo: number; hi: number; count: number }[];
    more: number;
    fewer: number;
    same: number;
    atCap: number;
    total: number;
  };
  gainers: TeacherTrajectory[];
  givers: TeacherTrajectory[];
  curve: TeacherCurve | null;
};

const TRACE = /^teacher_steps_(\d+(?:\.\d+)?)pct\.parquet$/;
const LISTED = 40;
const BIN = 0.5;
const BIN_LIMIT = 4;

export const traceFile = (kind: string, rate: string) =>
  path.join(
    /*turbopackIgnore: true*/ BACKEND_DATA_DIR,
    `${kind}_${rate}pct.parquet`,
  );

function teacherRates(): string[] {
  let files: string[];
  try {
    files = readdirSync(/*turbopackIgnore: true*/ BACKEND_DATA_DIR);
  } catch {
    return [];
  }
  return files
    .flatMap((file) => TRACE.exec(file)?.[1] ?? [])
    .sort((a, b) => Number(a) - Number(b));
}

function pickRate(view: View, rates: string[]) {
  const own = splitDataset(view.trajectoryDataset)?.rate;
  if (own && rates.includes(own)) return own;
  if (view.preferredRate && rates.includes(view.preferredRate))
    return view.preferredRate;
  if (rates.includes("1")) return "1";
  return rates[0] ?? null;
}

const mtime = (file: string) => {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return null;
  }
};

function isStale(rate: string) {
  const run = mtime(
    path.join(
      /*turbopackIgnore: true*/ BACKEND_DATA_DIR,
      "knn_original.parquet",
    ),
  );
  const trace = mtime(traceFile("teacher_steps", rate));
  return run !== null && trace !== null && trace < run - 60_000;
}

const num = (value: unknown) =>
  value === null || value === undefined ? null : Number(value);

const TRAJECTORY_SELECT = (extra = "") => `
  WITH counted AS (
    SELECT trajectory_id AS id,
      count(*) FILTER (stage LIKE 'refine%') AS refined,
      count(*) FILTER (stage LIKE 'point-trade%') AS bought,
      0 AS sold
    FROM read_parquet($2) GROUP BY 1
    UNION ALL
    SELECT seller_id, 0, 0, count(*) FROM read_parquet($2)
    WHERE seller_id IS NOT NULL GROUP BY 1
  ), moved AS (
    SELECT id, sum(refined)::INTEGER AS refined, sum(bought)::INTEGER AS bought,
      sum(sold)::INTEGER AS sold
    FROM counted GROUP BY id
  )
  SELECT t.trajectory_id, t.points, t.cap, t.equal_budget, t.budget, t.final_budget,
    t.choice_recipe, t.loop_recipe, coalesce(moved.refined, 0),
    coalesce(moved.bought, 0), coalesce(moved.sold, 0)${extra}
  FROM read_parquet($1) t LEFT JOIN moved ON moved.id = t.trajectory_id`;

const toTrajectory = (row: unknown[]): TeacherTrajectory => ({
  id: Number(row[0]),
  points: Number(row[1]),
  cap: Number(row[2]),
  equal: Number(row[3]),
  budget: Number(row[4]),
  final: Number(row[5]),
  choice: (row[6] as string | null) ?? null,
  loop: (row[7] as string | null) ?? null,
  refined: Number(row[8]),
  bought: Number(row[9]),
  sold: Number(row[10]),
});

async function listTrajectories(rate: string, order: "DESC" | "ASC") {
  const rows = (await query(
    `${TRAJECTORY_SELECT()}
     WHERE t.final_budget <> t.equal_budget
     ORDER BY ln(t.final_budget / t.equal_budget) ${order}, t.trajectory_id
     LIMIT ${LISTED}`,
    [traceFile("teacher_trajectories", rate), traceFile("teacher_moves", rate)],
  )) as unknown[][];
  return rows.map(toTrajectory);
}

export async function loadCurve(
  rate: string,
  id: number,
): Promise<TeacherCurve | null> {
  const [rows, points, rounds] = await Promise.all([
    query(`${TRAJECTORY_SELECT(", t.rdp_budget")} WHERE t.trajectory_id = $3`, [
      traceFile("teacher_trajectories", rate),
      traceFile("teacher_moves", rate),
      id,
    ]) as Promise<unknown[][]>,
    query(
      `SELECT budget, value, recipe, rdp_value FROM read_parquet($1)
       WHERE trajectory_id = $2 ORDER BY budget`,
      [traceFile("teacher_curves", rate), id],
    ) as Promise<unknown[][]>,
    query(
      `SELECT stage,
         count(*) FILTER (trajectory_id = $2 AND stage NOT LIKE 'point-trade%')::INTEGER,
         count(*) FILTER (trajectory_id = $2 AND stage LIKE 'point-trade%')::INTEGER,
         count(*) FILTER (seller_id = $2)::INTEGER,
         sum(gain)
       FROM read_parquet($1)
       WHERE trajectory_id = $2 OR seller_id = $2
       GROUP BY stage`,
      [traceFile("teacher_moves", rate), id],
    ) as Promise<[string, number, number, number, number][]>,
  ]);
  if (rows.length === 0) return null;
  return {
    ...toTrajectory(rows[0]),
    rdpBudget: num(rows[0][11]),
    rounds: rounds
      .map(([stage, moves, bought, sold, gain]) => ({
        stage,
        moves: Number(moves),
        bought: Number(bought),
        sold: Number(sold),
        gain: Number(gain),
      }))
      .sort((a, b) => stageOrder(a.stage) - stageOrder(b.stage)),
    values: points.flatMap(([budget, value, recipe, rdp]) =>
      value === null
        ? []
        : [
            {
              budget: Number(budget),
              value: Number(value),
              recipe: (recipe as string | null) ?? null,
              rdp: num(rdp),
            },
          ],
    ),
  };
}

export async function getTeacher(
  view: View,
  selected: number | null,
): Promise<TeacherData | null> {
  const rates = teacherRates();
  const rate = pickRate(view, rates);
  if (rate === null) return null;
  const trajectories = traceFile("teacher_trajectories", rate);
  const moves = traceFile("teacher_moves", rate);
  const [
    steps,
    recipes,
    switches,
    moveCounts,
    allocation,
    gainers,
    givers,
    curve,
  ] = await Promise.all([
    query(
      `SELECT stage, round, j_t, exact, candidates, accepted, seconds,
           ${TERMS.map((term) => `"${term.key}"`).join(", ")}
         FROM read_parquet($1)`,
      [traceFile("teacher_steps", rate)],
    ) as Promise<unknown[][]>,
    query(
      `SELECT recipe, count(*) FILTER (kind = 'choice')::INTEGER,
           count(*) FILTER (kind = 'loop')::INTEGER
         FROM (
           SELECT choice_recipe AS recipe, 'choice' AS kind FROM read_parquet($1)
           UNION ALL
           SELECT loop_recipe, 'loop' FROM read_parquet($1)
         ) WHERE recipe IS NOT NULL GROUP BY recipe`,
      [trajectories],
    ) as Promise<unknown[][]>,
    query(
      `SELECT from_recipe, to_recipe, count(*)::INTEGER FROM read_parquet($1)
         WHERE stage = 'loop' GROUP BY ALL ORDER BY 3 DESC`,
      [moves],
    ) as Promise<unknown[][]>,
    query(
      `SELECT count(*) FILTER (stage = 'loop')::INTEGER,
           count(*) FILTER (stage LIKE 'refine%')::INTEGER,
           count(*) FILTER (stage LIKE 'point-trade%')::INTEGER
         FROM read_parquet($1)`,
      [moves],
    ) as Promise<unknown[][]>,
    query(
      `SELECT
           least(${BIN_LIMIT - BIN}, greatest(${-BIN_LIMIT},
             floor(log2(final_budget / equal_budget) / ${BIN}) * ${BIN})) AS lo,
           count(*)::INTEGER,
           count(*) FILTER (final_budget > equal_budget)::INTEGER,
           count(*) FILTER (final_budget < equal_budget)::INTEGER,
           count(*) FILTER (final_budget = cap AND cap < points)::INTEGER
         FROM read_parquet($1) GROUP BY lo ORDER BY lo`,
      [trajectories],
    ) as Promise<unknown[][]>,
    listTrajectories(rate, "DESC"),
    listTrajectories(rate, "ASC"),
    selected === null ? null : loadCurve(rate, selected),
  ]);

  const order = (recipe: string) =>
    RECIPES.findIndex((entry) => entry.key === recipe);
  const total = allocation.reduce((sum, row) => sum + Number(row[1]), 0);
  const more = allocation.reduce((sum, row) => sum + Number(row[2]), 0);
  const fewer = allocation.reduce((sum, row) => sum + Number(row[3]), 0);
  const [loop, refine, trade] = (moveCounts[0] ?? [0, 0, 0]).map(Number);

  return {
    rate,
    rates,
    stale: isStale(rate),
    steps: steps.map((row) => ({
      stage: String(row[0]),
      round: Number(row[1]),
      jT: num(row[2]),
      exact: Boolean(row[3]),
      candidates: Number(row[4]),
      accepted: Number(row[5]),
      seconds: Number(row[6]),
      terms: row[3]
        ? (Object.fromEntries(
            TERMS.map((term, index) => [term.key, num(row[7 + index])]),
          ) as Record<TermKey, number | null>)
        : null,
    })),
    recipes: recipes
      .map(([recipe, choice, looped]) => ({
        recipe: String(recipe),
        choice: Number(choice),
        loop: Number(looped),
      }))
      .sort((a, b) => order(a.recipe) - order(b.recipe)),
    switches: switches.map(([from, to, count]) => ({
      from: String(from),
      to: String(to),
      count: Number(count),
    })),
    moves: { loop, refine, trade },
    allocation: {
      bins: allocation.map((row) => ({
        lo: Number(row[0]),
        hi: Number(row[0]) + BIN,
        count: Number(row[1]),
      })),
      more,
      fewer,
      same: total - more - fewer,
      atCap: allocation.reduce((sum, row) => sum + Number(row[4]), 0),
      total,
    },
    gainers,
    givers,
    curve,
  };
}
