import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatRate,
  setViewParams,
  tableDataset,
  type LngLat,
  type MlsimpView,
} from "@/lib/mlsimp";
import {
  keptShare,
  type SortDir,
  type SortKey,
  type SummaryPage,
  type SummaryRow,
} from "@/lib/summaries";
import { cn, formatDuration, formatNumber } from "@/lib/utils";

const formatLngLat = ([lon, lat]: LngLat) => `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

// Which file the rows come from; the map may show more than one (see tableDataset)
function tableLabel(view: MlsimpView) {
  const dataset = tableDataset(view);
  if (dataset === "original") return "original trajectories";
  const both = view.show === "both" ? " (gau is on the map too)" : "";
  return `trajectories, MLSimp ${dataset} at ${formatRate(view.rate)}${both}`;
}

const formatShare = (share: number) =>
  `${formatNumber(share * 100, 1)}%`;

type ViewState = Pick<SummaryPage, "view" | "sel" | "page" | "q" | "sort" | "dir">;

// Builds a query string for the table state, leaving out defaults. Keeps the slider's
// variant and rate, so the table stays on the file the map shows.
function hrefFor({ view, sel, page, q, sort, dir }: ViewState): string {
  const params = new URLSearchParams();
  setViewParams(params, view);
  if (sel !== null) params.set("sel", String(sel));
  if (q) params.set("q", q);
  if (sort !== "id") params.set("sort", sort);
  if (dir !== "asc") params.set("dir", dir);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `?${query}` : "?";
}

// Page numbers to show: always first and last, plus a window around the current page.
// `null` marks a gap (rendered as "…")
function pageItems(page: number, totalPages: number, radius = 2): (number | null)[] {
  const items: (number | null)[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= radius) {
      items.push(p);
    } else if (items[items.length - 1] !== null) {
      items.push(null);
    }
  }
  return items;
}

function Pagination({ state, totalPages }: { state: ViewState; totalPages: number }) {
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-1">
      {pageItems(state.page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-2 text-sm text-muted-foreground">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={hrefFor({ ...state, page: p })}
            scroll={false}
            aria-current={p === state.page ? "page" : undefined}
            className={cn(
              "min-w-9 rounded-md border px-2 py-1.5 text-center text-sm tabular-nums",
              p === state.page
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:bg-muted"
            )}
          >
            {formatNumber(p)}
          </Link>
        )
      )}
    </nav>
  );
}

function SortHead({
  label,
  column,
  state,
}: {
  label: string;
  column: SortKey;
  state: ViewState;
}) {
  const active = state.sort === column;
  // Clicking the active column flips direction; a new column starts with the
  // most useful order (lowest id first, most points / longest duration first)
  const nextDir: SortDir = active
    ? state.dir === "asc"
      ? "desc"
      : "asc"
    : column === "id"
      ? "asc"
      : "desc";
  const arrow = active ? (state.dir === "asc" ? "▲" : "▼") : "";

  return (
    <TableHead aria-sort={active ? (state.dir === "asc" ? "ascending" : "descending") : "none"}>
      <Link
        href={hrefFor({ ...state, sort: column, dir: nextDir, page: 1 })}
        scroll={false}
        className="inline-flex items-center gap-1 hover:underline"
      >
        {label}
        <span className="w-3 text-xs text-muted-foreground">{arrow}</span>
      </Link>
    </TableHead>
  );
}

// The search form submits as a plain GET, so the view goes along as hidden fields
function hiddenViewParams({ view }: ViewState) {
  const params = new URLSearchParams();
  setViewParams(params, view);
  return params.entries();
}

function SearchForm({ state }: { state: ViewState }) {
  return (
    <form className="flex items-center gap-2" role="search">
      <input
        type="search"
        name="q"
        defaultValue={state.q}
        placeholder="Search ID, e.g. 12"
        aria-label="Search by trajectory ID"
        className="h-9 w-48 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      />
      {state.sort !== "id" && <input type="hidden" name="sort" value={state.sort} />}
      {state.dir !== "asc" && <input type="hidden" name="dir" value={state.dir} />}
      {state.sel !== null && <input type="hidden" name="sel" value={state.sel} />}
      {[...hiddenViewParams(state)].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" className="h-9 rounded-md border px-3 text-sm hover:bg-muted">
        Search
      </button>
      {state.q && (
        <Link
          href={hrefFor({ ...state, q: "", page: 1 })}
          scroll={false}
          className="text-sm text-muted-foreground hover:underline"
        >
          Clear
        </Link>
      )}
    </form>
  );
}

// The ID link stretches over the whole row, so any click on the row selects it.
// The pinned (selected) row sits above the list and deselects when clicked.
function SummaryRow({
  row,
  state,
  pinned = false,
}: {
  row: SummaryRow;
  state: ViewState;
  pinned?: boolean;
}) {
  return (
    <TableRow
      data-state={pinned ? "selected" : undefined}
      className={cn("relative", pinned && "border-b-2 border-b-primary/40")}
    >
      <TableCell className="font-medium">
        <Link
          href={hrefFor({ ...state, sel: pinned ? null : row.id })}
          scroll={false}
          className="after:absolute after:inset-0"
        >
          #{row.id}
        </Link>
      </TableCell>
      <TableCell className="tabular-nums">{formatNumber(row.points)}</TableCell>
      <TableCell className="tabular-nums">
        {formatShare(keptShare(row))}
        <span className="ml-1 text-xs text-muted-foreground">
          of {formatNumber(row.originalPoints)}
        </span>
      </TableCell>
      <TableCell className="tabular-nums">{formatLngLat(row.start)}</TableCell>
      <TableCell className="tabular-nums">{formatLngLat(row.end)}</TableCell>
      <TableCell className="tabular-nums">{formatDuration(row.seconds)}</TableCell>
    </TableRow>
  );
}

export function TrajTable({ pinned, rows, page, pageSize, total, totalPages, q, sort, dir, sel, view }: SummaryPage) {
  const state: ViewState = { view, sel, page, q, sort, dir };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="w-full rounded-xl border bg-card p-4 text-card-foreground shadow-sm">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Trajectories</h2>
          <p className="text-sm text-muted-foreground">
            Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}{" "}
            {tableLabel(view)}
            {q && <> Matches &quot;{q}&quot;</>}
          </p>
        </div>
        <SearchForm state={state} />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <SortHead label="ID" column="id" state={state} />
            <SortHead label="Points" column="points" state={state} />
            <SortHead label="Kept" column="kept" state={state} />
            <TableHead>Start</TableHead>
            <TableHead>End</TableHead>
            <SortHead label="Duration" column="seconds" state={state} />
          </TableRow>
        </TableHeader>

        <TableBody>
          {pinned && <SummaryRow row={pinned} state={state} pinned />}
          {rows.map((row) => (
            <SummaryRow key={row.id} row={row} state={state} />
          ))}
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                No trajectories match &quot;{q}&quot;
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <span className="text-sm text-muted-foreground">
          Page {formatNumber(page)} of {formatNumber(totalPages)}
        </span>
        <Pagination state={state} totalPages={totalPages} />
      </div>
    </div>
  );
}
