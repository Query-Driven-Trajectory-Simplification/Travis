import { Popup, type Map } from "maplibre-gl";
import { HOVER_HIGHLIGHT, NONE, onlyId } from "@/components/map/constants";
import {
  RANGE_HITS,
  RANGE_HITS_FILTERED,
  TRACK_HOVER,
  TRACK_LINE,
} from "@/components/map/layers";

const TRACK_LAYERS = [
  RANGE_HITS,
  RANGE_HITS_FILTERED,
  TRACK_LINE,
  "filtered-line",
  "filtered-points",
];

export function bindTrackInteractions(
  map: Map,
  getOnSelect: () => ((id: number) => void) | null,
) {
  const popup = new Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 10,
  });
  let hoveredId: number | null = null;

  const idAt = (point: { x: number; y: number }) => {
    const pad = 4;
    const layers = TRACK_LAYERS.filter(
      (id) =>
        map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none",
    );
    if (layers.length === 0) return null;
    const properties = map.queryRenderedFeatures(
      [
        [point.x - pad, point.y - pad],
        [point.x + pad, point.y + pad],
      ],
      { layers },
    )[0]?.properties;
    const id = properties?.id ?? properties?.trajectory_id;
    return id === undefined ? null : Number(id);
  };

  const setHover = (id: number | null) => {
    if (id === hoveredId) return;
    hoveredId = id;
    if (HOVER_HIGHLIGHT) {
      map.setFilter(TRACK_HOVER, id === null ? NONE : onlyId(id));
    }
    map.getCanvas().style.cursor =
      id === null || !getOnSelect() ? "" : "pointer";
    if (id === null) popup.remove();
  };

  map.on("mousemove", (event) => {
    const id = idAt(event.point);
    setHover(id);
    if (id !== null) popup.setLngLat(event.lngLat).setText(`#${id}`).addTo(map);
  });

  map.on("mouseout", () => setHover(null));

  map.on("click", (event) => {
    const id = idAt(event.point);
    const onSelect = getOnSelect();
    if (id !== null && onSelect) onSelect(id);
  });
}
