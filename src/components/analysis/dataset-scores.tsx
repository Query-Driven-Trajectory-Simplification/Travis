import { Metric, Section } from "@/components/section";
import { getClusteringOverview } from "@/lib/clustering";
import { datasetLabel, type TrajectoryDataset, type View } from "@/lib/dataset";
import { getJoinOverview } from "@/lib/join";
import { getKnnOverview } from "@/lib/knn";
import { getRangeOverview } from "@/lib/range";
import { formatScore } from "@/lib/utils";

const scoreFor = (
  scores: { dataset: string; value: number; stale?: boolean }[] | undefined,
  dataset: string,
) => scores?.find((score) => score.dataset === dataset && !score.stale)?.value;

export async function DatasetScores({
  view,
  datasets,
  staleDatasets,
}: {
  view: View;
  datasets: TrajectoryDataset[];
  staleDatasets: TrajectoryDataset[];
}) {
  const all = {
    ...view,
    queryKnn: true,
    queryRange: true,
    queryJoin: true,
    queryClustering: true,
  };
  const dataset = view.trajectoryDataset;
  const [knn, range, join, clustering] = await Promise.all([
    getKnnOverview(all, datasets, staleDatasets),
    getRangeOverview(all, datasets, staleDatasets),
    getJoinOverview(all, datasets, staleDatasets),
    getClusteringOverview(all, datasets, staleDatasets),
  ]);
  const knnScore = knn?.scores.find((score) => score.dataset === dataset);
  const metrics = [
    {
      label: "kNN · Recall@k",
      value:
        knnScore && knn && knn.k > 0 && !knnScore.stale
          ? knnScore.mean / knn.k
          : undefined,
    },
    { label: "Range · Recall", value: scoreFor(range?.scores, dataset) },
    { label: "Join · F1", value: scoreFor(join?.scores, dataset) },
    { label: "Clusters · F1", value: scoreFor(clustering?.scores, dataset) },
  ];

  return (
    <Section
      title={`Scores · ${datasetLabel(dataset)}`}
      description="Each query type compared with Original. Open a tab for the per-query detail."
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {metrics.map(({ label, value }) => (
          <Metric
            key={label}
            label={label}
            value={value === undefined ? "–" : formatScore(value)}
            note={value === undefined ? "no results" : undefined}
          />
        ))}
      </div>
    </Section>
  );
}

export function DatasetScoresPending({
  dataset,
}: {
  dataset: TrajectoryDataset;
}) {
  return (
    <Section
      title={`Scores · ${datasetLabel(dataset)}`}
      description="Comparing every query type with Original…"
    >
      <div aria-hidden className="h-[3.25rem]" />
    </Section>
  );
}
