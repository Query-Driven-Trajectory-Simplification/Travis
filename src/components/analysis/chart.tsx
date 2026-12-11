"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { InfoTip } from "@/components/tip";

export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function niceTicks(lo: number, hi: number, count = 4) {
  if (!(hi > lo)) return { lo, hi: lo + 1, ticks: [lo, lo + 1] };
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= raw) ??
    10 * power;
  const first = Math.floor(lo / step) * step;
  const last = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let tick = first; tick <= last + step / 2; tick += step)
    ticks.push(Number(tick.toPrecision(12)));
  return { lo: first, hi: last, ticks };
}

export function arrowStep(key: string) {
  return key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
}

export function ChartTip({
  x,
  width,
  children,
}: {
  x: number;
  width: number;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 z-10 min-w-40 rounded-md border bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-popover"
      style={x > width / 2 ? { right: width - x + 10 } : { left: x + 10 }}
    >
      {children}
    </div>
  );
}

export const AXIS_TEXT = "fill-muted-foreground text-[11px] tabular-nums";

const SVG_NS = "http://www.w3.org/2000/svg";
const INLINED = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-opacity",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-variant-numeric",
  "text-anchor",
  "dominant-baseline",
  "paint-order",
];

function inlineStyles(source: Element, target: Element) {
  const style = getComputedStyle(source);
  target.removeAttribute("class");
  target.setAttribute(
    "style",
    INLINED.map((name) =>
      name === "font-family"
        ? `${name}:${style.getPropertyValue(name)}, ${FONT_FALLBACK}`
        : `${name}:${style.getPropertyValue(name)}`,
    ).join(";"),
  );
  Array.from(source.children).forEach((child, index) =>
    inlineStyles(child, target.children[index]),
  );
}

export type LegendEntry = { label: string; color: string; dashed?: boolean };

const FONT_FALLBACK = "'Source Sans 3', Arial, Helvetica, sans-serif";
const TITLE_LINE = 15;
const LEGEND_ROW = 18;

function element(name: string, attributes: Record<string, string | number>) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, String(value));
  return node;
}

function legendRows(entries: LegendEntry[], width: number) {
  const rows: { entry: LegendEntry; x: number }[][] = [[]];
  let x = 8;
  for (const entry of entries) {
    const size = 26 + entry.label.length * 6.2;
    if (x + size > width && rows.at(-1)!.length > 0) {
      rows.push([]);
      x = 8;
    }
    rows.at(-1)!.push({ entry, x });
    x += size;
  }
  return entries.length === 0 ? [] : rows;
}

function titleLines(title: string, width: number) {
  const perLine = Math.max(12, Math.floor((width - 16) / 6.8));
  const lines: string[] = [];
  for (const word of title.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= perLine)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function saveSvg(
  button: HTMLElement,
  name: string,
  title: string,
  legend: LegendEntry[],
) {
  const svg = button
    .closest("[data-export]")
    ?.querySelector<SVGSVGElement>("svg[data-chart]");
  if (!svg) return;
  const root = getComputedStyle(document.documentElement);
  const font = getComputedStyle(document.body).fontFamily;
  const foreground = root.getPropertyValue("--foreground");
  const muted = root.getPropertyValue("--muted-foreground");
  const width = svg.width.baseVal.value;
  const height = svg.height.baseVal.value;
  const rows = legendRows(
    legend.map((entry) => ({
      ...entry,
      color: entry.color.startsWith("var(")
        ? root.getPropertyValue(entry.color.slice(4, -1))
        : entry.color,
    })),
    width,
  );
  const lines = titleLines(title, width);
  const top = lines.length * TITLE_LINE + 8;
  const total = top + height + rows.length * LEGEND_ROW + 6;
  const out = element("svg", {
    xmlns: SVG_NS,
    width,
    height: total,
    viewBox: `0 0 ${width} ${total}`,
    "font-family": `${font}, ${FONT_FALLBACK}`,
  });
  out.append(
    element("rect", {
      width: "100%",
      height: "100%",
      fill: root.getPropertyValue("--card"),
    }),
  );
  lines.forEach((line, index) => {
    const heading = element("text", {
      x: 8,
      y: 15 + index * TITLE_LINE,
      fill: foreground,
      "font-size": 12,
      "font-weight": 600,
    });
    heading.textContent = line;
    out.append(heading);
  });
  const copy = svg.cloneNode(true) as SVGSVGElement;
  inlineStyles(svg, copy);
  copy.setAttribute("y", String(top));
  out.append(copy);
  rows.forEach((row, index) => {
    const y = top + height + index * LEGEND_ROW + 12;
    for (const { entry, x } of row) {
      out.append(
        element("line", {
          x1: x,
          x2: x + 16,
          y1: y - 4,
          y2: y - 4,
          stroke: entry.color,
          "stroke-width": 2,
          ...(entry.dashed ? { "stroke-dasharray": "4 3" } : {}),
        }),
      );
      const label = element("text", {
        x: x + 21,
        y,
        fill: muted,
        "font-size": 11,
      });
      label.textContent = entry.label;
      out.append(label);
    }
  });
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(out)], {
      type: "image/svg+xml",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.svg`;
  link.click();
  URL.revokeObjectURL(url);
}

export function SaveSvg({
  name,
  title,
  legend = [],
}: {
  name: string;
  title: string;
  legend?: LegendEntry[];
}) {
  return (
    <button
      type="button"
      aria-label={`Save ${title} as SVG`}
      title="Save as SVG"
      onClick={(event) => saveSvg(event.currentTarget, name, title, legend)}
      className="ml-auto rounded p-0.5 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Download className="size-3.5" aria-hidden />
    </button>
  );
}

export function Heading({
  title,
  about,
  note,
  save,
}: {
  title: string;
  about: string;
  note?: string;
  save?: { name: string; title: string; legend?: LegendEntry[] };
}) {
  return (
    <div className="flex items-center gap-1">
      <h3 className="flex flex-wrap items-center gap-x-1 text-xs font-medium">
        {title}
        {note && (
          <span className="font-normal text-muted-foreground">{note}</span>
        )}
        <InfoTip label={`About ${title.toLowerCase()}`}>{about}</InfoTip>
      </h3>
      {save && <SaveSvg {...save} />}
    </div>
  );
}
