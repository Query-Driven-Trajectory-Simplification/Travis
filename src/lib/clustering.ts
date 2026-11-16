import { readClusters, readJoinPairs } from "./backend-parquet";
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
import { adjacency } from "./join";
import { loadAllSummaries } from "./summaries";
import { formatNumber } from "./utils";

type Clusters = number[][];

const labelCache = new WeakMap<Clusters, Map<number, number>>();
function labels(clusters: Clusters) {
  let label = labelCache.get(clusters);
  if (!label) {
    label = new Map();
    clusters.forEach((members, index) => {
      for (const id of members) label!.set(id, index);
    });
    labelCache.set(clusters, label);
  }
  return label;
}

type Match = { index: number | null; f1: number };

function bestMatches(from: Clusters, to: Clusters): Match[] {
  const label = labels(to);
  return from.map((members) => {
    const overlap = new Map<number, number>();
    for (const id of members) {
      const index = label.get(id);
      if (index !== undefined)
        overlap.set(index, (overlap.get(index) ?? 0) + 1);
    }
    let best: Match = { index: null, f1: 0 };
    for (const [index, shared] of overlap) {
      const f1 = (2 * shared) / (members.length + to[index].length);
      if (f1 > best.f1) best = { index, f1 };
    }
    return best;
  });
}

const average = (matches: Match[]) =>
  matches.reduce((sum, { f1 }) => sum + f1, 0) / matches.length;

type ClusteringScores = {
  score: number;
  matches: Match[];
  gained: number;
  dropped: number;
};

const onlyIn = (clusters: Clusters, other: Clusters) => {
  const label = labels(other);
  let count = 0;
  for (const members of clusters)
    for (const id of members) if (!label.has(id)) count++;
  return count;
};

function compare(reference: Clusters, predicted: Clusters): ClusteringScores {
  const matches = bestMatches(predicted, reference);
  const moved = {
    gained: onlyIn(predicted, reference),
    dropped: onlyIn(reference, predicted),
  };
  if (reference.length === 0) return { score: NaN, matches, ...moved };
  if (predicted.length === 0) return { score: 0, matches, ...moved };
  return {
    score: (average(bestMatches(reference, predicted)) + average(matches)) / 2,
    matches,
    ...moved,
  };
}

const covered = (clusters: Clusters) =>
  clusters.reduce((sum, members) => sum + members.length, 0);

const scoreCache = new Map<
  string,
  { truth: unknown; found: unknown; scores: ClusteringScores }
>();

async function scoresFor(
  dataset: TrajectoryDataset,
): Promise<ClusteringScores | null> {
  const [truth, found] = await Promise.all([
    readClusters("original"),
    readClusters(dataset),
  ]);
  if (!truth || !found) return null;
  const cached = scoreCache.get(dataset);
  if (cached?.truth === truth && cached.found === found) return cached.scores;
  const scores = compare(truth, found);
  scoreCache.set(dataset, { truth, found, scores });
  return scores;
}

export type ClusteringOverview = {
  original: { clusters: number; covered: number };
  dataset: {
    clusters: number;
    covered: number;
    score: number;
    gained: number;
    dropped: number;
  } | null;
  scores: DatasetScore[];
};

export async function getClusteringOverview(
  view: View,
  datasets: TrajectoryDataset[],
  stale: TrajectoryDataset[] = [],
): Promise<ClusteringOverview | null> {
  if (!view.queryClustering) return null;
  const truth = await readClusters("original");
  if (!truth) return null;
  const scores = await Promise.all(
    datasets.map(async (dataset): Promise<DatasetScore[]> => {
      const parts = splitDataset(dataset);
      if (!parts) return [];
      if (stale.includes(dataset))
        return [{ dataset, ...parts, value: 0, stale: true }];
      const [found, result] = await Promise.all([
        readClusters(dataset),
        scoresFor(dataset),
      ]);
      return found && result
        ? [
            {
              dataset,
              ...parts,
              value: result.score,
              title: `${formatNumber(found.length)} clusters covering ${formatNumber(covered(found))} trajectories`,
            },
          ]
        : [];
    }),
  );
  const dataset = view.trajectoryDataset;
  const usable = dataset !== "original" && !stale.includes(dataset);
  const [found, current] = usable
    ? await Promise.all([readClusters(dataset), scoresFor(dataset)])
    : [null, null];
  return {
    original: { clusters: truth.length, covered: covered(truth) },
    dataset:
      found && current
        ? {
            clusters: found.length,
            covered: covered(found),
            score: current.score,
            gained: current.gained,
            dropped: current.dropped,
          }
        : null,
    scores: scores.flat(),
  };
}

