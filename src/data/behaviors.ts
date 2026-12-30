// Zoomed-in behaviour clips shown by <BehaviorCompare>: the demo video's comparison (a failed panel may show another start).
// Clips and timings come from scripts/behavior_clips.py; the sentences say what to look for in each clip.
import timings from "./behaviors.json";

export type StepId = "teachers" | "students";
export type PanelId = "touch" | "obj" | "prl";

type Outcome = { ok: boolean; text: string };
type Timing = {
  seconds: number;
  outcomeAt: number | number[]; // s; one time per panel where they differ
  speed: string;
  // Fragile Shell: the egg's peak stress per frame of each panel, in % of its breaking stress.
  stress?: number[][];
};
type Step = { look: string; outcomes: Outcome[] };

const done = (text: string): Outcome => ({ ok: true, text });
const failed = (text: string): Outcome => ({ ok: false, text });

export const PANELS: Record<StepId, { id: PanelId; label: string }[]> = {
  teachers: [
    { id: "touch", label: "Touch teacher" },
    { id: "obj", label: "Obj. teacher" },
  ],
  students: [
    { id: "touch", label: "Touch → P" },
    { id: "obj", label: "Obj. → P" },
    { id: "prl", label: "P-RL" },
  ],
};

const text: {
  id: keyof typeof timings;
  note?: string;
  teachers: Step;
  students: Step;
}[] = [
  {
    id: "peg",
    teachers: {
      look: "Touch corrects the tilt by feel; object state aligns directly",
      outcomes: [done("Inserted"), done("Inserted")],
    },
    students: {
      look: "Only Touch → P finds the hole; Obj. → P and P-RL stay beside it",
      outcomes: [
        done("Inserted"),
        failed("Not inserted"),
        failed("Not inserted"),
      ],
    },
  },
  {
    id: "gear",
    note: "Blue: the hidden shaft. Yellow: the path of the gear's bore.",
    teachers: {
      look: "Touch searches for the shaft; object state goes straight to it",
      outcomes: [done("Seated"), done("Seated")],
    },
    students: {
      look: "Only Touch → P finds the shaft; Obj. → P and P-RL keep missing it",
      outcomes: [done("Seated"), failed("Not seated"), failed("Not seated")],
    },
  },
  {
    id: "tongs",
    teachers: {
      look: "Both teachers close the tongs, with different grasps",
      outcomes: [done("Closed"), done("Closed")],
    },
    students: {
      look: "Students keep their teachers' grasps; only Touch → P closes the tongs",
      outcomes: [done("Closed"), failed("Stays open"), failed("Not closed")],
    },
  },
  {
    id: "syringe",
    teachers: {
      look: "Both teachers press the plunger, with different grasps",
      outcomes: [done("Pressed"), done("Pressed")],
    },
    students: {
      look: "Touch → P and P-RL press the plunger; Obj. → P stalls",
      outcomes: [done("Pressed"), failed("Not pressed"), done("Pressed")],
    },
  },
  {
    id: "shell",
    note: "Egg color and bar: stress relative to the breaking stress. Tick and number: peak so far.",
    teachers: {
      look: "Touch grips the egg more gently than object state",
      outcomes: [done("Placed"), done("Placed")],
    },
    students: {
      look: "Touch → P grips gently; Obj. → P squeezes harder; P-RL never lets go",
      outcomes: [done("Placed"), done("Placed"), failed("Never placed")],
    },
  },
  {
    id: "texture",
    teachers: {
      look: "Touch probes by contact; object state already knows",
      outcomes: [done("Success"), done("Success")],
    },
    students: {
      look: "Only the touch-taught student probes, then picks correctly",
      outcomes: [
        done("Success"),
        failed("Wrong object"),
        failed("No decision"),
      ],
    },
  },
];

export const BEHAVIORS = text.map((task) => ({
  ...task,
  teachers: { ...task.teachers, ...(timings[task.id].teachers as Timing) },
  students: { ...task.students, ...(timings[task.id].students as Timing) },
}));
