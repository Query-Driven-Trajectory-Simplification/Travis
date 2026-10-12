import { readFile } from "fs/promises";
import { mlsimpTracksFile } from "./build-files";
import { fileName, shownDatasets, type Dataset, type MlsimpView } from "./mlsimp";

// One point: [lon, lat, unix_time]
export type TrackPoint = [lon: number, lat: number, time: number];

// The selected trajectory in each dataset on the map, for playback. The original comes
// first: every version shares its first and last point, so it sets the timeline.
export type SelectedTracks = { dataset: Dataset; points: TrackPoint[] }[];

const cache = new Map<string, TrackPoint[][]>();

// Loads one file's trajectories once and keeps them in memory (the original is ~50 MB)
async function loadTracks(name: string): Promise<TrackPoint[][]> {
  const cached = cache.get(name);
  if (cached) return cached;
  const file = mlsimpTracksFile(name);
  try {
    const tracks = JSON.parse(await readFile(file, "utf8")) as TrackPoint[][];
    cache.set(name, tracks);
    return tracks;
  } catch (error) {
    throw new Error(`Could not read ${file}. Run \`bun run mlsimp:build\` first.`, {
      cause: error,
    });
  }
}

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
      points: (await loadTracks(fileName(dataset, view.rate)))[id],
    })),
  );
  return tracks.every((track) => track.points) ? tracks : null;
}
