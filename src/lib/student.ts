import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { BACKEND_DATA_DIR } from "./backend-data";
import { splitDataset, type View } from "./dataset";
import { parquetFile, query } from "./parquet";
import { loadCurve, type TeacherCurve, traceFile } from "./teacher";
import { CLOSE } from "./teacher-terms";

export type TrainingPoint = { epoch: number; loss: number };

export type StudentChoice = {
  id: number;
  points: number;
  budget: number;
  teacher: number | null;
  geo: number;
  whereAt: number;
  range: number;
};

export type StudentCurve = {
  id: number;
  price: number;
  values: { budget: number; value: number }[];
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

export type SizeBin = {
  lo: number;
  last: boolean;
  count: number;
  close: number;
  under: number;
  over: number;
  net: number;
  change: number;
};

export type Deviation = {
  id: number;
  points: number;
  teacher: number;
  student: number;
  twin: number | null;
};

export type HeldOutRow = {
  rate: string;
  method: string;
  scores: Record<string, number>;
};

export type HeldOut = { rows: HeldOutRow[] };

export type StudentData = {
  rate: string | null;
  benchmark: boolean;
  heldOut: HeldOut | null;
  rates: string[];
  training: { stage1: TrainingPoint[]; stage2: TrainingPoint[] } | null;
  budgets: {
    points: { teacher: number; student: number; count: number }[];
    fit: BudgetFit;
  } | null;
  fits: BudgetFit[];
  histograms: { geo: WeightBin[]; range: WeightBin[] };
  choice: StudentChoice | null;
  curve: StudentCurve | null;
  teacherCurve: TeacherCurve | null;
  over: Deviation[];
  under: Deviation[];
  match: Deviation[];
  bySize: SizeBin[];
};

const LISTED = 40;
const WEIGHT_BIN = 0.5;
const SIZE_TOP = 13;

const TRAINING = () =>
  path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, "student_training.csv");

const HELD_OUT = () =>
  path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, "student_heldout.csv");

export const HELD_OUT_METHODS = [
  "STUDENT",
  "TEACHER_REFINE",
  "TB+SEL",
  "RDP_a0",
  "SED_a0",
];

async function loadHeldOut(): Promise<HeldOut | null> {
  if (!existsSync(HELD_OUT())) return null;
  const rows = (await query(
    `SELECT method, share_pct::DOUBLE, avg(j4), avg(knn), avg("range"),
         avg(where_at), avg("join")
       FROM read_csv($1, header = true)
       WHERE method IN (${HELD_OUT_METHODS.map((_, i) => `$${i + 2}`).join(", ")})
       GROUP BY ALL`,
    [HELD_OUT(), ...HELD_OUT_METHODS],
  )) as [string, number, number, number, number, number, number][];
  if (rows.length === 0) return null;
  return {
    rows: rows.map(([method, share, j4, knn, range, whereAt, join]) => ({
      rate: String(Number(share)),
      method,
      scores: {
        J4: Number(j4),
        knn: Number(knn),
        range: Number(range),
        where_at: Number(whereAt),
        join: Number(join),
      },
    })),
  };
}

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

const budgetFiles = (rate: string) => [
  traceFile("student_trajectories", rate),
  traceFile("teacher_trajectories", rate),
];

const halfFiles = (rate: string) =>
  [0, 1].map((half) =>
    path.join(
      /*turbopackIgnore: true*/ BACKEND_DATA_DIR,
      `student_heldout_half${half}_${rate}pct.parquet`,
    ),
  );

const benchmark = (rate: string) => halfFiles(rate).every(existsSync);

const available = (rate: string) =>
  benchmark(rate) || existsSync(budgetFiles(rate)[1]);

