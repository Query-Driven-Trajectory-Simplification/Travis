"use client";

import type { ReactNode } from "react";
import { Notice } from "@/components/section";
import { InfoTip, Tip } from "@/components/tip";
import { Segmented } from "@/components/ui/segmented";
import { useView } from "@/components/view/view-context";
import {
  alphaLabel,
  compareMethods,
  datasetLabel,
  datasetPatch,
  DEFAULT_ALPHA,
  familyLabel,
  joinDataset,
  keptAtRate,
  keptLabel,
  methodFamily,
  splitDataset,
  variantOf,
} from "@/lib/dataset";
import type { VersionStats } from "@/lib/summaries";
import { formatNumber } from "@/lib/utils";

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  );
}

const alphaOption = (value: string) =>
  value === DEFAULT_ALPHA
    ? `${alphaLabel(value)} · by size`
    : value === "0"
      ? `${alphaLabel(value)} · equal`
      : alphaLabel(value);

export function DataBar({ stats }: { stats: VersionStats[] }) {
  const { view, change, datasets, staleDatasets, retention } = useView();
  const parsed = datasets.flatMap((dataset) => {
    const parts = splitDataset(dataset);
    return parts ? [parts] : [];
  });
  const methods = [...new Set(parsed.map((parts) => parts.method))].sort(
    compareMethods,
  );
  const families = [...new Set(methods.map(methodFamily))];
  const current = splitDataset(view.trajectoryDataset);
  const method = current?.method ?? "original";
  const isOriginal = method === "original";
  const family = isOriginal ? "original" : methodFamily(method);
  const familyVariants = methods.filter(
    (value) => methodFamily(value) === family,
  );
  const ratesOf = (name: string) => [
    ...new Set(
      parsed.filter((parts) => parts.method === name).map(({ rate }) => rate),
    ),
  ];
  const alphasOf = (name: string, r: string) =>
    parsed
      .filter((parts) => parts.method === name && parts.rate === r)
      .map(({ alpha }) => alpha);
  const reference = isOriginal
    ? (methods.find((name) => alphasOf(name, ratesOf(name)[0]).length > 1) ??
      methods[0] ??
      "")
    : method;
  const rates = ratesOf(reference);
  const rate =
    current?.rate ??
    (view.preferredRate && rates.includes(view.preferredRate)
      ? view.preferredRate
      : rates.includes("1")
        ? "1"
        : (rates[0] ?? ""));
  const alphas = alphasOf(reference, rate);
  const alpha = current?.alpha ?? DEFAULT_ALPHA;
  const hasAlphas = parsed.some((parts) => parts.alpha !== DEFAULT_ALPHA);
  const ownAllocation =
    !isOriginal && alphas.every((value) => value === DEFAULT_ALPHA);

  const setDataset = (
    nextMethod: string,
    nextRate: string,
    nextAlpha: string,
  ) => {
    if (nextMethod === "original")
      return change({ ...datasetPatch("original"), preferredRate: nextRate });
    const rateOptions = ratesOf(nextMethod);
    const pickRate = rateOptions.includes(nextRate) ? nextRate : rateOptions[0];
    const alphaOptions = alphasOf(nextMethod, pickRate);
    const pickAlpha = alphaOptions.includes(nextAlpha)
      ? nextAlpha
      : alphaOptions.includes(DEFAULT_ALPHA)
        ? DEFAULT_ALPHA
        : alphaOptions[0];
    change(
      datasetPatch(
        joinDataset({ method: nextMethod, rate: pickRate, alpha: pickAlpha }),
      ),
    );
  };

  const stale = staleDatasets.includes(view.trajectoryDataset);
  const staleMethods = methods.filter((name) =>
    datasets
      .filter((dataset) => splitDataset(dataset)?.method === name)
      .every((dataset) => staleDatasets.includes(dataset)),
  );
  const staleFamilies = families.filter((name) =>
    methods
      .filter((value) => methodFamily(value) === name)
      .every((value) => staleMethods.includes(value)),
  );

  const shown = stats[0];
  const keptShare =
    shown && shown.originalPoints ? shown.points / shown.originalPoints : 0;

  return (
    <section
      aria-label="Data"
      className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border bg-card px-4 py-3 text-card-foreground"
    >
      <Field label="Method">
        <Segmented
          label="Simplification method"
          value={family}
          onChange={(next) =>
            setDataset(
              next === "original"
                ? next
                : (methods.find((value) => methodFamily(value) === next) ??
                    next),
              rate,
              alpha,
            )
          }
          options={[
            { value: "original", label: "Original" },
            ...families.map((value) => ({
              value,
              label: staleFamilies.includes(value)
                ? `${familyLabel(value)} · stale`
                : familyLabel(value),
            })),
          ]}
        />
      </Field>
      {familyVariants.length > 1 && (
        <Field label={`${familyLabel(family)} variant`}>
          <Segmented
            label={`${familyLabel(family)} variant`}
            value={method}
            onChange={(next) => setDataset(next, rate, alpha)}
            options={familyVariants.map((value) => ({
              value,
              label: staleMethods.includes(value)
                ? `${variantOf(value)?.label ?? value} · stale`
                : (variantOf(value)?.label ?? value),
              hint: variantOf(value)?.description,
            }))}
          />
        </Field>
      )}
      <Field
        label={
          <>
            Budget share · s
            <InfoTip label="About the budget share">
              Every trajectory keeps its endpoints, and s is the share of the
              remaining interior points kept. Hover a share to see the share of
              all points it keeps.
            </InfoTip>
          </>
        }
      >
        <Segmented
          label="Budget share"
          value={rate}
          onChange={(next) =>
            isOriginal
              ? change({ preferredRate: next })
              : setDataset(method, next, alpha)
          }
          options={rates.map((value) => {
            const kept = keptAtRate(retention, value);
            return {
              value,
              label: `${value}%`,
              hint:
                kept === null
                  ? undefined
                  : `Keeps ${keptLabel(kept)} of all points`,
            };
          })}
        />
      </Field>
      {hasAlphas && (
        <Field
          label={
            <>
              Allocation · α
              <InfoTip label="About allocation">
                How the point budget is split between trajectories: each gets a
                share in proportion to its size to the power of α. α 1 is by
                size, α 0 is the same for every trajectory.
              </InfoTip>
            </>
          }
        >
          {ownAllocation ? (
            <span className="flex h-8 items-center gap-1 text-xs text-muted-foreground">
              Set by {familyLabel(family)}
              <InfoTip label="Why α doesn't apply">
                {`${
                  variantOf(method)?.allocation ??
                  `${familyLabel(family)} decides how many points each trajectory keeps`
                }, so α doesn't apply.`}
              </InfoTip>
            </span>
          ) : (
            <Segmented
              label="Allocation alpha"
              value={alpha}
              disabled={isOriginal}
              onChange={(next) => setDataset(method, rate, next)}
              options={alphas.map((value) => ({
                value,
                label: alphaOption(value),
              }))}
            />
          )}
        </Field>
      )}

      {shown && (
        <dl className="ml-auto flex flex-col items-end gap-0.5 pb-0.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          <div>
            <dt className="sr-only">Size</dt>
            <dd>
              <span className="font-medium text-foreground">
                {formatNumber(shown.trajectories)}
              </span>{" "}
              {shown.trajectories < shown.originalTrajectories ? (
                <Tip
                  content={`The backend simplifies only its database split; the other ${formatNumber(shown.originalTrajectories - shown.trajectories)} of Original's ${formatNumber(shown.originalTrajectories)} trajectories are the held-out query pool.`}
                >
                  <span className="underline decoration-dotted underline-offset-2">
                    database trajectories
                  </span>
                </Tip>
              ) : (
                "trajectories"
              )}{" "}
              ·{" "}
              <span className="font-medium text-foreground">
                {formatNumber(shown.points)}
              </span>{" "}
              points
            </dd>
          </div>
          {!isOriginal && !stale && (
            <div>
              <dt className="sr-only">Kept</dt>
              <dd>
                of {formatNumber(shown.originalPoints)} ·{" "}
                <span className="font-medium text-foreground">
                  {keptLabel(keptShare)}
                </span>{" "}
                kept
              </dd>
            </div>
          )}
        </dl>
      )}

      {stale && (
        <Notice tone="stale" className="basis-full">
          {datasetLabel(view.trajectoryDataset)} was answered on other kNN
          queries than Original, so its trajectory IDs may not match: points
          kept and the scores leave it out. Run the backend again to compare it.
        </Notice>
      )}
      {methods.length === 0 && (
        <Notice tone="empty" className="basis-full">
          No simplified data found. Run the backend and check BACKEND_DATA_DIR
          in .env.local.
        </Notice>
      )}
    </section>
  );
}
