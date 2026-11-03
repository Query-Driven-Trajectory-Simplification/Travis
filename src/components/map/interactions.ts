import { Popup, type Map } from "maplibre-gl";
import { HOVER_HIGHLIGHT, NONE, onlyId } from "@/components/map/constants";
import { TRACK_HOVER, TRACK_LINE } from "@/components/map/layers";

export function bindTrackInteractions(
  map: Map,
  onSelect: (id: number) => void,
) {
  const popup = new Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 10,
  });
  let hoveredId: number | null = null;

  const idAt = (point: { x: number; y: number }) => {
    const pad = 4;
    const feature = map.queryRenderedFeatures(
      [
        [point.x - pad, point.y - pad],
        [point.x + pad, point.y + pad],
      ],
      { layers: [TRACK_LINE] },
    )[0];
    const id = feature?.properties?.id;
    return id === undefined ? null : Number(id);
  };

  const setHover = (id: number | null) => {
    if (id === hoveredId) return;
    hoveredId = id;
    if (HOVER_HIGHLIGHT) {
      map.setFilter(TRACK_HOVER, id === null ? NONE : onlyId(id));
    }
    map.getCanvas().style.cursor = id === null ? "" : "pointer";
    if (id === null) popup.remove();
  };

  map.on("mousemove", (event) => {
    if (!map.getLayer(TRACK_LINE)) return;
    const id = idAt(event.point);
    setHover(id);
    if (id !== null) popup.setLngLat(event.lngLat).setText(`#${id}`).addTo(map);
  });

  map.on("mouseout", () => setHover(null));

  map.on("click", (event) => {
    if (!map.getLayer(TRACK_LINE)) return;
    const id = idAt(event.point);
    if (id !== null) onSelect(id);
  });
}
