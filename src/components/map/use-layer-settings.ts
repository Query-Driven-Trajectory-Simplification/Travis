import type { FilterSpecification, Map, VectorTileSource } from "maplibre-gl";
import { useEffect, type RefObject } from "react";
import { shownVersions, tilesUrl, type View } from "@/lib/dataset";
import { VERSIONS } from "./layers";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

export function useApplyLayerSettings(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  view: View,
  selectedId: number | null,
) {
  const { rate, raw, queryKnn } = view;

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
  const shown = shownVersions(view).join(",");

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
    const versions = shown.split(",");
    for (const version of VERSIONS) {
      const main = versions.includes(version);
      const faint =
        version === "original" &&
        !main &&
        selectedId !== null &&
        versions.includes("data");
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
