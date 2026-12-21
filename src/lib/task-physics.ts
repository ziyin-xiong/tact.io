// Schematic drawings for <TaskPhysics>: each task's key randomized property, redrawn as its slider moves.
// Every drawing is a 360x220 SVG built as a string, so it renders on the server first and again on input.
// The physics is deliberately simple (one property varies, everything else fixed) and only meant to show
// the direction and size of the effect within the randomization range.
import type { Prop } from "../data/task-physics";

export type Values = Record<string, number>;
export type Drawing = { svg: string; live: string };

/* ---------------- slider mapping (shared with the server-rendered markup) ---------------- */

export const toT = (p: Prop, v: number) => {
  const [a, b] = p.axis;
  if (p.scale === "log")
    return (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a));
  return (v - a) / (b - a);
};

export const fromT = (p: Prop, t: number) => {
  const [a, b] = p.axis;
  return p.scale === "log"
    ? Math.exp(Math.log(a) + t * (Math.log(b) - Math.log(a)))
    : a + t * (b - a);
};

export const sliderValue = (p: Prop, v: number) =>
  p.steps ? p.steps.indexOf(v) : Math.round(toT(p, v) * 1000);

function valueFromSlider(p: Prop, step: number) {
  if (p.steps) return p.steps[step];
  // Use the exact paper values at the marked range boundaries and fixed test settings.
  // Any position that reads the same as a marked value selects that value.
  const testValues =
    p.ood === undefined ? [] : Array.isArray(p.ood) ? p.ood : [p.ood];
  const marked = [p.value, ...p.train, ...testValues];
  const value = fromT(p, step / 1000);
  return (
    marked.find(
      (v) =>
        sliderValue(p, v) === step ||
        v.toFixed(p.digits) === value.toFixed(p.digits),
    ) ?? value
  );
}

export const fmt = (p: Prop, v: number) =>
  `${p.prefix ?? ""}${v.toFixed(p.digits)}${p.unit ? ` ${p.unit}` : ""}`;

// -1 below the training range, 1 above it, 0 inside.
const side = (p: Prop, v: number) =>
  v < p.train[0] - 1e-9 ? -1 : v > p.train[1] + 1e-9 ? 1 : 0;
export const outside = (p: Prop, v: number) => side(p, v) !== 0;

const inTests = (p: Prop, v: number) => {
  if (p.ood === undefined) return false;
  if (Array.isArray(p.ood)) return v >= p.ood[0] - 1e-9 && v <= p.ood[1] + 1e-9;
  return Math.abs(v - p.ood) < 1e-9;
};

// " (heavier than any training object; used in the tests)" when the value leaves the training range.
const beyond = (p: Prop, v: number, below: string, above: string) => {
  const s = side(p, v);
  if (!s) return "";
  return ` (${s < 0 ? below : above}${inTests(p, v) ? "; used in the tests" : ""})`;
};

/* ---------------- drawing helpers ---------------- */

const r1 = (n: number) => Math.round(n * 10) / 10;
const C = {
  ink: "var(--tp-ink)",
  muted: "var(--tp-muted)",
  line: "var(--tp-line)",
  accent: "var(--tp-accent)",
  sky: "var(--tp-sky)",
  good: "var(--tp-good)",
  bad: "var(--tp-bad)",
  metal: "var(--tp-metal)",
  metalDark: "var(--tp-metal-dark)",
  bg: "var(--tp-bg)",
  // Ink for labels drawn on objects whose colour does not change with the theme.
  onObject: "#2a2f45",
};

function arrow(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  w = 2.2,
  head = 7,
) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - head * Math.cos(a);
  const hy = y2 - head * Math.sin(a);
  const px = Math.sin(a) * head * 0.55;
  const py = -Math.cos(a) * head * 0.55;
  return (
    `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(hx)}" y2="${r1(hy)}" style="stroke:${color};stroke-width:${w};stroke-linecap:round"/>` +
    `<polygon points="${r1(x2)},${r1(y2)} ${r1(hx + px)},${r1(hy + py)} ${r1(hx - px)},${r1(hy - py)}" style="fill:${color}"/>`
  );
}

function text(
  x: number,
  y: number,
  s: string,
  o: { anchor?: string; size?: number; weight?: number; color?: string } = {},
) {
  return `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${o.anchor ?? "middle"}" style="fill:${o.color ?? C.muted};font-size:${o.size ?? 10.5}px;font-weight:${o.weight ?? 500}">${s}</text>`;
}

// A dimension line with end ticks.
function dim(x1: number, y1: number, x2: number, y2: number, color = C.ink) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const tx = Math.sin(a) * 4;
  const ty = -Math.cos(a) * 4;
  return (
    `<g style="stroke:${color};stroke-width:1.2">` +
    `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}"/>` +
    `<line x1="${r1(x1 - tx)}" y1="${r1(y1 - ty)}" x2="${r1(x1 + tx)}" y2="${r1(y1 + ty)}"/>` +
    `<line x1="${r1(x2 - tx)}" y1="${r1(y2 - ty)}" x2="${r1(x2 + tx)}" y2="${r1(y2 + ty)}"/></g>`
  );
}

const leader = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" style="stroke:${C.muted};stroke-width:0.9"/>`;

function pill(x: number, y: number, s: string, color: string) {
  const w = s.length * 6.6 + 18;
  return (
    `<rect x="${r1(x - w / 2)}" y="${r1(y - 11)}" width="${r1(w)}" height="22" rx="11" style="fill:${color}"/>` +
    text(x, y + 4, s, { color: "#fff", weight: 700, size: 11 })
  );
}

