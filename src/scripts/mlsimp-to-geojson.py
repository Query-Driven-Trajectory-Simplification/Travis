"""Convert the MLSimp .pickle files in public/data/MLSimp to GeoJSONL, one file per pickle,
plus original.geojsonl with the unsimplified trajectories rebuilt from raw GeoLife.

Each pickle is a list of trajectories, each a list of [lon, lat, unix_time] points.
Trajectory i is the same trajectory in every file (including the original).
Output goes to public/data/build/mlsimp/<name>.geojsonl for tippecanoe to tile, with the
lines in layer "tracks" and every point in layer "points", plus <name>.summaries.json
with one row per trajectory for the table and <name>.tracks.json with every trajectory's
[lon, lat, unix_time] points for playback.
"""

import json
import pickle
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

SRC_DIR = Path("public/data/MLSimp")
GEOLIFE_DIR = Path("public/data/Geolife/Data")
OUT_DIR = Path("public/data/build/mlsimp")

# The pickles' unix times are the raw GeoLife (UTC) times shifted back by the
# Danish UTC offset, which is 1 or 2 hours depending on daylight saving time
TIME_OFFSETS = (3600, 7200)

# The original has ~2M points; only draw them once zoomed in (except start and end)
ORIGINAL_POINTS_MINZOOM = 11


class DataOnlyUnpickler(pickle.Unpickler):
    # Pickles can run arbitrary code when loaded; only allow plain lists/numbers
    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"refusing to load {module}.{name}")


def load(file):
    with file.open("rb") as f:
        return DataOnlyUnpickler(f).load()


def write_geojsonl(trajectories, out, points_minzoom=None):
    with out.open("w") as f:
        for i, traj in enumerate(trajectories):
            if len(traj) < 2:
                continue
            line = {
                "type": "Feature",
                "tippecanoe": {"layer": "tracks"},
                "properties": {
                    "id": i,
                    "points": len(traj),
                    "start": traj[0][2],
                    "end": traj[-1][2],
                },
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[p[0], p[1]] for p in traj],
                },
            }
            f.write(json.dumps(line) + "\n")

            # Every point on its own, so the map can draw the trajectory's vertices
            last = len(traj) - 1
            for index, (lon, lat, time) in enumerate(traj):
                tippecanoe = {"layer": "points"}
                # Start and end stay at every zoom, so their markers show when zoomed out
                if points_minzoom is not None and 0 < index < last:
                    tippecanoe["minzoom"] = points_minzoom
                point = {
                    "type": "Feature",
                    "tippecanoe": tippecanoe,
                    "properties": {
                        "id": i,
                        "index": index,
                        "points": len(traj),
                        "time": time,
                    },
                    "geometry": {"type": "Point", "coordinates": [lon, lat]},
                }
                f.write(json.dumps(point) + "\n")


def write_summaries(trajectories, out):
    rows = []
    for i, traj in enumerate(trajectories):
        lons = [p[0] for p in traj]
        lats = [p[1] for p in traj]
        rows.append({
            "id": i,
            "points": len(traj),
            "start": traj[0][:2],
            "end": traj[-1][:2],
            "bbox": [min(lons), min(lats), max(lons), max(lats)],
            "seconds": traj[-1][2] - traj[0][2],
        })
    out.write_text(json.dumps(rows))


def write_tracks(trajectories, out):
    out.write_text(json.dumps(trajectories, separators=(",", ":")))


def plt_time(unix_time):
    return datetime.fromtimestamp(unix_time, timezone.utc).strftime("%Y-%m-%d,%H:%M:%S")


def same_place(point, lon, lat):
    return abs(point[0] - lon) < 5e-7 and abs(point[1] - lat) < 5e-7


def rebuild_originals(simplified):
    """The original of trajectory i is the run of raw GeoLife points from its first to
    its last point (MLSimp always keeps both). Matched on time and position, since
    time alone isn't unique."""
    starts = defaultdict(list)
    ends = defaultdict(list)
    for i, traj in enumerate(simplified):
        for offset in TIME_OFFSETS:
            starts[plt_time(traj[0][2] + offset)].append((i, offset))
            ends[plt_time(traj[-1][2] + offset)].append(i)

    originals = {}
    for file in sorted(GEOLIFE_DIR.glob("*/Trajectory/*.plt")):
        active = {}  # trajectory id -> (offset, points so far)
        with file.open() as f:
            for _ in range(6):  # header
                next(f)
            for row in f:
                lat, lon, _, _, _, date, clock = row.rstrip().split(",")
                key = f"{date},{clock}"
                lon, lat = float(lon), float(lat)

                for i, offset in starts.get(key, ()):
                    if i not in originals and i not in active and same_place(simplified[i][0], lon, lat):
                        active[i] = (offset, [])
                if not active:
                    continue

                unix_time = int(datetime.strptime(key, "%Y-%m-%d,%H:%M:%S").replace(tzinfo=timezone.utc).timestamp())
                for offset, points in active.values():
                    points.append([lon, lat, unix_time - offset])
                for i in ends.get(key, ()):
                    if i in active and len(active[i][1]) > 1 and same_place(simplified[i][-1], lon, lat):
                        originals[i] = active.pop(i)[1]

    missing = [i for i in range(len(simplified)) if i not in originals]
    if missing:
        raise SystemExit(f"could not rebuild {len(missing)} originals, e.g. {missing[:5]}")
    return [originals[i] for i in range(len(simplified))]


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    files = sorted(SRC_DIR.glob("*.pickle"))
    if not files:
        raise SystemExit(f"no .pickle files in {SRC_DIR}")
    if not any(GEOLIFE_DIR.glob("*/Trajectory/*.plt")):
        raise SystemExit(f"no GeoLife .plt files in {GEOLIFE_DIR} (needed to rebuild the originals)")

    for file in files:
        trajectories = load(file)
        out = OUT_DIR / f"{file.stem}.geojsonl"
        write_geojsonl(trajectories, out)
        write_summaries(trajectories, OUT_DIR / f"{file.stem}.summaries.json")
        write_tracks(trajectories, OUT_DIR / f"{file.stem}.tracks.json")
        print(f"{file.name}: {len(trajectories)} trajectories -> {out}")

    originals = rebuild_originals(load(files[0]))
    out = OUT_DIR / "original.geojsonl"
    write_geojsonl(originals, out, points_minzoom=ORIGINAL_POINTS_MINZOOM)
    write_summaries(originals, OUT_DIR / "original.summaries.json")
    write_tracks(originals, OUT_DIR / "original.tracks.json")
    total = sum(len(t) for t in originals)
    print(f"original: {len(originals)} trajectories, {total} points -> {out}")


if __name__ == "__main__":
    main()
