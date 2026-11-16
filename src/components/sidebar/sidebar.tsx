"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useView } from "@/components/view/view-context";
import {
  activeAnalysis,
  analysisPatch,
  pickedTrajectory,
  type Analysis,
} from "@/lib/dataset";
import { cn } from "@/lib/utils";

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const ANALYSES: {
  id: Analysis;
  label: string;
  icon: ReactNode;
}[] = [
  {
    id: "overview",
    label: "Overview",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M3 15h18M9 10v10" />
      </svg>
    ),
  },
  {
    id: "knn",
    label: "kNN",
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="2.5" fill="currentColor" />
        <circle cx="5" cy="5" r="2" />
        <circle cx="19" cy="6" r="2" />
        <circle cx="18" cy="19" r="2" />
        <path d="M9.5 9.5 6.4 6.4M14.7 9.7l2.8-2.4M14.3 14.7l2.4 2.8" />
      </svg>
    ),
  },
  {
    id: "range",
    label: "Range",
    icon: (
      <svg {...iconProps}>
        <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
        <path d="m7 15 3-4 3 2 4-5" />
      </svg>
    ),
  },
  {
    id: "join",
    label: "Join",
    icon: (
      <svg {...iconProps}>
        <path d="M3 8c4 0 6 3 9 3s5-3 9-3" />
        <path d="M3 16c4 0 6-3 9-3s5 3 9 3" />
      </svg>
    ),
  },
  {
    id: "clustering",
    label: "Clusters",
    icon: (
      <svg {...iconProps}>
        <circle cx="7" cy="8" r="1.5" fill="currentColor" />
        <circle cx="10" cy="5.5" r="1.5" fill="currentColor" />
        <circle cx="5" cy="5" r="1.5" fill="currentColor" />
        <circle cx="16" cy="17" r="1.5" fill="currentColor" />
        <circle cx="19" cy="14" r="1.5" fill="currentColor" />
        <circle cx="18.5" cy="19.5" r="1.5" fill="currentColor" />
        <circle cx="7" cy="17" r="1.5" />
      </svg>
    ),
  },
  {
    id: "heatmap",
    label: "Heatmap",
    icon: (
      <svg {...iconProps} stroke="none" fill="currentColor">
        <rect x="3" y="3" width="5" height="5" rx="1" fillOpacity="0.25" />
        <rect x="9.5" y="3" width="5" height="5" rx="1" fillOpacity="0.5" />
        <rect x="16" y="3" width="5" height="5" rx="1" fillOpacity="0.25" />
        <rect x="3" y="9.5" width="5" height="5" rx="1" fillOpacity="0.5" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
        <rect x="16" y="9.5" width="5" height="5" rx="1" fillOpacity="0.6" />
        <rect x="3" y="16" width="5" height="5" rx="1" fillOpacity="0.2" />
        <rect x="9.5" y="16" width="5" height="5" rx="1" fillOpacity="0.6" />
        <rect x="16" y="16" width="5" height="5" rx="1" fillOpacity="0.35" />
      </svg>
    ),
  },
];

const Logo = () => (
  <svg width="32" height="32" viewBox="0 0 32 32" fill="none" role="img">
    <title>Travis</title>
    <rect width="32" height="32" rx="8" className="fill-sidebar-primary" />
    <path
      fill="white"
      d="M5.5 7H26.5L27.2 13.2C26.4 11.2 25 10.3 22.5 10.2H17.6V23C17.6 24.3 18.6 24.8 21 25V26H11V25C13.4 24.8 14.4 24.3 14.4 23V10.2H9.5C7 10.3 5.6 11.2 4.8 13.2Z"
    />
  </svg>
);

export const Sidebar = () => {
  const { view, change } = useView();
  const active = activeAnalysis(view);
  const sel = useSearchParams().get("sel");
  const carry =
    pickedTrajectory(view) ?? (sel && /^\d+$/.test(sel) ? Number(sel) : null);

  return (
    <aside className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center border-t border-sidebar-border bg-sidebar px-2 lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:h-auto lg:w-18 lg:flex-col lg:border-t-0 lg:border-r lg:px-0 lg:py-4">
      <div className="mb-6 hidden lg:block">
        <Logo />
      </div>
      <nav
        aria-label="Analysis"
        className="flex flex-1 items-center justify-around gap-1 lg:flex-none lg:flex-col"
      >
        {ANALYSES.map((item) => {
          const current = item.id === active;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={current ? "page" : undefined}
              onClick={() => change(analysisPatch(item.id, carry))}
              className={cn(
                "flex w-15 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                current
                  ? "bg-sidebar-accent text-sidebar-foreground"
                  : "text-sidebar-foreground/55 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <span className={cn(current && "text-sidebar-primary")}>
                {item.icon}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
