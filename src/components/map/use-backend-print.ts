import type {
  FilterSpecification,
  GeoJSONSource,
  Map,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { useEffect, useState, type RefObject } from "react";
import {
  boxesGeoJSON,
  fetchBoxSeeds,
  fetchHeatmap,
  heatmapGeoJSON,
  heatmapWeeks,
  weekAt,
  type HeatmapCellProps,
  type HeatmapWeek,
  type PrintSet,
} from "@/lib/backend-print";
import type { MlsimpView } from "@/lib/mlsimp";
import { HEATMAP_HOVER_HIGHLIGHT } from "./constants";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

const HEATMAP_LAYERS = ["heatmap-fill", "heatmap-hover"];
const BOX_LAYERS = ["boxes-fill", "boxes-line"];

// What the heatmap's legend shows: which set, the top of its colour scale, and the week
// drawn (null for all of them summed), its place among the weeks with cells (-1 when it
// has none) and how many those are
export type HeatmapLegend = {
  set: PrintSet;
  max: number;
  week: HeatmapWeek | null;
  position: number;
  weekCount: number;
};

// The heatmap cell under the cursor, and where the cursor is in the map's container
export type HoveredCell = { x: number; y: number; cell: HeatmapCellProps };

// Draws the backend's heatmap and range queries from the chosen set when they're turned
// on, both for one week (or all, the heatmap summed), fetching each file the first time
// it's shown
export function useBackendPrint(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  { heatmap, boxes, printSet, week }: MlsimpView,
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
    fetchHeatmap(printSet)
      .then((cells) => {
        // Skips a week the slider has already moved past
        if (!current) return;
        const { data, max } = heatmapGeoJSON(cells, week);
        map.getSource<GeoJSONSource>("heatmap")?.setData(data);
        const weeks = heatmapWeeks(cells);
        setLegend({
          set: printSet,
          max,
          week: week === null ? null : weekAt(weeks, week),
          position: weeks.findIndex(({ index }) => index === week),
          weekCount: weeks.length,
        });
      })
      .catch((error) => console.error("Couldn't load the heatmap", error));
    return () => {
      current = false;
    };
  }, [mapRef, loaded, heatmap, printSet, week]);

  // Hovering a cell shows its values (see HeatmapHover), and outlines it when
  // HEATMAP_HOVER_HIGHLIGHT is on. Layer events only fire while the heatmap is drawn.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const highlight = (key: string) => {
      if (HEATMAP_HOVER_HIGHLIGHT) {
        map.setFilter("heatmap-hover", ["==", ["get", "key"], key]);
      }
    };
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
    let current = true;
    // The heatmap's weeks place each query in a week
    Promise.all([fetchBoxSeeds(printSet), fetchHeatmap(printSet)])
      .then(([seeds, cells]) => {
        if (!current) return;
        map
          .getSource<GeoJSONSource>("boxes")
          ?.setData(boxesGeoJSON(seeds, heatmapWeeks(cells)));
      })
      .catch((error) =>
        console.error("Couldn't load the range queries", error),
      );
    return () => {
      current = false;
    };
  }, [mapRef, loaded, boxes, printSet]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const filter: FilterSpecification | null =
      week === null ? null : ["==", ["get", "week"], week];
    for (const id of BOX_LAYERS) map.setFilter(id, filter);
  }, [mapRef, loaded, week]);

  return {
    legend: heatmap ? legend : null,
    hovered: heatmap ? hovered : null,
  };
}
