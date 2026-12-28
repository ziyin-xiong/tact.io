// Client side of <ResultsExplorer>: a radar of every task on the left, bars on the right.
// Hovering or focusing a task on the radar lifts its slice and shows that task's bars; clicking locks it.
// With no task shown, the bars list every task. The bars and radar grow in once, the first time the
// explorer scrolls into view; every later change (task, view) is drawn instantly.
import { MODES, SOFT } from "../data/results";
import type { BlockDef, SeriesDef, TaskDef, Unit, Value, ViewDef } from "../data/results";

const SVG = "http://www.w3.org/2000/svg";

// Radar geometry in SVG units (the teaser's proportions times 100).
const R100 = 90; // full-scale ring
const RB0 = 100; // inner edge of the mode band
const RB1 = 116; // outer edge of the mode band
const RMODE = 126; // mode names
const VIEW = 146;
const GAP_DEG = 1.6; // gap between mode bands

let uidCounter = 0;

type El = HTMLElement;

const svg = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  parent?: Element,
): SVGElementTagNameMap[K] => {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  parent?.appendChild(node);
  return node;
};

const html = (tag: string, className = "", text?: string, parent?: Element): El => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.appendChild(node);
  return node;
};

const mean = (v: Value | undefined): number | null =>
  v === null || v === undefined ? null : Array.isArray(v) ? v[0] : v;
const spread = (v: Value | undefined): number | null => (Array.isArray(v) ? v[1] : null);

