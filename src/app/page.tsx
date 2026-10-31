import MapView from "@/components/map/map";
import { CompressionCard } from "@/components/map/layer-controls";
import { MapProvider } from "@/components/map/map-context";
import { SelectionPanel } from "@/components/map/selection-panel";
import { TrajTable } from "@/components/datatable/trajtable";
import { Sidebar } from "@/components/sidebar/sidebar";
import { parseView } from "@/lib/dataset";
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
import { getKnn } from "@/lib/knn";
import { Stats } from "@/components/stats";
import { KnnCard } from "@/components/knn";
import { RangeCard } from "@/components/range";
import { HeatmapCard } from "@/components/heatmap";
import { ViewProvider } from "@/components/view-context";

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
    qh?: string;
    qhw?: string;
    qr?: string;
    qrw?: string;
    qk?: string;
    qkq?: string;
    pc?: string;
    ps?: string;
    pt?: string;
  }>;
}) {
  const params = await searchParams;

  const rates = await listRates();
  const view = parseView(params, rates);
  const sel = parseSel(params.sel);
  const selected = sel === null ? null : await getSummary(view, sel);
  const selectedTracks = selected
    ? await getSelectedTracks(view, selected.id)
    : null;
  const rawId = selected ? await getRawId(selected.id) : null;
  const rawEnds = rawId === null ? null : await getRawEnds(rawId);
  const rawPieces =
    rawId !== null && view.raw ? await getRawPieces(rawId) : null;

  const knn = await getKnn(view);
  const stats = view.panelStats ? await getStats(view) : null;
  const summary = view.panelTrajectories
    ? await getSummaryPage({
        view,
        sel: selected?.id ?? null,
        pageSize: PAGE_SIZE,
        ...parseSummaryParams(params),
      })
    : null;

  return (
    <ViewProvider view={view}>
      <Sidebar />
      <MapProvider>
        <main className="flex flex-col pl-16 lg:grid lg:h-screen lg:grid-cols-2">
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
                knn={knn}
              />
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div className="size-full rounded-2xl shadow-[0_0_0_2rem_var(--background)] ring-1 ring-border ring-inset" />
              </div>
            </div>
          </div>
          <div className="p-4 lg:overflow-y-auto">
            {selected && (
              <section id="selection">
                <SelectionPanel selected={selected} tracks={selectedTracks} />
              </section>
            )}
            {view.panelCompression && (
              <section id="compression">
                <CompressionCard rates={rates} />
              </section>
            )}
            {stats && (
              <section id="stats">
                <Stats stats={stats} rate={view.rate} />
              </section>
            )}
            {summary && (
              <section id="trajectories">
                <TrajTable {...summary} />
              </section>
            )}
            {view.queryKnn && (
              <section id="knn">
                <KnnCard knn={knn} />
              </section>
            )}
            {view.queryRange && (
              <section id="range">
                <RangeCard />
              </section>
            )}
            {view.queryHeatmap && (
              <section id="heatmap">
                <HeatmapCard />
              </section>
            )}
          </div>
        </main>
      </MapProvider>
    </ViewProvider>
  );
}
