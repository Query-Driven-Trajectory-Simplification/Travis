import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { BACKEND_DATA_DIR } from "./backend-data";
import { splitDataset, type View } from "./dataset";
import { parquetFile, query } from "./parquet";
import { loadCurve, type TeacherCurve, traceFile } from "./teacher";

export type TrainingPoint = { epoch: number; loss: number };

export type StudentChoice = {
  id: number;
  budget: number;
  geo: number;
  whereAt: number;
  range: number;
};

export type BudgetFit = {
  rate: string;
  correlation: number | null;
  close: number;
  under: number;
  over: number;
  total: number;
};

export type WeightBin = { lo: number; count: number };

export type Deviation = {
  id: number;
  points: number;
  teacher: number;
  student: number;
  twin: number | null;
};

export type StudentData = {
  rate: string | null;
  rates: string[];
  training: { stage1: TrainingPoint[]; stage2: TrainingPoint[] } | null;
  budgets: {
    points: { teacher: number; student: number }[];
    fit: BudgetFit;
  } | null;
  fits: BudgetFit[];
  weights: { geo: number; whereAt: number; range: number; count: number }[];
  histograms: { geo: WeightBin[]; range: WeightBin[] };
  choice: StudentChoice | null;
  curve: TeacherCurve | null;
  over: Deviation[];
  under: Deviation[];
};

const SAMPLE = 1500;
const LISTED = 40;
const WEIGHT_BIN = 0.5;
const CLOSE = 0.25;

const TRAINING = () =>
  path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, "student_training.csv");

function studentRates() {
  try {
    return readdirSync(/*turbopackIgnore: true*/ BACKEND_DATA_DIR)
      .flatMap(
        (file) =>
          /^student_trajectories_(\d+(?:\.\d+)?)pct\.parquet$/.exec(
            file,
          )?.[1] ?? [],
      )
      .sort((a, b) => Number(a) - Number(b));
  } catch {
    return [];
  }
}

async function loadTraining() {
  if (!existsSync(TRAINING())) return null;
  const rows = (await query(
    `SELECT stage, epoch::INTEGER, loss::DOUBLE FROM read_csv($1, header = true)
     ORDER BY stage, epoch`,
    [TRAINING()],
  )) as [string, number, number][];
  const of = (stage: string) =>
    rows
      .filter((row) => row[0] === stage)
      .map(([, epoch, loss]) => ({ epoch, loss }));
  return { stage1: of("stage1"), stage2: of("stage2") };
}

const FROM = `FROM read_parquet($1) s
  JOIN read_parquet($2) t USING (trajectory_id)
  WHERE s.budget > 2 OR t.final_budget > 2`;

const budgetFiles = (rate: string) => [
  traceFile("student_trajectories", rate),
  traceFile("teacher_trajectories", rate),
];

async function loadFit(rate: string): Promise<BudgetFit | null> {
  if (!existsSync(budgetFiles(rate)[1])) return null;
  const [row] = (await query(
    `SELECT corr(ln(t.final_budget), ln(s.budget)),
       count(*) FILTER (abs(ln(s.budget / t.final_budget)) <= ln(1 + ${CLOSE}))::INTEGER,
       count(*) FILTER (s.budget < t.final_budget / (1 + ${CLOSE}))::INTEGER,
       count(*) FILTER (s.budget > t.final_budget * (1 + ${CLOSE}))::INTEGER,
       count(*)::INTEGER
     ${FROM}`,
    budgetFiles(rate),
  )) as [number | null, number, number, number, number][];
  return {
    rate,
    correlation: row[0] === null ? null : Number(row[0]),
    close: Number(row[1]),
    under: Number(row[2]),
    over: Number(row[3]),
    total: Number(row[4]),
  };
}

async function loadBudgets(rate: string, fit: BudgetFit | null) {
  if (fit === null) return null;
  const points = (await query(
    `SELECT t.final_budget, s.budget ${FROM}
     ORDER BY hash(trajectory_id) LIMIT ${SAMPLE}`,
    budgetFiles(rate),
  )) as [number, number][];
  return {
    points: points.map(([teacherBudget, student]) => ({
      teacher: Number(teacherBudget),
      student: Number(student),
    })),
    fit,
  };
}

let twins: Promise<Map<number, number>> | null = null;

function loadTwins() {
  twins ??= (
    query(
      `WITH shape AS (
         SELECT trajectory_id, count(*) AS n, min(t) AS first, max(t) AS last,
           sum(lat) AS lat, sum(lon) AS lon
         FROM read_parquet($1) GROUP BY 1
       )
       SELECT a.trajectory_id, min(b.trajectory_id)
       FROM shape a JOIN shape b USING (n, first, last, lat, lon)
       WHERE a.trajectory_id <> b.trajectory_id GROUP BY 1`,
      [parquetFile("original")],
    ) as Promise<[number, number][]>
  ).then(
    (rows) => new Map(rows.map(([id, twin]) => [Number(id), Number(twin)])),
    () => new Map(),
  );
  return twins;
}

