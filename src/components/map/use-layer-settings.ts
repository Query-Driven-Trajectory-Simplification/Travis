import type { FilterSpecification, Map } from "maplibre-gl";
import { useEffect, type RefObject } from "react";
import type { View } from "@/lib/dataset";
import { VERSIONS } from "./layers";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

export function useApplyLayerSettings(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  view: View,
  selectedId: number | null,
) {
  const { raw, queryKnn } = view;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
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
      const faint =
        false;
      const lineVisible = visibility(!queryKnn && (main || faint));
      map.setLayoutProperty(`${version}-line`, "visibility", lineVisible);
      map.setLayoutProperty(`${version}-hover`, "visibility", lineVisible);
      map.setPaintProperty(
        `${version}-line`,
        "line-opacity",
        faint ? 0.35 : 0.8,
      );
    }
  }, [mapRef, loaded, shown, queryKnn, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const onlyThis: FilterSpecification = [
      "==",
      ["get", "id"],
      selectedId ?? -1,
    ];
    for (const version of VERSIONS) {
      map.setFilter(`${version}-line`, selectedId === null ? null : onlyThis);
    }
  }, [mapRef, loaded, selectedId]);
}
