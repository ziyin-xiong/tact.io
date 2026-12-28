// Results shown by <ResultsExplorer>. Every number is copied from the arXiv paper
// (cvpr_overleaf/sec/arxiv/5_exp.tex and suppl.tex); the table each view comes from is named on it.
// A value is a mean, [mean, std] over training seeds, or null when the paper does not report it.

import flatEncoder from "../assets/encoders/flat.webp";
import pointLinkEncoder from "../assets/encoders/point-link.webp";
import setHandEncoder from "../assets/encoders/set-hand.webp";
import spatioTemporalEncoder from "../assets/encoders/spatio-temporal.webp";

export type Value = number | [number, number] | null;

export type ModeId = "dynamic" | "coordination" | "assembly" | "fragile" | "tools" | "identification";

// Interaction-mode colours of the teaser figure (bands around the radar and the task strip).
export const MODES: Record<ModeId, { name: string; band: string; text: string }> = {
  dynamic: { name: "Dynamic", band: "#e8a33d", text: "#9a6514" },
  coordination: { name: "Coordination", band: "#7a9cc6", text: "#3f5f8a" },
  assembly: { name: "Assembly", band: "#6a9f58", text: "#3d6a2f" },
  fragile: { name: "Fragile", band: "#b07aa1", text: "#7d4a70" },
  tools: { name: "Articulated tools", band: "#c0504d", text: "#8f2f2c" },
  identification: { name: "Identification", band: "#8c8c8c", text: "#5a5a5a" },
};

export const COLORS = {
  touch: "#d55e00",
  touchDepth: "#e69f00",
  obj: "#0072b2",
  proprio: "#9b4f9b",
  vision: "#009e73",
  gray: "#8c959f",
};

// Softer fills for the bars, one per data colour (same hue, lighter and less saturated).
// Lines (radar, teacher ticks, dashed outlines) keep the paper's colours above.
export const SOFT: Record<string, string> = {
  [COLORS.touch]: "#f0a27c",
  [COLORS.touchDepth]: "#f1c681",
  [COLORS.obj]: "#82afd6",
  [COLORS.proprio]: "#bb9ad0",
  [COLORS.vision]: "#8ccbb2",
  [COLORS.gray]: "#b6bdc7",
  "#eeb27f": "#f7d2b6",
  "#97420b": "#cf8762",
  "#8a96a3": "#bcc4cf",
  "#66727f": "#9ba5b3",
  "#46515d": "#7d8898",
};

export type Unit = "%" | "goals/min" | "R²";

export type TaskDef = {
  id: string;
  name: string;
  short: string;
  mode: ModeId;
  unit: Unit;
  // Axis maximum, in the task's unit. The radar draws sqrt(value / max).
  max: number;
};

// solid: final policy. light: an intermediate stage (DAgger). outline: a teacher (dashed, like the radar).
// hatch: the same policy with a corrupted input. color2 makes a two-colour striped bar (Touch + Obj. teacher).
export type BarStyle = "solid" | "light" | "outline" | "hatch";

export type SeriesDef = {
  id: string;
  label: string;
  short?: string;
  group?: string;
  color: string;
  color2?: string;
  style?: BarStyle;
};

export type RadarSeriesDef = {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  fill?: boolean;
};

export type ViewDef = {
  id: string;
  label: string;
  kind: "main" | "ablation";
  title: string;
  caption: string;
  tasks: string[];
  series: SeriesDef[];
  // Series drawn in the all-task view, and teacher values drawn there as dashed ticks.
  overview: string[];
  markers?: string[];
  values: Record<string, Record<string, Value>>;
  // In-distribution values drawn as dashed outlines behind out-of-distribution bars, with paper-reported retention.
  reference?: Record<string, Record<string, number>>;
  retention?: Record<string, Record<string, number>>;
  // Axis overrides for this view (e.g. R² from 0 to 1, or Baoding's shorter-hold setting).
  scale?: { unit?: Unit; max?: number; perTask?: Record<string, { unit: Unit; max: number }> };
  // Radar of this view; without one the radar keeps the block's first view and dims the tasks this view lacks.
  radar?: {
    series: RadarSeriesDef[];
    // Teacher-student pairs whose gap is shaded, [teacher, student, colour].
    gaps?: [string, string, string][];
    // Series compared for the value printed at the rim (the best one, in its colour).
    rim: string[];
  };
  // Radar drawn as one radial bar per overview series inside each covered task's slice, on this view's scale.
  radarBars?: { legend: string };
  notes?: Record<string, string>;
  // Picture cards under the bars that explain the compared methods. `series` gives the card its bar colour.
  guide?: {
    title: string;
    items: { series: string; name: string; image: string; key: string; text: string }[];
  };
  digits?: number;
  // Text for a missing value in the all-task list (default: "not evaluated").
  naLabel?: string;
};

export type BlockDef = {
  id: string;
  label: string;
  tasks: TaskDef[];
  views: ViewDef[];
};

