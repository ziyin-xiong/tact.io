// Physical randomization shown under each TouchDexBench task (<TaskPhysics>): objects from the training pool, side by
// side in simulation under one identical action, so only the randomized property tells them apart.
// Clips: src/assets/randomization/<slug>.mp4. Object values and outcomes are read off those simulations.
// Ranges are copied from the arXiv supplement ("Task design", "Further training randomization", "Out-of-distribution
// settings"); for Tongs and Syringe the range is the pool's smallest and largest value times the per-reset factor.

export type Axis = {
  name: string;
  unit: string;
  // Extent of the drawn track. "log" for ranges drawn log-uniformly or spanning a large ratio.
  axis: [number, number];
  scale: "linear" | "log";
  train: [number, number];
  // Values only used in out-of-distribution tests, when they lie on this track: a range or a single value.
  ood?: [number, number] | number;
  labels: { train: string; ood?: string };
  // One value per object in the clip, left to right (undefined: the property does not apply).
  values: (number | undefined)[];
};

export type Item = {
  // horizontal center of the object in the clip, % of the width.
  x: number;
  value: string;
  unit?: string;
  // Outcome, and a version short enough for a phone-width column.
  result?: string;
  short?: string;
  // Clip time (s) at which the outcome is reached; the label appears then.
  at?: number;
  good?: boolean;
  bad?: boolean;
  detail: string;
};

export type TaskPhysicsDef = {
  // "Same <action>," + "different <property>"
  same: string;
  different: string;
  // Clip speed relative to real time, when it is not 1.
  speed?: number;
  // Top of the labels, % of the clip's height.
  y: number;
  dark?: boolean;
  items: Item[];
  axes: Axis[];
  note: string;
  // Chip next to the heading, e.g. when the policy cannot observe the property.
  chip?: string;
  // Color scale of the clip (Fragile Shell).
  stress?: boolean;
  // Other randomization of the task, in brief.
  also: string;
};

const zip = (xs: number[], rows: Omit<Item, "x">[]): Item[] =>
  rows.map((row, i) => ({ x: xs[i], ...row }));