function source(rate: string) {
  if (benchmark(rate))
    return {
      rows: `(SELECT trajectory_id, points, budget, teacher_budget AS teacher,
           w_geo, w_where_at, w_range
         FROM read_parquet([$1, $2]))`,
      files: halfFiles(rate),
    };
  return {
    rows: `(SELECT trajectory_id, s.points, s.budget, t.final_budget AS teacher,
         s.w_geo, s.w_where_at, s.w_range
       FROM read_parquet($1) s JOIN read_parquet($2) t USING (trajectory_id))`,
    files: budgetFiles(rate),
  };
}

export async function studentHeldOut(): Promise<boolean> {
  const rate = studentRates()[0];
  if (rate === undefined) return false;
  try {
    const [row] = (await query(
      `SELECT bool_and(held_out) FROM read_parquet($1)`,
      [traceFile("student_trajectories", rate)],
    )) as [boolean | null][];
    return row?.[0] === true;
  } catch {
    return false;
  }
}

const from = (rate: string) =>
  `FROM ${source(rate).rows} x WHERE x.budget > 2 OR x.teacher > 2`;

async function loadFit(rate: string): Promise<BudgetFit | null> {
  if (!available(rate)) return null;
  const [row] = (await query(
    `SELECT corr(ln(teacher), ln(budget)),
       count(*) FILTER (abs(ln(budget / teacher)) <= ln(1 + ${CLOSE}))::INTEGER,
       count(*) FILTER (budget < teacher / (1 + ${CLOSE}))::INTEGER,
       count(*) FILTER (budget > teacher * (1 + ${CLOSE}))::INTEGER,
       count(*)::INTEGER
     ${from(rate)}`,
    source(rate).files,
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
    `SELECT teacher, budget, count(*)::INTEGER ${from(rate)}
     GROUP BY 1, 2`,
    source(rate).files,
  )) as [number, number, number][];
  return {
    points: points.map(([teacherBudget, student, count]) => ({
      teacher: Number(teacherBudget),
      student: Number(student),
      count: Number(count),
    })),
    fit,
  };
}

