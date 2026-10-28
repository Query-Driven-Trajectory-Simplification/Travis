import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import type { View } from "@/lib/dataset";
import type { Knn } from "@/lib/knn";
import { fetchHeatmap, fetchRange } from "@/lib/queries";
import { knnOpacity, NONE, onlyId } from "./constants";
import { heatmapColor } from "./layers";
import { useSetView } from "./use-selection";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

const RANGE_LAYERS = ["query-range-fill", "query-range-line"];
const KNN_LAYERS = ["knn-neighbours", "knn-query", "knn-hover", "knn-points"];

export function useQueries(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  view: View,
  knn: Knn | null,
) {
  const {
    queryHeatmap,
    queryHeatmapWeek,
    queryRange,
    queryRangeWeek,
    queryKnn,
  } = view;
  const heatmapLoaded = useRef(false);
  const fittedKnn = useRef<number | null>(null);
  const setView = useSetView();
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setLayoutProperty(
      "query-heatmap-fill",
      "visibility",
      visibility(queryHeatmap),
    );
    if (!queryHeatmap) return;
    let current = true;
    fetchHeatmap()
      .then(({ data, ranges }) => {
        if (!current) return;
        if (!heatmapLoaded.current) {
          heatmapLoaded.current = true;
          map.getSource<GeoJSONSource>("query-heatmap")?.setData(data);
        }
        map.setFilter(
          "query-heatmap-fill",
          queryHeatmapWeek === null
            ? ["!", ["has", "week"]]
            : ["==", ["get", "week"], queryHeatmapWeek],
        );
        map.setPaintProperty(
          "query-heatmap-fill",
          "fill-color",
          heatmapColor(ranges.get(queryHeatmapWeek) ?? { min: 1, max: 1 }),
        );
      })
      .catch((error) => console.error("Couldn't load the heatmap", error));
    return () => {
      current = false;
    };
  }, [mapRef, loaded, queryHeatmap, queryHeatmapWeek]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of RANGE_LAYERS) {
      map.setLayoutProperty(id, "visibility", visibility(queryRange));
    }
    if (!queryRange) return;
    fetchRange()
      .then(({ data }) =>
        map.getSource<GeoJSONSource>("query-range")?.setData(data),
      )
      .catch((error) =>
        console.error("Couldn't load the range queries", error),
      );
  }, [mapRef, loaded, queryRange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of RANGE_LAYERS) {
      map.setFilter(
        id,
        queryRangeWeek === null
          ? null
          : ["==", ["get", "week"], queryRangeWeek],
      );
    }
  }, [mapRef, loaded, queryRangeWeek]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const shown = queryKnn ? knn : null;
    for (const id of KNN_LAYERS) {
      map.setLayoutProperty(id, "visibility", visibility(shown !== null));
    }
    const [query, ...neighbours] = shown?.active?.trajectories ?? [];
    map.setFilter("knn-query", query ? onlyId(query.id) : NONE);
    map.setFilter("knn-hover", NONE);
    map.setFilter("knn-neighbours", [
      "in",
      ["get", "id"],
      ["literal", neighbours.map(({ id }) => id)],
    ]);
    map.setPaintProperty(
      "knn-neighbours",
      "line-opacity",
      neighbours.length > 0
        ? ([
            "match",
            ["get", "id"],
            ...neighbours.flatMap(({ id, rank }) => [id, knnOpacity(rank)]),
            1,
          ] as unknown as ExpressionSpecification)
        : 1,
    );
    const point = (coordinates: number[], kind: string, id: number) => ({
      type: "Feature" as const,
      properties: { kind, id },
      geometry: { type: "Point" as const, coordinates },
    });
    map.getSource<GeoJSONSource>("knn-points")?.setData({
      type: "FeatureCollection",
      features: query
        ? [
            point(query.start, "start", query.id),
            point(query.end, "end", query.id),
          ]
        : (shown?.queries ?? []).map(({ id, start }) =>
            point(start, "query", id),
          ),
    });

    const active = shown?.active ?? null;
    if (active === null) {
      fittedKnn.current = null;
    } else if (fittedKnn.current !== active.id) {
      fittedKnn.current = active.id;
      const [west, south, east, north] = active.bbox;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 60, maxZoom: 16 },
      );
    }
  }, [mapRef, loaded, queryKnn, knn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const onClick = (event: MapLayerMouseEvent) => {
      const props = event.features?.[0]?.properties;
      if (props?.kind === "query") {
        setView({ ...viewRef.current, knnQuery: Number(props.id) });
      }
    };
    const pointer = (cursor: string) => () => {
      map.getCanvas().style.cursor = cursor;
    };
    const onEnter = pointer("pointer");
    const onLeave = pointer("");
    map.on("click", "knn-points", onClick);
    map.on("mouseenter", "knn-points", onEnter);
    map.on("mouseleave", "knn-points", onLeave);
    return () => {
      map.off("click", "knn-points", onClick);
      map.off("mouseenter", "knn-points", onEnter);
      map.off("mouseleave", "knn-points", onLeave);
    };
  }, [mapRef, loaded, setView]);
}
