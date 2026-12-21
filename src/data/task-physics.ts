// Physical randomization shown under each TouchDexBench task (<TaskPhysics>). Ranges are copied from the arXiv
// supplement: "Task design" (training randomization), "Further training randomization", and "Out-of-distribution
// settings", whose varied factor is the property shown for every task except Handover (there it is object shape).
// The drawings in src/lib/task-physics.ts are schematic: they show the effect of this one property, others fixed.

export type Prop = {
  id: string;
  name: string;
  unit: string;
  // Slider axis. "log" for ranges drawn log-uniformly or spanning a large ratio.
  axis: [number, number];
  scale: "linear" | "log";
  train: [number, number];
  // Values only used in out-of-distribution tests: a range or a single value.
  ood?: [number, number] | number;
  value: number;
  // Discrete values (e.g. action delay in control steps); the slider snaps to them.
  steps?: number[];
  // Legend text for the training and test ranges, as the paper writes them.
  labels: { train: string; ood?: string };
  digits: number;
  prefix?: string;
};

export type TaskPhysicsDef = {
  props: Prop[];
  // One or two sentences: what is randomized and why it matters for the task.
  note: string;
  // Chip next to the heading, e.g. when the policy cannot observe the property.
  chip?: string;
  // Other randomization of the task, in brief.
  also: string;
};