// Angle of task i, clockwise from the top, and a point at radius r on it.
const angle = (i: number, n: number) => (i * 2 * Math.PI) / n;
const at = (r: number, a: number): [number, number] => [r * Math.sin(a), -r * Math.cos(a)];
const fmtPt = ([x, y]: [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

const sectorPath = (r0: number, r1: number, a0: number, a1: number) => {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p0 = at(r1, a0);
  const p1 = at(r1, a1);
  if (r0 <= 0) return `M0 0 L${fmtPt(p0)} A${r1} ${r1} 0 ${large} 1 ${fmtPt(p1)} Z`;
  const q1 = at(r0, a1);
  const q0 = at(r0, a0);
  return `M${fmtPt(p0)} A${r1} ${r1} 0 ${large} 1 ${fmtPt(p1)} L${fmtPt(q1)} A${r0} ${r0} 0 ${large} 0 ${fmtPt(q0)} Z`;
};

const unitLabel = (unit: Unit) => (unit === "%" ? "Success (%)" : unit === "R²" ? "R²" : "Rotation goals / min");

const format = (value: number, unit: Unit, digits?: number) => {
  if (unit === "R²") return value.toFixed(digits ?? 2).replace(/^0\./, ".");
  return value.toFixed(digits ?? 1);
};

const withUnit = (value: number, unit: Unit, digits?: number) =>
  unit === "%" ? `${format(value, unit, digits)}%` : unit === "R²" ? format(value, unit, digits) : `${format(value, unit, digits)} goals/min`;

const soft = (color: string) => SOFT[color] ?? color;

// Bar fills use the soft palette; the dashed outlines and hatch edges keep a deeper tone so they read.
const barBackground = (s: SeriesDef) => {
  const c = soft(s.color);
  if (s.color2) {
    const a = s.style === "outline" ? 28 : s.style === "light" ? 55 : 100;
    const c2 = soft(s.color2);
    const m1 = a === 100 ? c : `color-mix(in srgb, ${c} ${a}%, transparent)`;
    const m2 = a === 100 ? c2 : `color-mix(in srgb, ${c2} ${a}%, transparent)`;
    return `repeating-linear-gradient(135deg, ${m1} 0 5px, ${m2} 5px 10px)`;
  }
  if (s.style === "outline") return `color-mix(in srgb, ${c} 24%, transparent)`;
  if (s.style === "light") return `color-mix(in srgb, ${c} 55%, transparent)`;
  if (s.style === "hatch")
    return `repeating-linear-gradient(135deg, ${c} 0 2.5px, color-mix(in srgb, ${c} 25%, transparent) 2.5px 6px)`;
  return c;
};

const edge = (color: string) => `color-mix(in srgb, ${color} 70%, ${soft(color)})`;

const barBorder = (s: SeriesDef) =>
  s.style === "outline"
    ? `1.5px dashed ${s.color2 ? "#7c78b8" : edge(s.color)}`
    : s.style === "hatch"
      ? `1px solid ${soft(s.color)}`
      : "0";

class Explorer {
  private root: El;
  private block: BlockDef;
  private view: ViewDef;
  private radarView: ViewDef;
  private hoverTask: string | null = null;
  private lockedTask: string | null = null;
  private intro: "pending" | "run" | "done" = "pending";
  private uid = `rx${++uidCounter}`;

  private dataLayer!: SVGGElement;
  private dimLayer!: SVGGElement;
  private rimLayer!: SVGGElement;
  private lifts = new Map<string, SVGGElement>();
  private hits = new Map<string, SVGPathElement>();
  private bandLabels = new Map<string, SVGGElement>();
  private legend!: El;
  private panel!: El;
  private tooltip!: El;
  private viewButtons: HTMLButtonElement[] = [];

  constructor(root: El, block: BlockDef) {
    this.root = root;
    this.block = block;
    this.view = block.views[0];
    this.radarView = block.views[0];

    this.panel = root.querySelector<El>("[data-panel]")!;
    this.legend = root.querySelector<El>("[data-radar-legend]")!;
    this.tooltip = html("div", "rx-tip", undefined, root);
    this.tooltip.setAttribute("role", "presentation");

    this.viewButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-view]"));
    this.viewButtons.forEach((button) =>
      button.addEventListener("click", () => this.setView(button.dataset.view!)),
    );

    this.buildRadar(root.querySelector<SVGSVGElement>("[data-radar]")!);
    this.drawRadarData();
    this.fitPanelHeight();
    this.setupIntro();

    let resizeTimer = 0;
    let lastWidth = root.offsetWidth;
    new ResizeObserver(() => {
      if (root.offsetWidth === lastWidth) return;
      lastWidth = root.offsetWidth;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => this.fitPanelHeight(), 150);
    }).observe(root);

    root.addEventListener("pointerleave", () => this.hideTip());
  }

  /* ---------------- intro animation ---------------- */

  private setupIntro() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) {
      this.finishIntro();
      return;
    }
    this.root.dataset.intro = "pending";
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        this.intro = "run";
        // Two frames so the collapsed state is painted before it starts growing.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            this.root.dataset.intro = "run";
            window.setTimeout(() => this.finishIntro(), 2200);
          }),
        );
      },
      { rootMargin: "0px 0px -18% 0px", threshold: 0.25 },
    );
    observer.observe(this.root);
  }

  private finishIntro() {
    this.intro = "done";
    this.root.dataset.intro = "done";
  }

  // Any interaction ends the intro at once, so redrawn bars never replay it.
  private interact() {
    if (this.intro !== "done") this.finishIntro();
  }

  /* ---------------- state ---------------- */

  private get shownTask() {
    return this.hoverTask ?? this.lockedTask;
  }

  private setView(id: string) {
    const next = this.block.views.find((v) => v.id === id);
    if (!next || next === this.view) return;
    this.interact();
    this.view = next;
    this.radarView = next.radar || next.radarBars ? next : this.block.views[0];
    this.viewButtons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === id)));
    this.drawRadarData();
    this.fitPanelHeight();
  }

  // Reserve the tallest panel this view can show (all tasks or any one task), so moving across the
  // radar never makes the page below jump. Renders are synchronous, so nothing flashes on screen.
  private fitPanelHeight() {
    const hover = this.hoverTask;
    const locked = this.lockedTask;
    const baseChart = 264;
    this.panel.style.minHeight = "";
    this.panel.style.setProperty("--h", `${baseChart}px`);
    this.hoverTask = null;
    this.lockedTask = null;
    this.panel.replaceChildren();
    this.renderOverview();
    const overviewHeight = this.panel.offsetHeight;
    let taskHeight = 0;
    for (const id of this.view.tasks) {
      const task = this.block.tasks.find((t) => t.id === id)!;
      this.lockedTask = id;
      this.panel.replaceChildren();
      this.renderTask(task);
      taskHeight = Math.max(taskHeight, this.panel.offsetHeight);
    }
    // A taller all-task list leaves room for taller single-task bars (up to a limit).
    const chart = Math.min(baseChart + Math.max(0, overviewHeight - taskHeight), 420);
    this.panel.style.setProperty("--h", `${chart}px`);
    this.panel.style.minHeight = `${Math.max(overviewHeight, taskHeight + chart - baseChart)}px`;
    this.hoverTask = hover;
    this.lockedTask = locked;
    this.renderPanel();
  }

  private setHover(task: string | null) {
    if (task === this.hoverTask) return;
    this.interact();
    this.hoverTask = task;
    this.syncSlices();
    this.renderPanel();
  }

  private toggleLock(task: string) {
    this.interact();
    this.lockedTask = this.lockedTask === task ? null : task;
    // A click shows the result of the click, not the hover preview under the pointer.
    this.hoverTask = null;
    this.syncSlices();
    this.renderPanel();
  }

  private clearLock() {
    this.interact();
    this.lockedTask = null;
    this.hoverTask = null;
    this.syncSlices();
    this.renderPanel();
  }

  private syncSlices() {
    const shown = this.shownTask;
    this.lifts.forEach((g, id) => g.classList.toggle("is-on", id === shown));
    this.hits.forEach((p, id) => p.setAttribute("aria-pressed", String(id === this.lockedTask)));
    this.root.dataset.locked = this.lockedTask ? "true" : "false";
  }

  /* ---------------- radar ---------------- */

  private buildRadar(svgRoot: SVGSVGElement) {
    const tasks = this.block.tasks;
    const n = tasks.length;
    const step = (2 * Math.PI) / n;
    svgRoot.setAttribute("viewBox", `${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}`);

    const defs = svg("defs", {}, svgRoot);
    const shadow = svg("filter", { id: `${this.uid}-lift`, x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
    svg("feDropShadow", { dx: 0, dy: 2.5, stdDeviation: 3.2, "flood-color": "#312e81", "flood-opacity": 0.28 }, shadow);
    tasks.forEach((task, i) => {
      const clip = svg("clipPath", { id: `${this.uid}-clip-${task.id}` }, defs);
      svg("path", { d: sectorPath(0, RB0 - 0.5, angle(i, n) - step / 2, angle(i, n) + step / 2) }, clip);
    });

    // The plot (disk, grid, data, rim values) lives in one group so each lifted slice can reuse it.
    const plot = svg("g", { id: `${this.uid}-plot` }, svgRoot);
    svg("circle", { r: R100 + 4, class: "rx-disk" }, plot);
    for (const frac of [0.25, 0.5]) svg("circle", { r: R100 * Math.sqrt(frac), class: "rx-ring" }, plot);
    svg("circle", { r: R100, class: "rx-ring rx-ring-outer" }, plot);
    tasks.forEach((_, i) => {
      const [x, y] = at(R100, angle(i, n));
      svg("line", { x1: 0, y1: 0, x2: x.toFixed(2), y2: y.toFixed(2), class: "rx-spoke" }, plot);
    });
    // Ring labels between the last and first spokes. Square-root radius: 25% sits at half the radius.
    for (const frac of [0.25, 0.5, 1]) {
      const [x, y] = at(R100 * Math.sqrt(frac) - 3.2, -step / 2);
      const t = svg(
        "text",
        { x: x.toFixed(2), y: y.toFixed(2), class: "rx-ringlabel", "text-anchor": "middle", "dominant-baseline": "central" },
        plot,
      );
      t.textContent = `${frac * 100}%`;
    }
    this.dataLayer = svg("g", { class: "rx-data" }, plot);
    this.dimLayer = svg("g", { class: "rx-dim" }, svgRoot);

    // Mode bands: one segment per task, inset only where the mode changes, so a mode reads as one arc.
    const bands = svg("g", { class: "rx-bands" }, svgRoot);
    const gap = (GAP_DEG * Math.PI) / 180;
    const bandSegment = (i: number) => {
      const a = angle(i, n);
      const mode = tasks[i].mode;
      const prevSame = tasks[(i - 1 + n) % n].mode === mode;
      const nextSame = tasks[(i + 1) % n].mode === mode;
      return sectorPath(RB0, RB1, a - step / 2 + (prevSame ? 0 : gap / 2), a + step / 2 - (nextSame ? 0 : gap / 2));
    };
    const taskLabel = (task: TaskDef, i: number, parent: Element) => {
      const a = angle(i, n);
      const deg = (a * 180) / Math.PI;
      const flip = deg > 90 && deg < 270;
      const [x, y] = at((RB0 + RB1) / 2, a);
      const t = svg(
        "text",
        {
          x: x.toFixed(2),
          y: y.toFixed(2),
          class: "rx-taskname",
          "text-anchor": "middle",
          "dominant-baseline": "central",
          transform: `rotate(${(flip ? deg + 180 : deg).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`,
        },
        parent,
      );
      t.textContent = task.short;
    };
    tasks.forEach((task, i) => {
      const g = svg("g", { class: "rx-band", "data-task": task.id }, bands);
      svg("path", { d: bandSegment(i), fill: MODES[task.mode].band }, g);
      taskLabel(task, i, g);
      this.bandLabels.set(task.id, g);
    });

    // Mode names, curved outside the bands (reading direction flips in the lower half).
    const modeGroup = svg("g", { class: "rx-modes" }, svgRoot);
    let start = 0;
    while (start < n) {
      let end = start;
      while (end + 1 < n && tasks[end + 1].mode === tasks[start].mode) end++;
      const mode = MODES[tasks[start].mode];
      const a0 = angle(start, n) - step / 2;
      const a1 = angle(end, n) + step / 2;
      const mid = (((a0 + a1) / 2) * 180) / Math.PI;
      const lower = mid > 90 && mid < 270;
      const r = lower ? RMODE + 4.2 : RMODE;
      const p0 = at(r, a0);
      const p1 = at(r, a1);
      const id = `${this.uid}-mode-${start}`;
      svg(
        "path",
        {
          id,
          d: lower
            ? `M${fmtPt(p1)} A${r} ${r} 0 0 0 ${fmtPt(p0)}`
            : `M${fmtPt(p0)} A${r} ${r} 0 0 1 ${fmtPt(p1)}`,
          fill: "none",
        },
        defs,
      );
      const text = svg("text", { class: "rx-modename", fill: mode.text, style: `--band:${mode.band}` }, modeGroup);
      const tp = svg("textPath", { href: `#${id}`, startOffset: "50%", "text-anchor": "middle" }, text);
      tp.textContent = mode.name.toUpperCase();
      start = end + 1;
    }

    // Rim values sit above the bands (they may tuck over the band's inner edge, with a halo).
    this.rimLayer = svg("g", { id: `${this.uid}-rim`, class: "rx-rim" }, svgRoot);

    // Lifted copies of each slice, shown for the hovered or locked task.
    const liftLayer = svg("g", { class: "rx-lifts" }, svgRoot);
    tasks.forEach((task, i) => {
      const a = angle(i, n);
      const [dx, dy] = at(7, a);
      const g = svg("g", { class: "rx-lift", filter: `url(#${this.uid}-lift)` }, liftLayer);
      g.style.setProperty("--lx", `${dx.toFixed(2)}px`);
      g.style.setProperty("--ly", `${dy.toFixed(2)}px`);
      const clipped = svg("g", { "clip-path": `url(#${this.uid}-clip-${task.id})` }, g);
      svg("path", { d: sectorPath(0, RB0 - 0.5, a - step / 2, a + step / 2), class: "rx-lift-bg" }, clipped);
      svg("use", { href: `#${this.uid}-plot` }, clipped);
      svg("use", { href: `#${this.uid}-rim` }, clipped);
      svg(
        "path",
        { d: sectorPath(RB0, RB1, a - step / 2, a + step / 2), fill: MODES[task.mode].band },
        g,
      );
      taskLabel(task, i, g);
      svg("path", { d: sectorPath(0, RB1, a - step / 2, a + step / 2), class: "rx-lift-edge" }, g);
      this.lifts.set(task.id, g);
    });

    // Invisible hit sectors on top: hover previews a task, click or Enter locks it.
    const hitLayer = svg("g", { class: "rx-hits" }, svgRoot);
    tasks.forEach((task, i) => {
      const a = angle(i, n);
      const p = svg(
        "path",
        {
          d: sectorPath(0, RB1 + 4, a - step / 2, a + step / 2),
          class: "rx-hit",
          tabindex: 0,
          role: "button",
          "aria-pressed": "false",
          "aria-label": `${task.name}: show its results`,
        },
        hitLayer,
      );
      p.addEventListener("pointerenter", (e) => {
        if ((e as PointerEvent).pointerType === "mouse") this.setHover(task.id);
      });
      p.addEventListener("pointerleave", (e) => {
        if ((e as PointerEvent).pointerType === "mouse") this.setHover(null);
      });
      p.addEventListener("click", () => this.toggleLock(task.id));
      p.addEventListener("focus", () => this.setHover(task.id));
      p.addEventListener("blur", () => this.setHover(null));
      p.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.toggleLock(task.id);
        } else if (e.key === "Escape") {
          this.clearLock();
        }
      });
      this.hits.set(task.id, p);
    });
  }

  private drawRadarData() {
    const view = this.radarView;
    const tasks = this.block.tasks;
    const n = tasks.length;
    const layer = this.dataLayer;
    layer.replaceChildren();
    this.rimLayer.replaceChildren();
    this.dimUncovered();
    this.drawLegend();
    if (view.radarBars) {
      this.drawRadarBars();
      return;
    }
    const radar = view.radar!;

    const radius = (task: TaskDef, seriesId: string) => {
      const v = mean(view.values[task.id]?.[seriesId]);
      if (v === null) return null;
      return R100 * Math.sqrt(Math.max(0, Math.min(1, v / task.max)));
    };
    const ring = (seriesId: string) =>
      tasks.map((task, i) => at(radius(task, seriesId) ?? 0, angle(i, n)));

    // Teacher-to-student gaps, shaded sector by sector (they work where the two curves cross).
    radar.gaps?.forEach(([teacher, student, color], k) => {
      const g = svg("g", { class: "rx-poly rx-gap", style: `--d:${k * 120}ms` }, layer);
      const t = ring(teacher);
      const s = ring(student);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        svg(
          "path",
          { d: `M${fmtPt(t[i])} L${fmtPt(t[j])} L${fmtPt(s[j])} L${fmtPt(s[i])} Z`, fill: color, "fill-opacity": 0.13 },
          g,
        );
      }
    });

    const groups = radar.series.map((_, k) => svg("g", { class: "rx-poly", style: `--d:${300 + k * 160}ms` }, layer));
    radar.series.forEach((series, k) => {
      if (!series.fill) return;
      const pts = ring(series.id);
      svg("path", { d: `M${pts.map(fmtPt).join(" L")} Z`, fill: series.color, "fill-opacity": 0.2 }, groups[k]);
    });
    radar.series.forEach((series, k) => {
      const pts = ring(series.id);
      const g = svg("g", {}, groups[k]);
      const d = `M${pts.map(fmtPt).join(" L")} Z`;
      svg(
        "path",
        {
          d,
          fill: "none",
          stroke: series.color,
          "stroke-width": series.dashed ? 1.5 : 2.1,
          "stroke-dasharray": series.dashed ? "4 2.6" : "none",
          "stroke-linejoin": "round",
        },
        g,
      );
      pts.forEach((p) =>
        svg(
          "circle",
          {
            cx: p[0].toFixed(2),
            cy: p[1].toFixed(2),
            r: series.dashed ? 2.1 : 2.4,
            fill: series.dashed ? "var(--rx-disk)" : series.color,
            stroke: series.color,
            "stroke-width": 1.3,
          },
          g,
        ),
      );
    });

    // The best value of each task at the rim, in the winner's colour.
    tasks.forEach((task, i) => {
      let best: { v: number; color: string } | null = null;
      for (const id of radar.rim) {
        const v = mean(view.values[task.id]?.[id]);
        const s = radar.series.find((x) => x.id === id);
        if (v !== null && s && (!best || v > best.v)) best = { v, color: s.color };
      }
      if (!best) return;
      this.rimValue(task, i, best.v, task.max, best.color);
    });
  }

  private rimValue(task: TaskDef, i: number, value: number, max: number, color: string) {
    const a = angle(i, this.block.tasks.length);
    const deg = (a * 180) / Math.PI;
    const flip = deg > 90 && deg < 270;
    const vr = R100 * Math.sqrt(Math.min(1, value / max));
    const [x, y] = at(Math.max(R100, vr + 2.5) + 3.6, a);
    const t = svg(
      "text",
      {
        x: x.toFixed(2),
        y: y.toFixed(2),
        transform: `rotate(${(flip ? deg + 180 : deg).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`,
        fill: color,
        class: this.view.tasks.includes(task.id) ? "rx-rimvalue" : "rx-rimvalue is-off",
        "text-anchor": "middle",
        "dominant-baseline": "central",
      },
      this.rimLayer,
    );
    t.textContent = format(value, task.unit);
  }

  // One radial bar per series inside each covered task's slice, in the order and colours of the chart.
  private drawRadarBars() {
    const view = this.radarView;
    const tasks = this.block.tasks;
    const series = view.overview.map((id) => view.series.find((s) => s.id === id)!);
    const width = ((2 * Math.PI) / tasks.length) * 0.86;
    const lane = width / series.length;
    tasks.forEach((task, i) => {
      if (!view.tasks.includes(task.id)) return;
      const { max } = this.scaleFor(task);
      const g = svg("g", { class: "rx-poly" }, this.dataLayer);
      let best: { v: number; color: string } | null = null;
      series.forEach((s, k) => {
        const v = mean(view.values[task.id]?.[s.id]);
        if (v === null) return;
        const a0 = angle(i, tasks.length) - width / 2 + k * lane;
        const r = R100 * Math.sqrt(Math.min(1, v / max));
        svg("path", { d: sectorPath(0, r, a0 + lane * 0.06, a0 + lane * 0.94), fill: SOFT[s.color] ?? s.color }, g);
        if (!best || v > best.v) best = { v, color: s.color };
      });
      const top = best as { v: number; color: string } | null;
      if (top) this.rimValue(task, i, top.v, max, top.color);
    });
  }

  // Dim the tasks this view does not cover (without a radar of its own it then shows the block's ID view).
  private dimUncovered() {
    const tasks = this.block.tasks;
    const n = tasks.length;
    const step = (2 * Math.PI) / n;
    this.dimLayer.replaceChildren();
    tasks.forEach((task, i) => {
      const off = !this.view.tasks.includes(task.id);
      this.bandLabels.get(task.id)?.classList.toggle("is-off", off);
      this.hits.get(task.id)?.classList.toggle("is-off", off);
      if (off) {
        const a = angle(i, n);
        svg("path", { d: sectorPath(0, RB0 - 0.5, a - step / 2, a + step / 2), class: "rx-dimsector" }, this.dimLayer);
      }
    });
  }

  private drawLegend() {
    this.legend.replaceChildren();
    if (this.radarView.radarBars) {
      html("span", "rx-legend-note", this.radarView.radarBars.legend, this.legend);
      return;
    }
    const radar = this.radarView.radar!;
    const order = [...radar.series].sort((a, b) => Number(!!a.dashed) - Number(!!b.dashed));
    for (const s of order) {
      const item = html("span", "rx-legend-item", undefined, this.legend);
      const sw = svg("svg", { viewBox: "0 0 22 10", width: 22, height: 10, "aria-hidden": "true" }, item);
      svg(
        "line",
        {
          x1: 1,
          y1: 5,
          x2: 21,
          y2: 5,
          stroke: s.color,
          "stroke-width": s.dashed ? 1.8 : 2.6,
          "stroke-dasharray": s.dashed ? "3.5 2.2" : "none",
        },
        sw,
      );
      svg("circle", { cx: 11, cy: 5, r: 2.6, fill: s.dashed ? "var(--rx-disk)" : s.color, stroke: s.color, "stroke-width": 1.4 }, sw);
      html("span", "", s.label, item);
    }
    if (this.radarView !== this.view) {
      html("span", "rx-legend-note", `Radar: ${this.radarView.label} results`, this.legend);
    }
  }

  /* ---------------- bars ---------------- */

  private scaleFor(task: TaskDef): { unit: Unit; max: number } {
    const s = this.view.scale;
    const per = s?.perTask?.[task.id];
    if (per) return per;
    if (s?.unit) return { unit: s.unit, max: s.max ?? 1 };
    return { unit: task.unit, max: task.max };
  }

  private renderPanel() {
    this.hideTip();
    const id = this.shownTask;
    const task = id ? this.block.tasks.find((t) => t.id === id) : undefined;
    this.panel.replaceChildren();
    if (task) this.renderTask(task);
    else this.renderOverview();
  }

  private header(title: string, sub?: string, task?: TaskDef) {
    const head = html("div", "rx-head", undefined, this.panel);
    const titleRow = html("div", "rx-head-row", undefined, head);
    if (task) {
      const mode = MODES[task.mode];
      html("span", "rx-head-task", task.name, titleRow);
      const chip = html("span", "rx-chip", mode.name, titleRow);
      chip.style.setProperty("--chip", mode.band);
      if (this.lockedTask) {
        const back = html("button", "rx-back", "All tasks", titleRow) as HTMLButtonElement;
        back.type = "button";
        back.setAttribute("aria-label", "Back to all tasks");
        back.addEventListener("click", () => this.clearLock());
      }
    } else {
      html("span", "rx-head-title", title, titleRow);
    }
    if (sub) html("p", "rx-head-sub", sub, head);
  }

  private seriesLegend(series: SeriesDef[], markers: SeriesDef[] = []) {
    const row = html("div", "rx-keys", undefined, this.panel);
    for (const s of series) {
      const item = html("span", "rx-key", undefined, row);
      const sw = html("span", "rx-key-swatch", undefined, item);
      sw.style.background = barBackground(s);
      sw.style.border = barBorder(s);
      html("span", "", s.label, item);
    }
    for (const s of markers) {
      const item = html("span", "rx-key", undefined, row);
      const sw = html("span", "rx-key-tick", undefined, item);
      sw.style.setProperty("--c", s.color);
      html("span", "", s.label, item);
    }
  }

  private renderOverview() {
    const view = this.view;
    this.header(view.title, undefined);
    const series = view.overview.map((id) => view.series.find((s) => s.id === id)!);
    const markers = (view.markers ?? []).map((id) => view.series.find((s) => s.id === id)!);
    this.seriesLegend(series, markers);

    const tasks = this.block.tasks.filter((t) => view.tasks.includes(t.id));
    const units = new Set(tasks.map((t) => this.scaleFor(t).unit));
    const mainUnit: Unit = units.has("%") ? "%" : units.has("R²") ? "R²" : "goals/min";

    const chart = html("div", "rx-ov", undefined, this.panel);
    chart.style.setProperty("--lane", `${series.length <= 2 ? 13 : series.length <= 3 ? 11 : 9}px`);
    const axis = html("div", "rx-ov-axis", undefined, chart);
    html("span", "rx-ov-unit", unitLabel(mainUnit), axis);
    const ticks = html("div", "rx-ov-ticks", undefined, axis);
    const scaleMain = mainUnit === "R²" ? 1 : 100;
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const t = html("span", "", mainUnit === "R²" ? format(f * scaleMain, "R²", 2) : String(f * scaleMain), ticks);
      t.style.left = `${f * 100}%`;
    }

    let barIndex = 0;
    tasks.forEach((task) => {
      const scale = this.scaleFor(task);
      const row = html("div", "rx-row", undefined, chart);
      row.dataset.task = task.id;
      const label = html("button", "rx-row-label", undefined, row) as HTMLButtonElement;
      label.type = "button";
      label.setAttribute("aria-label", `${task.name}: show its results`);
      const dot = html("span", "rx-row-dot", undefined, label);
      dot.style.background = MODES[task.mode].band;
      const names = html("span", "rx-row-names", undefined, label);
      html("span", "rx-row-name", task.name, names);
      if (scale.unit !== mainUnit) html("span", "rx-row-unit", `${scale.unit} · 0–${scale.max}`, names);
      label.addEventListener("click", () => this.toggleLock(task.id));
      label.addEventListener("pointerenter", () => this.previewSlice(task.id));
      label.addEventListener("pointerleave", () => this.previewSlice(null));

      const track = html("div", "rx-track", undefined, row);
      series.forEach((s) => {
        const v = mean(view.values[task.id]?.[s.id]);
        const lane = html("div", "rx-lane", undefined, track);
        if (v === null) {
          html("span", "rx-na", view.naLabel ?? "not evaluated", lane);
          return;
        }
        const bar = html("div", "rx-hbar", undefined, lane);
        bar.style.width = `${Math.min(100, (v / scale.max) * 100)}%`;
        bar.style.background = barBackground(s);
        bar.style.border = barBorder(s);
        bar.style.setProperty("--d", `${barIndex++ * 22}ms`);
        const pct = (x: number) => Math.max(0, Math.min(100, (x / scale.max) * 100));
        const sd = spread(view.values[task.id]?.[s.id]) ?? 0;
        if (sd > 0) {
          const wh = html("span", "rx-hwhisker", undefined, lane);
          wh.style.left = `${pct(v - sd)}%`;
          wh.style.width = `${pct(v + sd) - pct(v - sd)}%`;
        }
        const val = html("span", "rx-hval", format(v, scale.unit, view.digits), lane);
        val.style.left = `${pct(v + sd)}%`;
        this.tipOn(lane, () => this.tipText(task, s, view.values[task.id]?.[s.id], scale.unit));
      });
      markers.forEach((s) => {
        const v = mean(view.values[task.id]?.[s.id]);
        if (v === null) return;
        const tick = html("span", "rx-mark", undefined, track);
        tick.style.left = `${Math.min(100, (v / scale.max) * 100)}%`;
        tick.style.setProperty("--c", s.color);
        this.tipOn(tick, () => this.tipText(task, s, view.values[task.id]?.[s.id], scale.unit));
      });
    });

    html("p", "rx-caption", view.caption, this.panel);
    this.renderGuide();
  }

  private renderGuide() {
    const guide = this.view.guide;
    if (!guide) return;
    const box = html("div", "rx-guide", undefined, this.panel);
    html("p", "rx-guide-title", guide.title, box);
    const list = html("ul", "rx-guide-list", undefined, box);
    for (const item of guide.items) {
      const card = html("li", "rx-guide-card", undefined, list);
      const img = html("img", "", undefined, card) as HTMLImageElement;
      img.src = item.image;
      img.alt = "";
      img.width = 480;
      img.height = 337;
      const name = html("p", "rx-guide-name", undefined, card);
      const dot = html("span", "rx-guide-dot", undefined, name);
      dot.style.background = barBackground(this.view.series.find((s) => s.id === item.series)!);
      name.append(item.name);
      html("p", "rx-guide-key", item.key, card);
      html("p", "rx-guide-text", item.text, card);
    }
  }

  private renderTask(task: TaskDef) {
    const view = this.view;
    const scale = this.scaleFor(task);
    this.header(task.name, `${view.label === "ID" ? "In-distribution" : view.label === "OOD" ? "Out-of-distribution" : view.label} · ${unitLabel(scale.unit)}`, task);

    if (!view.tasks.includes(task.id)) {
      const box = html("div", "rx-missing", undefined, this.panel);
      html("p", "", `${view.label} was evaluated on ${view.tasks.length === 1 ? "one task" : `${view.tasks.length} tasks`} only:`, box);
      const list = html("div", "rx-missing-list", undefined, box);
      for (const id of view.tasks) {
        const t = this.block.tasks.find((x) => x.id === id)!;
        const b = html("button", "rx-missing-task", t.name, list) as HTMLButtonElement;
        b.type = "button";
        b.addEventListener("click", () => {
          this.lockedTask = id;
          this.hoverTask = null;
          this.syncSlices();
          this.renderPanel();
        });
      }
      return;
    }

    const chart = html("div", "rx-vc", undefined, this.panel);
    const yaxis = html("div", "rx-vc-y", undefined, chart);
    const plot = html("div", "rx-vc-plot", undefined, chart);
    const gridLayer = html("div", "rx-vc-gridlayer", undefined, plot);
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const v = f * scale.max;
      const t = html("span", "", scale.unit === "R²" ? format(v, "R²", 2) : String(Math.round(v)), yaxis);
      t.style.bottom = `${f * 100}%`;
      const line = html("span", "rx-vc-grid", undefined, gridLayer);
      line.style.bottom = `${f * 100}%`;
    }

    const groups: { name: string; series: SeriesDef[] }[] = [];
    for (const s of view.series) {
      const last = groups[groups.length - 1];
      if (last && last.name === (s.group ?? "")) last.series.push(s);
      else groups.push({ name: s.group ?? "", series: [s] });
    }
    const values = view.values[task.id];
    const ref = view.reference?.[task.id];
    const ret = view.retention?.[task.id];

    let barIndex = 0;
    for (const group of groups) {
      const gEl = html("div", "rx-vc-group", undefined, plot);
      gEl.style.flexGrow = String(group.series.length);
      const bars = html("div", "rx-vc-bars", undefined, gEl);
      for (const s of group.series) {
        const col = html("div", "rx-vc-col", undefined, bars);
        const v = mean(values?.[s.id]);
        const sd = spread(values?.[s.id]);
        const area = html("div", "rx-vc-area", undefined, col);
        if (v === null) {
          html("span", "rx-vc-na", "n/a", area);
        } else {
          const pct = (x: number) => `${Math.max(0, Math.min(100, (x / scale.max) * 100))}%`;
          const r = ref?.[s.id];
          if (r !== undefined) {
            const ghost = html("div", "rx-vc-ghost", undefined, area);
            ghost.style.height = pct(r);
            ghost.style.setProperty("--c", s.color);
          }
          const bar = html("div", "rx-vbar", undefined, area);
          bar.style.height = pct(v);
          bar.style.background = barBackground(s);
          bar.style.border = barBorder(s);
          bar.style.setProperty("--d", `${barIndex++ * 45}ms`);
          if (sd !== null && sd > 0) {
            const wh = html("span", "rx-whisker", undefined, area);
            wh.style.bottom = pct(Math.max(0, v - sd));
            wh.style.height = `calc(${pct(Math.min(scale.max, v + sd))} - ${pct(Math.max(0, v - sd))})`;
          }
          const top = Math.max(v + (sd ?? 0), r ?? 0);
          const label = html("span", "rx-vc-val", undefined, area);
          label.style.bottom = `calc(${pct(top)} + 4px)`;
          html("span", "rx-vc-num", format(v, scale.unit, view.digits), label);
          if (ret?.[s.id] !== undefined) html("span", "rx-vc-ret", `${ret[s.id]}%`, label);
          this.tipOn(area, () => this.tipText(task, s, values?.[s.id], scale.unit, r, ret?.[s.id]));
        }
        html("span", "rx-vc-short", s.short ?? s.label, col);
      }
      const name = html("div", "rx-vc-gname", group.name, gEl);
      const shared = group.series.every((s) => s.color === group.series[0].color && !s.color2);
      name.style.setProperty("--c", shared ? group.series[0].color : "var(--tact-heading)");
    }

    const notes = html("div", "rx-notes", undefined, this.panel);
    if (view.reference) {
      const p = html("p", "rx-note-key", undefined, notes);
      const g = html("span", "rx-ghost-key", undefined, p);
      g.setAttribute("aria-hidden", "true");
      p.append(" in-distribution result; percentage: retention (OOD / ID).");
    }
    const note = view.notes?.[task.id];
    if (note) html("p", "", note, notes);
    html("p", "rx-caption", view.caption, notes);
  }

  // Hovering a row label in the all-task list lifts that slice of the radar without changing the panel.
  private previewSlice(task: string | null) {
    this.interact();
    const shown = task ?? this.shownTask;
    this.lifts.forEach((g, id) => g.classList.toggle("is-on", id === shown));
  }

  /* ---------------- tooltip ---------------- */

  private tipText(task: TaskDef, s: SeriesDef, value: Value | undefined, unit: Unit, ref?: number, ret?: number) {
    const v = mean(value);
    if (v === null) return `${s.label}: not evaluated`;
    const sd = spread(value);
    let text = `${task.name} · ${s.label}\n${withUnit(v, unit, this.view.digits)}${sd !== null ? ` ± ${format(sd, unit, this.view.digits)}` : ""}`;
    if (ref !== undefined) text += `\nIn-distribution: ${withUnit(ref, unit)}${ret !== undefined ? ` (retention ${ret}%)` : ""}`;
    return text;
  }

  private tipOn(target: El, text: () => string) {
    target.addEventListener("pointermove", (e) => {
      const box = this.root.getBoundingClientRect();
      this.tooltip.textContent = text();
      this.tooltip.dataset.show = "true";
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const w = this.tooltip.offsetWidth;
      this.tooltip.style.left = `${Math.max(4, Math.min(box.width - w - 4, x - w / 2))}px`;
      this.tooltip.style.top = `${y - this.tooltip.offsetHeight - 14}px`;
    });
    target.addEventListener("pointerleave", () => this.hideTip());
  }

  private hideTip() {
    this.tooltip.dataset.show = "false";
  }
}

export const initResultsExplorers = () => {
  document.querySelectorAll<HTMLElement>("[data-results-explorer]").forEach((root) => {
    if (root.dataset.ready === "true") return;
    const config = root.querySelector<HTMLScriptElement>("script[data-config]");
    if (!config?.textContent) return;
    root.dataset.ready = "true";
    new Explorer(root, JSON.parse(config.textContent) as BlockDef);
  });
};
