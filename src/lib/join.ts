import { readJoinPairs } from "./backend-parquet";
import {
  boundsOf,
  compared,
  EMPTY_COMPARISON,
  type ComparedTrajectory,
  type Comparison,
} from "./comparison";
import {
  splitDataset,
  type DatasetScore,
  type TrajectoryDataset,
  type View,
} from "./dataset";
import { loadAllSummaries } from "./summaries";
import { formatScore } from "./utils";

type Adjacency = Map<number, Set<number>>;

const EMPTY = new Set<number>();

const round = (value: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

const adjacencyCache = new WeakMap<[number, number][], Adjacency>();
function adjacency(pairs: [number, number][]): Adjacency {
  let partners = adjacencyCache.get(pairs);
  if (!partners) {
    partners = new Map();
    const add = (a: number, b: number) => {
      const set = partners!.get(a);
      if (set) set.add(b);
      else partners!.set(a, new Set([b]));
    };
    for (const [a, b] of pairs) {
      add(a, b);
      add(b, a);
    }
    adjacencyCache.set(pairs, partners);
  }
  return partners;
}

type JoinScores = {
  queries: number;
  f1: number;
  precision: number;
  recall: number;
  perTrajectory: Map<number, number>;
};

const mean = (sum: number, count: number) => (count === 0 ? NaN : sum / count);

function compare(
  truth: Adjacency,
  found: Adjacency,
  queries: Set<number>,
): JoinScores {
  const ids = new Set([...truth.keys(), ...found.keys()]);
  const perTrajectory = new Map<number, number>();
  let f1 = 0;
  let precision = 0;
  let precisionCount = 0;
  let recall = 0;
  let recallCount = 0;
  for (const id of ids) {
    const expected = truth.get(id) ?? EMPTY;
    const got = found.get(id) ?? EMPTY;
    let hits = 0;
    for (const partner of got) if (expected.has(partner)) hits++;
    const score = (2 * hits) / (expected.size + got.size);
    perTrajectory.set(id, score);
    if (!queries.has(id)) continue;
    f1 += score;
    if (got.size > 0) {
      precision += hits / got.size;
      precisionCount++;
    }
    if (expected.size > 0) {
      recall += hits / expected.size;
      recallCount++;
    }
  }
  return {
    queries: queries.size,
    f1: mean(f1, queries.size),
    precision: mean(precision, precisionCount),
    recall: mean(recall, recallCount),
    perTrajectory,
  };
}

const scoreCache = new Map<
  string,
  { truth: unknown; found: unknown; scores: JoinScores }
>();

async function scoresFor(
  dataset: TrajectoryDataset,
): Promise<JoinScores | null> {
  const [truth, found] = await Promise.all([
    readJoinPairs("original"),
    readJoinPairs(dataset),
  ]);
  if (!truth || !found) return null;
  const cached = scoreCache.get(dataset);
  if (cached?.truth === truth && cached.found === found) return cached.scores;
  const queries = new Set([...truth, ...found].map(([first]) => first));
  const scores = compare(adjacency(truth), adjacency(found), queries);
  scoreCache.set(dataset, { truth, found, scores });
  return scores;
}

export type JoinOverview = {
  pairsOriginal: number;
  pairsDataset: number | null;
  current: Pick<JoinScores, "queries" | "f1" | "precision" | "recall"> | null;
  scores: DatasetScore[];
};

export async function getJoinOverview(
  view: View,
  datasets: TrajectoryDataset[],
  stale: TrajectoryDataset[] = [],
): Promise<JoinOverview | null> {
  if (!view.queryJoin) return null;
  const truth = await readJoinPairs("original");
  if (!truth) return null;
  const scores = await Promise.all(
    datasets.map(async (dataset): Promise<DatasetScore[]> => {
      const parts = splitDataset(dataset);
      if (!parts) return [];
      if (stale.includes(dataset))
        return [{ dataset, ...parts, value: 0, stale: true }];
      const result = await scoresFor(dataset);
      return result
        ? [
            {
              dataset,
              ...parts,
              value: result.f1,
              title: `Precision ${formatScore(result.precision)} · recall ${formatScore(result.recall)}`,
            },
          ]
        : [];
    }),
  );
  const dataset = view.trajectoryDataset;
  const usable = dataset !== "original" && !stale.includes(dataset);
  const found = usable ? await readJoinPairs(dataset) : null;
  const current = found ? await scoresFor(dataset) : null;
  return {
    pairsOriginal: truth.length,
    pairsDataset: found?.length ?? null,
    current: current && {
      queries: current.queries,
      f1: current.f1,
      precision: current.precision,
      recall: current.recall,
    },
    scores: scores.flat(),
  };
}

type JoinRow = { id: number; partners: number; score: number | null };

export type Join = {
  dataset: TrajectoryDataset;
  rows: JoinRow[];
  active: {
    id: number;
    score: number | null;
    partners: ComparedTrajectory[];
  } | null;
  comparison: Comparison;
};

export async function getJoin(
  view: View,
  stale: TrajectoryDataset[] = [],
): Promise<Join | null> {
  if (!view.queryJoin) return null;
  const truthPairs = await readJoinPairs("original");
  if (!truthPairs) return null;
  const truth = adjacency(truthPairs);
  const dataset = view.trajectoryDataset;
  const foundPairs =
    dataset !== "original" && !stale.includes(dataset)
      ? await readJoinPairs(dataset)
      : null;
  const found = foundPairs ? adjacency(foundPairs) : null;
  const scores = foundPairs ? await scoresFor(dataset) : null;
  const shown = found ?? truth;

  const ids = [
    ...new Set([...truthPairs, ...(foundPairs ?? [])].map(([first]) => first)),
  ].sort((a, b) => a - b);
  const rows = ids.map((id) => ({
    id,
    partners: shown.get(id)?.size ?? 0,
    score: scores?.perTrajectory.get(id) ?? null,
  }));
  const picked = view.joinTrajectory;
  const choice =
    picked !== "all" && (truth.has(picked) || shown.has(picked))
      ? picked
      : null;

  const summaries = await loadAllSummaries("original");
  if (choice === null) {
    const mostPartners = Math.max(
      1,
      ...[...truth.values()].map((set) => set.size),
    );
    return {
      dataset,
      rows,
      active: null,
      comparison: {
        ...EMPTY_COMPARISON,
        dots: rows.flatMap(({ id, score }) => {
          const box = summaries[id]?.bbox;
          const partners = truth.get(id)?.size ?? 0;
          return box
            ? [
                {
                  id,
                  start: [
                    round((box[0] + box[2]) / 2, 5),
                    round((box[1] + box[3]) / 2, 5),
                  ],
                  score: score === null ? null : round(score, 3),
                  weight: round(Math.sqrt(partners / mostPartners), 3),
                },
              ]
            : [];
        }),
      },
    };
  }

  const expected = truth.get(choice) ?? EMPTY;
  const got = shown.get(choice) ?? EMPTY;
  const byId = (a: number, b: number) => a - b;
  const kept = [...got].filter((id) => expected.has(id)).sort(byId);
  const added = [...got].filter((id) => !expected.has(id)).sort(byId);
  const lost = [...expected].filter((id) => !got.has(id)).sort(byId);
  const partners = [
    ...compared(summaries, kept, "kept"),
    ...compared(summaries, added, "new"),
    ...compared(summaries, lost, "lost"),
  ];
  const focus = summaries[choice];
  return {
    dataset,
    rows,
    active: {
      id: choice,
      score: scores?.perTrajectory.get(choice) ?? null,
      partners,
    },
    comparison: {
      focus: focus ? { id: choice, start: focus.start, end: focus.end } : null,
      members: partners,
      dots: [],
      bbox: boundsOf(summaries, [choice, ...partners.map(({ id }) => id)]),
    },
  };
}
