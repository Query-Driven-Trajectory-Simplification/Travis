import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  Map,
} from "maplibre-gl";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { View } from "@/lib/dataset";
import { VERSIONS } from "./layers";
import { useMapContext } from "./map-context";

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
  const { raw, queryKnn, trajectoryDataset, trajectoryDisplay } = view;
  const { track, loadSource } = useMapContext();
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
        !queryKnn &&
          trajectoryDataset !== "original" &&
          (trajectoryDisplay === "routes" || trajectoryDisplay === "both"),
      ),
    );
    map.setLayoutProperty(
      "filtered-points",
      "visibility",
      visibility(
        !queryKnn &&
          trajectoryDataset !== "original" &&
          (trajectoryDisplay === "points" || trajectoryDisplay === "both"),
      ),
    );
  }, [mapRef, loaded, queryKnn, trajectoryDataset, trajectoryDisplay]);

  const routesLoaded = useRef<string | null>(null);
  const pointsLoaded = useRef<string | null>(null);
  const showRoutes =
    trajectoryDisplay === "routes" || trajectoryDisplay === "both";
  const showPoints =
    trajectoryDisplay === "points" || trajectoryDisplay === "both";

  useEffect(() => {
    if (!loaded || trajectoryDataset === "original" || !showRoutes) return;
    if (routesLoaded.current === trajectoryDataset) return;
    routesLoaded.current = trajectoryDataset;
    loadSource("routes", "filtered", routesUrl(trajectoryDataset));
  }, [loaded, trajectoryDataset, showRoutes, loadSource]);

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
                ? feature.geometry.coordinates.map((coordinates) => ({
                    type: "Feature" as const,
                    properties: feature.properties,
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
    map.setFilter("filtered-line", trajectoryFilter("trajectory_id"));
    map.setFilter("filtered-points", trajectoryFilter("trajectory_id"));
  }, [mapRef, loaded, trajectoryFilter]);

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
  const shown = "original";

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const versions = shown.split(",");
    for (const version of VERSIONS) {
      const main = versions.includes(version);
      const faint = false;
      const lineVisible = visibility(
        !queryKnn &&
          trajectoryDataset === "original" &&
          trajectoryDisplay !== "none" &&
          (trajectoryDisplay === "routes" || trajectoryDisplay === "both") &&
          (main || faint),
      );
      map.setLayoutProperty(`${version}-line`, "visibility", lineVisible);
      map.setLayoutProperty(`${version}-hover`, "visibility", lineVisible);
    }
  }, [
    mapRef,
    loaded,
    shown,
    queryKnn,
    selectedId,
    trajectoryDataset,
    trajectoryDisplay,
  ]);

  const few = selectedId !== null || trajectoryWeekIds !== null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const width: ExpressionSpecification = few
      ? ["interpolate", ["linear"], ["zoom"], 8, 1.6, 12, 2.4, 16, 4]
      : ["interpolate", ["linear"], ["zoom"], 8, 0.5, 12, 1, 16, 2];
    for (const id of [...VERSIONS.map((v) => `${v}-line`), "filtered-line"]) {
      map.setPaintProperty(id, "line-opacity", few ? 0.95 : 0.2);
      map.setPaintProperty(id, "line-width", width);
    }
  }, [mapRef, loaded, few]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    for (const version of VERSIONS) {
      map.setFilter(
        `${version}-line`,
        trajectoryFilter("id") as FilterSpecification | null,
      );
    }
  }, [mapRef, loaded, trajectoryFilter]);
}
