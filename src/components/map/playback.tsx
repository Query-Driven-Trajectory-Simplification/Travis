"use client";

import type { GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import type { SelectedTracks, TrackPoint } from "@/lib/tracks";
import { formatDuration } from "@/lib/utils";
import { VERSION_COLORS } from "./constants";
import { useMapContext } from "./map-context";

const PLAYBACK_MS = 20_000;

function positionAt(track: TrackPoint[], time: number): [number, number] {
  if (time <= track[0][2]) return [track[0][0], track[0][1]];
  const last = track[track.length - 1];
  if (time >= last[2]) return [last[0], last[1]];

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

export function Playback({ tracks }: { tracks: SelectedTracks }) {
  const { mapRef, loaded } = useMapContext();
  const timeline = tracks[0].points;
  const start = timeline[0][2];
  const duration = timeline[timeline.length - 1][2] - start;
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);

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

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const time = start + elapsed;
    map.getSource<GeoJSONSource>("playback")?.setData({
      type: "FeatureCollection",
      features: tracks.map(({ version, points }) => ({
        type: "Feature",
        properties: { color: VERSION_COLORS[version] },
        geometry: { type: "Point", coordinates: positionAt(points, time) },
      })),
    });
  }, [mapRef, loaded, tracks, start, elapsed]);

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
    <div className="flex items-center gap-3">
      <Button
        type="button"
        onClick={togglePlaying}
        disabled={duration === 0}
        aria-label={playing ? "Pause" : "Play"}
        variant="outline"
        size="sm"
        className="w-16"
      >
        {playing ? "Pause" : "Play"}
      </Button>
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