// Green -> amber -> red as a ratio approaches and passes 1.
function heat(r: number) {
  const stops: [number, [number, number, number]][] = [
    [0.55, [124, 199, 154]],
    [0.85, [242, 193, 78]],
    [1.0, [229, 83, 75]],
  ];
  if (r <= stops[0][0]) return `rgb(${stops[0][1].join(",")})`;
  for (let i = 1; i < stops.length; i++) {
    const [b, cb] = stops[i];
    const [a, ca] = stops[i - 1];
    if (r <= b) {
      const t = (r - a) / (b - a);
      return `rgb(${ca.map((c, k) => Math.round(c + t * (cb[k] - c))).join(",")})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(",")})`;
}

/* ---------------- tasks ---------------- */

type Renderer = (
  v: Values,
  uid: string,
  props: Prop[],
  prev?: Values,
) => Drawing;

const baoding: Renderer = ({ r }, uid, [p]) => {
  const R = r * 2.6;
  // Palm: a quadratic from (40,150) to (320,150) with control (180,206); its top surface at x.
  const surf = (x: number) => {
    const t = Math.min(1, Math.max(0, (x - 40) / 280));
    return 150 + 112 * t * (1 - t);
  };
  const balls = [180 - R, 180 + R].map((cx) => ({ cx, cy: surf(cx) - R }));
  const top = Math.min(...balls.map((b) => b.cy - R));
  const grad = (id: string, a: string, b: string) =>
    `<radialGradient id="${uid}-${id}" cx="0.36" cy="0.32" r="0.75"><stop offset="0" stop-color="#ffffff"/><stop offset="0.18" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  const svg =
    `<defs>${grad("b1", "#cdbff3", "#7f6bcc")}${grad("b2", "#aad8f3", "#2b86bd")}</defs>` +
    `<path d="M40,150 Q180,206 320,150 L320,164 Q180,220 40,164 Z" style="fill:${C.metal};stroke:${C.metalDark};stroke-width:1.2"/>` +
    text(180, 212, "palm, side view", { size: 9.5 }) +
    balls
      .map(
        (b, i) =>
          `<circle cx="${r1(b.cx)}" cy="${r1(b.cy)}" r="${r1(R)}" fill="url(#${uid}-b${i + 1})"/>`,
      )
      .join("") +
    dim(balls[0].cx - R, top - 10, balls[1].cx + R, top - 10) +
    text(180, top - 16, `${(4 * r).toFixed(0)} mm`, {
      color: C.ink,
      weight: 650,
    }) +
    `<line x1="${r1(balls[1].cx)}" y1="${r1(balls[1].cy)}" x2="${r1(balls[1].cx + R * 0.94)}" y2="${r1(balls[1].cy)}" style="stroke:#fff;stroke-width:1.6;stroke-dasharray:3 2"/>` +
    (R >= 50
      ? text(balls[1].cx + R * 0.47, balls[1].cy - 6, `r = ${r.toFixed(1)}`, {
          color: "#fff",
          weight: 700,
          size: 11,
        })
      : text(balls[1].cx + R + 6, balls[1].cy + 4, `r = ${r.toFixed(1)}`, {
          anchor: "start",
          color: C.ink,
          weight: 700,
          size: 11,
        }));
  const note = beyond(
    p,
    r,
    "smaller than any training ball",
    "larger than any training ball",
  );
  return {
    svg,
    live: `Two ${r.toFixed(1)} mm balls${note} side by side span ${(4 * r).toFixed(0)} mm of the palm.`,
  };
};

const toss: Renderer = ({ m }, uid, [p]) => {
  const h = 10 * (77 / m) ** 2; // the same impulse: apex height scales with 1/m^2
  const base = 181;
  const k = 6; // px per cm
  const H = h * k;
  const ticks = [0, 8, 12, 20]
    .map(
      (c) =>
        `<line x1="40" x2="46" y1="${188 - c * k}" y2="${188 - c * k}" style="stroke:${C.muted}"/>` +
        text(36, 188 - c * k + 3.5, `${c}`, { anchor: "end", size: 9.5 }),
    )
    .join("");
  const apexVisible = 188 - H > 18;
  const svg =
    `<defs><clipPath id="${uid}-plot"><rect x="48" y="16" width="300" height="180"/></clipPath></defs>` +
    `<rect x="48" y="${188 - 12 * k}" width="300" height="${4 * k}" rx="4" style="fill:${C.accent};opacity:0.14"/>` +
    text(344, 188 - 12 * k - 5, "commanded apex 8–12 cm", {
      anchor: "end",
      size: 9.5,
      color: C.accent,
    }) +
    `<line x1="46" x2="46" y1="24" y2="188" style="stroke:${C.line}"/>` +
    ticks +
    text(20, 24, "cm", { anchor: "start", size: 9.5 }) +
    `<path d="M130,${base} Q180,${r1(base - 2 * H)} 230,${base}" clip-path="url(#${uid}-plot)" style="fill:none;stroke:${C.sky};stroke-width:2;stroke-dasharray:5 4"/>` +
    `<rect x="92" y="188" width="76" height="12" rx="6" style="fill:${C.metal};stroke:${C.metalDark}"/>` +
    text(130, 214, "palm, same push", { size: 9.5 }) +
    `<rect x="121" y="174" width="18" height="14" rx="3" style="fill:${C.sky};opacity:0.35"/>` +
    (apexVisible
      ? `<rect x="171" y="${r1(base - H - 7)}" width="18" height="14" rx="3" style="fill:${C.sky}"/>` +
        (H >= 24
          ? text(196, base - H + 4, `${h.toFixed(1)} cm`, {
              anchor: "start",
              weight: 700,
              color: C.ink,
              size: 11.5,
            })
          : text(180, base - H - 13, `${h.toFixed(1)} cm`, {
              weight: 700,
              color: C.ink,
              size: 11.5,
            }))
      : arrow(180, 42, 180, 18, C.sky, 2.4) +
        text(242, 34, `apex ${h.toFixed(0)} cm`, {
          anchor: "start",
          weight: 700,
          color: C.ink,
          size: 11.5,
        })) +
    text(114, 186, `${m.toFixed(0)} g`, {
      anchor: "end",
      weight: 650,
      color: C.ink,
    });
  const where = h > 12 ? "above" : h < 8 ? "below" : "inside";
  const note = beyond(
    p,
    m,
    "lighter than any training object",
    "heavier than any training object",
  );
  return {
    svg,
    live: `The push that lifts 77 g to 10 cm sends ${m.toFixed(0)} g${note} to ${h.toFixed(1)} cm, ${where} the commanded 8–12 cm.`,
  };
};

const stickSlide: Renderer = ({ mu }, uid, [p]) => {
  const grip = (0.1 * 9.81) / (2 * mu); // per finger: two contacts carry a 100 g stick
  const L = 14 + 56 * Math.min(1, grip / 2.5);
  const label = `${grip.toFixed(grip >= 2.5 ? 1 : 2)} N`;
  const dots = Array.from({ length: Math.round(4 + mu * 10) }, (_, i) => {
    const y = 88 + ((i * 37) % 28);
    const x = 172 + ((i * 13) % 16);
    return `<circle cx="${x}" cy="${y}" r="0.9" style="fill:#7a5530;opacity:0.7"/>`;
  }).join("");
  const svg =
    `<defs><linearGradient id="${uid}-wood" x1="0" x2="1"><stop offset="0" stop-color="#e6c49a"/><stop offset="1" stop-color="#bf8e5c"/></linearGradient></defs>` +
    text(180, 16, "the grip at which the stick starts to slide", {
      size: 9.5,
      color: C.accent,
    }) +
    `<rect x="169" y="26" width="22" height="150" rx="5" fill="url(#${uid}-wood)"/>` +
    dots +
    `<rect x="124" y="84" width="44" height="34" rx="13" style="fill:${C.metal};stroke:${C.metalDark}"/>` +
    `<rect x="192" y="84" width="44" height="34" rx="13" style="fill:${C.metal};stroke:${C.metalDark}"/>` +
    arrow(122 - L, 101, 122, 101, C.accent, 2.6) +
    arrow(238 + L, 101, 238, 101, C.accent, 2.6) +
    text(118 - L, 105, label, {
      anchor: "end",
      weight: 700,
      color: C.accent,
      size: 11,
    }) +
    text(242 + L, 105, label, {
      anchor: "start",
      weight: 700,
      color: C.accent,
      size: 11,
    }) +
    arrow(167, 124, 167, 104, C.good, 1.8, 6) +
    arrow(193, 124, 193, 104, C.good, 1.8, 6) +
    text(158, 138, "friction μN", { anchor: "end", color: C.good, size: 9.5 }) +
    arrow(180, 178, 180, 212, C.ink, 2) +
    text(188, 204, "weight, 100 g stick", { anchor: "start", size: 9.5 });
  const note = beyond(
    p,
    mu,
    "slicker than any training stick",
    "grippier than any training stick",
  );
  return {
    svg,
    live: `At μ = ${mu.toFixed(2)}${note}, the stick starts to slide once each finger presses with less than ${label}.`,
  };
};

const handover: Renderer = ({ s, d }) => {
  const x0 = 54;
  const x1 = 344;
  const y0 = 186;
  const y1 = 64;
  const T = 300;
  const X = (t: number) => x0 + (t / T) * (x1 - x0);
  const zeta = 0.6;
  // Step response of a PD-tracked joint: stiffness x s and damping x sqrt(s) keep the damping ratio, so the
  // natural frequency scales with sqrt(s). The action delay shifts it by whole 60 Hz control steps.
  const resp = (scale: number, delaySteps: number) => {
    const wn = 30 * Math.sqrt(scale);
    const wd = wn * Math.sqrt(1 - zeta * zeta);
    const tau = (delaySteps * 1000) / 60;
    const pts: string[] = [];
    let t90 = NaN;
    for (let t = 0; t <= T; t += 2) {
      const tt = Math.max(0, t - tau) / 1000;
      const v =
        tt <= 0
          ? 0
          : 1 -
            Math.exp(-zeta * wn * tt) *
              (Math.cos(wd * tt) +
                (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * tt));
      if (Number.isNaN(t90) && v >= 0.9) t90 = t;
      pts.push(`${r1(X(t))},${r1(y0 - v * (y0 - y1))}`);
    }
    return { path: pts.join(" "), t90, tau };
  };
  const nom = resp(1, 0);
  const cur = resp(s, d);
  const grid = [0, 100, 200, 300]
    .map(
      (t) =>
        `<line x1="${X(t)}" x2="${X(t)}" y1="${y1 - 6}" y2="${y0}" style="stroke:${C.line};stroke-width:0.8"/>` +
        text(X(t), y0 + 14, `${t}`, { size: 9.5 }),
    )
    .join("");
  const svg =
    grid +
    `<line x1="${x0}" x2="${x1}" y1="${y0}" y2="${y0}" style="stroke:${C.muted}"/>` +
    `<polyline points="${x0},${y0} ${x0},${y1} ${x1},${y1}" style="fill:none;stroke:${C.ink};stroke-width:1.2;stroke-dasharray:4 3"/>` +
    text(x0 + 6, y1 - 8, "target joint angle", {
      anchor: "start",
      size: 9.5,
      color: C.ink,
    }) +
    (cur.tau > 0
      ? `<rect x="${x0}" y="${y1}" width="${r1(X(cur.tau) - x0)}" height="${y0 - y1}" style="fill:${C.bad};opacity:0.08"/>` +
        text(x0 + 4, y0 - 6, `delay ${cur.tau.toFixed(0)} ms`, {
          anchor: "start",
          size: 9.5,
          color: C.bad,
        })
      : "") +
    `<polyline points="${nom.path}" style="fill:none;stroke:${C.muted};stroke-width:1.6;stroke-dasharray:5 4;opacity:0.7"/>` +
    `<polyline points="${cur.path}" style="fill:none;stroke:${C.accent};stroke-width:2.6;stroke-linejoin:round"/>` +
    (Number.isNaN(cur.t90)
      ? ""
      : `<circle cx="${r1(X(cur.t90))}" cy="${r1(y0 - 0.9 * (y0 - y1))}" r="4" style="fill:${C.accent};stroke:${C.bg};stroke-width:1.5"/>`) +
    text(x0 - 6, y0 + 3, "0", { anchor: "end", size: 9.5 }) +
    text(198, 214, "time after the command (ms)", { size: 9.5 }) +
    text(x1, y0 - 8, "dashed: nominal hand", { anchor: "end", size: 9.5 });
  return {
    svg,
    live: `This finger reaches 90% of its target in ${cur.t90.toFixed(0)} ms, against ${nom.t90.toFixed(0)} ms for the nominal hand.`,
  };
};

const peg: Renderer = ({ c }, uid, [p]) => {
  const k = 3.4;
  const cx = 118;
  const cy = 104;
  const Rp = 21 * k;
  const Rh = Rp + (c * k) / Math.cos(Math.PI / 6);
  const hex = (R: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      return `${r1(cx + R * Math.cos(a))},${r1(cy + R * Math.sin(a))}`;
    }).join(" ");
  const edge = cx + Rp * Math.cos(Math.PI / 6); // the peg's right face
  const mx = 290;
  const my = 106;
  const mr = 58;
  const gap = c * 24; // 24 px per mm in the magnifier
  const left = mx - gap / 2;
  const svg =
    `<defs><clipPath id="${uid}-lens"><circle cx="${mx}" cy="${my}" r="${mr}"/></clipPath></defs>` +
    `<rect x="18" y="12" width="200" height="184" rx="14" style="fill:#4a5266"/>` +
    `<polygon points="${hex(Rh)}" style="fill:#1f2433"/>` +
    `<polygon points="${hex(Rp)}" style="fill:#f4b183;stroke:#c9794a;stroke-width:1.2"/>` +
    text(cx, cy + 4, "peg", { color: "#7a3d17", weight: 700, size: 11 }) +
    `<rect x="${r1(edge - 7)}" y="${cy - 9}" width="18" height="18" style="fill:none;stroke:#fff;stroke-width:1.2"/>` +
    leader(edge + 11, cy - 9, mx - mr * 0.75, my - mr * 0.66) +
    leader(edge + 11, cy + 9, mx - mr * 0.75, my + mr * 0.66) +
    `<g clip-path="url(#${uid}-lens)"><rect x="${mx - mr}" y="${my - mr}" width="${2 * mr}" height="${2 * mr}" style="fill:#4a5266"/>` +
    `<rect x="${mx - mr}" y="${my - mr}" width="${r1(left + gap - (mx - mr))}" height="${2 * mr}" style="fill:#1f2433"/>` +
    `<rect x="${mx - mr}" y="${my - mr}" width="${r1(left - (mx - mr))}" height="${2 * mr}" style="fill:#f4b183"/></g>` +
    `<circle cx="${mx}" cy="${my}" r="${mr}" style="fill:none;stroke:${C.ink};stroke-width:2"/>` +
    dim(left, my, left + gap, my, "#fff") +
    text(mx - 34, my + 34, "peg", {
      color: "#7a3d17",
      weight: 650,
      size: 9.5,
    }) +
    text(mx + 34, my + 34, "plate", {
      color: "#e6e9f2",
      weight: 650,
      size: 9.5,
    }) +
    text(mx, my - mr - 9, `${c.toFixed(2)} mm`, {
      color: C.ink,
      weight: 700,
      size: 12,
    }) +
    text(mx, my + mr + 16, "gap on each side, ×7", { size: 9.5 }) +
    text(118, 212, "top view", { size: 9.5 });
  const note = beyond(
    p,
    c,
    "tighter than any training hole",
    "looser than any training hole",
  );
  return {
    svg,
    live: `With ${c.toFixed(2)} mm on each side${note}, the peg can move ${c.toFixed(2)} mm toward any hole face before touching it.`,
  };
};

function gearPath(
  cx: number,
  cy: number,
  z: number,
  rRoot: number,
  rTip: number,
) {
  const pts: string[] = [];
  const step = (2 * Math.PI) / z;
  for (let i = 0; i < z; i++) {
    const a = i * step;
    const seq: [number, number][] = [
      [a - step * 0.28, rRoot],
      [a - step * 0.16, rTip],
      [a + step * 0.16, rTip],
      [a + step * 0.28, rRoot],
    ];
    for (const [ang, rr] of seq)
      pts.push(`${r1(cx + rr * Math.cos(ang))},${r1(cy + rr * Math.sin(ang))}`);
  }
  return `M${pts.join(" L")} Z`;
}

const gear: Renderer = ({ d }, _uid, [p]) => {
  const k = 2.2;
  const cx = 124;
  const cy = 104;
  const rb = 4.5 * k; // bore
  const rs = 3.5 * k; // shaft
  const ringR = (mm: number) => rb + mm * k + rs; // centre of a shaft whose edge is mm from the bore's edge
  const ring = ringR(d);
  const ang = 0.5;
  const sx = cx + ring * Math.cos(ang);
  const sy = cy + ring * Math.sin(ang);
  const bandIn = ringR(p.train[0]);
  const bandOut = ringR(p.train[1]);
  const mid = [
    cx + ((rb + ring - rs) / 2) * Math.cos(ang),
    cy + ((rb + ring - rs) / 2) * Math.sin(ang),
  ];
  const svg =
    `<path d="${gearPath(cx, cy, 18, 23.3 * k, 30 * k)}" style="fill:${C.metal};stroke:${C.metalDark};stroke-width:1.2;opacity:0.9"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r1((bandIn + bandOut) / 2)}" style="fill:none;stroke:${C.accent};stroke-width:${r1(bandOut - bandIn)};opacity:0.16"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r1(rb)}" style="fill:${C.bg};stroke:${C.metalDark};stroke-width:1.2"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r1(ring)}" style="fill:none;stroke:${C.accent};stroke-width:1.2;stroke-dasharray:3 3"/>` +
    `<circle cx="${r1(sx)}" cy="${r1(sy)}" r="${r1(rs)}" style="fill:${C.accent};fill-opacity:0.4;stroke:${C.accent};stroke-width:1.6;stroke-dasharray:3 2"/>` +
    dim(
      cx + rb * Math.cos(ang),
      cy + rb * Math.sin(ang),
      sx - rs * Math.cos(ang),
      sy - rs * Math.sin(ang),
      C.onObject,
    ) +
    leader(r1(mid[0]) + 3, r1(mid[1]) - 3, 222, 56) +
    text(226, 52, "offset", { anchor: "start", size: 9.5 }) +
    text(226, 67, `${d.toFixed(1)} mm`, {
      anchor: "start",
      color: C.ink,
      weight: 700,
      size: 12.5,
    }) +
    leader(sx + rs * 0.8, sy + rs * 0.6, 222, 160) +
    text(226, 157, "hidden shaft", {
      anchor: "start",
      color: C.accent,
      weight: 650,
    }) +
    text(226, 171, "under the gear", { anchor: "start", size: 9.5 }) +
    text(cx, 204, "held gear, top view", { size: 9.5 }) +
    text(cx, 216, "shaded ring: training range", {
      size: 9.5,
      color: C.accent,
    });
  const note = beyond(
    p,
    d,
    "closer than any training start",
    "farther than any training start",
  );
  return {
    svg,
    live: `The shaft starts ${d.toFixed(1)} mm from the edge of the bore${note}, anywhere on the dashed ring.`,
  };
};

