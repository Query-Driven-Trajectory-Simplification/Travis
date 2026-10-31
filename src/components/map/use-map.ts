import { Map, addProtocol, setWorkerUrl } from "maplibre-gl";
import { PMTiles, Protocol } from "pmtiles";
import { useEffect, useRef } from "react";
import { DATASET } from "@/lib/dataset";
import { MAP_CENTER } from "./constants";
import { bindTrackInteractions } from "./interactions";
import { addTrackLayers } from "./layers";
import { useMapContext } from "./map-context";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const original = new PMTiles(`/tiles/${DATASET}/original.pmtiles`);
const protocol = new Protocol();
protocol.add(original);
addProtocol("pmtiles", protocol.tile);

export function useMap(onSelect: (id: number) => void, raw: boolean) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { mapRef, loaded, setLoaded } = useMapContext();

  const rawRef = useRef(raw);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new Map({
      container: containerRef.current,
      style: "https://styles.maptoolkit.org/dark.json",
      center: MAP_CENTER,
      zoom: 10,
      attributionControl: false,
    });
    mapRef.current = map;

    let removed = false;
    original
      .getHeader()
      .then((header) => {
        if (removed) return;
        const lonPad = (header.maxLon - header.minLon) * 0.1;
        const latPad = (header.maxLat - header.minLat) * 0.1;
        map.setMaxBounds([
          [header.minLon - lonPad, header.minLat - latPad],
          [header.maxLon + lonPad, header.maxLat + latPad],
        ]);
      })
      .catch((error) => {
        console.error("Could not read bounds from original.pmtiles:", error);
      });

    map.on("load", () => {
      addTrackLayers(map, { raw: rawRef.current });
      setLoaded(true);
    });

    bindTrackInteractions(map, (id) => onSelectRef.current(id));

    map.on("error", (event) => {
      console.error("MapLibre error:", event.error);
    });

    return () => {
      removed = true;
      mapRef.current = null;
      map.remove();
    };
  }, [mapRef, setLoaded]);

  return { containerRef, mapRef, loaded };
}
