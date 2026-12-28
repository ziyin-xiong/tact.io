// Action-prediction metrics (Table "Predictability of teacher actions from
// proprioception", arXiv 5_exp.tex) and the existing teacher/student results.
import { MODES, PREDICTABILITY, RESULT_BLOCKS, type Value } from "./results";

const transfer = RESULT_BLOCKS.transfer;
const inDistribution = transfer.views.find((view) => view.id === "id")!;

type Pair = [number | null, number | null];
export type LimbMetrics = { arm: Pair; hand: Pair };
export type PredictabilityMetric = "all" | "key" | "gap";

function mean(value: Value | undefined): number | null {
  return Array.isArray(value) ? value[0] : (value ?? null);
}

function pair(
  values: Record<string, Value>,
  touch: string,
  object: string,
): Pair {
  return [mean(values[touch]), mean(values[object])];
}

// Gain in R² from giving the recurrent predictor the teacher's full observations.
// Each pair is [tactile teacher, object-state teacher], as reported in the paper.
const gaps: Record<string, LimbMetrics> = {
  tongs: { arm: [0.016, 0.52], hand: [0.018, 0.27] },
  syringe: { arm: [0.028, 0.53], hand: [0.036, 0.37] },
  peg: { arm: [0.16, 0.62], hand: [0.11, 0.27] },
  gear: { arm: [0.14, 0.38], hand: [0.044, 0.14] },
  shell: { arm: [0.096, 0.28], hand: [0.1, 0.26] },
  texture: { arm: [0.058, 0.2], hand: [0.07, 0.11] },
  baoding: { arm: [null, null], hand: [0.083, 0.091] },
  slide: { arm: [null, null], hand: [0.083, 0.11] },
};

const examples: Record<
  string,
  { phase?: string; observation: string; poster: string }
> = {
  tongs: {
    phase: "Articulation",
    observation:
      "The tactile teacher's actions are more predictable for both arm and hand, including during articulation. Its student finishes well ahead.",
    poster: "tongs",
  },
  syringe: {
    phase: "Articulation",
    observation:
      "The tactile advantage in predictability persists while pressing the plunger, and its student transfers more successfully.",
    poster: "syringe",
  },
  peg: {
    phase: "Hole search",
    observation:
      "The tactile teacher's arm actions are especially more predictable during the search for the hole.",
    poster: "peg-insertion",
  },
  gear: {
    phase: "Shaft search",
    observation:
      "Both students achieve high success. The tactile teacher's arm and hand actions are more predictable during shaft search.",
    poster: "gear-assembly",
  },
  shell: {
    phase: "Lift",
    observation:
      "Tactile actions during the lift are more predictable. The refined student still has a gap to its own tactile teacher.",
    poster: "fragile-shell",
  },
  texture: {
    phase: "Contact before lift",
    observation:
      "The tactile teacher is more predictable during contact before lifting. Execution-time touch still helps texture discrimination.",
    poster: "texture-id",
  },
  baoding: {
    observation:
      "Both teachers have hand-action R² of 0.89, and both students achieve similar final performance. The arm is fixed.",
    poster: "baoding",
  },
  slide: {
    observation:
      "The object-state teacher's hand actions are slightly more predictable, and its student finishes ahead. The arm is fixed.",
    poster: "stick-slide",
  },
};

// Rows of the all-task overview, in the order of the other result panels.
export const PREDICTABILITY_ROWS = transfer.tasks.map((task) => ({
  id: task.id,
  name: task.name,
  dot: MODES[task.mode].band,
  max: 1,
}));

export const PREDICTABILITY_TASKS = Object.keys(examples).map((id) => {
  const task = transfer.tasks.find((item) => item.id === id)!;
  const values = PREDICTABILITY[id];
  const result = inDistribution.values[id];

  const metrics: Record<PredictabilityMetric, LimbMetrics> = {
    all: { arm: pair(values, "aT", "aO"), hand: pair(values, "hT", "hO") },
    key: { arm: pair(values, "kaT", "kaO"), hand: pair(values, "khT", "khO") },
    gap: gaps[id],
  };

  return {
    ...task,
    ...examples[id],
    metrics,
    outcomes: [
      { label: "Teacher", values: pair(result, "TT", "OT") },
      { label: "After DAgger", values: pair(result, "TD", "OD") },
      { label: "After RL", values: pair(result, "TR", "OR") },
    ],
    outcomeMax: task.unit === "goals/min" ? 250 : 100,
  };
});