export const TASK_PHYSICS: Record<string, TaskPhysicsDef> = {
  baoding: {
    props: [
      {
        id: "r",
        name: "Ball radius",
        unit: "mm",
        axis: [15, 26],
        scale: "linear",
        train: [16, 24],
        ood: [24.2, 25],
        value: 20,
        labels: { train: "16–24 mm", ood: "24.2–25 mm" },
        digits: 1,
      },
    ],
    note: "Each environment holds one of 992 ball pairs, every ball 16–24 mm in radius. Larger balls take up more of the palm; the tests use balls bigger than any seen in training.",
    also: "Per reset: mass 30–200 g (log-uniform), friction 0.2–1.0 and inertia factor 0.4–0.67 per ball; hand friction ×0.6–1.4.",
  },
  toss: {
    props: [
      {
        id: "m",
        name: "Object mass",
        unit: "g",
        axis: [20, 330],
        scale: "log",
        train: [30, 200],
        ood: [200, 300],
        value: 77,
        labels: { train: "30–200 g", ood: "200–300 g" },
        digits: 0,
      },
    ],
    note: "Mass is drawn log-uniformly from 30–200 g every episode. The same push sends a light object far higher than a heavy one, so the toss has to adapt to the weight it feels.",
    also: "1,000 procedural shapes in 11 families; friction 0.5–1.5 per episode.",
  },
  "stick-slide": {
    props: [
      {
        id: "mu",
        name: "Stick friction",
        unit: "",
        axis: [0.04, 1.7],
        scale: "log",
        train: [0.3, 1.5],
        ood: [0.05, 0.25],
        value: 0.6,
        labels: { train: "μ 0.3–1.5", ood: "μ 0.05–0.25" },
        digits: 2,
        prefix: "μ = ",
      },
    ],
    note: "Friction is drawn from 0.3–1.5 every episode. It sets how far the grip must loosen before the stick starts to slide.",
    also: "1,000 sticks, 22–32 cm long; mass 50–250 g (log-uniform) per episode.",
  },
  handover: {
    props: [
      {
        id: "s",
        name: "Finger gains",
        unit: "",
        axis: [0.65, 1.35],
        scale: "linear",
        train: [0.7, 1.3],
        value: 1,
        labels: { train: "×0.7–1.3" },
        digits: 2,
        prefix: "×",
      },
      {
        id: "d",
        name: "Hand action delay",
        unit: "steps",
        axis: [0, 3],
        scale: "linear",
        train: [0, 3],
        value: 0,
        labels: { train: "0–3 steps (≤ 50 ms)" },
        digits: 0,
        steps: [0, 1, 2, 3],
      },
    ],
    note: "Each hand draws its own PD gains (stiffness ×s, damping ×√s) and an action delay of 0–3 control steps, so the two hands respond differently.",
    also: "100 objects of 40–300 g; tests use four unseen shape families.",
  },
  "peg-insertion": {
    props: [
      {
        id: "c",
        name: "Clearance per side",
        unit: "mm",
        axis: [0.2, 1.7],
        scale: "linear",
        train: [1.0, 1.5],
        ood: [0.3, 1.0],
        value: 1.25,
        labels: { train: "1.0–1.5 mm", ood: "0.3–1.0 mm" },
        digits: 2,
      },
    ],
    note: "Every peg fits its hole with 1.0–1.5 mm of clearance on each side. That gap is all the misalignment the peg tolerates when it drops in.",
    also: "1,000 convex pegs; hole depth 10–20 mm and offset up to ±12.5 mm; mass 30–120 g; friction 0.3–0.8.",
  },
  "gear-assembly": {
    props: [
      {
        id: "d",
        name: "Shaft offset",
        unit: "mm",
        axis: [0, 23],
        scale: "linear",
        train: [2, 15],
        ood: [15, 22],
        value: 8,
        labels: { train: "2–15 mm", ood: "15–22 mm" },
        digits: 1,
      },
    ],
    note: "The shaft starts 2–15 mm from the edge of the gear's bore, hidden under the gear, so the hand has to find it by feel.",
    also: "1,000 gears (14–24 teeth, bore clearance 0.3–1.0 mm); shaft 5–15 mm below; mass 40–150 g; friction ×0.5–1.0.",
  },
  tongs: {
    props: [
      {
        id: "k",
        name: "Hinge spring stiffness",
        unit: "",
        axis: [0.6, 2.3],
        scale: "log",
        train: [0.75, 1.33],
        ood: 2,
        value: 1,
        labels: { train: "×0.75–1.33", ood: "×2" },
        digits: 2,
        prefix: "×",
      },
    ],
    note: "Each reset scales the spring's stiffness and preload, together with hinge friction, by ×0.75–1.33. The same finger push closes a soft hinge much further than a stiff one.",
    also: "100 tongs, 17–32 cm, 40–190 g, rest opening 12–30°; surface friction ×0.7–1.3.",
  },
  syringe: {
    props: [
      {
        id: "f",
        name: "Plunger friction",
        unit: "",
        axis: [0.6, 3.4],
        scale: "log",
        train: [0.75, 1.33],
        ood: 3,
        value: 1,
        labels: { train: "×0.75–1.33", ood: "×3" },
        digits: 2,
        prefix: "×",
      },
    ],
    note: "Each reset scales the plunger's friction (0.5–4 N per syringe) by ×0.75–1.33. With the same thumb push, a sticky plunger moves less, or not at all.",
    also: "100 syringes, barrels 20–32 mm wide; plunger travel 15–40 mm; damping 5–60 N·s/m.",
  },
  "fragile-shell": {
    props: [
      {
        id: "s",
        name: "Break strength",
        unit: "",
        axis: [0.72, 1.3],
        scale: "log",
        train: [1 / 1.2, 1.2],
        ood: 0.8,
        value: 1,
        labels: { train: "×0.83–1.2", ood: "×0.8" },
        digits: 2,
        prefix: "×",
      },
    ],
    chip: "unobserved by the policy",
    note: "On top of each shell's breaking force (3–20 N), every episode scales its strength by ×0.83–1.2. A shell breaks when the peak stress from the contacts reaches that strength, so a grip that is safe for one shell can crush another.",
    also: "1,008 eggshell and glass shells in 12 families; mass ×1/1.15–1.15 and friction 0.4–0.8 per episode.",
  },
  "texture-id": {
    props: [
      {
        id: "h",
        name: "Relief height",
        unit: "mm",
        axis: [0.8, 2.5],
        scale: "linear",
        train: [1.7, 2.3],
        ood: 1,
        value: 2,
        labels: { train: "1.7–2.3 mm", ood: "1.0 mm" },
        digits: 1,
      },
    ],
    note: "The ribs, rings, and grid bumps stand 1.7–2.3 mm proud of the cylinder. The tests halve the relief to 1.0 mm, leaving less to feel.",
    also: "24 cylinder pairs, 44–54 mm wide; mass 50–200 g (log-uniform) and friction 0.6–1.0 per cylinder.",
  },
};