export const TASK_PHYSICS: Record<string, TaskPhysicsDef> = {
  baoding: {
    same: "Same push",
    different: "different ball size and mass",
    y: 91.5,
    items: zip(
      [19.9, 31.9, 43.9, 56.1, 68.3, 80.4],
      (
        [
          [16, 30, 38],
          [17.6, 45, 25],
          [19.2, 66, 17],
          [20.8, 96, 12],
          [22.4, 139, 8],
          [24, 200, 6],
        ] as const
      ).map(([r, m, d]) => ({
        value: `${m}`,
        unit: "g",
        result: `rolls ${d} cm`,
        short: `${d} cm`,
        at: 1.35,
        detail: `Radius ${r.toFixed(1)} mm, mass ${m} g: the push rolls it ${d} cm in one second.`,
      })),
    ),
    axes: [
      {
        name: "Ball radius",
        unit: "mm",
        axis: [15, 26],
        scale: "linear",
        train: [16, 24],
        ood: [24.2, 25],
        labels: { train: "16–24 mm", ood: "24.2–25 mm" },
        values: [16, 17.6, 19.2, 20.8, 22.4, 24],
      },
      {
        name: "Ball mass",
        unit: "g",
        axis: [26, 230],
        scale: "log",
        train: [30, 200],
        labels: { train: "30–200 g, log-uniform" },
        values: [30, 45, 66, 96, 139, 200],
      },
    ],
    note: "Radius and mass are drawn independently for each ball, so its size does not reveal how hard it is to move. Here both grow from left to right.",
    also: "friction 0.2–1.0 and inertia factor 0.4–0.67 per ball; hand friction ×0.6–1.4.",
  },
  toss: {
    same: "Same push",
    different: "different object mass",
    speed: 0.5,
    y: 90.5,
    items: zip(
      [18.6, 31.1, 43.6, 56.4, 68.9, 81.4],
      (
        [
          [70, 29, 1.1],
          [86, 18, 1.03],
          [107, 11, 0.93],
          [131, 7, 0.87],
          [162, 4, 0.83],
          [200, 2.5, 0.77],
        ] as const
      ).map(([m, h, at]) => ({
        value: `${m}`,
        unit: "g",
        result: `${h} cm up`,
        short: `${h} cm`,
        at,
        detail: `${m} g: the push sends it ${h} cm up. The task asks for 8–12 cm.`,
      })),
    ),
    axes: [
      {
        name: "Object mass",
        unit: "g",
        axis: [26, 340],
        scale: "log",
        train: [30, 200],
        ood: [200, 300],
        labels: { train: "30–200 g, log-uniform", ood: "200–300 g" },
        values: [70, 86, 107, 131, 162, 200],
      },
    ],
    note: "Mass is redrawn every episode. The push that overshoots with a light object barely lifts a heavy one, so each toss has to adapt to the weight in the hand.",
    also: "1,000 procedural shapes in 11 families; friction 0.5–1.5 per episode.",
  },
  "stick-slide": {
    same: "Same loosening grip",
    different: "different friction",
    y: 90,
    items: zip(
      [13.9, 28.3, 42.8, 57.2, 71.7, 86.1],
      (
        [
          ["0.30", "1.2", 1.63],
          ["0.45", "1.0", 2.03],
          ["0.70", "0.8", 2.47],
          ["1.00", "0.6", 2.77],
          ["1.25", "0.5", 2.95],
        ] as const
      )
        .map(
          ([mu, n, at]): Omit<Item, "x"> => ({
            value: `μ ${mu}`,
            result: `slips at ${n} N`,
            short: `${n} N`,
            at,
            detail: `Friction ${mu}: the stick starts to slide once the grip falls to ${n} N per side.`,
          }),
        )
        .concat({
          value: "μ 1.50",
          result: "still held",
          short: "held",
          at: 3.3,
          good: true,
          detail:
            "Friction 1.50: still held when the grip has dropped from 1.8 N to 0.5 N per side.",
        }),
    ),
    axes: [
      {
        name: "Stick friction",
        unit: "",
        axis: [0.04, 1.75],
        scale: "log",
        train: [0.3, 1.5],
        ood: [0.05, 0.25],
        labels: { train: "μ 0.3–1.5", ood: "μ 0.05–0.25" },
        values: [0.3, 0.45, 0.7, 1, 1.25, 1.5],
      },
    ],
    note: "Friction is redrawn every episode. It sets how far the fingers must loosen before the stick slides, and how soon they must close again to stop it.",
    also: "1,000 sticks, 22–32 cm long; mass 50–250 g (log-uniform) per episode. All six sticks here weigh 100 g.",
  },
  handover: {
    same: "Same closing command",
    different: "different finger gains and delay",
    speed: 0.1,
    y: 71,
    items: zip(
      [12.5, 27.4, 42.3, 57.4, 72.5, 87.6],
      (
        [
          ["1.30", 0, 83, 1.33],
          ["1.18", 0, 86, 1.36],
          ["1.06", 1, 105, 1.55],
          ["0.94", 2, 125, 1.75],
          ["0.82", 3, 147, 1.97],
          ["0.70", 3, 153, 2.03],
        ] as const
      ).map(([s, d, ms, at]) => ({
        value: `×${s}`,
        result: `${ms} ms`,
        at,
        detail: `Gains ×${s}, delay ${d} step${d === 1 ? "" : "s"}: the index knuckle reaches 90% of its target ${ms} ms after the command.`,
      })),
    ),
    axes: [
      {
        name: "Finger gains",
        unit: "",
        axis: [0.65, 1.35],
        scale: "linear",
        train: [0.7, 1.3],
        labels: { train: "×0.7–1.3" },
        values: [1.3, 1.18, 1.06, 0.94, 0.82, 0.7],
      },
      {
        name: "Hand action delay",
        unit: "steps",
        axis: [-0.25, 3.25],
        scale: "linear",
        train: [0, 3],
        labels: { train: "0–3 control steps (up to 50 ms)" },
        values: [0, 0, 1, 2, 3, 3],
      },
    ],
    note: "Each hand draws its own PD gains (stiffness ×s, damping ×√s) and action delay every episode, so the two hands never respond alike. The labels give the time to reach 90% of the commanded angle.",
    also: "100 objects of 40–300 g; the tests use four unseen shape families.",
  },
  "peg-insertion": {
    same: "Same 1.25 mm misalignment",
    different: "different clearance",
    y: 72,
    items: zip(
      [12.1, 27.2, 42.3, 57.8, 72.8, 87.9],
      (["1.00", "1.08", "1.16", "1.33", "1.43", "1.48"] as const).map(
        (c, i) => ({
          value: c,
          unit: "mm",
          result: i < 3 ? "blocked" : "drops in",
          short: i < 3 ? "blocked" : "in",
          at: i < 3 ? 0.95 : 1.5,
          bad: i < 3,
          good: i >= 3,
          detail:
            i < 3
              ? `${c} mm per side is less than the 1.25 mm offset: the peg lands on the rim.`
              : `${c} mm per side is more than the 1.25 mm offset: the peg slides in.`,
        }),
      ),
    ),
    axes: [
      {
        name: "Clearance per side",
        unit: "mm",
        axis: [0.2, 1.7],
        scale: "linear",
        train: [1, 1.5],
        ood: [0.3, 1],
        labels: { train: "1.0–1.5 mm", ood: "0.3–1.0 mm" },
        values: [1, 1.08, 1.16, 1.33, 1.43, 1.48],
      },
    ],
    note: "All six pegs come down 1.25 mm off center. Whether one drops in or lands on the rim depends only on its clearance, so the policy has to feel for the hole. The white band marks the hole's depth.",
    also: "1,000 convex pegs; hole depth 10–20 mm and offset up to ±12.5 mm; mass 30–120 g; friction 0.3–0.8.",
  },
  "gear-assembly": {
    same: "Same sweep",
    different: "different shaft offset",
    y: 70,
    items: zip(
      [14.5, 28.4, 42.6, 57.4, 71.6, 85.5],
      (
        [
          [14, "2.0", 1.2],
          [16, "4.6", 1.5],
          [18, "7.2", 1.8],
          [20, "9.8", 2.1],
          [22, "12.4", 2.4],
          [24, "15.0", 2.7],
        ] as const
      ).map(([teeth, d, t]) => ({
        value: d,
        unit: "mm",
        result: `found in ${t} s`,
        short: `${t} s`,
        at: t + 0.35,
        detail: `${teeth}-tooth gear, shaft ${d} mm from the bore's edge: the gear drops onto it after ${t} s.`,
      })),
    ),
    axes: [
      {
        name: "Shaft offset",
        unit: "mm",
        axis: [0, 23],
        scale: "linear",
        train: [2, 15],
        ood: [15, 22],
        labels: { train: "2–15 mm", ood: "15–22 mm" },
        values: [2, 4.6, 7.2, 9.8, 12.4, 15],
      },
    ],
    note: "The shaft is hidden under the gear, 2–15 mm from the edge of the bore. Pressed lightly and swept at 10 mm/s, each gear drops only when its bore passes over the shaft.",
    also: "1,000 gears (14–24 teeth, bore clearance 0.3–1.0 mm); shaft 5–15 mm below; mass 40–150 g; friction ×0.5–1.0.",
  },
  tongs: {
    same: "Same squeeze",
    different: "different hinge stiffness",
    y: 79,
    items: zip(
      [7.6, 23, 38.5, 54, 69.5, 84.8],
      (
        [
          ["0.47", 100],
          ["0.77", 91],
          ["0.95", 58],
          ["1.40", 50],
          ["1.42", 36],
          ["2.19", 10],
        ] as const
      ).map(([k, c]) => ({
        value: k,
        unit: "N·m/rad",
        result: `closes ${c}%`,
        short: `${c}%`,
        at: 1.6,
        detail: `Hinge stiffness ${k} N·m/rad: a 4 N squeeze closes ${c === 100 ? "these tongs fully" : `these tongs ${c}% of the way`}.`,
      })),
    ),
    axes: [
      {
        name: "Hinge stiffness",
        unit: "N·m/rad",
        axis: [0.125, 4.7],
        scale: "log",
        train: [0.146, 3.99],
        labels: { train: "0.15–4.0 N·m/rad", ood: "spring ×2" },
        values: [0.468, 0.766, 0.948, 1.397, 1.425, 2.186],
      },
    ],
    note: "Every design has its own spring and preload, and each reset rescales them, together with hinge friction, by ×0.75–1.33. The same 4 N squeeze shuts one pair of tongs and hardly moves another.",
    also: "100 tongs, 17–32 cm, 40–190 g, rest opening 12–30°; surface friction ×0.7–1.3.",
  },
  syringe: {
    same: "Same force",
    different: "different plunger friction",
    y: 83,
    items: zip(
      [20.5, 32.3, 44.1, 55.9, 67.6, 79.4],
      (
        [
          ["1.1", 1.13],
          ["1.6", 1.43],
          ["2.1", 1.67],
          ["2.6", 1.87],
          ["3.1", 2.13],
          ["3.6", 2.43],
        ] as const
      ).map(([f, t], i) => ({
        value: f,
        unit: "N",
        result: `after ${t.toFixed(1)} s`,
        short: `${t.toFixed(1)} s`,
        at: t,
        detail: `Plunger friction ${f} N: it breaks loose ${t.toFixed(1)} s into the clip${i === 5 ? " and gets only halfway" : " and empties the barrel"}.`,
      })),
    ),
    axes: [
      {
        name: "Plunger friction",
        unit: "N",
        axis: [0.33, 6.2],
        scale: "log",
        train: [0.384, 5.31],
        labels: { train: "0.4–5.3 N", ood: "friction ×3" },
        values: [1.1, 1.61, 2.06, 2.59, 3.06, 3.61],
      },
    ],
    note: "The push ramps up to 4 N on all six plungers. Each syringe has its own friction (0.5–4 N), rescaled by ×0.75–1.33 at every reset, so each breaks loose at a different moment.",
    also: "100 syringes, barrels 20–32 mm wide; plunger travel 15–40 mm; damping 5–60 N·s/m.",
  },
  "fragile-shell": {
    same: "Same press",
    different: "different breaking force",
    y: 76,
    stress: true,
    items: zip(
      [12, 27.9, 42.6, 56.1, 72.5, 88.5],
      (
        [
          ["3.4", "3.5", 1.81],
          ["4.7", "4.8", 2.28],
          ["5.8", "6.1", 2.72],
          ["10.1", "", 3.7],
          ["13.6", "", 3.7],
          ["19.2", "", 3.7],
        ] as const
      ).map(([bf, f, at]) => ({
        value: bf,
        unit: "N",
        result: f ? `cracks at ${f} N` : "holds 8 N",
        short: f ? "cracks" : "holds",
        at,
        bad: Boolean(f),
        good: !f,
        detail: f
          ? `Breaking force ${bf} N: under this press the shell cracks at ${f} N.`
          : `Breaking force ${bf} N: the shell survives the full 8 N.`,
      })),
    ),
    axes: [
      {
        name: "Breaking force",
        unit: "N",
        axis: [2.6, 23],
        scale: "log",
        train: [3, 20],
        labels: { train: "3–20 N", ood: "strength ×0.8" },
        values: [3.41, 4.73, 5.77, 10.12, 13.61, 19.17],
      },
    ],
    chip: "unobserved by the policy",
    note: "The color shows the simulated stress as a share of each shell's strength; at 100% it breaks. On top of the breaking force, every episode rescales strength by ×0.83–1.2, so a safe grip on one shell crushes another.",
    also: "1,008 eggshell and glass shells in 12 families; mass ×1/1.15–1.15 and friction 0.4–0.8 per episode.",
  },
  "texture-id": {
    same: "Same cylinder",
    different: "different surface texture",
    y: 77,
    dark: true,
    items: zip(
      [15.4, 38.5, 61.4, 83.9],
      [
        {
          value: "Smooth",
          detail: "Smooth: no relief, one even contact across the fingertip.",
        },
        { value: "Ribbed", detail: "Ribbed: vertical ribs, 2 mm high." },
        { value: "Ringed", detail: "Ringed: horizontal rings, 2 mm high." },
        {
          value: "Grid",
          detail: "Grid: ribs and rings together, 2 mm high.",
        },
      ],
    ),
    axes: [
      {
        name: "Relief height",
        unit: "mm",
        axis: [0.8, 2.5],
        scale: "linear",
        train: [1.7, 2.3],
        ood: 1,
        labels: { train: "1.7–2.3 mm", ood: "1.0 mm" },
        values: [undefined, 2, 2, 2],
      },
    ],
    note: "The four classes share one shape and color and differ only in their relief, shown here at its nominal 2 mm. The tests halve it to 1 mm, leaving less to feel.",
    also: "24 cylinder pairs, 44–54 mm wide; mass 50–200 g (log-uniform) and friction 0.6–1.0 per cylinder.",
  },
};
