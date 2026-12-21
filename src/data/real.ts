// Real-world section (<RealWorld>): zero-shot blind peg insertion on a Franka Panda arm with a Wuji Hand 2.
// Numbers: paper Fig. real_world (a) and Sec. "Zero-shot sim-to-real transfer" (cvpr_overleaf/sec/arxiv/5_exp.tex, suppl.tex).
// The trials and clips are made by scripts/real_world_clips.py, which also writes ./real-trials.json.
import { COLORS, SOFT } from "./results";
import trials from "./real-trials.json";

export type PolicyId = "touch" | "obj" | "prl";

export type RealPolicy = {
  id: PolicyId;
  label: string;
  long: string;
  color: string;
  soft: string;
};

export const REAL_POLICIES: RealPolicy[] = [
  {
    id: "touch",
    label: "Touch → P",
    long: "TACT: student of the tactile teacher",
    color: COLORS.touch,
    soft: SOFT[COLORS.touch],
  },
  {
    id: "obj",
    label: "Obj. → P",
    long: "Student of the object-state teacher",
    color: COLORS.obj,
    soft: SOFT[COLORS.obj],
  },
  {
    id: "prl",
    label: "P-RL",
    long: "Proprioceptive RL from scratch",
    color: COLORS.proprio,
    soft: SOFT[COLORS.proprio],
  },
];

// Success (%) of the three proprioception-only policies, per evaluation setting.
export const SIM_TO_REAL = {
  settings: [
    {
      id: "genesis",
      label: "Genesis",
      kind: "training simulator",
      count: "256 episodes",
    },
    {
      id: "mujoco",
      label: "MuJoCo",
      kind: "unseen simulator",
      count: "100 episodes",
    },
    {
      id: "real",
      label: "Real robot",
      kind: "zero-shot",
      count: "30 trials each",
    },
  ],
  success: {
    touch: [88.7, 85, (19 / 30) * 100],
    obj: [61.7, 54, (11 / 30) * 100],
    prl: [9.4, 21, (6 / 30) * 100],
  } satisfies Record<PolicyId, number[]>,
  // Real-robot successes out of 30.
  real: { touch: 19, obj: 11, prl: 6 } satisfies Record<PolicyId, number>,
  // Genesis success of the two teachers (they read touch / object state, so they only run in simulation).
  teachers: { touch: 96.5, obj: 96.9 },
};

export type PhaseKind = "search" | "align" | "good" | "bad";

export type Phase = {
  label: string;
  from: number;
  to: number;
  kind: PhaseKind;
};

export type FeaturedRow = {
  policy: PolicyId;
  outcome: string;
  ok: boolean;
  phases: Phase[];
};

// The three rollouts of the paper figure, phases in seconds after motion onset (read from 0.1 s frame strips;
// the same phases as the figure). The clips run from -0.4 s to +3.0 s; the last phase lasts to the end.
export const FEATURED: FeaturedRow[] = [
  {
    policy: "touch",
    outcome: "Inserted",
    ok: true,
    phases: [
      { label: "Search", from: 0, to: 0.45, kind: "search" },
      { label: "Aligned", from: 0.45, to: 0.55, kind: "align" },
      { label: "Insert", from: 0.55, to: 0.85, kind: "good" },
      { label: "Inserted, held", from: 0.85, to: 3, kind: "good" },
    ],
  },
  {
    policy: "obj",
    outcome: "Stuck at the rim",
    ok: false,
    phases: [
      { label: "Search", from: 0, to: 0.6, kind: "search" },
      { label: "Drifts away from the hole", from: 0.6, to: 2.2, kind: "bad" },
      { label: "Stuck at the hole edge", from: 2.2, to: 3, kind: "bad" },
    ],
  },
  {
    policy: "prl",
    outcome: "Dropped",
    ok: false,
    phases: [
      { label: "Search", from: 0, to: 0.75, kind: "search" },
      {
        label: "Tilts, slides off the block",
        from: 0.75,
        to: 1.55,
        kind: "bad",
      },
      { label: "Dropped", from: 1.55, to: 3, kind: "bad" },
    ],
  },
];

export type Trial = { id: string; n: number; ok: boolean; len: number };

export const TRIALS = trials as {
  mosaic: { cols: number; rows: number; duration: number; preRoll: number };
  featured: { window: [number, number]; trials: Record<PolicyId, string> };
  policies: Record<PolicyId, Trial[]>;
};