const pct = (id: string, name: string, short: string, mode: ModeId): TaskDef => ({
  id,
  name,
  short,
  mode,
  unit: "%",
  max: 100,
});

/* ------------------------------------------------------------------ */
/* Block 1: policies trained from scratch with RL (touch vs. proprio)  */
/* ------------------------------------------------------------------ */

const scratchTasks: TaskDef[] = [
  { id: "baoding", name: "Baoding", short: "Baoding", mode: "dynamic", unit: "goals/min", max: 200 },
  pct("toss", "Toss", "Toss", "dynamic"),
  pct("slide", "Stick Slide", "Slide", "dynamic"),
  pct("handover", "Handover", "Handover", "coordination"),
  pct("peg", "Peg Insertion", "Peg", "assembly"),
  pct("gear", "Gear Assembly", "Gear", "assembly"),
  pct("shell", "Fragile Shell", "Shell", "fragile"),
  pct("syringe", "Syringe", "Syringe", "tools"),
  pct("tongs", "Tongs", "Tongs", "tools"),
  pct("texture", "Texture ID", "Texture", "identification"),
];
const allScratch = scratchTasks.map((t) => t.id);

// Table 1 (sensing results). T: the better touch format, drawn on the radar as in the teaser.
const scratchId: Record<string, Record<string, Value>> = {
  baoding: { P: [4.3, 1.0], D: [176.7, 15.7], F: [156.4, 14.0], V: 119.0, T: 176.7 },
  toss: { P: [93.3, 1.3], D: [98.4, 0.5], F: [98.5, 0.5], V: 76.0, T: 98.5 },
  slide: { P: [70.3, 4.2], D: [78.9, 19.8], F: [81.4, 6.3], V: 54.9, T: 81.4 },
  handover: { P: [97.5, 1.0], D: [94.3, 4.5], F: [46.8, 0.8], V: 47.5, T: 94.3 },
  peg: { P: [55.3, 8.7], D: [87.8, 2.7], F: [90.6, 0.3], V: 88.2, T: 90.6 },
  gear: { P: [90.1, 0.3], D: [99.7, 0.1], F: [99.7, 0.1], V: null, T: 99.7 },
  shell: { P: [61.8, 7.8], D: [79.6, 4.0], F: [86.5, 2.8], V: 21.5, T: 86.5 },
  syringe: { P: [2.1, 3.0], D: [52.4, 2.0], F: null, V: null, T: 52.4 },
  tongs: { P: [9.2, 12.6], D: [56.2, 9.5], F: null, V: null, T: 56.2 },
  texture: { P: [0.4, 0.5], D: [83.9, 2.3], F: [84.2, 0.6], V: null, T: 84.2 },
};

// Touch format used for each task in the OOD and input-swap evaluations (Tables 5 and S-scramble).
const touchFormat: Record<string, "D" | "F"> = {
  baoding: "D",
  toss: "F",
  slide: "F",
  handover: "D",
  peg: "F",
  gear: "F",
  shell: "F",
  syringe: "D",
  tongs: "D",
  texture: "F",
};

const formatNote = (id: string) =>
  `Touch policy: ${touchFormat[id] === "D" ? "contact depth (D)" : "contact force (F)"}.`;

const oodFactor: Record<string, string> = {
  baoding: "Ball radius 24.2–25 mm (training: 16–24 mm).",
  toss: "Object mass 0.20–0.30 kg (training: 0.03–0.20 kg).",
  slide: "Stick friction 0.05–0.25 (training: 0.3–1.5).",
  handover: "Four unseen shape families: L-bars, T-bars, dumbbells, rulers (training: eight other families).",
  peg: "Clearance 0.3–1.0 mm (training: 1.0–1.5 mm).",
  gear: "Shaft offset 15–22 mm (training: 2–15 mm).",
  shell: "Break strength ×0.8 (training: ×0.83–1.2).",
  syringe: "Plunger friction ×3 (training: ×0.75–1.33).",
  tongs: "Hinge stiffness ×2 (training: ×0.75–1.33).",
  texture: "Relief height 1.0 mm (training: 1.7–2.3 mm).",
};

const refinedPrlNote =
  "P-RL here receives the same three-goal refinement and budget as the students (the paper's †).";

