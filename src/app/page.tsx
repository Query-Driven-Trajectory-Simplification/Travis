import MapView from "@/components/map/map";
import { LayerControls } from "@/components/map/layer-controls";
import { TrajTable } from "@/components/datatable/trajtable";
import { parseView } from "@/lib/mlsimp";
import { getSummary, getSummaryPage, parseSel, parseSummaryParams } from "@/lib/summaries";
import { getSelectedTracks } from "@/lib/tracks";
import { SqlConsole } from "@/components/sqlconsole";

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
    bg?: string;
  }>;
}) {
  const params = await searchParams;

  // Variant and compression rate (the slider) pick which file the map and table show
  const view = parseView(params);
  const sel = parseSel(params.sel);
  const selected = sel === null ? null : await getSummary(view, sel);
  const selectedTracks = selected ? await getSelectedTracks(view, selected.id) : null;

  const summary = await getSummaryPage({
    view,
    sel: selected?.id ?? null,
    pageSize: PAGE_SIZE,
    ...parseSummaryParams(params),
  });

  return (
    // Side by side on wide screens (each half scrolls on its own), stacked on narrow ones
    <main className="flex flex-col lg:grid lg:h-screen lg:grid-cols-2">
      <div className="h-[60vh] lg:h-screen">
        <MapView view={view} selected={selected} selectedTracks={selectedTracks} />
      </div>
      <div className="p-4 lg:overflow-y-auto">
        <LayerControls view={view} />
        <TrajTable {...summary} />
        <SqlConsole />
      </div>
    </main>
  );
}