const tongs: Renderer = ({ k }, _uid, [p]) => {
  const hx = 40;
  const hy = 176;
  const L = 250;
  const base = -0.035;
  const rest = (24 * Math.PI) / 180;
  const shut = (14 / k) * (Math.PI / 180); // the same push closes a hinge in inverse proportion to its stiffness
  const theta = Math.max(0.01, rest - shut);
  const at = (a: number, l: number) => [
    hx + l * Math.cos(base - a),
    hy + l * Math.sin(base - a),
  ];
  const arm = (a: number, tone: string) => {
    const [tx, ty] = at(a, L - 46);
    const [x, y] = at(a, L);
    return (
      `<line x1="${hx}" y1="${hy}" x2="${r1(tx)}" y2="${r1(ty)}" style="stroke:${tone};stroke-width:8;stroke-linecap:round"/>` +
      `<line x1="${r1(tx)}" y1="${r1(ty)}" x2="${r1(x)}" y2="${r1(y)}" style="stroke:#e0766a;stroke-width:12;stroke-linecap:round"/>`
    );
  };
  // The same spring geometry stays in place as the stiffness scale changes.
  const coilN = 7;
  const coil = Array.from({ length: coilN * 2 + 1 }, (_, i) => {
    const [px, py] = at(
      theta * (i % 2 ? 0.15 : 0.85),
      26 + (i / (coilN * 2)) * 40,
    );
    return `${r1(px)},${r1(py)}`;
  }).join(" ");
  const [gx, gy] = at(rest, L);
  const [fx, fy] = at(theta, L * 0.5);
  const [a1x, a1y] = at(rest, L + 10);
  const [a2x, a2y] = at(theta, L + 10);
  const closedBy = Math.min((shut * 180) / Math.PI, 24);
  const svg =
    `<line x1="${hx}" y1="${hy}" x2="${r1(gx)}" y2="${r1(gy)}" style="stroke:${C.accent};stroke-width:2;stroke-dasharray:6 4;opacity:0.8"/>` +
    text(gx - 6, gy - 8, "at rest", {
      anchor: "end",
      color: C.accent,
      size: 9.5,
    }) +
    arm(0, C.metalDark) +
    `<polyline points="${coil}" style="fill:none;stroke:${C.ink};stroke-width:${r1(0.8 + 0.8 * k)};stroke-linejoin:round"/>` +
    arm(theta, C.metal) +
    `<circle cx="${hx}" cy="${hy}" r="9" style="fill:${C.metalDark};stroke:${C.bg};stroke-width:2"/>` +
    `<rect x="${r1(fx - 11)}" y="${r1(fy - 52)}" width="22" height="44" rx="11" style="fill:#c9cbd6;stroke:${C.metalDark}"/>` +
    arrow(fx, fy - 86, fx, fy - 57, C.ink, 2.2) +
    text(fx - 9, fy - 70, "same push", {
      anchor: "end",
      size: 10,
      color: C.ink,
    }) +
    `<path d="M${r1(a1x)},${r1(a1y)} A${L + 10},${L + 10} 0 0 1 ${r1(a2x)},${r1(a2y)}" style="fill:none;stroke:${C.bad};stroke-width:2.2"/>` +
    text(
      Math.max(a1x, a2x) + 8,
      (a1y + a2y) / 2 + 4,
      `−${closedBy.toFixed(0)}°`,
      { anchor: "start", color: C.bad, weight: 700, size: 12.5 },
    ) +
    text(hx - 4, hy + 26, "hinge + spring", { anchor: "start", size: 9.5 });
  const note = beyond(
    p,
    k,
    "softer than any training hinge",
    "stiffer than any training hinge",
  );
  return {
    svg,
    live: `The same push closes the tongs by ${closedBy.toFixed(0)}° of their 24° opening${note}.`,
  };
};

