import Link from "next/link";
import type * as React from "react";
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

// Which file the rows come from; the map may show more than one (see tableDataset)
function tableLabel(view: MlsimpView) {
  const dataset = tableDataset(view);
  if (dataset === "original") return "original trajectories";
  return `trajectories, compressed to ${formatRate(view.rate)}`;
}

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const formatShare = (share: number) => `${formatNumber(share * 100, 1)}%`;

type ViewState = Pick<
  SummaryPage,
  "view" | "sel" | "page" | "q" | "sort" | "dir"
>;

// Builds a query string for the table state, leaving out defaults. Keeps the slider's
// view, so the table stays on the file the map shows.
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
function pageItems(
  page: number,
  totalPages: number,
  radius = 2,
): (number | null)[] {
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

const pageLink =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm tabular-nums transition-colors";

function Pagination({
  state,
  totalPages,
}: {
  state: ViewState;
  totalPages: number;
}) {
  const prev = state.page > 1 ? state.page - 1 : null;
  const next = state.page < totalPages ? state.page + 1 : null;
  const step = (
    target: number | null,
    label: string,
    children: React.ReactNode,
  ) =>
    target === null ? (
      <span aria-disabled className={cn(pageLink, "text-muted-foreground/50")}>
        {children}
      </span>
    ) : (
      <Link
        href={hrefFor({ ...state, page: target })}
        scroll={false}
        aria-label={label}
        className={cn(pageLink, "hover:bg-muted")}
      >
        {children}
      </Link>
    );

  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-1">
      {step(prev, "Previous page", <Chevron dir="left" />)}
      {pageItems(state.page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-sm text-muted-foreground">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={hrefFor({ ...state, page: p })}
            scroll={false}
            aria-current={p === state.page ? "page" : undefined}
            className={cn(
              pageLink,
              p === state.page
                ? "bg-primary font-medium text-primary-foreground"
                : "hover:bg-muted",
            )}
          >
            {formatNumber(p)}
          </Link>
        ),
      )}
      {step(next, "Next page", <Chevron dir="right" />)}
    </nav>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
    >
      <path
        d={dir === "left" ? "M10 3.5 5.5 8l4.5 4.5" : "M6 3.5 10.5 8 6 12.5"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SortHead({
  label,
  column,
  state,
  align = "left",
}: {
  label: string;
  column: SortKey;
  state: ViewState;
  align?: "left" | "right";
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
  const arrow = active ? (state.dir === "asc" ? "▲" : "▼") : "▲";

  return (
    <TableHead
      aria-sort={
        active ? (state.dir === "asc" ? "ascending" : "descending") : "none"
      }
      className={cn("h-9 px-3", align === "right" && "text-right")}
    >
      <Link
        href={hrefFor({ ...state, sort: column, dir: nextDir, page: 1 })}
        scroll={false}
        className={cn(
          "group inline-flex items-center gap-1 text-xs font-medium tracking-wide uppercase transition-colors hover:text-foreground",
          active ? "text-foreground" : "text-muted-foreground",
          align === "right" && "flex-row-reverse",
        )}
      >
        {label}
        <span
          className={cn(
            "w-3 text-[0.6rem]",
            active ? "text-foreground" : "opacity-0 group-hover:opacity-50",
          )}
        >
          {arrow}
        </span>
      </Link>
    </TableHead>
  );
}

function SearchForm({ state }: { state: ViewState }) {
  return (
    <form className="flex w-full items-center gap-2 sm:w-auto" role="search">
      <div className="relative flex-1 sm:w-64 sm:flex-none">
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          name="q"
          defaultValue={state.q}
          placeholder="Search by ID, e.g. 12"
          aria-label="Search by trajectory ID"
          className="h-9 w-full rounded-md border bg-background pr-3 pl-8 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
        />
      </div>
      {/* Submits as a plain GET, so the rest of the state goes along as hidden fields */}
      {[
        ...new URLSearchParams(hrefFor({ ...state, q: "", page: 1 }).slice(1)),
      ].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
      >
        Search
      </button>
      {state.q && (
        <Link
          href={hrefFor({ ...state, q: "", page: 1 })}
          scroll={false}
          className="inline-flex h-9 items-center rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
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
  const share = keptShare(row);
  return (
    <TableRow
      data-state={pinned ? "selected" : undefined}
      className={cn(
        "relative",
        pinned &&
          "border-b-2 border-b-primary/40 shadow-[inset_3px_0_0_var(--primary)]",
      )}
    >
      <TableCell className="px-3 font-medium">
        <Link
          href={hrefFor({ ...state, sel: pinned ? null : row.id })}
          scroll={false}
          aria-current={pinned ? "true" : undefined}
          className="after:absolute after:inset-0"
        >
          <span className="text-muted-foreground">#</span>
          {row.id}
        </Link>
        {pinned && (
          <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-primary uppercase">
            Selected
          </span>
        )}
      </TableCell>
      <TableCell className="px-3 text-right tabular-nums">
        {formatNumber(row.points)}
      </TableCell>
      <TableCell className="px-3 text-right tabular-nums">
        <div className="inline-flex items-center gap-2">
          <span
            className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-muted sm:block"
            aria-hidden
          >
            <span
              className="block h-full rounded-full bg-primary/70"
              style={{ width: `${Math.min(share, 1) * 100}%` }}
            />
          </span>
          <span className="w-12">{formatShare(share)}</span>
        </div>
        <div className="text-xs text-muted-foreground">
          of {formatNumber(row.originalPoints)}
        </div>
      </TableCell>
      <TableCell className="px-3 text-right tabular-nums">
        {formatDuration(row.seconds)}
      </TableCell>
    </TableRow>
  );
}

export function TrajTable({
  pinned,
  rows,
  page,
  pageSize,
  total,
  totalPages,
  q,
  sort,
  dir,
  sel,
  view,
}: SummaryPage) {
  const state: ViewState = { view, sel, page, q, sort, dir };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="w-full rounded-xl border bg-card p-5 text-card-foreground shadow-sm">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold tracking-tight">Trajectories</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
            {formatNumber(total)}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {capitalize(tableLabel(view))} · Click a row to select it on the map
        </p>
      </header>

      <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-3">
        <SearchForm state={state} />
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {total === 0 ? (
            "No results"
          ) : (
            <>
              Showing{" "}
              <span className="font-medium text-foreground tabular-nums">
                {formatNumber(from)}–{formatNumber(to)}
              </span>{" "}
              of{" "}
              <span className="font-medium text-foreground tabular-nums">
                {formatNumber(total)}
              </span>
            </>
          )}
          {q && <> matching &quot;{q}&quot;</>}
        </p>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <SortHead label="ID" column="id" state={state} />
              <SortHead
                label="Points"
                column="points"
                state={state}
                align="right"
              />
              <SortHead
                label="Kept"
                column="kept"
                state={state}
                align="right"
              />
              <SortHead
                label="Duration"
                column="seconds"
                state={state}
                align="right"
              />
            </TableRow>
          </TableHeader>

          <TableBody>
            {pinned && <SummaryRow row={pinned} state={state} pinned />}
            {rows.map((row) => (
              <SummaryRow key={row.id} row={row} state={state} />
            ))}
            {rows.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={4} className="py-12 text-center">
                  <p className="font-medium">No trajectories found</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {q ? (
                      <>Nothing matches &quot;{q}&quot;. Try another ID.</>
                    ) : (
                      "This file has no rows."
                    )}
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">
            Page{" "}
            <span className="font-medium text-foreground tabular-nums">
              {formatNumber(page)}
            </span>{" "}
            of <span className="tabular-nums">{formatNumber(totalPages)}</span>
          </span>
          <Pagination state={state} totalPages={totalPages} />
        </div>
      )}
    </div>
  );
}
