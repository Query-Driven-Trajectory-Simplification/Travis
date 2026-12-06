const TERMS = {
  recipe:
    "which candidate simplification fills a trajectory's points: RDP, SED, Uniform, Query greedy (best for Range and Where-at) or Joint greedy (also shape and margin)",
  knot: "a kept point shifted or swapped within its trajectory, budget unchanged",
  trade: "one point moved from one trajectory's budget to another's",
  whereAt:
    "how close the simplified trajectory is to the original at a given time",
  selector:
    "the student adds points one at a time by shape · weight + where-at · weight + range · weight",
} as const;

const LABELS: Record<keyof typeof TERMS, string> = {
  recipe: "Recipe",
  knot: "Knot move",
  trade: "Trade",
  whereAt: "Where-at",
  selector: "Selector",
};

export function Glossary({ terms }: { terms: (keyof typeof TERMS)[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
      {terms.map((term) => (
        <div key={term} className="contents">
          <dt className="font-medium text-foreground">{LABELS[term]}</dt>
          <dd>{TERMS[term]}</dd>
        </div>
      ))}
    </dl>
  );
}
