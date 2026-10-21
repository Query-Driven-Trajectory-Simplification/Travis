import {
  fileName,
  shownDatasets,
  type Dataset,
  type MlsimpView,
} from "./mlsimp";
import { parquetFile, query } from "./parquet";

// One point: [lon, lat, unix_time]
export type TrackPoint = [lon: number, lat: number, time: number];

// The selected trajectory in each dataset on the map, for playback. The original comes
// first: every version shares its first and last point, so it sets the timeline.
export type SelectedTracks = { dataset: Dataset; points: TrackPoint[] }[];

export async function getSelectedTracks(
  view: MlsimpView,
  id: number,
): Promise<SelectedTracks | null> {
  // The original is shown (faintly, when it's off) once a trajectory is selected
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
