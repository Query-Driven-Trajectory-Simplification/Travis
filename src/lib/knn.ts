import { readFile } from "fs/promises";
import type { TrajectoryDataset, LngLat, TrajectoryRow, View } from "./dataset";
import { loadAllSummaries } from "./summaries";
import { backendDataFile } from "./backend-data";

// rank 0 is the query itself, 1 is its nearest neighbour
export type KnnTrajectory = Pick<
  TrajectoryRow,
  "id" | "points" | "start" | "end" | "startTime"
> & { rank: number };

export type Knn = {
  dataset: TrajectoryDataset;
  queries: { id: number; start: LngLat }[];
  active: {
    id: number;
    trajectories: KnnTrajectory[];
    bbox: TrajectoryRow["bbox"];
  } | null;
};

type KnnQuery = { id: number; neighbours: number[] };

export async function getKnn(view: View): Promise<Knn | null> {
  if (!view.queryKnn) return null;
  const fileName =
    view.trajectoryDataset === "original"
      ? "knn_queries.json"
      : `knn_${view.trajectoryDataset}.json`;
  const file = await readFile(backendDataFile(fileName), "utf8").catch(
    () => null,
  );
  if (file === null) return null;
  const parsed = JSON.parse(file) as {
    queries?: KnnQuery[];
    [key: string]: KnnQuery[] | KnnQuery | undefined;
  };
  const queries: KnnQuery[] = Array.isArray(parsed.queries)
    ? parsed.queries
    : Object.values(parsed).filter(
        (value): value is KnnQuery =>
          !!value &&
          !Array.isArray(value) &&
          typeof value.id === "number" &&
          Array.isArray(value.neighbours),
      );
  const rows = await loadAllSummaries("original");

  const choice =
    view.knnQuery === "all" ? null : (view.knnQuery ?? queries[0]?.id);
  const query = queries.find(({ id }) => id === choice);
  const trajectories = query
    ? [query.id, ...query.neighbours].flatMap((id, rank) => {
        const row = rows[id];
        return row ? [{ ...row, rank }] : [];
      })
    : [];

  return {
    dataset: view.trajectoryDataset,
    queries: queries.flatMap(({ id }) =>
      rows[id] ? [{ id, start: rows[id].start }] : [],
    ),
    active:
      query && trajectories.length > 0
        ? {
            id: query.id,
            trajectories: trajectories.map(
              ({ id, points, start, end, startTime, rank }) => ({
                id,
                points,
                start,
                end,
                startTime,
                rank,
              }),
            ),
            bbox: [
              Math.min(...trajectories.map(({ bbox }) => bbox[0])),
              Math.min(...trajectories.map(({ bbox }) => bbox[1])),
              Math.max(...trajectories.map(({ bbox }) => bbox[2])),
              Math.max(...trajectories.map(({ bbox }) => bbox[3])),
            ],
          }
        : null,
  };
}
