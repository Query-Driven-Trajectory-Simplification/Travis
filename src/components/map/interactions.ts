import { Popup, type Map } from "maplibre-gl";
import { HOVER_HIGHLIGHT, NONE, onlyId } from "./constants";
import { VERSIONS } from "./layers";

const LINE_LAYERS = VERSIONS.map((version) => `${version}-line`);
const HOVER_LAYERS = VERSIONS.map((version) => `${version}-hover`);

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
      { layers: LINE_LAYERS },
    )[0];
    const id = feature?.properties?.id;
    return id === undefined ? null : Number(id);
  };

  const setHover = (id: number | null) => {
    if (id === hoveredId) return;
    hoveredId = id;
    if (HOVER_HIGHLIGHT) {
      for (const layer of HOVER_LAYERS)
        map.setFilter(layer, id === null ? NONE : onlyId(id));
    }
    map.getCanvas().style.cursor = id === null ? "" : "pointer";
    if (id === null) popup.remove();
  };

  map.on("mousemove", (event) => {
    if (!map.getLayer("original-line")) return;
    const id = idAt(event.point);
    setHover(id);
    if (id !== null) popup.setLngLat(event.lngLat).setText(`#${id}`).addTo(map);
  });

  map.on("mouseout", () => setHover(null));

  map.on("click", (event) => {
    if (!map.getLayer("original-line")) return;
    const id = idAt(event.point);
    if (id !== null) onSelect(id);
  });
}
