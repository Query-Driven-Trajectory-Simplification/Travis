import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { datasetLabel, type View } from "@/lib/dataset";
import type { Knn } from "@/lib/knn";
import { fetchHeatmap, fetchRange, heatmapCellsUrl } from "@/lib/queries";
import { knnOpacity, NONE, onlyId } from "@/components/map/constants";
import { heatmapColor } from "@/components/map/layers";
import { useMapContext } from "@/components/map/map-context";
import { useSetView } from "@/components/view/use-selection";
import { useSelect } from "@/components/view/view-context";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

const RANGE_LAYERS = ["query-range-fill", "query-range-line"];
const RANGE_ACTIVE = "query-range-active";
const KNN_ROUTE_LAYERS = ["knn-query", "knn-hover"];
// Layers whose trajectories can be hovered and clicked on the map
const KNN_PICKABLE = [
  "knn-query",
  "knn-neighbours",
  "knn-neighbours-simplified",
  "knn-lost",
  "knn-track-points",
];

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
    trajectoryDataset,
    trajectoryDisplay,
    queryKnn,
  } = view;
  const showRoutes =
    trajectoryDisplay === "routes" || trajectoryDisplay === "both";
  const showPoints =
    trajectoryDisplay === "points" || trajectoryDisplay === "both";
  const heatmapUrl = useRef<string | null>(null);
  const { track, loadSource, setActiveRangeQuery, hoveredKnn, setHoveredKnn } =
    useMapContext();
  const select = useSelect();
  const fittedKnn = useRef<number | null>(null);
  const setView = useSetView();
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const knnRef = useRef(knn);
  useEffect(() => {
    knnRef.current = knn;
  }, [knn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setLayoutProperty(
      "query-heatmap-fill",
      "visibility",
      visibility(queryHeatmap),
    );
    if (!queryHeatmap) return;
    const url = heatmapCellsUrl(queryHeatmapWeek);
    if (heatmapUrl.current !== url) {
      heatmapUrl.current = url;
      loadSource("heatmap", "query-heatmap", url);
    }
    let current = true;
    fetchHeatmap()
      .then(({ ranges }) => {
        if (!current) return;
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
  }, [mapRef, loaded, queryHeatmap, queryHeatmapWeek, loadSource]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const id of [...RANGE_LAYERS, RANGE_ACTIVE]) {
      map.setLayoutProperty(id, "visibility", visibility(queryRange));
    }
    if (!queryRange) return;
    track("query regions", fetchRange(trajectoryDataset))
      .then(({ data }) =>
        map.getSource<GeoJSONSource>("query-range")?.setData(data),
      )
      .catch((error) =>
        console.error("Couldn't load the range queries", error),
      );
  }, [mapRef, loaded, queryRange, trajectoryDataset, track]);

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
    const oneWeek = queryRangeWeek !== null;
    map.setPaintProperty(
      "query-range-fill",
      "fill-opacity",
      oneWeek ? 0.08 : 0.015,
    );
    map.setPaintProperty(
      "query-range-line",
      "line-opacity",
      oneWeek ? 0.9 : 0.35,
    );
    map.setPaintProperty("query-range-line", "line-width", oneWeek ? 2 : 1);
  }, [mapRef, loaded, queryRangeWeek]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 10,
    });
    let hovering = false;
    const onMove = (event: MapLayerMouseEvent) => {
      const feature = viewRef.current.queryRange
        ? map.queryRenderedFeatures(event.point, {
            layers: ["query-range-fill", "query-range-line"],
          })[0]
        : undefined;
      if (!feature) {
        if (hovering) {
          hovering = false;
          popup.remove();
          map.getCanvas().style.cursor = "";
        }
        return;
      }
      hovering = true;
      const properties = feature.properties ?? {};
      const idsLength = (value: unknown) => {
        if (Array.isArray(value)) return value.length;
        if (typeof value !== "string") return 0;
        try {
          const parsed = JSON.parse(value);
          return Array.isArray(parsed) ? parsed.length : 0;
        } catch {
          return 0;
        }
      };
      const original = idsLength(properties.originalIds);
      const selected = idsLength(properties.ids) || original;
      const kept = original === 0 ? 100 : (selected / original) * 100;
      const title = `<strong>Range query #${Number(properties.query)}</strong>`;
      popup
        .setLngLat(event.lngLat)
        .setHTML(
          viewRef.current.trajectoryDataset === "original"
            ? `${title}<br>Matches: ${original.toLocaleString()}`
            : `${title}` +
                `<br>Original: ${original.toLocaleString()}` +
                `<br>${datasetLabel(viewRef.current.trajectoryDataset)}: ${selected.toLocaleString()}` +
                `<br>Kept: ${kept.toFixed(1)}%`,
        )
        .addTo(map);
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      hovering = false;
      popup.remove();
      map.getCanvas().style.cursor = "";
    };
    const onClick = (event: MapLayerMouseEvent) => {
      const query = event.features?.[0]?.properties?.query;
      if (query === undefined) return;
      setActiveRangeQuery(Number(query));
    };
    map.on("mousemove", onMove);
    map.on("click", "query-range-fill", onClick);
    map.on("mouseleave", "query-range-fill", onLeave);
    map.on("mouseleave", "query-range-line", onLeave);
    return () => {
      map.off("mousemove", onMove);
      map.off("click", "query-range-fill", onClick);
      map.off("mouseleave", "query-range-fill", onLeave);
      map.off("mouseleave", "query-range-line", onLeave);
      popup.remove();
    };
  }, [mapRef, loaded, setActiveRangeQuery]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const shown = queryKnn ? knn : null;
    for (const id of KNN_ROUTE_LAYERS) {
      map.setLayoutProperty(
        id,
        "visibility",
        visibility(shown !== null && showRoutes),
      );
    }
    // Neighbours come from the simplified routes when a method is picked
    const simplified = trajectoryDataset !== "original";
    map.setLayoutProperty(
      "knn-neighbours",
      "visibility",
      visibility(shown !== null && showRoutes && !simplified),
    );
    map.setLayoutProperty(
      "knn-neighbours-simplified",
      "visibility",
      visibility(shown !== null && showRoutes && simplified),
    );
    map.setLayoutProperty(
      "knn-lost",
      "visibility",
      visibility(shown !== null && trajectoryDisplay !== "none"),
    );
    map.setFilter("knn-lost", [
      "in",
      ["get", "id"],
      ["literal", (shown?.active?.lost ?? []).map(({ id }) => id)],
    ]);
    map.setLayoutProperty(
      "knn-track-points",
      "visibility",
      visibility(shown !== null && showPoints),
    );
    // The query markers stay visible, since they are how a query is picked
    map.setLayoutProperty(
      "knn-points",
      "visibility",
      visibility(shown !== null),
    );
    const trajectories = shown?.active?.trajectories ?? [];
    map.getSource<GeoJSONSource>("knn-track-points")?.setData({
      type: "FeatureCollection",
      // Neighbours first, so the query's points are drawn on top
      features: [...trajectories].reverse().flatMap(({ id, rank, track }) =>
        (track ?? []).map((coordinates) => ({
          type: "Feature" as const,
          properties: { id, rank, opacity: knnOpacity(rank) },
          geometry: { type: "Point" as const, coordinates },
        })),
      ),
    });
    const [query, ...neighbours] = trajectories;
    map.setFilter("knn-query", query ? onlyId(query.id) : NONE);
    // The original tiles call the id "id", the simplified routes "trajectory_id"
    for (const [layer, idProperty] of [
      ["knn-neighbours", "id"],
      ["knn-neighbours-simplified", "trajectory_id"],
    ] as const) {
      map.setFilter(layer, [
        "in",
        ["get", idProperty],
        ["literal", neighbours.map(({ id }) => id)],
      ]);
      map.setPaintProperty(
        layer,
        "line-opacity",
        neighbours.length > 0
          ? ([
              "match",
              ["get", idProperty],
              ...neighbours.flatMap(({ id, rank }) => [id, knnOpacity(rank)]),
              1,
            ] as unknown as ExpressionSpecification)
          : 1,
      );
    }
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
  }, [
    mapRef,
    loaded,
    queryKnn,
    knn,
    showRoutes,
    showPoints,
    trajectoryDisplay,
    trajectoryDataset,
  ]);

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

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setFilter(
      "knn-hover",
      queryKnn && hoveredKnn !== null ? onlyId(hoveredKnn) : NONE,
    );
  }, [mapRef, loaded, queryKnn, hoveredKnn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const idOf = (event: MapLayerMouseEvent) => {
      const props = event.features?.[0]?.properties;
      const id = props?.id ?? props?.trajectory_id;
      return id === undefined ? null : Number(id);
    };
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    // Names the trajectory under the mouse, since the lines are hard to tell apart
    const label = (id: number) => {
      const active = knnRef.current?.active;
      const found = active?.trajectories.find((t) => t.id === id);
      if (found)
        return found.rank === 0
          ? `<strong>Query #${id}</strong>`
          : `<strong>#${found.rank} nearest · #${id}</strong>` +
              (found.match === false
                ? "<br>new, not a neighbour on Original"
                : "") +
              (found.originalRank !== null
                ? `<br>was #${found.originalRank} on Original`
                : "");
      const lost = active?.lost.find((t) => t.id === id);
      if (lost)
        return `<strong>#${lost.rank} on Original · #${id}</strong><br>lost, no longer found`;
      return null;
    };
    const onMove = (event: MapLayerMouseEvent) => {
      const id = idOf(event);
      setHoveredKnn(id);
      map.getCanvas().style.cursor = "pointer";
      const html = id === null ? null : label(id);
      if (html) popup.setLngLat(event.lngLat).setHTML(html).addTo(map);
      else popup.remove();
    };
    const onLeave = () => {
      popup.remove();
      setHoveredKnn(null);
      map.getCanvas().style.cursor = "";
    };
    const onClick = (event: MapLayerMouseEvent) => {
      const id = idOf(event);
      if (id !== null) select(id);
    };
    for (const layer of KNN_PICKABLE) {
      map.on("mousemove", layer, onMove);
      map.on("mouseleave", layer, onLeave);
      map.on("click", layer, onClick);
    }
    return () => {
      for (const layer of KNN_PICKABLE) {
        map.off("mousemove", layer, onMove);
        map.off("mouseleave", layer, onLeave);
        map.off("click", layer, onClick);
      }
      popup.remove();
    };
  }, [mapRef, loaded, setHoveredKnn, select]);
}
