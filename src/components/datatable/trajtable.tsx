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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkPending } from "@/components/datatable/link-pending";
import { setViewParams } from "@/lib/dataset";
import {
  keptShare,
  type SortDir,
  type SortKey,
  type SummaryPage,
  type SummaryRow,
} from "@/lib/summaries";
import { cn, formatDuration, formatNumber } from "@/lib/utils";

const formatShare = (share: number) => `${formatNumber(share * 100, 1)}%`;

type ViewState = Pick<
  SummaryPage,
  "view" | "sel" | "page" | "q" | "sort" | "dir"
>;

type RowContext = { averageKept: number; showKept: boolean };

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
        <Input
          type="search"
          name="q"
          defaultValue={state.q}
          placeholder="Search by ID, e.g. 12"
          aria-label="Search by trajectory ID"
          className="pr-3 pl-8"
        />
      </div>
      {[
        ...new URLSearchParams(hrefFor({ ...state, q: "", page: 1 }).slice(1)),
      ].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" size="sm">
        Search
      </Button>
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

function KeptCell({ share, average }: { share: number; average: number }) {
  const relative = average === 0 ? 0 : share / average - 1;
  const reach = Math.min(Math.abs(relative), 1) * 50;
  return (
    <div className="inline-flex items-center gap-3">
      <span
        aria-hidden
        className="relative hidden h-1.5 w-14 rounded-full bg-muted sm:block"
      >
        <span className="absolute inset-y-[-2px] left-1/2 w-px bg-muted-foreground/60" />
        <span
          className={cn(
            "absolute inset-y-0 rounded-full",
            relative >= 0
              ? "left-1/2 bg-primary/80"
              : "right-1/2 bg-primary/40",
          )}
          style={{ width: `${reach}%` }}
        />
      </span>
      <span className="w-14">
        <span className="block">{formatShare(share)}</span>
        <span className="block text-xs text-muted-foreground">
          {Math.round(Math.abs(relative) * 100) === 0
            ? "= avg"
            : `${relative > 0 ? "+" : "−"}${formatNumber(Math.abs(relative) * 100, 0)}% vs avg`}
        </span>
      </span>
    </div>
  );
}

function SummaryRow({
  row,
  state,
  context,
  pinned = false,
}: {
  row: SummaryRow;
  state: ViewState;
  context: RowContext;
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
          <LinkPending />
        </Link>
        {pinned && (
          <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium tracking-wide text-primary uppercase">
            Selected
          </span>
        )}
      </TableCell>
      <TableCell className="px-3 text-right tabular-nums">
        {formatNumber(row.points)}
      </TableCell>
      {context.showKept && (
        <TableCell className="px-3 text-right tabular-nums">
          <KeptCell share={share} average={context.averageKept} />
        </TableCell>
      )}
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
  averageKept,
  stale,
}: SummaryPage & { stale: boolean }) {
  const state: ViewState = { view, sel, page, q, sort, dir };
  const showKept = view.trajectoryDataset !== "original" && !stale;
  const context: RowContext = { averageKept, showKept };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <section className="w-full rounded-xl border bg-card p-4 text-card-foreground">
      <header>
        <h2 className="text-sm font-semibold">Trajectories</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {showKept && (
            <>On average {formatShare(averageKept)} of points are kept.</>
          )}
        </p>
      </header>

      <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-3">
        <SearchForm state={state} />
        <p className="text-xs text-muted-foreground" aria-live="polite">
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
              {showKept && (
                <SortHead
                  label="Points kept"
                  column="kept"
                  state={state}
                  align="right"
                />
              )}
              <SortHead
                label="Duration"
                column="seconds"
                state={state}
                align="right"
              />
            </TableRow>
          </TableHeader>

          <TableBody>
            {pinned && (
              <SummaryRow row={pinned} state={state} context={context} pinned />
            )}
            {rows.map((row) => (
              <SummaryRow
                key={row.id}
                row={row}
                state={state}
                context={context}
              />
            ))}
            {rows.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={showKept ? 4 : 3}
                  className="py-12 text-center"
                >
                  <p className="mx-auto font-medium">No trajectories found</p>
                  <p className="mx-auto mt-1 text-sm text-muted-foreground">
                    {q ? (
                      <>Nothing matches &quot;{q}&quot;. Try another ID.</>
                    ) : (
                      "There are no trajectories in this dataset."
                    )}
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex justify-center">
          <Pagination state={state} totalPages={totalPages} />
        </div>
      )}
    </section>
  );
}
