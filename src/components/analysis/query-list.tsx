"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { scoreColor } from "@/components/map/constants";
import { Tip } from "@/components/tip";
import { cn, formatNumber } from "@/lib/utils";

export type QueryRow = {
  id: number;
  // What "Worst first" and "Best first" sort by, null on Original
  score: number | null;
  // Bar length from 0 to 1, or null for no bar
  bar: number | null;
  value: string;
  title?: string;
};

type Order = "id" | "worst" | "best";

const COLUMNS =
  "grid grid-cols-[minmax(4rem,1fr)_minmax(5rem,2fr)_minmax(3.5rem,auto)] items-center gap-2";

// The query list shared by kNN and range: search by ID, order by score, and
// a page at a time. The picked query stays at the top when it's on another page.
export function QueryList({
  rows,
  active,
  onPick,
  barLabel,
  valueLabel,
  actions,
  pageSize = 50,
  noun = "query",
}: {
  rows: QueryRow[];
  active: number | null;
  onPick: (id: number) => void;
  barLabel: string;
  valueLabel: string;
  // Extra controls next to the search, e.g. "Show all queries"
  actions?: ReactNode;
  pageSize?: number;
  noun?: string;
}) {
  const [filter, setFilter] = useState("");
  const [order, setOrder] = useState<Order>("worst");
  const [page, setPage] = useState(0);
  const scored = rows.some(({ score }) => score !== null);
  const sortOrder: Order = scored ? order : "id";

  const matching = useMemo(() => {
    const sorted =
      sortOrder === "id"
        ? rows
        : [...rows].sort(
            (a, b) =>
              (sortOrder === "worst" ? 1 : -1) *
                ((a.score ?? 0) - (b.score ?? 0)) || a.id - b.id,
          );
    const text = filter.trim().replace(/^#/, "");
    return text ? sorted.filter(({ id }) => String(id).includes(text)) : sorted;
  }, [rows, sortOrder, filter]);

  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = useMemo(() => {
    const slice = matching.slice(current * pageSize, (current + 1) * pageSize);
    const picked = rows.find(({ id }) => id === active);
    return picked && !slice.includes(picked) ? [picked, ...slice] : slice;
  }, [matching, current, pageSize, rows, active]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
            setPage(0);
          }}
          placeholder={`Find ${noun} ID (${formatNumber(rows.length)})`}
          aria-label={`Find ${noun} by ID`}
          className="h-8 min-w-32 flex-1 text-xs md:text-xs"
        />
        {scored && (
          <Segmented
            label="Order queries"
            value={order}
            onChange={(next) => {
              setOrder(next);
              setPage(0);
            }}
            options={[
              { value: "id", label: "By ID" },
              { value: "worst", label: "Worst first" },
              { value: "best", label: "Best first" },
            ]}
          />
        )}
        {actions}
      </div>
      <div
        className={cn(
          "overflow-y-auto rounded-md border",
          active === null ? "max-h-[50vh]" : "max-h-72",
        )}
      >
        <div
          className={cn(
            COLUMNS,
            "sticky top-0 z-10 border-b bg-card px-2 py-1.5 text-xs text-muted-foreground",
          )}
        >
          <span className="capitalize">{noun}</span>
          <span>{barLabel}</span>
          <span className="text-right">{valueLabel}</span>
        </div>
        {shown.length > 0 ? (
          <ul
            onKeyDown={(event) => {
              const step =
                event.key === "ArrowDown"
                  ? 1
                  : event.key === "ArrowUp"
                    ? -1
                    : 0;
              if (step === 0) return;
              const buttons = [
                ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button",
                ),
              ];
              const next =
                buttons[
                  buttons.indexOf(event.target as HTMLButtonElement) + step
                ];
              if (!next) return;
              event.preventDefault();
              next.focus();
              next.click();
            }}
          >
            {shown.map((row) => (
              <li key={row.id}>
                <Tip content={row.title} side="left">
                  <button
                    type="button"
                    aria-pressed={row.id === active}
                    aria-label={`${noun} #${row.id}${row.value ? `, ${valueLabel || barLabel} ${row.value}` : ""}`}
                    onClick={() => onPick(row.id)}
                    className={cn(
                      COLUMNS,
                      "w-full px-2 py-1 text-left text-xs tabular-nums outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      row.id === active
                        ? "bg-muted font-medium"
                        : "hover:bg-muted/60",
                    )}
                  >
                    <span>#{row.id}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                      {row.bar !== null && (
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            row.score === null && "bg-primary",
                          )}
                          style={{
                            width: `${Math.min(100, row.bar * 100)}%`,
                            // Scored rows use the map's red-to-yellow scale
                            backgroundColor:
                              row.score === null
                                ? undefined
                                : scoreColor(row.bar),
                          }}
                        />
                      )}
                    </span>
                    <span className="text-right">{row.value}</span>
                  </button>
                </Tip>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            No {noun} matches that ID.
          </p>
        )}
      </div>
      <Pagination
        page={current}
        pages={pages}
        from={matching.length === 0 ? 0 : current * pageSize + 1}
        to={Math.min(matching.length, (current + 1) * pageSize)}
        total={matching.length}
        onChange={setPage}
      />
    </div>
  );
}

// Page numbers around the current page, with the first and last always shown
function pageItems(page: number, pages: number): (number | "gap")[] {
  const near = new Set(
    [0, pages - 1, page - 1, page, page + 1].filter((p) => p >= 0 && p < pages),
  );
  const sorted = [...near].sort((a, b) => a - b);
  return sorted.flatMap((p, i) =>
    i > 0 && p - sorted[i - 1] > 1 ? ["gap" as const, p] : [p],
  );
}

function Pagination({
  page,
  pages,
  from,
  to,
  total,
  onChange,
}: {
  page: number;
  pages: number;
  from: number;
  to: number;
  total: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
      <span>
        {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </span>
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => onChange(page - 1)}
          >
            <ChevronLeft />
          </Button>
          {pageItems(page, pages).map((item, i) =>
            item === "gap" ? (
              <PageJump key={`gap-${i}`} pages={pages} onChange={onChange} />
            ) : (
              <Button
                key={item}
                type="button"
                variant={item === page ? "default" : "ghost"}
                size="xs"
                aria-current={item === page ? "page" : undefined}
                onClick={() => onChange(item)}
                className="min-w-6 px-1.5"
              >
                {item + 1}
              </Button>
            ),
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Next page"
            disabled={page === pages - 1}
            onClick={() => onChange(page + 1)}
          >
            <ChevronRight />
          </Button>
        </nav>
      )}
    </div>
  );
}

// The "…" between page numbers: click it to type a page to go to.
// Enter jumps, Esc or clicking away cancels.
function PageJump({
  pages,
  onChange,
}: {
  pages: number;
  onChange: (page: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  if (!editing)
    return (
      <Tip content="Go to page…">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label="Go to page"
          onClick={() => {
            setText("");
            setEditing(true);
          }}
          className="min-w-6 px-1.5"
        >
          …
        </Button>
      </Tip>
    );
  const go = () => {
    const page = Number.parseInt(text, 10);
    if (Number.isFinite(page)) onChange(Math.min(pages, Math.max(1, page)) - 1);
    setEditing(false);
  };
  return (
    <Input
      autoFocus
      type="number"
      inputMode="numeric"
      min={1}
      max={pages}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") go();
        if (event.key === "Escape") setEditing(false);
      }}
      onBlur={() => setEditing(false)}
      placeholder={`1–${pages}`}
      aria-label={`Page number, 1 to ${pages}`}
      className="h-6 w-16 px-1.5 text-center text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
    />
  );
}
