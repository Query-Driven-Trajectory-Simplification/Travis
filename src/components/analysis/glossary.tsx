const TERMS = {
  recipe:
    "which candidate simplification fills a trajectory's points: RDP, SED, Uniform, Query greedy (best for Range and Where-at) or Joint greedy (also shape and margin)",
  knot: "a kept point shifted or swapped within its trajectory, budget unchanged",
  trade: "one point moved from one trajectory's budget to another's",
  whereAt:
    "how close the simplified trajectory is to the original at a given time",
  selector:
    "the student adds points one at a time, by a weighted sum of shape, where-at and range gains: shape and range weights are learned per trajectory, where-at is fixed at 1",
} as const;

const LABELS: Record<keyof typeof TERMS, string> = {
  recipe: "Recipe",
  knot: "Knot move",
  trade: "Trade",
  whereAt: "Where-at",
  selector: "Selector",
};

export const glossaryText = (terms: (keyof typeof TERMS)[]) =>
  terms.map((term) => `${LABELS[term]}: ${TERMS[term]}.`).join(" ");