const syringe: Renderer = ({ f }, _uid, [p]) => {
  const fr = 1.5 * f; // plunger friction, N
  const push = 3; // N
  const damp = 30; // N s/m
  const mm = Math.max(0, ((push - fr) / damp) * 0.4 * 1000);
  const s0 = 150;
  const sx = s0 + mm * 2.4;
  const pad = sx - 96;
  const ticks = Array.from(
    { length: 15 },
    (_, i) =>
      `<line x1="${132 + i * 11}" x2="${132 + i * 11}" y1="92" y2="${i % 5 ? 98 : 102}" style="stroke:${C.muted};stroke-width:0.8"/>`,
  ).join("");
  const stuck = mm < 0.05;
  const svg =
    `<g transform="translate(14,0)">` +
    `<rect x="122" y="92" width="182" height="40" rx="6" style="fill:#e7f1fb;stroke:#8fb2d3;stroke-width:1.4;fill-opacity:0.85"/>` +
    `<rect x="${r1(sx + 10)}" y="95" width="${r1(Math.max(0, 300 - sx - 10))}" height="34" rx="4" style="fill:#9ccbe8;opacity:0.55"/>` +
    ticks +
    `<path d="M304,104 L326,108 L326,116 L304,120 Z" style="fill:#d6e4f2;stroke:#8fb2d3"/>` +
    `<rect x="114" y="80" width="8" height="64" rx="3" style="fill:#d6e4f2;stroke:#8fb2d3"/>` +
    `<rect x="${s0}" y="94" width="10" height="36" rx="3" style="fill:none;stroke:${C.accent};stroke-width:1.4;stroke-dasharray:3 2"/>` +
    `<rect x="${r1(pad + 8)}" y="108" width="${r1(sx - pad - 8)}" height="8" style="fill:#d9dde6;stroke:${C.metalDark};stroke-width:0.8"/>` +
    `<rect x="${r1(sx)}" y="94" width="10" height="36" rx="3" style="fill:#4a4f5e"/>` +
    `<rect x="${r1(pad)}" y="86" width="8" height="52" rx="3" style="fill:#d9dde6;stroke:${C.metalDark}"/>` +
    arrow(pad - 50, 112, pad - 4, 112, C.ink, 2.4) +
    text(pad - 7, 101, "same push", { anchor: "end", size: 10, color: C.ink }) +
    arrow(sx + 5, 150, sx + 5 - (8 + fr * 9), 150, C.bad, 2) +
    text(sx + 12, 154, `friction ${fr.toFixed(1)} N`, {
      anchor: "start",
      color: C.bad,
      size: 10,
    }) +
    (stuck
      ? pill(214, 62, "stuck: friction beats the push", C.bad)
      : dim(s0 + 5, 72, sx + 5, 72, C.accent) +
        text((s0 + sx) / 2 + 5, 64, `${mm.toFixed(0)} mm in 0.4 s`, {
          color: C.accent,
          weight: 650,
        })) +
    text(214, 198, "side view; dashed: where the plunger started", {
      size: 9.5,
    }) +
    `</g>`;
  const note = beyond(
    p,
    f,
    "less than any training plunger",
    "more than any training plunger",
  );
  return {
    svg,
    live: stuck
      ? `With ${fr.toFixed(1)} N of friction${note}, the same push no longer moves the plunger.`
      : `With ${fr.toFixed(1)} N of friction${note}, the same push moves the plunger ${mm.toFixed(0)} mm in 0.4 s.`,
  };
};

