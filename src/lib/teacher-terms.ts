export const RECIPES = [
  { key: "RDP", label: "RDP", color: "var(--series-2)" },
  { key: "SED", label: "SED", color: "var(--series-3)" },
  { key: "UNIFORM", label: "Uniform", color: "var(--series-5)" },
  { key: "GREEDY", label: "Query greedy", color: "var(--series-6)" },
  { key: "GREEDY_JOINT", label: "Joint greedy", color: "var(--series-7)" },
] as const;

export const recipeOf = (key: string | null) =>
  RECIPES.find((recipe) => recipe.key === key);

export const TERMS = [
  { key: "knn", label: "kNN" },
  { key: "range", label: "Range" },
  { key: "where_at", label: "Where-at" },
  { key: "join", label: "Join" },
  { key: "shape", label: "Shape" },
  { key: "margin", label: "Margin" },
] as const;

export type TermKey = (typeof TERMS)[number]["key"];

const ARM_LABELS: Record<string, string> = {
  BUDGET_RDP: "Allocation",
  BUDGET_CHOICE: "Recipe choice",
  BUDGET_LOOP: "Loop",
  BUDGET_LOOP_REFINE: "Loop + refine",
};

export function stageLabel(stage: string) {
  if (ARM_LABELS[stage]) return ARM_LABELS[stage];
  const refine = /^refine(\d+)$/.exec(stage);
  if (refine) return `Refine ${refine[1]}`;
  const trade = /^point-trade(\d+)$/.exec(stage);
  if (trade) return `Trades ${trade[1]}`;
  return stage === "loop" ? "Loop pass" : stage;
}

export const STUDENT_COLOR = "var(--series-8)";

export const CLOSE = 0.25;