async function takenNeighbours(
  dataset: TrajectoryDataset | "original",
  clusters: Clusters,
  index: number,
): Promise<{ id: number; by: number }[]> {
  const pairs = await readJoinPairs(dataset);
  if (!pairs) return [];
  const members = clusters[index];
  const neighbours = adjacency(pairs).get(members[0]);
  if (!neighbours || members.slice(1).some((id) => !neighbours.has(id)))
    return [];
  const label = labels(clusters);
  const taken: { id: number; by: number }[] = [];
  for (const id of neighbours) {
    const other = label.get(id);
    if (other === index) continue;
    if (other === undefined || other > index) return [];
    taken.push({ id, by: clusters[other][0] });
  }
  return taken.sort((a, b) => a.id - b.id);
}

export type ClusterRow = {
  id: number;
  size: number;
  score: number | null;
  isNew: boolean;
};

export type Clustering = {
  dataset: TrajectoryDataset;
  rows: ClusterRow[];
  active: {
    medoid: number;
    size: number;
    score: number | null;
    isNew: boolean;
    matchMedoid: number | null;
    members: ComparedTrajectory[];
  } | null;
  comparison: Comparison;
};

export async function getClustering(
  view: View,
  stale: TrajectoryDataset[] = [],
): Promise<Clustering | null> {
  if (!view.queryClustering) return null;
  const truth = await readClusters("original");
  if (!truth) return null;
  const dataset = view.trajectoryDataset;
  const found =
    dataset !== "original" && !stale.includes(dataset)
      ? await readClusters(dataset)
      : null;
  const scores = found ? await scoresFor(dataset) : null;
  const shown = found ?? truth;

  const rows = shown
    .map((members, index) => ({
      id: members[0],
      size: members.length,
      score: scores?.matches[index].f1 ?? null,
      isNew: scores !== null && scores.matches[index].index === null,
    }))
    .sort((a, b) => a.id - b.id);
  const picked = view.cluster;
  const index = picked !== "all" ? (labels(shown).get(picked) ?? null) : null;

  const [summaries, taken] = await Promise.all([
    loadAllSummaries("original"),
    index === null
      ? []
      : takenNeighbours(found ? dataset : "original", shown, index),
  ]);
  if (index === null) {
    return {
      dataset,
      rows,
      active: null,
      comparison: {
        ...EMPTY_COMPARISON,
        tubes: rows,
      },
    };
  }

  const members = shown[index];
  const medoid = members[0];
  const matchIndex = scores ? scores.matches[index].index : index;
  const match = new Set(matchIndex === null ? [] : truth[matchIndex]);
  const inCluster = new Set(members);
  const rest = members.slice(1);
  const lost = [...match].filter((id) => !inCluster.has(id));
  const lostSet = new Set(lost);
  const takenBy = new Map(
    taken.filter(({ id }) => !lostSet.has(id)).map(({ id, by }) => [id, by]),
  );
  const partners = [
    ...compared(
      summaries,
      rest.filter((id) => match.has(id)),
      "kept",
    ),
    ...compared(
      summaries,
      rest.filter((id) => !match.has(id)),
      "new",
    ),
    ...compared(summaries, lost, "lost"),
    ...compared(summaries, [...takenBy.keys()], "taken").map((member) => ({
      ...member,
      by: takenBy.get(member.id),
    })),
  ];
  const focus = summaries[medoid];
  return {
    dataset,
    rows,
    active: {
      medoid,
      size: members.length,
      score: scores?.matches[index].f1 ?? null,
      isNew: matchIndex === null,
      matchMedoid: matchIndex === null ? null : truth[matchIndex][0],
      members: partners,
    },
    comparison: {
      focus: focus ? { id: medoid, start: focus.start, end: focus.end } : null,
      members: partners,
      dots: [],
      tubes: [],
      bbox: boundsOf(summaries, [medoid, ...partners.map(({ id }) => id)]),
    },
  };
}