const scratchBlock: BlockDef = {
  id: "scratch",
  label: "Touch vs. proprioception",
  tasks: scratchTasks,
  views: [
    {
      id: "id",
      label: "ID",
      kind: "main",
      title: "Touch helps most where contact is hard to infer from joints",
      caption:
        "Policies trained from scratch with RL, differing only in what the actor observes. Mean ± std over two training seeds (Vision: one seed); 4,096 evaluation episodes each.",
      tasks: allScratch,
      series: [
        { id: "P", label: "Proprioception (P)", short: "P", group: "Proprio", color: COLORS.proprio },
        { id: "D", label: "Touch: contact depth (D)", short: "D", group: "Touch", color: COLORS.touchDepth },
        { id: "F", label: "Touch: contact force (F)", short: "F", group: "Touch", color: COLORS.touch },
        { id: "V", label: "Vision: wrist RGB-D (V)", short: "V", group: "Vision", color: COLORS.vision },
      ],
      overview: ["P", "D", "F", "V"],
      values: scratchId,
      radar: {
        series: [
          { id: "T", label: "Touch (better of D / F)", color: COLORS.touch, fill: true },
          { id: "P", label: "Proprio", color: COLORS.proprio, fill: true },
        ],
        rim: ["P", "T"],
      },
      notes: {
        handover:
          "Each F seed and the V policy learn only one transfer direction, so they succeed about half the time when the giving hand is random.",
        tongs: "Force (F) and vision (V) were not evaluated on the articulated tools.",
        syringe: "Force (F) and vision (V) were not evaluated on the articulated tools.",
        gear: "Vision (V) was not evaluated on this task.",
        texture: "Vision (V) was not evaluated on this task.",
      },
    },
    {
      id: "ood",
      label: "OOD",
      kind: "main",
      title: "Touch keeps its lead when one factor leaves the training range",
      caption:
        "Each task draws one factor from outside its training range. Dashed outlines: in-distribution result; percentage: retention (OOD / ID). Mean ± std over two training seeds.",
      tasks: allScratch,
      series: [
        { id: "P", label: "Proprioception (P-RL)", short: "P-RL", group: "Proprio", color: COLORS.proprio },
        { id: "T", label: "Touch", short: "Touch", group: "Touch", color: COLORS.touch },
      ],
      overview: ["P", "T"],
      values: {
        baoding: { P: [2.1, 0.6], T: [126.5, 8.5] },
        toss: { P: [93.3, 2.6], T: [96.4, 1.8] },
        slide: { P: [63.8, 5.7], T: [78.6, 6.5] },
        handover: { P: [61.3, 4.8], T: [60.9, 2.6] },
        peg: { P: [46.4, 12.2], T: [87.2, 0.4] },
        gear: { P: [85.8, 1.7], T: [99.5, 0.3] },
        shell: { P: [59.7, 7.2], T: [84.5, 2.2] },
        syringe: { P: [17.9, 25.3], T: [37.6, 1.5] },
        tongs: { P: [28.8, 1.8], T: [51.8, 7.1] },
        texture: { P: [0.4, 0.5], T: [81.6, 0.4] },
      },
      reference: {
        baoding: { P: 4.3, T: 176.7 },
        toss: { P: 93.3, T: 98.5 },
        slide: { P: 70.3, T: 81.4 },
        handover: { P: 97.5, T: 94.3 },
        peg: { P: 55.3, T: 90.6 },
        gear: { P: 90.1, T: 99.7 },
        shell: { P: 61.8, T: 86.5 },
        syringe: { P: 26.8, T: 52.4 },
        tongs: { P: 31.3, T: 56.2 },
        texture: { P: 0.4, T: 84.2 },
      },
      retention: {
        baoding: { P: 49, T: 72 },
        toss: { P: 100, T: 98 },
        slide: { P: 91, T: 97 },
        handover: { P: 63, T: 65 },
        peg: { P: 84, T: 96 },
        gear: { P: 95, T: 100 },
        shell: { P: 96, T: 98 },
        syringe: { P: 67, T: 72 },
        tongs: { P: 92, T: 92 },
        texture: { P: 99, T: 97 },
      },
      radar: {
        series: [
          { id: "T", label: "Touch", color: COLORS.touch, fill: true },
          { id: "P", label: "Proprio (P-RL)", color: COLORS.proprio, fill: true },
        ],
        rim: ["P", "T"],
      },
      notes: Object.fromEntries(
        allScratch.map((id) => [
          id,
          `OOD: ${oodFactor[id]} ${formatNote(id)}${id === "tongs" || id === "syringe" ? ` ${refinedPrlNote}` : ""}`,
        ]),
      ),
    },
    {
      id: "swap",
      label: "Input swap",
      kind: "ablation",
      title: "Swap in another episode's touch, and every tactile policy drops",
      caption:
        "At every control step, one input is replaced by the same input from another environment: realistic, but unrelated to the policy's own episode. Mean ± std over two training seeds (Vision: one seed).",
      tasks: allScratch,
      series: [
        { id: "P", label: "Proprio, own input", short: "Own", group: "Proprio", color: COLORS.proprio },
        { id: "Ps", label: "Proprio, swapped", short: "Swapped", group: "Proprio", color: COLORS.proprio, style: "hatch" },
        { id: "T", label: "Touch, own input", short: "Own", group: "Touch", color: COLORS.touch },
        { id: "Ts", label: "Touch, swapped", short: "Swapped", group: "Touch", color: COLORS.touch, style: "hatch" },
        { id: "V", label: "Vision, own input", short: "Own", group: "Vision", color: COLORS.vision },
        { id: "Vs", label: "Vision, swapped", short: "Swapped", group: "Vision", color: COLORS.vision, style: "hatch" },
      ],
      overview: ["T", "Ts"],
      values: {
        baoding: { P: [4.3, 1.0], Ps: [1.1, 0.6], T: [176.7, 15.7], Ts: [3.0, 0.2], V: 119.0, Vs: 6.7 },
        toss: { P: [93.3, 1.3], Ps: [0.5, 0.1], T: [98.5, 0.5], Ts: [49.0, 3.4], V: 76.0, Vs: null },
        slide: { P: [70.3, 4.2], Ps: [0.1, 0.2], T: [81.4, 6.3], Ts: [12.4, 8.3], V: 54.9, Vs: 9.8 },
        handover: { P: [97.5, 1.0], Ps: [0.0, 0.0], T: [94.3, 4.5], Ts: [61.4, 3.7], V: 47.5, Vs: 30.7 },
        peg: { P: [55.3, 8.7], Ps: [0.3, 0.1], T: [90.6, 0.3], Ts: [20.0, 1.6], V: 88.2, Vs: 17.0 },
        gear: { P: [90.1, 0.3], Ps: [0.0, 0.0], T: [99.7, 0.1], Ts: [65.4, 1.4], V: null, Vs: null },
        shell: { P: [61.8, 7.8], Ps: [0.0, 0.0], T: [86.5, 2.8], Ts: [0.0, 0.1], V: 21.5, Vs: 0.0 },
        syringe: { P: [2.1, 3.0], Ps: [0.0, 0.0], T: [52.4, 2.0], Ts: [0.0, 0.0], V: null, Vs: null },
        tongs: { P: [9.2, 12.6], Ps: [0.0, 0.0], T: [56.2, 9.5], Ts: [6.0, 0.3], V: null, Vs: null },
        texture: { P: [0.4, 0.5], Ps: [0.7, 1.1], T: [84.2, 0.6], Ts: [35.8, 1.5], V: null, Vs: null },
      },
      radar: {
        series: [
          { id: "T", label: "Touch, own input", color: COLORS.touch, fill: true, dashed: true },
          { id: "Ts", label: "Touch, swapped", color: COLORS.gray, fill: true },
        ],
        rim: ["Ts"],
      },
      notes: {
        ...Object.fromEntries(allScratch.map((id) => [id, formatNote(id)])),
        texture: `${formatNote("texture")} Among episodes with a lift, identification accuracy falls from 95.0% to 50.6%, close to the 50% chance level.`,
      },
    },
    {
      id: "encoder",
      label: "Encoder",
      kind: "ablation",
      title: "A flat MLP over ordered taxels, with a 4-frame history, works best",
      caption:
        "Tactile encoders and history lengths. Settings differ from the ID table: Baoding uses a 0.5 s goal hold, Stick Slide uses 7-channel force–torque.",
      tasks: ["baoding", "slide"],
      series: [
        { id: "f1", label: "Flat MLP, 1-frame history", short: "1 frame", group: "Flat MLP", color: "#eeb27f" },
        { id: "f4", label: "Flat MLP, 4-frame history", short: "4 frames", group: "Flat MLP", color: COLORS.touch },
        { id: "f8", label: "Flat MLP, 8-frame history", short: "8 frames", group: "Flat MLP", color: "#97420b" },
        { id: "pl", label: "Point-link encoder", short: "Point-link", group: "Other encoders", color: "#8a96a3" },
        { id: "sh", label: "Set-hand encoder", short: "Set-hand", group: "Other encoders", color: "#66727f" },
        { id: "st", label: "Spatio-temporal encoder", short: "ST", group: "Other encoders", color: "#46515d" },
      ],
      overview: ["f1", "f4", "f8", "pl", "sh", "st"],
      values: {
        baoding: { f1: 20.8, f4: 24.0, f8: 14.2, pl: 10.8, sh: 3.8, st: 2.2 },
        slide: { f1: 84.8, f4: 86.5, f8: 79.8, pl: 85.2, sh: 83.2, st: 82.2 },
      },
      scale: { perTask: { baoding: { unit: "goals/min", max: 30 } } },
      notes: {
        baoding: "Depth touch (D) with a 0.5 s goal hold, hence lower goals/min than in the ID table.",
        slide: "Seven-channel force–torque touch (F₇).",
      },
      radarBars: { legend: "One radial bar per encoder, colored as in the chart" },
      // Structures: suppl. Sec. C and its encoder schematic; the renders are that figure's.
      guide: {
        title: "What each encoder knows about touch location",
        items: [
          { series: "f4", name: "Flat MLP", image: flatEncoder.src, key: "Taxel index", text: "Reads all taxels in a fixed order" },
          { series: "pl", name: "Point-link", image: pointLinkEncoder.src, key: "Link + position", text: "Adds taxel positions and normals, pools per link" },
          { series: "sh", name: "Set-hand", image: setHandEncoder.src, key: "No location", text: "Pools all taxels together" },
          { series: "st", name: "Spatio-temporal", image: spatioTemporalEncoder.src, key: "3D taxel pose", text: "Attends across links and time" },
        ],
      },
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Block 2: teacher-student transfer to proprioceptive control         */
/* ------------------------------------------------------------------ */

const transferTasks: TaskDef[] = [
  { id: "baoding", name: "Baoding", short: "Baoding", mode: "dynamic", unit: "goals/min", max: 210 },
  pct("slide", "Stick Slide", "Slide", "dynamic"),
  pct("peg", "Peg Insertion", "Peg", "assembly"),
  pct("gear", "Gear Assembly", "Gear", "assembly"),
  pct("shell", "Fragile Shell", "Shell", "fragile"),
  pct("syringe", "Syringe", "Syringe", "tools"),
  pct("tongs", "Tongs", "Tongs", "tools"),
  pct("texture", "Texture ID", "Texture", "identification"),
];
const allTransfer = transferTasks.map((t) => t.id);

const teacherStudentSeries = (objLabel: string): SeriesDef[] => [
  { id: "TT", label: "Touch teacher", short: "Teacher", group: "Touch → P (TACT)", color: COLORS.touch, style: "outline" },
  { id: "TD", label: "Touch → P after DAgger", short: "DAgger", group: "Touch → P (TACT)", color: COLORS.touch, style: "light" },
  { id: "TR", label: "Touch → P after RL refinement", short: "+RL", group: "Touch → P (TACT)", color: COLORS.touch },
  { id: "OT", label: objLabel, short: "Teacher", group: "Obj. → P", color: COLORS.obj, style: "outline" },
  { id: "OD", label: "Obj. → P after DAgger", short: "DAgger", group: "Obj. → P", color: COLORS.obj, style: "light" },
  { id: "OR", label: "Obj. → P after RL refinement", short: "+RL", group: "Obj. → P", color: COLORS.obj },
];

const prlSeries: SeriesDef = {
  id: "PRL",
  label: "Direct proprioceptive RL (P-RL)",
  short: "P-RL",
  group: "Direct RL",
  color: COLORS.proprio,
};

const transferRadar = {
  series: [
    { id: "PRL", label: "P-RL", color: COLORS.proprio },
    { id: "OT", label: "Obj. teacher", color: COLORS.obj, dashed: true },
    { id: "TT", label: "Touch teacher", color: COLORS.touch, dashed: true },
    { id: "OR", label: "Obj. → P student", color: COLORS.obj },
    { id: "TR", label: "Touch → P student (TACT)", color: COLORS.touch },
  ],
  gaps: [
    ["OT", "OR", COLORS.obj],
    ["TT", "TR", COLORS.touch],
  ] as [string, string, string][],
  rim: ["TR", "OR", "PRL"],
};

const transferBlock: BlockDef = {
  id: "transfer",
  label: "Teacher–student transfer",
  tasks: transferTasks,
  views: [
    {
      id: "id",
      label: "ID",
      kind: "main",
      title: "Touch-taught students beat direct proprioceptive RL on all eight tasks",
      caption:
        "Proprioception-only students distilled with DAgger from a tactile or an object-state teacher, then refined with RL, with matched procedures and budgets. Ticks: teachers. Mean ± std over two training seeds.",
      tasks: allTransfer,
      series: [prlSeries, ...teacherStudentSeries("Obj. teacher")],
      overview: ["PRL", "TR", "OR"],
      markers: ["TT", "OT"],
      values: {
        baoding: { PRL: [4.3, 1.0], TT: [176.7, 15.7], OT: [201.4, 3.5], TD: [101.7, 29.3], TR: [173.9, 8.0], OD: [108.2, 18.1], OR: [178.6, 2.2] },
        slide: { PRL: [70.3, 4.2], TT: [81.4, 6.3], OT: [87.9, 1.5], TD: [64.3, 17.8], TR: [76.7, 14.3], OD: [66.3, 0.2], OR: [86.7, 2.6] },
        peg: { PRL: [55.3, 8.7], TT: [90.6, 0.3], OT: [97.5, 1.0], TD: [71.7, 6.5], TR: [86.9, 3.2], OD: [21.5, 5.0], OR: [72.3, 3.7] },
        gear: { PRL: [90.1, 0.3], TT: [99.7, 0.1], OT: [99.8, 0.1], TD: [98.7, 0.9], TR: [99.5, 0.1], OD: [94.0, 2.1], OR: [96.1, 1.4] },
        shell: { PRL: [61.8, 7.8], TT: [86.5, 2.8], OT: [98.1, 0.2], TD: [33.4, 1.6], TR: [71.0, 0.1], OD: [0.8, 0.5], OR: [65.0, 0.8] },
        syringe: { PRL: [26.8, 37.9], TT: [52.4, 2.0], OT: [97.4, 0.6], TD: [42.9, 1.6], TR: [70.3, 1.2], OD: [4.6, 0.9], OR: [21.4, 4.2] },
        tongs: { PRL: [31.3, 2.2], TT: [56.2, 9.5], OT: [86.3, 1.0], TD: [54.6, 2.4], TR: [65.0, 2.1], OD: [16.0, 0.3], OR: [9.8, 0.1] },
        texture: { PRL: [0.4, 0.5], TT: [84.2, 0.6], OT: [94.5, 0.8], TD: [55.1, 4.4], TR: [57.5, 0.1], OD: [55.2, 10.7], OR: [49.6, 19.4] },
      },
      radar: transferRadar,
      notes: {
        tongs: refinedPrlNote,
        syringe: refinedPrlNote,
        texture:
          "Given a lift, the Touch → P student picks the commanded texture 81% of the time (teacher: 95%; chance: 50%); more of its episodes end without a lift.",
      },
    },
    {
      id: "ood",
      label: "OOD",
      kind: "main",
      title: "The transfer advantage persists under distribution shift",
      caption:
        "The same policies with one factor outside its training range. Dashed outlines: in-distribution result; percentage: retention (OOD / ID). Tick: touch teacher. Mean ± std over two training seeds.",
      tasks: allTransfer,
      series: [
        prlSeries,
        { id: "TT", label: "Touch teacher", short: "Teacher", group: "Touch → P (TACT)", color: COLORS.touch, style: "outline" },
        { id: "TR", label: "Touch → P (TACT)", short: "Student", group: "Touch → P (TACT)", color: COLORS.touch },
        { id: "OR", label: "Obj. → P", short: "Student", group: "Obj. → P", color: COLORS.obj },
      ],
      overview: ["PRL", "TR", "OR"],
      markers: ["TT"],
      values: {
        baoding: { PRL: [2.1, 0.6], TT: [126.5, 8.5], TR: [107.4, 4.7], OR: [106.7, 19.4] },
        slide: { PRL: [63.8, 5.7], TT: [78.6, 6.5], TR: [66.2, 8.4], OR: [73.1, 3.6] },
        peg: { PRL: [46.4, 12.2], TT: [87.2, 0.4], TR: [82.6, 5.3], OR: [67.2, 0.7] },
        gear: { PRL: [85.8, 1.7], TT: [99.5, 0.3], TR: [99.5, 0.2], OR: [95.9, 3.1] },
        shell: { PRL: [59.7, 7.2], TT: [84.5, 2.2], TR: [69.1, 1.3], OR: [61.7, 0.5] },
        syringe: { PRL: [17.9, 25.3], TT: [37.6, 1.5], TR: [50.3, 3.1], OR: [13.8, 5.3] },
        tongs: { PRL: [28.8, 1.8], TT: [51.8, 7.1], TR: [53.5, 2.9], OR: [5.1, 0.8] },
        texture: { PRL: [0.4, 0.5], TT: [81.6, 0.4], TR: [55.6, 0.2], OR: [49.4, 18.8] },
      },
      reference: {
        baoding: { PRL: 4.3, TT: 176.7, TR: 173.9, OR: 178.6 },
        slide: { PRL: 70.3, TT: 81.4, TR: 76.7, OR: 86.7 },
        peg: { PRL: 55.3, TT: 90.6, TR: 86.9, OR: 72.3 },
        gear: { PRL: 90.1, TT: 99.7, TR: 99.5, OR: 96.1 },
        shell: { PRL: 61.8, TT: 86.5, TR: 71.0, OR: 65.0 },
        syringe: { PRL: 26.8, TT: 52.4, TR: 70.3, OR: 21.4 },
        tongs: { PRL: 31.3, TT: 56.2, TR: 65.0, OR: 9.8 },
        texture: { PRL: 0.4, TT: 84.2, TR: 57.5, OR: 49.6 },
      },
      retention: {
        baoding: { PRL: 49, TT: 72, TR: 62, OR: 60 },
        slide: { PRL: 91, TT: 97, TR: 86, OR: 84 },
        peg: { PRL: 84, TT: 96, TR: 95, OR: 93 },
        gear: { PRL: 95, TT: 100, TR: 100, OR: 100 },
        shell: { PRL: 96, TT: 98, TR: 97, OR: 95 },
        syringe: { PRL: 67, TT: 72, TR: 72, OR: 64 },
        tongs: { PRL: 92, TT: 92, TR: 82, OR: 52 },
        texture: { PRL: 99, TT: 97, TR: 97, OR: 100 },
      },
      radar: {
        series: [
          { id: "PRL", label: "P-RL", color: COLORS.proprio },
          { id: "TT", label: "Touch teacher", color: COLORS.touch, dashed: true },
          { id: "OR", label: "Obj. → P student", color: COLORS.obj },
          { id: "TR", label: "Touch → P student (TACT)", color: COLORS.touch },
        ],
        gaps: [["TT", "TR", COLORS.touch]],
        rim: ["TR", "OR", "PRL"],
      },
      notes: Object.fromEntries(
        allTransfer.map((id) => [
          id,
          `OOD: ${oodFactor[id]}${id === "tongs" || id === "syringe" ? ` ${refinedPrlNote}` : ""}`,
        ]),
      ),
    },
    {
      id: "matched",
      label: "Matched teachers",
      kind: "ablation",
      title: "With success-matched teachers, touch still transfers better on 7 of 8 tasks",
      caption:
        "Object-state teachers retrained to match the tactile teachers' success, so only what the teacher observes differs. Same student protocol. Ticks: teachers. Mean ± std over two training seeds.",
      tasks: allTransfer,
      series: teacherStudentSeries("Obj. teacher (success-matched)"),
      overview: ["TR", "OR"],
      markers: ["TT", "OT"],
      values: {
        baoding: { TT: [176.7, 15.7], OT: [181.6, 3.6], TD: [101.7, 29.3], TR: [173.9, 8.0], OD: [98.8, 20.9], OR: [162.9, 7.3] },
        slide: { TT: [81.4, 6.3], OT: [82.7, 6.3], TD: [64.3, 17.8], TR: [76.7, 14.3], OD: [57.2, 5.2], OR: [83.5, 6.2] },
        peg: { TT: [90.6, 0.3], OT: [91.5, 1.9], TD: [71.7, 6.5], TR: [86.9, 3.2], OD: [28.1, 7.3], OR: [62.3, 7.1] },
        gear: { TT: [99.7, 0.1], OT: [99.8, 0.1], TD: [98.7, 0.9], TR: [99.5, 0.1], OD: [94.0, 2.1], OR: [96.1, 1.4] },
        shell: { TT: [86.5, 2.8], OT: [87.2, 7.0], TD: [33.4, 1.6], TR: [71.0, 0.1], OD: [6.2, 3.7], OR: [64.4, 0.8] },
        syringe: { TT: [52.4, 2.0], OT: [56.0, 3.3], TD: [42.9, 1.6], TR: [70.3, 1.2], OD: [5.6, 2.7], OR: [26.1, 2.7] },
        tongs: { TT: [56.2, 9.5], OT: [60.6, 2.1], TD: [54.6, 2.4], TR: [65.0, 2.1], OD: [3.9, 2.5], OR: [14.0, 1.8] },
        texture: { TT: [84.2, 0.6], OT: [86.4, 7.5], TD: [55.1, 4.4], TR: [57.5, 0.1], OD: [48.3, 1.2], OR: [51.8, 27.8] },
      },
      radar: {
        series: [
          { id: "OT", label: "Obj. teacher (matched)", color: COLORS.obj, dashed: true },
          { id: "TT", label: "Touch teacher", color: COLORS.touch, dashed: true },
          { id: "OR", label: "Obj. → P student", color: COLORS.obj },
          { id: "TR", label: "Touch → P student (TACT)", color: COLORS.touch },
        ],
        gaps: [
          ["OT", "OR", COLORS.obj],
          ["TT", "TR", COLORS.touch],
        ],
        rim: ["TR", "OR"],
      },
      notes: {
        gear: "The Gear teachers already match, so this row repeats the ID result.",
        slide: "Stick Slide is the one task where the object-state student ends ahead (83.5% vs. 76.7%).",
      },
    },
    {
      id: "inputs",
      label: "Teacher inputs",
      kind: "ablation",
      title: "More privilege, worse students",
      caption:
        "Adding object state to a tactile teacher raises its success but lowers its students'. Refined students follow Touch > Touch + Obj. > Obj. on all three tasks. Mean ± std over two training seeds.",
      tasks: ["peg", "syringe", "tongs"],
      series: [
        { id: "tT", label: "Touch teacher", short: "Touch", group: "Teacher", color: COLORS.touch, style: "outline" },
        { id: "tB", label: "Touch + Obj. teacher", short: "T + O", group: "Teacher", color: COLORS.touch, color2: COLORS.obj, style: "outline" },
        { id: "tO", label: "Obj. teacher", short: "Obj.", group: "Teacher", color: COLORS.obj, style: "outline" },
        { id: "dT", label: "Student of Touch, after DAgger", short: "Touch", group: "DAgger student", color: COLORS.touch, style: "light" },
        { id: "dB", label: "Student of Touch + Obj., after DAgger", short: "T + O", group: "DAgger student", color: COLORS.touch, color2: COLORS.obj, style: "light" },
        { id: "dO", label: "Student of Obj., after DAgger", short: "Obj.", group: "DAgger student", color: COLORS.obj, style: "light" },
        { id: "rT", label: "Student of Touch, after RL refinement", short: "Touch", group: "+RL student", color: COLORS.touch },
        { id: "rB", label: "Student of Touch + Obj., after RL refinement", short: "T + O", group: "+RL student", color: COLORS.touch, color2: COLORS.obj },
        { id: "rO", label: "Student of Obj., after RL refinement", short: "Obj.", group: "+RL student", color: COLORS.obj },
      ],
      overview: ["tT", "tB", "tO", "rT", "rB", "rO"],
      values: {
        peg: { tT: [90.6, 0.3], tB: [96.7, 0.3], tO: [97.5, 1.0], dT: [71.7, 6.5], dB: [42.0, 4.8], dO: [21.5, 5.0], rT: [86.9, 3.2], rB: [79.1, 3.0], rO: [72.3, 3.7] },
        syringe: { tT: [52.4, 2.0], tB: [97.5, 0.6], tO: [97.4, 0.6], dT: [42.9, 1.6], dB: [4.1, 1.3], dO: [4.6, 0.9], rT: [70.3, 1.2], rB: [33.6, 13.1], rO: [21.4, 4.2] },
        tongs: { tT: [56.2, 9.5], tB: [87.8, 2.7], tO: [86.3, 1.0], dT: [54.6, 2.4], dB: [17.0, 4.5], dO: [16.0, 0.3], rT: [65.0, 2.1], rB: [20.0, 0.4], rO: [9.8, 0.1] },
      },
      notes: {
        peg: "Peg Insertion with force touch (F).",
        tongs: "Tongs with depth touch (D).",
        syringe: "Syringe with depth touch (D).",
      },
    },
    {
      id: "predict",
      label: "Predictability",
      kind: "ablation",
      title: "Tactile teachers' actions are easier to predict from proprioception",
      caption:
        "Held-out R² of recurrent predictors that estimate each teacher's actions from the student's proprioceptive history: how much of the teacher a student can imitate. Mean of two predictor seeds.",
      tasks: allTransfer,
      series: [
        { id: "aT", label: "Touch teacher, arm actions", short: "Touch", group: "Arm", color: COLORS.touch },
        { id: "aO", label: "Obj. teacher, arm actions", short: "Obj.", group: "Arm", color: COLORS.obj },
        { id: "hT", label: "Touch teacher, hand actions", short: "Touch", group: "Hand", color: COLORS.touch, style: "light" },
        { id: "hO", label: "Obj. teacher, hand actions", short: "Obj.", group: "Hand", color: COLORS.obj, style: "light" },
        { id: "kaT", label: "Touch teacher, arm, key phase", short: "Touch", group: "Arm · key phase", color: COLORS.touch, style: "hatch" },
        { id: "kaO", label: "Obj. teacher, arm, key phase", short: "Obj.", group: "Arm · key phase", color: COLORS.obj, style: "hatch" },
        { id: "khT", label: "Touch teacher, hand, key phase", short: "Touch", group: "Hand · key phase", color: COLORS.touch, style: "hatch" },
        { id: "khO", label: "Obj. teacher, hand, key phase", short: "Obj.", group: "Hand · key phase", color: COLORS.obj, style: "hatch" },
      ],
      overview: ["aT", "aO", "hT", "hO"],
      values: {
        baoding: { aT: null, aO: null, hT: 0.89, hO: 0.89, kaT: null, kaO: null, khT: null, khO: null },
        slide: { aT: null, aO: null, hT: 0.76, hO: 0.8, kaT: null, kaO: null, khT: null, khO: null },
        peg: { aT: 0.58, aO: 0.35, hT: 0.7, hO: 0.71, kaT: 0.6, kaO: 0.29, khT: 0.72, khO: 0.67 },
        gear: { aT: 0.7, aO: 0.59, hT: 0.87, hO: 0.84, kaT: 0.64, kaO: 0.36, khT: 0.82, khO: 0.61 },
        shell: { aT: 0.59, aO: 0.49, hT: 0.68, hO: 0.53, kaT: 0.63, kaO: 0.48, khT: 0.67, khO: 0.4 },
        syringe: { aT: 0.73, aO: 0.31, hT: 0.8, hO: 0.43, kaT: 0.5, kaO: 0.25, khT: 0.73, khO: 0.34 },
        tongs: { aT: 0.84, aO: 0.38, hT: 0.88, hO: 0.62, kaT: 0.68, kaO: 0.35, khT: 0.85, khO: 0.51 },
        texture: { aT: 0.89, aO: 0.78, hT: 0.89, hO: 0.88, kaT: 0.82, kaO: 0.62, khT: 0.86, khO: 0.74 },
      },
      scale: { unit: "R²", max: 1 },
      digits: 2,
      naLabel: "n/a: the arm is fixed",
      notes: {
        baoding: "The arm is fixed on Baoding, so only hand actions are predicted. Both teachers are equally predictable, matching the near-tie between their students.",
        slide: "The arm is fixed on Stick Slide, so only hand actions are predicted. The object-state teacher is slightly more predictable here, matching the one task where its student ends ahead.",
        tongs: "Key phase: reaching the articulation goals.",
        syringe: "Key phase: reaching the articulation goals.",
        peg: "Key phase: searching for the hole.",
        gear: "Key phase: searching for the shaft.",
        shell: "Key phase: the lift.",
        texture: "Key phase: contact before lifting.",
      },
    },
  ],
};

export const RESULT_BLOCKS = { scratch: scratchBlock, transfer: transferBlock };
export type BlockId = keyof typeof RESULT_BLOCKS;