const EGG =
  "M180,22 C216,22 238,80 238,116 C238,155 212,180 180,180 C148,180 122,155 122,116 C122,80 144,22 180,22 Z";
const CRACKS = [
  "M123,112 L134,105 L141,110 L151,96 L158,101 L167,87",
  "M134,105 L139,122 L150,127 L156,143",
  "M237,112 L226,104 L220,111 L210,95 L203,100 L196,85",
  "M226,104 L222,123 L210,129 L205,146",
  "M151,96 L162,80 L171,84 L180,66",
];

const shell: Renderer = ({ s }, uid, [p], prev) => {
  const ratio = 0.95 / s; // the same pinch: 95% of the nominal strength
  const broken = ratio >= 1;
  const loadPercent = Math.floor(ratio * 1000) / 10;
  const wasBroken = prev ? 0.95 / prev.s >= 1 : broken;
  const hc = heat(ratio);
  const alpha = Math.min(0.92, 0.2 + 0.65 * ratio);
  const blob = (x: number, id: string) =>
    `<radialGradient id="${uid}-${id}" cx="${x}" cy="116" r="${r1(40 + 18 * ratio)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${hc}" stop-opacity="${alpha.toFixed(2)}"/><stop offset="1" stop-color="${hc}" stop-opacity="0"/></radialGradient>`;
  const gx0 = 70;
  const gw = 220;
  const gx = (r: number) => gx0 + (Math.min(r, 1.4) / 1.4) * gw;
  const svg =
    `<defs><radialGradient id="${uid}-egg" cx="0.4" cy="0.32" r="0.8"><stop offset="0" stop-color="#fffaf2"/><stop offset="1" stop-color="#e6c9a4"/></radialGradient>` +
    blob(122, "h1") +
    blob(238, "h2") +
    `<clipPath id="${uid}-clip"><path d="${EGG}"/></clipPath></defs>` +
    `<path d="${EGG}" fill="url(#${uid}-egg)" style="stroke:#c9a47a;stroke-width:1.4"/>` +
    `<g clip-path="url(#${uid}-clip)"><rect x="100" y="12" width="160" height="180" fill="url(#${uid}-h1)"/><rect x="100" y="12" width="160" height="180" fill="url(#${uid}-h2)"/></g>` +
    (broken
      ? `<g class="tp-cracks${wasBroken ? "" : " is-new"}" style="fill:none;stroke:#5a3b22;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round">${CRACKS.slice(
          0,
          ratio > 1.1 ? 5 : 4,
        )
          .map((d) => `<path d="${d}" pathLength="1"/>`)
          .join("")}</g>`
      : "") +
    `<rect x="76" y="100" width="44" height="32" rx="14" style="fill:${C.metal};stroke:${C.metalDark}"/>` +
    `<rect x="240" y="100" width="44" height="32" rx="14" style="fill:${C.metal};stroke:${C.metalDark}"/>` +
    arrow(34, 116, 74, 116, C.ink, 2.4) +
    arrow(326, 116, 286, 116, C.ink, 2.4) +
    text(28, 92, "same pinch", { anchor: "start", size: 9.5, color: C.ink }) +
    pill(304, 30, broken ? "breaks" : "survives", broken ? C.bad : C.good) +
    `<rect x="${gx0}" y="194" width="${gw}" height="8" rx="4" style="fill:${C.line}"/>` +
    `<rect x="${gx0}" y="194" width="${r1(gx(ratio) - gx0)}" height="8" rx="4" style="fill:${hc}"/>` +
    `<line x1="${r1(gx(1))}" x2="${r1(gx(1))}" y1="189" y2="207" style="stroke:${C.ink};stroke-width:1.6"/>` +
    text(gx0 - 6, 202, "stress", { anchor: "end", size: 9.5 }) +
    text(gx(1) + 4, 215, "strength", {
      anchor: "start",
      size: 9.5,
      color: C.ink,
    }) +
    text(gx(1) + 4, 189, `${loadPercent}%`, {
      anchor: "start",
      weight: 700,
      size: 10.5,
      color: C.ink,
    });
  const note = beyond(
    p,
    s,
    "weaker than any training shell",
    "stronger than any training shell",
  );
  return {
    svg,
    live: `A pinch set to 95% of nominal strength loads this shell${note} to ${loadPercent}% of its strength: it ${broken ? "breaks" : "survives"}.`,
  };
};

