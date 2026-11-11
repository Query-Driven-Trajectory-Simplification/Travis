import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { datasetLabel, type View } from "@/lib/dataset";
import { formatNumber, formatPercent } from "@/lib/utils";
import type { Knn } from "@/lib/knn";
import { fetchHeatmap, fetchRange, heatmapCellsUrl } from "@/lib/queries";
import {
  knnOpacity,
  NONE,
  onlyId,
  RANGE_HALF_COLOR,
  RANGE_KEPT_COLOR,
  RANGE_LOST_COLOR,
} from "@/components/map/constants";
import { heatmapColor, RANGE_POINTS } from "@/components/map/layers";
import { useMapContext } from "@/components/map/map-context";
import { useSetView } from "@/components/view/use-selection";
import { useSelect } from "@/components/view/view-context";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

const RANGE_LAYERS = ["query-range-fill", "query-range-line"];
const RANGE_ACTIVE = "query-range-active";

// Centre of a range query's box
function centreOf(feature: GeoJSON.Feature): [number, number] {
  const ring =
    feature.geometry.type === "Polygon" ? feature.geometry.coordinates[0] : [];
  const lons = ring.map(([lon]) => lon);
  const lats = ring.map(([, lat]) => lat);
  return [
    (Math.min(...lons) + Math.max(...lons)) / 2,
    (Math.min(...lats) + Math.max(...lats)) / 2,
  ];
}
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
    map.setLayoutProperty(RANGE_ACTIVE, "visibility", visibility(queryRange));
    if (!queryRange) return;
    track("query regions", fetchRange(trajectoryDataset))
      .then(({ data }) => {
        // The id lists stay out: copying them to the map's worker is slow
        const slim = data.features.map((feature) => {
          const { query, week, original, selected, kept } =
            feature.properties ?? {};
          return {
            ...feature,
            properties: { query, week, original, selected, kept },
          };
        });
        map.getSource<GeoJSONSource>("query-range")?.setData({
          type: "FeatureCollection",
          features: slim,
        });
        map.getSource<GeoJSONSource>(RANGE_POINTS)?.setData({
          type: "FeatureCollection",
          // Least kept last, so those dots are drawn on top
          features: slim
            .map((feature) => ({
              type: "Feature" as const,
              properties: feature.properties,
              geometry: {
                type: "Point" as const,
                coordinates: centreOf(feature),
              },
            }))
            .sort(
              (a, b) => (b.properties.kept ?? 1) - (a.properties.kept ?? 1),
            ),
        });
      })
      .catch((error) =>
        console.error("Couldn't load the range queries", error),
      );
  }, [mapRef, loaded, queryRange, trajectoryDataset, track]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    // One week shows its boxes; all weeks shows a dot per query
    const oneWeek = queryRangeWeek !== null;
    for (const id of RANGE_LAYERS) {
      map.setLayoutProperty(
        id,
        "visibility",
        visibility(queryRange && oneWeek),
      );
      map.setFilter(
        id,
        oneWeek ? ["==", ["get", "week"], queryRangeWeek] : NONE,
      );
    }
    map.setLayoutProperty(
      RANGE_POINTS,
      "visibility",
      visibility(queryRange && !oneWeek),
    );
    // Original keeps everything (1), so its dots are all green
    map.setPaintProperty(RANGE_POINTS, "circle-color", [
      "interpolate",
      ["linear"],
      ["get", "kept"],
      0,
      RANGE_LOST_COLOR,
      0.5,
      RANGE_HALF_COLOR,
      1,
      RANGE_KEPT_COLOR,
    ] as ExpressionSpecification);
  }, [mapRef, loaded, queryRange, queryRangeWeek]);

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
            layers: [RANGE_POINTS, "query-range-fill", "query-range-line"],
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
      const original = Number(properties.original ?? 0);
      const selected = Number(properties.selected ?? 0);
      const kept = Number(properties.kept ?? 1) * 100;
      const title = `<strong>Range query #${Number(properties.query)}</strong>`;
      popup
        .setLngLat(event.lngLat)
        .setHTML(
          viewRef.current.trajectoryDataset === "original"
            ? `${title}<br>Matches: ${formatNumber(original)}`
            : `${title}` +
                `<br>Original: ${formatNumber(original)}` +
                `<br>${datasetLabel(viewRef.current.trajectoryDataset)}: ${formatNumber(selected)}` +
                `<br>Kept: ${formatPercent(kept / 100)} of Original's matches`,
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
    for (const layer of ["query-range-fill", RANGE_POINTS])
      map.on("click", layer, onClick);
    map.on("mouseleave", "query-range-fill", onLeave);
    map.on("mouseleave", "query-range-line", onLeave);
    map.on("mouseleave", RANGE_POINTS, onLeave);
    return () => {
      map.off("mousemove", onMove);
      for (const layer of ["query-range-fill", RANGE_POINTS])
        map.off("click", layer, onClick);
      map.off("mouseleave", "query-range-fill", onLeave);
      map.off("mouseleave", "query-range-line", onLeave);
      map.off("mouseleave", RANGE_POINTS, onLeave);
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
        : (shown?.queries ?? [])
            .map(({ id, start, kept }) => ({
              ...point(start, "query", id),
              properties: { kind: "query", id, kept },
            }))
            // Least kept last, so those dots are drawn on top
            .sort(
              (a, b) => (b.properties.kept ?? 1) - (a.properties.kept ?? 1),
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
