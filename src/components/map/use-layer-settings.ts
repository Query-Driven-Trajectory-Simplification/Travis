import type { FilterSpecification, Map, VectorTileSource } from "maplibre-gl";
import { useEffect, type RefObject } from "react";
import { shownDatasets, tilesUrl, type MlsimpView } from "@/lib/mlsimp";
import { DATASETS } from "./layers";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

// Draws the simplification at the chosen rate (and the original when it's turned on),
// and only the selected trajectory when there is one. A selected trajectory also gets
// its original drawn faintly underneath when the original is off.
export function useApplyLayerSettings(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  view: MlsimpView,
  selectedId: number | null,
) {
  const { rate } = view;
  const shown = shownDatasets(view).join(",");

  // The simplification's source reads its file at the chosen rate
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const source = map.getSource<VectorTileSource>("data");
    const url = tilesUrl("data", rate);
    if (source && source.url !== url) source.setUrl(url);
  }, [mapRef, loaded, rate]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const datasets = shown.split(",");
    for (const dataset of DATASETS) {
      const main = datasets.includes(dataset);
      // The faint original behind a selected trajectory when the original is off
      const faint = dataset === "original" && !main && selectedId !== null;
      const lineVisible = visibility(main || faint);
      map.setLayoutProperty(`${dataset}-line`, "visibility", lineVisible);
      map.setLayoutProperty(`${dataset}-hover`, "visibility", lineVisible);
      map.setLayoutProperty(
        `${dataset}-points`,
        "visibility",
        visibility(main),
      );
      map.setPaintProperty(
        `${dataset}-line`,
        "line-opacity",
        faint ? 0.35 : 0.8,
      );
    }
  }, [mapRef, loaded, shown, selectedId]);

  // Ids line up across every file, so the filters survive the slider and the selector
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const onlyThis: FilterSpecification = [
      "==",
      ["get", "id"],
      selectedId ?? -1,
    ];
    for (const dataset of DATASETS) {
      for (const layer of [`${dataset}-line`, `${dataset}-points`]) {
        map.setFilter(layer, selectedId === null ? null : onlyThis);
      }
    }
    map.setFilter("endpoints", [
      "all",
      onlyThis,
      [
        "any",
        ["==", ["get", "index"], 0],
        ["==", ["get", "index"], ["-", ["get", "points"], 1]],
      ],
    ]);
  }, [mapRef, loaded, selectedId]);
}
