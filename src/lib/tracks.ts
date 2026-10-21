import {
  fileName,
  shownDatasets,
  type Dataset,
  type MlsimpView,
} from "./mlsimp";
import { parquetFile, query } from "./parquet";

export type TrackPoint = [lon: number, lat: number, time: number];

export type SelectedTracks = { dataset: Dataset; points: TrackPoint[] }[];

export async function getSelectedTracks(
  view: MlsimpView,
  id: number,
): Promise<SelectedTracks | null> {
  const datasets: Dataset[] = [
    "original",
    ...shownDatasets(view).filter((dataset) => dataset !== "original"),
  ];
  const tracks = await Promise.all(
    datasets.map(async (dataset) => ({
      dataset,
      points: (await query(
        `SELECT lon, lat, t::DOUBLE FROM read_parquet($1, file_row_number = true)
         WHERE trajectory_id = $2 ORDER BY file_row_number`,
        [parquetFile(fileName(dataset, view.rate)), id],
      )) as TrackPoint[],
    })),
  );
  return tracks.every((track) => track.points.length > 0) ? tracks : null;
}