async function loadDeviations(rate: string, order: "DESC" | "ASC") {
  if (!existsSync(budgetFiles(rate)[1])) return [];
  const rows = (await query(
    `SELECT trajectory_id, s.points, t.final_budget, s.budget ${FROM}
     ORDER BY ln(s.budget / t.final_budget) ${order}, trajectory_id
     LIMIT ${LISTED}`,
    budgetFiles(rate),
  )) as [number, number, number, number][];
  const copies = await loadTwins();
  return rows.map(([id, points, teacher, student]) => ({
    id: Number(id),
    points: Number(points),
    teacher: Number(teacher),
    student: Number(student),
    twin: copies.get(Number(id)) ?? null,
  }));
}

async function loadHistograms(rate: string) {
  const rows = (await query(
    `SELECT kind, lo, count(*)::INTEGER FROM (
       SELECT 'geo' AS kind, floor(log2(w_geo) / ${WEIGHT_BIN}) * ${WEIGHT_BIN} AS lo
       FROM read_parquet($1) WHERE budget > 2 AND w_geo > 0
       UNION ALL
       SELECT 'range', floor(log2(w_range) / ${WEIGHT_BIN}) * ${WEIGHT_BIN}
       FROM read_parquet($1) WHERE budget > 2 AND w_range > 0
     ) GROUP BY ALL ORDER BY kind, lo`,
    [traceFile("student_trajectories", rate)],
  )) as [string, number, number][];
  const of = (kind: string) =>
    rows
      .filter((row) => row[0] === kind)
      .map(([, lo, count]) => ({ lo: Number(lo), count: Number(count) }));
  return { geo: of("geo"), range: of("range") };
}

async function loadWeights(rate: string) {
  const rows = (await query(
    `SELECT round(w_geo, 3), round(w_where_at, 3), round(w_range, 3),
       count(*)::INTEGER
     FROM read_parquet($1) WHERE budget > 2
     GROUP BY ALL ORDER BY 4 DESC LIMIT 6`,
    [traceFile("student_trajectories", rate)],
  )) as [number, number, number, number][];
  return rows.map(([geo, whereAt, range, count]) => ({
    geo: Number(geo),
    whereAt: Number(whereAt),
    range: Number(range),
    count: Number(count),
  }));
}

async function loadChoice(rate: string, id: number) {
  const [row] = (await query(
    `SELECT budget, w_geo, w_where_at, w_range FROM read_parquet($1)
     WHERE trajectory_id = $2`,
    [traceFile("student_trajectories", rate), id],
  )) as [number, number, number, number][];
  if (!row) return null;
  return {
    id,
    budget: Number(row[0]),
    geo: Number(row[1]),
    whereAt: Number(row[2]),
    range: Number(row[3]),
  };
}

function pickRate(view: View, rates: string[]) {
  const own = splitDataset(view.trajectoryDataset)?.rate;
  if (own && rates.includes(own)) return own;
  if (view.preferredRate && rates.includes(view.preferredRate))
    return view.preferredRate;
  if (rates.includes("1")) return "1";
  return rates[0] ?? null;
}

export async function getStudent(
  view: View,
  selected: number | null,
): Promise<StudentData | null> {
  const rates = studentRates();
  const rate = pickRate(view, rates);
  const training = await loadTraining();
  if (rate === null && training === null) return null;
  const fits = (await Promise.all(rates.map(loadFit))).filter(
    (fit) => fit !== null,
  );
  if (rate === null)
    return {
      rate,
      rates,
      training,
      budgets: null,
      fits,
      weights: [],
      histograms: { geo: [], range: [] },
      choice: null,
      curve: null,
      over: [],
      under: [],
    };
  const fit = fits.find((item) => item.rate === rate) ?? null;
  const [budgets, weights, histograms, choice, curve, over, under] =
    await Promise.all([
      loadBudgets(rate, fit),
      loadWeights(rate),
      loadHistograms(rate),
      selected === null ? null : loadChoice(rate, selected),
      selected === null || fit === null ? null : loadCurve(rate, selected),
      loadDeviations(rate, "DESC"),
      loadDeviations(rate, "ASC"),
    ]);
  return {
    rate,
    rates,
    training,
    budgets,
    fits,
    weights,
    histograms,
    choice,
    curve,
    over,
    under,
  };
}
