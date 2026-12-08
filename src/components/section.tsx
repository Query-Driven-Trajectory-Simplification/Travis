import { CircleAlert, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "loading" | "empty" | "stale" | "error";

const TONES = {
  loading: { icon: LoaderCircle, className: "text-muted-foreground" },
  empty: { icon: Info, className: "text-muted-foreground" },
  stale: { icon: TriangleAlert, className: "text-warning" },
  error: { icon: CircleAlert, className: "text-destructive" },
} as const;

export function Notice({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, className: toneClass } = TONES[tone];
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex max-w-none items-start gap-1.5 text-xs",
        toneClass,
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "mt-px size-3.5 shrink-0",
          tone === "loading" && "animate-spin",
        )}
      />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-4 rounded-xl border bg-card p-4 text-sm text-card-foreground",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {description && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function Metric({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string | string[];
  tone?: "warning";
}) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-pretty text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {note && note.length > 0 && (
        <div
          className={cn(
            "text-xs text-pretty tabular-nums",
            tone === "warning" ? "text-warning" : "text-muted-foreground",
          )}
        >
          {Array.isArray(note)
            ? note.map((line) => <div key={line}>{line}</div>)
            : note}
        </div>
      )}
    </div>
  );
}
