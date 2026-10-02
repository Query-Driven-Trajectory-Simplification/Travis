"use client";

import type { GeoJSONSource, Map } from "maplibre-gl";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Slider } from "@/components/ui/slider";
import type { SelectedTracks, TrackPoint } from "@/lib/tracks";
import { formatDuration } from "@/lib/utils";
import { DATASET_COLORS } from "./constants";

// However long the trajectory, playing it from start to end takes this long
const PLAYBACK_MS = 20_000;

// Where the trajectory is at `time`, moving in a straight line between its points;
// for a simplified trajectory that's exactly the path its kept points describe
function positionAt(track: TrackPoint[], time: number): [number, number] {
  if (time <= track[0][2]) return [track[0][0], track[0][1]];
  const last = track[track.length - 1];
  if (time >= last[2]) return [last[0], last[1]];

  // First point at or after `time`
  let lo = 0;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track[mid][2] < time) lo = mid + 1;
    else hi = mid;
  }
  const [lon1, lat1, t1] = track[lo - 1];
  const [lon2, lat2, t2] = track[lo];
  const f = t2 === t1 ? 1 : (time - t1) / (t2 - t1);
  return [lon1 + (lon2 - lon1) * f, lat1 + (lat2 - lat1) * f];
}

export function Playback({
  mapRef,
  loaded,
  tracks,
}: {
  mapRef: RefObject<Map | null>;
  loaded: boolean;
  tracks: SelectedTracks;
}) {
  // Every version shares the first and last point, so the original's set the timeline
  const timeline = tracks[0].points;
  const start = timeline[0][2];
  const duration = timeline[timeline.length - 1][2] - start;

  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Advance the clock while playing
  const elapsedRef = useRef(elapsed);
  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);
  useEffect(() => {
    if (!playing || duration === 0) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = elapsedRef.current + ((now - last) / PLAYBACK_MS) * duration;
      last = now;
      if (next >= duration) {
        setElapsed(duration);
        setPlaying(false);
        return;
      }
      setElapsed(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  // Draw a dot for each version at the current time; the original first, so the
  // simplified dots end up on top of it
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const time = start + elapsed;
    map.getSource<GeoJSONSource>("playback")?.setData({
      type: "FeatureCollection",
      features: tracks.map(({ dataset, points }) => ({
        type: "Feature",
        properties: { color: DATASET_COLORS[dataset] },
        geometry: { type: "Point", coordinates: positionAt(points, time) },
      })),
    });
  }, [mapRef, loaded, tracks, start, elapsed]);

  // Remove the dots when the selection goes away
  useEffect(() => {
    const map = mapRef.current;
    return () => {
      map?.getSource<GeoJSONSource>("playback")?.setData({
        type: "FeatureCollection",
        features: [],
      });
    };
  }, [mapRef]);

  const togglePlaying = () => {
    if (playing) return setPlaying(false);
    if (elapsed >= duration) setElapsed(0);
    setPlaying(true);
  };

  return (
    <div className="absolute right-3 bottom-8 left-3 flex items-center gap-3 rounded-lg border bg-card/95 px-3 py-2 text-sm text-card-foreground shadow-md">
      <button
        type="button"
        onClick={togglePlaying}
        disabled={duration === 0}
        aria-label={playing ? "Pause" : "Play"}
        className="w-16 rounded-md border px-2 py-1 hover:bg-muted"
      >
        {playing ? "Pause" : "Play"}
      </button>
      <Slider
        min={0}
        max={duration}
        step={1}
        value={[elapsed]}
        onValueChange={(value) => {
          setPlaying(false);
          setElapsed(Array.isArray(value) ? value[0] : value);
        }}
        aria-label="Time"
      />
      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
        {formatDuration(Math.round(elapsed))} / {formatDuration(duration)}
      </span>
    </div>
  );
}