const texture: Renderer = ({ h }, uid, [p]) => {
  const A = h * 20; // 20 px per mm in the magnified profile
  const base = 176;
  const x0 = 168;
  const x1 = 346;
  const period = 44;
  const w = period * 0.48;
  const yTop = base - A;
  const dip = Math.min(12, A * 0.5); // the soft pad bulges a little into each gap
  const starts: number[] = [];
  for (let x = x0 + 10; x < x1 - 10; x += period) starts.push(x);
  const bumps = starts
    .map(
      (x) =>
        `<rect x="${x}" y="${r1(yTop)}" width="${w}" height="${r1(A + 1)}" rx="${r1(Math.min(8, A / 2))}" style="fill:#c7ccd8"/>`,
    )
    .join("");
  const contact = starts
    .map(
      (x) =>
        `<rect x="${x + 2}" y="${r1(yTop - 2)}" width="${w - 4}" height="4" rx="2" style="fill:${C.accent}"/>`,
    )
    .join("");
  let edge = `M${x0},36 L${x0},${r1(yTop)}`;
  for (const x of starts) {
    edge += ` L${x},${r1(yTop)} L${r1(x + w)},${r1(yTop)} Q${r1(x + (w + period) / 2)},${r1(yTop + 2 * dip)} ${r1(x + period)},${r1(yTop)}`;
  }
  edge += ` L${x1},${r1(yTop)} L${x1},36 Z`;
  const ribs = Array.from(
    { length: 7 },
    (_, i) =>
      `<rect x="${58 + i * 11}" y="44" width="5" height="146" style="fill:#8a93a8;opacity:${Math.min(0.55, 0.12 + h * 0.18).toFixed(2)}"/>`,
  ).join("");
  const svg =
    `<defs><linearGradient id="${uid}-cyl" x1="0" x2="1"><stop offset="0" stop-color="#d7dce6"/><stop offset="0.45" stop-color="#f4f6fa"/><stop offset="1" stop-color="#b9c0ce"/></linearGradient>` +
    `<clipPath id="${uid}-lens"><rect x="${x0}" y="30" width="${x1 - x0}" height="164" rx="12"/></clipPath></defs>` +
    `<rect x="52" y="40" width="84" height="152" rx="8" fill="url(#${uid}-cyl)" style="stroke:${C.metalDark}"/>` +
    ribs +
    `<ellipse cx="94" cy="40" rx="42" ry="9" style="fill:#e9ecf2;stroke:${C.metalDark}"/>` +
    text(94, 210, "ribbed cylinder", { size: 9.5 }) +
    `<rect x="120" y="104" width="22" height="22" style="fill:none;stroke:${C.accent};stroke-width:1.3"/>` +
    leader(142, 104, x0, 36) +
    leader(142, 126, x0, 190) +
    `<g clip-path="url(#${uid}-lens)"><rect x="${x0}" y="30" width="${x1 - x0}" height="164" style="fill:#eef1f7"/>` +
    `<rect x="${x0}" y="${base}" width="${x1 - x0}" height="20" style="fill:#c7ccd8"/>` +
    bumps +
    `<path d="${edge}" style="fill:#f3c9b5"/>` +
    contact +
    `</g>` +
    `<rect x="${x0}" y="30" width="${x1 - x0}" height="164" rx="12" style="fill:none;stroke:${C.ink};stroke-width:1.6"/>` +
    text(x0 + 10, 52, "fingertip pad", {
      anchor: "start",
      size: 9.5,
      color: "#8a4b33",
    }) +
    dim(x1 - 12, base, x1 - 12, yTop, C.onObject) +
    text(x1 - 10, 52, `relief ${h.toFixed(1)} mm`, {
      anchor: "end",
      weight: 700,
      size: 11.5,
      color: C.onObject,
    }) +
    text((x0 + x1) / 2, 210, "magnified cross-section", { size: 9.5 });
  const note = beyond(
    p,
    h,
    "lower than any training relief",
    "higher than any training relief",
  );
  return {
    svg,
    live: `Each rib stands ${h.toFixed(1)} mm proud${note}: ${Math.round((h / 2) * 100)}% of the 2 mm nominal relief.`,
  };
};

