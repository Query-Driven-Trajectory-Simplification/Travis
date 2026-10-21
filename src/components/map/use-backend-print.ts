import type { GeoJSONSource, Map, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useState, type RefObject } from "react";
import {
  boxesGeoJSON,
  fetchBoxSeeds,
  fetchHeatmap,
  heatmapGeoJSON,
  heatmapWeeks,
  type HeatmapCellProps,
  type HeatmapWeek,
} from "@/lib/backend-print";
import type { MlsimpView } from "@/lib/mlsimp";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

const HEATMAP_LAYERS = ["heatmap-fill", "heatmap-hover"];
const BOX_LAYERS = ["boxes-fill", "boxes-line"];

export type HeatmapLegend = {
  max: number;
  week: HeatmapWeek | null;
  position: number;
  weekCount: number;
};

export type HoveredCell = { x: number; y: number; cell: HeatmapCellProps };

export function useBackendPrint(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  { heatmap, heatmapWeek, boxes, boxSeed }: MlsimpView,
) {
  const [legend, setLegend] = useState<HeatmapLegend | null>(null);
  const [hovered, setHovered] = useState<HoveredCell | null>(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of HEATMAP_LAYERS) {
      map.setLayoutProperty(id, "visibility", visibility(heatmap));
    }
    if (!heatmap) return;
    let current = true;
    fetchHeatmap()
      .then((cells) => {
        if (!current) return;
        const { data, max } = heatmapGeoJSON(cells, heatmapWeek);
        map.getSource<GeoJSONSource>("heatmap")?.setData(data);
        const weeks = heatmapWeeks(cells);
        const position = weeks.findIndex(({ index }) => index === heatmapWeek);
        setLegend({
          max,
          week: weeks[position] ?? null,
          position,
          weekCount: weeks.length,
        });
      })
      .catch((error) => console.error("Couldn't load the heatmap", error));
    return () => {
      current = false;
    };
  }, [mapRef, loaded, heatmap, heatmapWeek]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const highlight = (key: string) =>
      map.setFilter("heatmap-hover", ["==", ["get", "key"], key]);
    const onMove = (event: MapLayerMouseEvent) => {
      const cell = event.features?.[0]?.properties as
        HeatmapCellProps | undefined;
      if (!cell) return;
      highlight(cell.key);
      setHovered({ x: event.point.x, y: event.point.y, cell });
    };
    const onLeave = () => {
      highlight("");
      setHovered(null);
    };
    map.on("mousemove", "heatmap-fill", onMove);
    map.on("mouseleave", "heatmap-fill", onLeave);
    return () => {
      map.off("mousemove", "heatmap-fill", onMove);
      map.off("mouseleave", "heatmap-fill", onLeave);
    };
  }, [mapRef, loaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of BOX_LAYERS) {
      map.setLayoutProperty(id, "visibility", visibility(boxes));
    }
    if (!boxes) return;
    fetchBoxSeeds()
      .then((seeds) =>
        map.getSource<GeoJSONSource>("boxes")?.setData(boxesGeoJSON(seeds)),
      )
      .catch((error) => console.error("Couldn't load the box queries", error));
  }, [mapRef, loaded, boxes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of BOX_LAYERS) {
      map.setFilter(
        id,
        boxSeed === null ? null : ["==", ["get", "seed"], boxSeed],
      );
    }
  }, [mapRef, loaded, boxSeed]);

  return {
    legend: heatmap ? legend : null,
    hovered: heatmap ? hovered : null,
  };
}
