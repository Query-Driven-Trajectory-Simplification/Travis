import MapView from "@/components/map/map";
import { LayerControls } from "@/components/map/layer-controls";
import { MapProvider } from "@/components/map/map-context";
import { SelectionPanel } from "@/components/map/selection-panel";
import { TrajTable } from "@/components/datatable/trajtable";
import { Sidebar } from "@/components/sidebar/sidebar";
import { parseView } from "@/lib/mlsimp";
import { listRates } from "@/lib/parquet";
import {
  getStats,
  getSummary,
  getSummaryPage,
  parseSel,
  parseSummaryParams,
} from "@/lib/summaries";
import { getSelectedTracks } from "@/lib/tracks";
import { getRawEnds, getRawId, getRawPieces } from "@/lib/raw";
import { SqlConsole } from "@/components/sqlconsole";
import { Stats } from "@/components/stats";

// How many rows per page in the table
const PAGE_SIZE = 20;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    sort?: string;
    dir?: string;
    sel?: string;
    v?: string;
    cr?: string;
    og?: string;
    raw?: string;
    bg?: string;
    hm?: string;
    hmw?: string;
    bq?: string;
    bqs?: string;
  }>;
}) {
  const params = await searchParams;

  // The compression rate (the slider) picks which file the map and table show
  const rates = await listRates();
  const view = parseView(params, rates);
  const sel = parseSel(params.sel);
  const selected = sel === null ? null : await getSummary(view, sel);
  const selectedTracks = selected
    ? await getSelectedTracks(view, selected.id)
    : null;
  // The raw GeoLife trajectory it was cut from, shown when raw is turned on
  const rawId = selected ? await getRawId(selected.id) : null;
  const rawEnds = rawId === null ? null : await getRawEnds(rawId);
  // REVERT: raw-pieces (see raw-pieces-note.md)
  const rawPieces =
    rawId !== null && view.raw ? await getRawPieces(rawId) : null;

  const stats = await getStats(view);
  const summary = await getSummaryPage({
    view,
    sel: selected?.id ?? null,
    pageSize: PAGE_SIZE,
    ...parseSummaryParams(params),
  });

  return (
    // Fixed icon rail on the left; everything else is offset by its width
    <>
      <Sidebar />
      {/* Side by side on wide screens (each half scrolls on its own), stacked on narrow ones */}
      <MapProvider>
        <main className="flex flex-col pl-16 lg:grid lg:h-screen lg:grid-cols-2">
          {/* Map in a card, padded to line up with the cards in the right column */}
          <div
            id="map"
            className="flex flex-col gap-4 p-4 pb-0 lg:h-screen lg:pb-4 lg:pr-0"
          >
            <div className="relative h-[60vh] rounded-2xl bg-card shadow-sm lg:h-auto lg:min-h-0 lg:flex-1">
              <MapView
                view={view}
                selected={selected}
                selectedTracks={selectedTracks}
                rawEnds={rawEnds}
                rawPieces={rawPieces}
              />
              {/* Rounded corners are painted on top rather than clipped: when the map is idle, macOS
                hands its WebGL canvas straight to the system compositor, which skips CSS clipping.
                The spread shadow fills the corners outside the curve with the page background,
                and the inset ring is the card outline */}
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div className="size-full rounded-2xl shadow-[0_0_0_2rem_var(--background)] ring-1 ring-border ring-inset" />
              </div>
            </div>
            {/* {selected && (
              <SelectionPanel selected={selected} tracks={selectedTracks} />
            )} */}
          </div>
          <div className="p-4 lg:overflow-y-auto">
            {selected && (
              <section id="selection">
                <SelectionPanel selected={selected} tracks={selectedTracks} />
              </section>
            )}
            <section id="layers">
              <LayerControls view={view} rates={rates} />
            </section>
            <section id="stats">
              <Stats stats={stats} rate={view.rate} />
            </section>
            <section id="trajectories">
              <TrajTable {...summary} />
            </section>
            <section id="sql">
              <SqlConsole />
            </section>
          </div>
        </main>
      </MapProvider>
    </>
  );
}