export const RENDERERS: Record<string, Renderer> = {
  baoding,
  toss,
  "stick-slide": stickSlide,
  handover,
  "peg-insertion": peg,
  "gear-assembly": gear,
  tongs,
  syringe,
  "fragile-shell": shell,
  "texture-id": texture,
};

export const draw = (
  slug: string,
  v: Values,
  props: Prop[],
  uid: string,
  prev?: Values,
): Drawing => RENDERERS[slug](v, uid, props, prev);

/* ---------------- client ---------------- */

// Slider-fraction waypoints of the preview sweep: down to the bottom of the training range, up to its top,
// then back to the default. Each pause is held at a range boundary so the extremes register.
const SWEEP_TRAVEL_MS = 3600;
const SWEEP_HOLD_MS = 500;
const SWEEP_DELAY_MS = 700;
const easeInOut = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;

export function initTaskPhysics() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  for (const root of document.querySelectorAll<HTMLElement>(
    "[data-task-physics]",
  )) {
    if (root.dataset.tpReady) continue;
    root.dataset.tpReady = "true";
    const slug = root.dataset.slug!;
    const uid = root.dataset.uid!;
    const props = JSON.parse(root.dataset.props!) as Prop[];
    const svg = root.querySelector<SVGSVGElement>("[data-viz]")!;
    const live = root.querySelector<HTMLElement>("[data-live]")!;
    const values: Values = Object.fromEntries(
      props.map((p) => [p.id, p.value]),
    );
    let prev: Values = { ...values };

    const controls = props.map((p) => ({
      p,
      input: root.querySelector<HTMLInputElement>(`input[data-prop="${p.id}"]`)!,
      out: root.querySelector<HTMLElement>(`[data-val="${p.id}"]`)!,
    }));

    const show = (i: number, v: number) => {
      const { p, out, input } = controls[i];
      values[p.id] = v;
      out.textContent = fmt(p, v);
      input.setAttribute("aria-valuetext", fmt(p, v));
      root.dataset.outside = String(
        props.some((q) => outside(q, values[q.id])),
      );
      const drawing = draw(slug, values, props, uid, prev);
      svg.innerHTML = drawing.svg;
      live.textContent = drawing.live;
      prev = { ...values };
    };

    /* Preview sweep: the first time a task's panel is on screen, its main slider glides across the training
       range and back, so the effect is visible without dragging. Any interaction stops it for good. */
    let swept = reduceMotion;
    let frame = 0;
    let timer = 0;
    const stopSweep = () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      timer = 0;
      frame = 0;
      delete root.dataset.sweeping;
      live.setAttribute("aria-live", "polite");
    };
    const resetToDefault = () => {
      const { p, input } = controls[0];
      input.value = String(sliderValue(p, p.value));
      show(0, p.value);
    };
    const runSweep = () => {
      const { p, input } = controls[0];
      if (p.steps) return;
      const stops = [p.value, p.train[0], p.train[1], p.value];
      const ts = stops.map((v) => toT(p, v));
      const travel = ts.slice(1).reduce((sum, t, i) => sum + Math.abs(t - ts[i]), 0) || 1;
      // Moves between waypoints, with a short hold at each range boundary.
      const legs: { ms: number; from: number; to: number; end: number }[] = [];
      for (let i = 1; i < ts.length; i++) {
        legs.push({ ms: Math.max(350, (SWEEP_TRAVEL_MS * Math.abs(ts[i] - ts[i - 1])) / travel), from: ts[i - 1], to: ts[i], end: stops[i] });
        if (i < ts.length - 1) legs.push({ ms: SWEEP_HOLD_MS, from: ts[i], to: ts[i], end: stops[i] });
      }
      root.dataset.sweeping = "true";
      // The live sentence would otherwise be read out on every frame.
      live.setAttribute("aria-live", "off");
      let leg = 0;
      let legStart = performance.now();
      const step = (now: number) => {
        let elapsed = now - legStart;
        while (leg < legs.length && elapsed >= legs[leg].ms) {
          elapsed -= legs[leg].ms;
          legStart += legs[leg].ms;
          leg++;
        }
        if (leg >= legs.length) {
          stopSweep();
          swept = true;
          resetToDefault();
          return;
        }
        const { ms, from, to, end } = legs[leg];
        if (from === to) {
          if (values[p.id] !== end) {
            input.value = String(sliderValue(p, end));
            show(0, end);
          }
        } else {
          const t = from + (to - from) * easeInOut(Math.min(1, elapsed / ms));
          input.value = String(Math.round(t * 1000));
          show(0, fromT(p, t));
        }
        frame = window.requestAnimationFrame(step);
      };
      frame = window.requestAnimationFrame(step);
    };

    const caption = root.closest<HTMLElement>("[data-caption]");
    let inView = false;
    const update = () => {
      const active = !caption || caption.dataset.active === "true";
      if (active && inView) {
        if (!swept && !timer && !frame)
          timer = window.setTimeout(() => {
            timer = 0;
            runSweep();
          }, SWEEP_DELAY_MS);
      } else if (timer || frame) {
        // The task was left before the preview finished: show it again next time.
        const wasRunning = Boolean(frame);
        stopSweep();
        if (wasRunning) resetToDefault();
      }
    };
    if (!swept) {
      if (caption)
        new MutationObserver(update).observe(caption, {
          attributes: true,
          attributeFilter: ["data-active"],
        });
      new IntersectionObserver(
        (entries) => {
          inView = entries.some((e) => e.intersectionRatio >= 0.5);
          update();
        },
        { threshold: [0, 0.5] },
      ).observe(root);
    }

    const takeOver = () => {
      if (!swept) {
        swept = true;
        stopSweep();
      }
      root.dataset.touched = "true";
    };

    controls.forEach(({ p, input }, i) => {
      input.addEventListener("pointerdown", takeOver);
      input.addEventListener("keydown", takeOver);
      input.addEventListener("input", () => {
        takeOver();
        show(i, valueFromSlider(p, Number(input.value)));
        // Tell the gallery to stay on this task while its sliders are in use.
        root.dispatchEvent(
          new CustomEvent("task-physics:input", { bubbles: true }),
        );
      });
    });
  }
}
