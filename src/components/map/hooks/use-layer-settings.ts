import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  Map,
} from "maplibre-gl";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { View } from "@/lib/dataset";
import { TRACK_HOVER, TRACK_LINE } from "@/components/map/layers";
import { useMapContext } from "@/components/map/map-context";

const routesUrl = (dataset: string) =>
  `/api/backend-data/trajectories_${dataset}.json`;

const visibility = (visible: boolean) => (visible ? "visible" : "none");

export function useApplyLayerSettings(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  view: View,
  selectedId: number | null,
  trajectoryWeekIds: number[] | null,
) {
  const { raw, queryKnn, trajectoryDataset, trajectoryDisplay, hideEndpoints } =
    view;
  const { track, loadSource, activeRangeQuery } = useMapContext();
  // A picked range query shows only its own matches, like a picked kNN query
  const onlyPicked =
    queryKnn ||
    view.queryJoin ||
    view.queryClustering ||
    (view.queryRange && activeRangeQuery !== null);
  const trajectoryFilter = useCallback(
    (idProperty: string): FilterSpecification | null => {
      const filters: FilterSpecification[] = [];
      if (selectedId !== null)
        filters.push(["==", ["get", idProperty], selectedId]);
      if (trajectoryWeekIds !== null)
        filters.push([
          "in",
          ["get", idProperty],
          ["literal", trajectoryWeekIds],
        ]);
      if (filters.length === 0) return null;
      return filters.length === 1
        ? filters[0]
        : (["all", ...filters] as FilterSpecification);
    },
    [selectedId, trajectoryWeekIds],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setLayoutProperty(
      "filtered-line",
      "visibility",
      visibility(
        !onlyPicked &&
          trajectoryDataset !== "original" &&
          (trajectoryDisplay === "routes" || trajectoryDisplay === "both"),
      ),
    );
    map.setLayoutProperty(
      "filtered-points",
      "visibility",
      visibility(
        !onlyPicked &&
          trajectoryDataset !== "original" &&
          (trajectoryDisplay === "points" || trajectoryDisplay === "both"),
      ),
    );
  }, [mapRef, loaded, onlyPicked, trajectoryDataset, trajectoryDisplay]);

  const routesLoaded = useRef<string | null>(null);
  const pointsLoaded = useRef<string | null>(null);
  const showRoutes =
    trajectoryDisplay === "routes" || trajectoryDisplay === "both";
  const showPoints =
    trajectoryDisplay === "points" || trajectoryDisplay === "both";

  // Range queries draw their matches on the simplified routes even with Routes off
  const needRoutes = showRoutes || view.queryRange;
  useEffect(() => {
    if (!loaded || trajectoryDataset === "original" || !needRoutes) return;
    if (routesLoaded.current === trajectoryDataset) return;
    routesLoaded.current = trajectoryDataset;
    loadSource("routes", "filtered", routesUrl(trajectoryDataset));
  }, [loaded, trajectoryDataset, needRoutes, loadSource]);

  const routesKey =
    !queryKnn && showRoutes ? `routes:${trajectoryDataset}` : null;
  const shownRoutes = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (routesKey !== null && routesKey !== shownRoutes.current)
      track("routes", Promise.resolve());
    shownRoutes.current = routesKey;
  }, [loaded, routesKey, track]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || trajectoryDataset === "original" || !showPoints)
      return;
    if (pointsLoaded.current === trajectoryDataset) return;
    let current = true;
    track(
      "points",
      fetch(routesUrl(trajectoryDataset))
        .then((response) => {
          if (!response.ok)
            throw new Error(`Filtered trajectories: ${response.status}`);
          return response.json() as Promise<GeoJSON.FeatureCollection>;
        })
        .then((data) => {
          if (!current) return;
          pointsLoaded.current = trajectoryDataset;
          map.getSource<GeoJSONSource>("filtered-points")?.setData({
            type: "FeatureCollection",
            features: data.features.flatMap((feature) =>
              feature.geometry.type === "LineString"
                ? feature.geometry.coordinates.map((coordinates, i, all) => ({
                    type: "Feature" as const,
                    properties:
                      i === 0 || i === all.length - 1
                        ? { ...feature.properties, endpoint: true }
                        : feature.properties,
                    geometry: { type: "Point" as const, coordinates },
                  }))
                : [],
            ),
          });
        }),
    ).catch((error) => console.error("Couldn't load points", error));
    return () => {
      current = false;
    };
  }, [mapRef, loaded, trajectoryDataset, showPoints, track]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const trajectories = trajectoryFilter("trajectory_id");
    map.setFilter("filtered-line", trajectories);
    const interior: FilterSpecification = ["!", ["has", "endpoint"]];
    map.setFilter(
      "filtered-points",
      !hideEndpoints
        ? trajectories
        : trajectories === null
          ? interior
          : (["all", trajectories, interior] as FilterSpecification),
    );
  }, [mapRef, loaded, trajectoryFilter, hideEndpoints]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !map.getLayer("raw-line")) return;
    map.setLayoutProperty(
      "raw-line",
      "visibility",
      visibility(raw && !queryKnn),
    );
    map.setFilter(
      "raw-line",
      selectedId === null ? null : ["==", ["get", "id"], -1],
    );
  }, [mapRef, loaded, raw, queryKnn, selectedId]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const lineVisible = visibility(
      !onlyPicked && trajectoryDataset === "original" && showRoutes,
    );
    map.setLayoutProperty(TRACK_LINE, "visibility", lineVisible);
    map.setLayoutProperty(TRACK_HOVER, "visibility", lineVisible);
  }, [mapRef, loaded, onlyPicked, trajectoryDataset, showRoutes]);

  const few = selectedId !== null || trajectoryWeekIds !== null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const width: ExpressionSpecification = few
      ? ["interpolate", ["linear"], ["zoom"], 8, 1.6, 12, 2.4, 16, 4]
      : ["interpolate", ["linear"], ["zoom"], 8, 0.5, 12, 1, 16, 2];
    for (const id of [TRACK_LINE, "filtered-line"]) {
      map.setPaintProperty(id, "line-opacity", few ? 0.95 : 0.2);
      map.setPaintProperty(id, "line-width", width);
    }
  }, [mapRef, loaded, few]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setFilter(
      TRACK_LINE,
      trajectoryFilter("id") as FilterSpecification | null,
    );
  }, [mapRef, loaded, trajectoryFilter]);
}
