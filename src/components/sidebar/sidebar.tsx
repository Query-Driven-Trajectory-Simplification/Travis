"use client";

import type { ReactNode } from "react";
import { useView } from "@/components/view-context";
import { cn } from "@/lib/utils";

type NavItem = {
  id: string;
  label: string;
  // the View flag this button toggles; the query cards share theirs with the map layer
  key:
    | "panelCompression"
    | "panelStats"
    | "panelTrajectories"
    | "queryKnn"
    | "queryRange"
    | "queryHeatmap";
  icon: ReactNode;
};

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const NAV_ITEMS: NavItem[] = [
  {
    id: "compression",
    label: "Compression rate",
    key: "panelCompression",
    icon: (
      <svg {...iconProps}>
        <path d="M12 3v6M9 6l3 3 3-3" />
        <path d="M12 21v-6M9 18l3-3 3 3" />
        <path d="M4 12h16" />
      </svg>
    ),
  },
  {
    id: "stats",
    label: "Stats",
    key: "panelStats",
    icon: (
      <svg {...iconProps}>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </svg>
    ),
  },
  {
    id: "trajectories",
    label: "Trajectories",
    key: "panelTrajectories",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M3 15h18M9 10v10" />
      </svg>
    ),
  },
  {
    id: "kNN",
    label: "kNN",
    key: "queryKnn",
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
    key: "queryRange",
    icon: (
      <svg {...iconProps}>
        <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
        <path d="m7 15 3-4 3 2 4-5" />
      </svg>
    ),
  },
  {
    id: "heatmap",
    label: "Heatmap",
    key: "queryHeatmap",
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
  <svg
    width="36"
    height="36"
    viewBox="0 0 32 32"
    fill="none"
    aria-label="Travis"
  >
    <rect width="32" height="32" rx="8" className="fill-sidebar-primary" />
    <path
      fill="white"
      d="M5.5 7H26.5L27.2 13.2C26.4 11.2 25 10.3 22.5 10.2H17.6V23C17.6 24.3 18.6 24.8 21 25V26H11V25C13.4 24.8 14.4 24.3 14.4 23V10.2H9.5C7 10.3 5.6 11.2 4.8 13.2Z"
    />
  </svg>
);

const NavLink = ({
  item,
  active,
  onToggle,
}: {
  item: NavItem;
  active: boolean;
  onToggle: () => void;
}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={item.label}
    aria-pressed={active}
    className={cn(
      "group relative flex size-10 items-center justify-center rounded-lg transition-colors",
      "text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
      active && "bg-sidebar-accent text-sidebar-foreground",
    )}
  >
    <span
      className={cn(
        "absolute -left-3 h-5 w-0.5 rounded-r-full bg-sidebar-primary transition-opacity",
        active ? "opacity-100" : "opacity-0",
      )}
    />
    {item.icon}
    <span
      className={cn(
        "pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium",
        "bg-popover text-popover-foreground shadow-md ring-1 ring-sidebar-border",
        "-translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100",
      )}
    >
      {item.label}
    </span>
  </button>
);

export const Sidebar = () => {
  const { view, change } = useView();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-16 flex-col items-center border-r border-sidebar-border bg-sidebar py-4">
      <div className="mb-6 flex items-center justify-center">
        <Logo />
      </div>

      <nav className="flex flex-1 flex-col items-center gap-1">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.id}
            item={item}
            active={view[item.key]}
            onToggle={() => change({ [item.key]: !view[item.key] })}
          />
        ))}
      </nav>
    </aside>
  );
};