async function loadBySize(rate: string): Promise<SizeBin[]> {
  if (!available(rate)) return [];
  const rows = (await query(
    `SELECT least(floor(log2(points)), ${SIZE_TOP})::INTEGER AS lo,
       count(*)::INTEGER,
       count(*) FILTER (abs(ln(budget / teacher)) <= ln(1 + ${CLOSE}))::INTEGER,
       count(*) FILTER (budget < teacher / (1 + ${CLOSE}))::INTEGER,
       count(*) FILTER (budget > teacher * (1 + ${CLOSE}))::INTEGER,
       (sum(budget) - sum(teacher))::BIGINT,
       sum(budget) / sum(teacher) - 1
     ${from(rate)} GROUP BY lo ORDER BY lo`,
    source(rate).files,
  )) as [number, number, number, number, number, number | bigint, number][];
  return rows.map(([lo, count, close, under, over, net, change]) => ({
    lo: Number(lo),
    last: Number(lo) === SIZE_TOP,
    count: Number(count),
    close: Number(close),
    under: Number(under),
    over: Number(over),
    net: Number(net),
    change: Number(change),
  }));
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

const ORDERS = {
  over: "ln(budget / teacher) DESC, trajectory_id",
  under: "ln(budget / teacher) ASC, trajectory_id",
  match: "abs(ln(budget / teacher)), points DESC, trajectory_id",
};

async function loadDeviations(rate: string, order: keyof typeof ORDERS) {
  if (!available(rate)) return [];
  const rows = (await query(
    `SELECT trajectory_id, points, teacher, budget ${from(rate)}
     ORDER BY ${ORDERS[order]}
     LIMIT ${LISTED}`,
    source(rate).files,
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
       FROM ${source(rate).rows} WHERE budget > 2 AND w_geo > 0
       UNION ALL
       SELECT 'range', floor(log2(w_range) / ${WEIGHT_BIN}) * ${WEIGHT_BIN}
       FROM ${source(rate).rows} WHERE budget > 2 AND w_range > 0
     ) GROUP BY ALL ORDER BY kind, lo`,
    source(rate).files,
  )) as [string, number, number][];
  const of = (kind: string) =>
    rows
      .filter((row) => row[0] === kind)
      .map(([, lo, count]) => ({ lo: Number(lo), count: Number(count) }));
  return { geo: of("geo"), range: of("range") };
}

async function loadChoice(rate: string, id: number) {
  const [row] = (await query(
    `SELECT points, budget, teacher, w_geo, w_where_at, w_range
     FROM ${source(rate).rows} WHERE trajectory_id = $3`,
    [...source(rate).files, id],
  )) as [number, number, number | null, number, number, number][];
  if (!row) return null;
  return {
    id,
    points: Number(row[0]),
    budget: Number(row[1]),
    teacher: row[2] === null ? null : Number(row[2]),
    geo: Number(row[3]),
    whereAt: Number(row[4]),
    range: Number(row[5]),
  };
}

const halfOf = (kind: string) =>
  [0, 1].map((half) =>
    path.join(
      /*turbopackIgnore: true*/ BACKEND_DATA_DIR,
      `student_${kind}_half${half}.parquet`,
    ),
  );

async function loadHalfTeacherCurve(rate: string, id: number) {
  for (const half of [0, 1]) {
    const name = `half${half}_${rate}`;
    if (
      !["teacher_trajectories", "teacher_curves", "teacher_moves"].every(
        (kind) => existsSync(traceFile(kind, name)),
      )
    )
      return null;
    const curve = await loadCurve(name, id);
    if (curve) return curve;
  }
  return null;
}

async function loadStudentCurve(
  rate: string,
  id: number,
): Promise<StudentCurve | null> {
  const files = [...halfOf("curves"), ...halfOf("prices")];
  if (!files.every(existsSync)) return null;
  const rows = (await query(
    `SELECT c.budget, c.value, p.price
     FROM read_parquet([$1, $2], filename = true) c
     JOIN read_parquet([$3, $4], filename = true) p
       ON regexp_extract(c.filename, 'half([01])', 1) = regexp_extract(p.filename, 'half([01])', 1)
     WHERE c.trajectory_id = $5 AND abs(p.share_pct - $6) < 1e-9
     ORDER BY c.budget`,
    [...files, id, Number(rate)],
  )) as [number, number, number][];
  if (rows.length === 0) return null;
  return {
    id,
    price: Number(rows[0][2]),
    values: rows.map(([budget, value]) => ({
      budget: Number(budget),
      value: Number(value),
    })),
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
  const [training, heldOut] = await Promise.all([
    loadTraining(),
    loadHeldOut(),
  ]);
  if (rate === null && training === null) return null;
  const fits = (await Promise.all(rates.map(loadFit))).filter(
    (fit) => fit !== null,
  );
  if (rate === null)
    return {
      rate,
      benchmark: false,
      heldOut,
      rates,
      training,
      budgets: null,
      fits,
      histograms: { geo: [], range: [] },
      choice: null,
      curve: null,
      teacherCurve: null,
      over: [],
      under: [],
      match: [],
      bySize: [],
    };
  const fit = fits.find((item) => item.rate === rate) ?? null;
  const [
    budgets,
    histograms,
    choice,
    curve,
    teacherCurve,
    over,
    under,
    match,
    bySize,
  ] = await Promise.all([
    loadBudgets(rate, fit),
    loadHistograms(rate),
    selected === null ? null : loadChoice(rate, selected),
    selected === null ? null : loadStudentCurve(rate, selected),
    selected === null ? null : loadHalfTeacherCurve(rate, selected),
    loadDeviations(rate, "over"),
    loadDeviations(rate, "under"),
    loadDeviations(rate, "match"),
    loadBySize(rate),
  ]);
  return {
    rate,
    benchmark: benchmark(rate),
    heldOut,
    rates,
    training,
    budgets,
    fits,
    histograms,
    choice,
    curve,
    teacherCurve,
    over,
    under,
    match,
    bySize,
  };
}
